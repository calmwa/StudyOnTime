import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

test("API authentication, CSRF, tenant settings and Canvas credential boundaries", async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), "coursepilot-security-"));
  Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", AUTH_DEV_USER_ID: "", SQLITE_PATH: path.join(directory, "test.sqlite"), STORAGE_PROVIDER: "local", CANVAS_ALLOWED_HOSTS: "canvas.example.edu", AUTH_SESSION_SECRET: "security-test-session-secret-at-least-32-characters", ENCRYPTION_SECRET: "security-test-encryption-secret-at-least-32-characters" });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { createSessionToken } = await import("../../lib/auth");
  const { encryptToken, decryptToken } = await import("../../lib/crypto");
  const { normalizeCanvasDomain, fetchCanvasCourses } = await import("../../lib/canvas");
  const settings = await import("../../app/api/settings/route");
  const canvasTest = await import("../../app/api/canvas/test/route");
  const canvasSync = await import("../../app/api/canvas/sync/route");
  const exporter = await import("../../app/api/account/export/route");
  const db = getDb();
  const token = createSessionToken({ userId: "security-a" });
  const req = (body: unknown, extra: Record<string, string> = {}) => new Request("https://coursepilot.example/api/test", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...extra }, body: JSON.stringify(body) });
  let networkCalls = 0;
  t.mock.method(globalThis, "fetch", async () => { networkCalls++; return Response.json({ id: 1, name: "Fixture student" }); });
  try {
    // Inventory every exported handler, including newly added routes.
    const routes = (await readdir(path.join(process.cwd(), "app/api"), { recursive: true })).filter(name => name.endsWith("route.ts"));
    let handlers = 0, mutations = 0;
    for (const relative of routes) {
      const mod = await import(pathToFileURL(path.join(process.cwd(), "app/api", relative)).href);
      for (const method of ["GET", "POST", "PATCH", "PUT", "DELETE"]) {
        if (typeof mod[method] !== "function") continue;
        handlers++;
        const options = { method, ...(method === "GET" ? {} : { body: "{}", headers: { "content-type": "application/json" } }) };
        const response = await mod[method](new Request("https://coursepilot.example/api/test", options), { params: Promise.resolve({ id: "victim-id" }) });
        // Public preview logout only clears its own cookie; it needs no tenant session.
        const workerEndpoint = relative === "inngest/route.ts"; // Inngest uses its signed worker protocol; disabled by default.
        const publicLogout = relative === "demo/session/route.ts" && method === "DELETE";
        assert.equal(response.status, publicLogout ? 200 : workerEndpoint ? 404 : relative.includes("jobs/process") ? 503 : 401, `${relative} ${method} must enforce its authentication boundary`);
        if (method !== "GET" && !workerEndpoint && !relative.includes("jobs/process")) {
          mutations++;
          const crossSite = new Request("https://coursepilot.example/api/test", { ...options, headers: { authorization: `Bearer ${token}`, origin: "https://attacker.example", "content-type": "application/json" } });
          assert.equal((await mod[method](crossSite, { params: Promise.resolve({ id: "victim-id" }) })).status, 403, `${relative} ${method} must reject CSRF`);
        }
      }
    }
    t.diagnostic(`Checked ${handlers} API handlers and ${mutations} mutation origin boundaries`);
    ensureTenantUser("security-a"); ensureTenantUser("security-b");
    const fixture = "fixture-canvas-token-never-real";
    assert.equal((await settings.POST(req({ canvas_token: fixture, canvas_domain: "https://uncc.instructure.com", user_id: "security-b" }))).status, 200);
    const stored = db.prepare("SELECT encrypted_canvas_token FROM user_settings WHERE user_id = ?").get("security-a") as any;
    assert.notEqual(stored.encrypted_canvas_token, fixture);
    assert.equal(decryptToken(stored.encrypted_canvas_token), fixture);
    const other = db.prepare("SELECT encrypted_canvas_token FROM user_settings WHERE user_id = ?").get("security-b") as any;
    assert.ok(!other?.encrypted_canvas_token);
    for (const domain of ["https://attacker.example", "https://127.0.0.1", "https://169.254.169.254", "https://[::1]", "https://uncc.instructure.com.evil.example", "https://user:pass@uncc.instructure.com", "https://uncc.instructure.com:8443", "http://uncc.instructure.com"]) {
      assert.throws(() => normalizeCanvasDomain(domain), { name: "CanvasConfigurationError" }, domain);
      await assert.rejects(fetchCanvasCourses(fixture, domain));
    }
    assert.equal(normalizeCanvasDomain("https://canvas.example.edu"), "https://canvas.example.edu");
    const changed = "https://different-school.instructure.com";
    assert.equal((await settings.POST(req({ canvas_domain: changed }))).status, 400);
    assert.equal((await canvasTest.POST(req({ domain: changed }))).status, 400);
    assert.equal((await canvasSync.POST(req({ domain: changed }))).status, 400);
    assert.equal(networkCalls, 0, "Saved credentials must never reach a substituted host");
    assert.equal((await canvasTest.POST(req({ domain: changed, token: "new-fixture-token" }))).status, 200);
    assert.equal(networkCalls, 1);
    const exported = await exporter.GET(new Request("https://coursepilot.example/api/account/export?user_id=security-b", { headers: { authorization: `Bearer ${token}` } }));
    const serialized = await exported.text();
    assert.equal(exported.status, 200);
    assert.ok(!serialized.includes(fixture)); assert.ok(!serialized.includes(stored.encrypted_canvas_token)); assert.ok(!serialized.includes('security-b'));
    const encrypted = encryptToken(fixture);
    assert.notEqual(encrypted, encryptToken(fixture), "Encryption uses a new nonce each time");
    const parts = encrypted.split(":"); parts[2] = (parts[2][0] === "a" ? "b" : "a") + parts[2].slice(1);
    assert.equal(decryptToken(parts.join(":")), "", "Tampered ciphertext is rejected");
    t.mock.method(db, "prepare", () => { throw new Error("INTERNAL_SQL_PASSWORD_DO_NOT_EXPOSE"); });
    const failure = await settings.GET(new Request("https://coursepilot.example/api/settings", { headers: { authorization: `Bearer ${token}` } }));
    assert.equal(failure.status, 500); assert.ok(!(await failure.text()).includes("INTERNAL_SQL"));
  } finally { t.mock.restoreAll(); db.close(); await rm(directory, { recursive: true, force: true }); }
});
