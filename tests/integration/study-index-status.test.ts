import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("index preparation status and retries enforce ownership, deduplication, recovery and release gates", async t => {
  const previous = { ...process.env };
  const directory = await mkdtemp(path.join(tmpdir(), "study-index-status-"));
  Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory, "test.sqlite"), NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", STUDY_SEMANTIC_ENABLED: "true", STUDY_IMPORTS_ENABLED: "false", OPENAI_API_KEY: "fixture", UPSTASH_VECTOR_REST_URL: "https://fixture.upstash.io", UPSTASH_VECTOR_REST_TOKEN: "fixture", INNGEST_DEV: "1", AUTH_DEV_USER_ID: "", AUTH_SESSION_SECRET: "index-status-fixture-secret-longer-than-32-characters" });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { createSessionToken } = await import("../../lib/auth");
  const { VECTOR_PIPELINE } = await import("../../lib/study-vector-client");
  const { inngest } = await import("../../lib/inngest/client");
  const { pendingStudyIndexes } = await import("../../lib/study-semantic");
  const route = await import("../../app/api/study/indexing/route");
  const db = getDb();
  let sent = 0, unavailable = false, providerCalls = 0;
  t.mock.method(globalThis, "fetch", async () => { providerCalls++; throw new Error("No direct providers expected"); });
  t.mock.method(inngest, "send", async (payload: unknown) => {
    sent++;
    const event = payload as { id: string; name: string; data: { documentId: string } };
    assert.match(event.id, /^retry:/); assert.equal(event.name, "study/document.index.requested");
    assert.equal(Object.keys(event.data).join(","), "documentId");
    if (unavailable) throw new Error("offline");
    return { ids: ["fixture"] };
  });
  const request = (method: string, documentId?: string, userId = "student", courseId = "mechanics", origin?: string) => new Request(`http://localhost/api/study/indexing?course=${courseId}`, { method, headers: { authorization: `Bearer ${createSessionToken({ userId })}`, "Content-Type": "application/json", ...(origin ? { Origin: origin } : {}) }, ...(method === "POST" ? { body: JSON.stringify({ courseId, documentId, action: "retry" }) } : {}) });
  try {
    ensureTenantUser("student"); ensureTenantUser("other");
    for (const [id, user] of [["mechanics", "student"], ["other-course", "other"]]) db.prepare("INSERT INTO courses(id,user_id,code,name) VALUES (?,?,?,?)").run(id, user, id, id);
    for (const [id, user, course, marker, available, indexed] of [
      ["failed", "student", "mechanics", `failed:${VECTOR_PIPELINE}`, 1, null],
      ["delivery-failure", "student", "mechanics", `failed:${VECTOR_PIPELINE}`, 1, null],
      ["rate-limited", "student", "mechanics", `failed:${VECTOR_PIPELINE}`, 1, null],
      ["prepared", "student", "mechanics", "a".repeat(64), 1, "2026-09-25"],
      ["waiting", "student", "mechanics", null, 1, null],
      ["unsupported", "student", "mechanics", `unsupported:${VECTOR_PIPELINE}`, 1, null],
      ["withdrawn", "student", "mechanics", `failed:${VECTOR_PIPELINE}`, 0, null],
      ["foreign", "other", "other-course", `failed:${VECTOR_PIPELINE}`, 1, null],
    ]) {
      db.prepare("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path,vector_index,study_available,vector_indexed_at) VALUES (?,?,?,?,'hash','fixture',?,?,?)").run(id, user, course, `${id}.pdf`, marker, available, indexed);
      db.prepare("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES (?,?,?,?,0,1,'Beam bending stress')").run(id, user, course, id);
    }
    assert.equal((await route.GET(new Request("http://localhost/api/study/indexing?course=mechanics"))).status, 401);
    assert.equal((await route.GET(request("GET", undefined, "other"))).status, 404);
    assert.equal((await route.POST(request("POST", "failed", "student", "mechanics", "https://attacker.example"))).status, 403);
    let response = await route.GET(request("GET")); const body = await response.json();
    assert.equal(body.configured, true); assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(body.documents.length, 6); assert.ok(!JSON.stringify(body).includes(VECTOR_PIPELINE));
    for (const id of ["prepared", "waiting", "unsupported"]) assert.equal(body.documents.find((d: { id: string }) => d.id === id).status, id);
    for (const id of ["foreign", "withdrawn"]) assert.equal((await route.POST(request("POST", id))).status, 404);
    assert.equal((await route.POST(request("POST", "prepared"))).status, 409);
    const concurrent = await Promise.all([route.POST(request("POST", "failed")), route.POST(request("POST", "failed"))]);
    assert.deepEqual(concurrent.map(r => r.status).sort(), [202, 409]); assert.equal(sent, 1);
    response = await route.GET(request("GET")); assert.equal((await response.json()).documents.find((d: { id: string }) => d.id === "failed").status, "preparing");
    unavailable = true;
    response = await route.POST(request("POST", "delivery-failure")); assert.equal(response.status, 202);
    assert.match((await response.json()).message, /Waiting/);
    assert.ok((await pendingStudyIndexes()).some(d => d.id === "delivery-failure"));
    assert.equal((await route.POST(request("POST", "delivery-failure"))).status, 409); assert.equal(sent, 2);
    db.prepare("UPDATE request_budgets SET request_count=10 WHERE user_id='student' AND scope='documents:minute'").run();
    response = await route.POST(request("POST", "rate-limited")); assert.equal(response.status, 429); assert.ok(response.headers.get("Retry-After"));
    const imports = await import("../../app/api/study/imports/route");
    assert.equal((await (await imports.GET(request("GET"))).json()).configured, false);
    const importRequest = new Request("http://localhost/api/study/imports", { method: "POST", headers: { authorization: `Bearer ${createSessionToken({ userId: "student" })}`, "Content-Type": "application/json" }, body: JSON.stringify({ courseId: "mechanics", action: "enable" }) });
    assert.equal((await imports.POST(importRequest)).status, 503);
    process.env.STUDY_SEMANTIC_ENABLED = "false";
    assert.equal((await (await route.GET(request("GET"))).json()).configured, false);
    assert.equal((await route.POST(request("POST", "rate-limited"))).status, 503);
    process.env.NEXT_PUBLIC_STUDY_BUDDY_ENABLED = "false";
    assert.equal((await route.GET(request("GET"))).status, 404); assert.equal((await route.POST(request("POST", "rate-limited"))).status, 404);
    assert.equal(sent, 2); assert.equal(providerCalls, 0);
  } finally {
    db.close(); await rm(directory, { recursive: true, force: true });
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  }
});
