import test from "node:test";
import assert from "node:assert/strict";
import { createSessionToken, getSession, verifySessionToken } from "../lib/auth.ts";

test("signed sessions round-trip and bind the tenant to the subject", () => {
  process.env.AUTH_SESSION_SECRET = "test-session-secret-that-is-at-least-32-chars";
  const token = createSessionToken({ userId: "clerk-user-123", expiresAt: Math.floor(Date.now() / 1000) + 60 });
  assert.equal(verifySessionToken(token)?.userId, "clerk-user-123");
  const request = new Request("http://localhost/api/courses", { headers: { cookie: `ac_session=${token}` } });
  assert.equal(getSession(request)?.userId, "clerk-user-123");
});

test("tampered and expired sessions are rejected", () => {
  process.env.AUTH_SESSION_SECRET = "test-session-secret-that-is-at-least-32-chars";
  const token = createSessionToken({ userId: "user-a", expiresAt: Math.floor(Date.now() / 1000) - 1 });
  assert.equal(verifySessionToken(token), null);
  const valid = createSessionToken({ userId: "user-a" });
  assert.equal(verifySessionToken(`${valid.slice(0, -1)}x`), null);
});

test("no credentials means no implicit tenant", () => {
  delete process.env.AUTH_DEV_USER_ID;
  const request = new Request("http://localhost/api/courses");
  assert.equal(getSession(request), null);
});


test("client identity headers and malformed cookies cannot authenticate", () => {
  delete process.env.AUTH_DEV_USER_ID;
  assert.equal(getSession(new Request("http://localhost/api/courses", { headers: { "x-clerk-user-id": "victim", "x-ac-verified-session": "victim" } })), null);
  assert.equal(getSession(new Request("http://localhost/api/courses", { headers: { cookie: "ac_session=%invalid" } })), null);
  assert.equal(verifySessionToken(createSessionToken({ userId: "user-a" }) + ".extra"), null);
});

test("mutations reject cross-origin requests even with a valid session", async () => {
  const { requireTenantUserId, RequestOriginError } = await import("../lib/auth.ts");
  const token = createSessionToken({ userId: "origin-user" });
  const request = (origin: string, site = "same-origin") => new Request("https://coursepilot.example/api/settings", { method: "POST", headers: { authorization: `Bearer ${token}`, origin, "sec-fetch-site": site } });
  assert.equal(requireTenantUserId(request("https://coursepilot.example")), "origin-user");
  assert.throws(() => requireTenantUserId(request("https://attacker.example")), RequestOriginError);
  assert.throws(() => requireTenantUserId(request("https://coursepilot.example", "cross-site")), RequestOriginError);
  assert.throws(() => requireTenantUserId(request("null")), RequestOriginError);
});

test("production rejects missing or malformed expiry and development signing secrets", () => {
  const previous = process.env.NODE_ENV;
  const previousSecret = process.env.AUTH_SESSION_SECRET;
  try {
    Object.assign(process.env, { NODE_ENV: "production", AUTH_SESSION_SECRET: "test-production-signing-secret-32-characters" });
    for (const expiresAt of [undefined, 0, -1, "9999999999", null, 9999999999.5]) {
      assert.equal(verifySessionToken(createSessionToken({ userId: "user-a", expiresAt: expiresAt as number })), null);
    }
    process.env.AUTH_SESSION_SECRET = "local-development-session-secret-change-me-32chars";
    assert.throws(() => createSessionToken({ userId: "user-a" }));
  } finally {
    if (previous === undefined) Reflect.deleteProperty(process.env, "NODE_ENV"); else Object.assign(process.env, { NODE_ENV: previous });
    if (previousSecret === undefined) delete process.env.AUTH_SESSION_SECRET; else process.env.AUTH_SESSION_SECRET = previousSecret;
  }
});

test("origin checks use the actual destination host behind Next and ignore forwarded-host spoofing", async () => {
  const { requireTenantUserId, RequestOriginError } = await import("../lib/auth.ts");
  const token = createSessionToken({ userId: "origin-user" });
  const req = (origin: string) => new Request("http://localhost:3100/api/tasks", { method: "POST", headers: { host: "127.0.0.1:3100", origin, authorization: `Bearer ${token}`, "x-forwarded-host": "evil.example" } });
  assert.equal(requireTenantUserId(req("http://127.0.0.1:3100")), "origin-user");
  for (const origin of ["http://evil.example", "http://127.0.0.1:3200", "https://127.0.0.1:3100", "null"]) assert.throws(() => requireTenantUserId(req(origin)), RequestOriginError);
});
