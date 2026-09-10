import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

test("local uploads, quizzes, task updates, and deletion preserve tenant boundaries", async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), "copilot-local-"));
  const previous = { ...process.env };
  Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", AUTH_DEV_USER_ID: "", SQLITE_PATH: path.join(directory, "test.sqlite"), STORAGE_PROVIDER: "local", AUTH_SESSION_SECRET: "local-workflow-test-session-secret-32-characters" });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { createSessionToken } = await import("../../lib/auth");
  const ingest = await import("../../app/api/rag/ingest-file/route");
  const documents = await import("../../app/api/documents/[id]/route");
  const quiz = await import("../../app/api/rag/quiz/route");
  const tasks = await import("../../app/api/tasks/route");
  const deletion = await import("../../app/api/account/data/route");
  const a = `local-test-${randomUUID()}`, b = `local-test-${randomUUID()}`;
  const request = (user: string, method: string, body?: unknown, url = "http://localhost/api/test") => new Request(url, { method, headers: { authorization: `Bearer ${createSessionToken({ userId: user })}`, "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const db = getDb();
  try {
    ensureTenantUser(a); ensureTenantUser(b);
    db.prepare("INSERT INTO courses (id, user_id, code, name) VALUES (?, ?, ?, ?)").run("test-course", a, "CS", "Algorithms");
    const content = "Dijkstra computes shortest paths for graphs with nonnegative weights. A priority queue selects the next vertex.";
    const form = new FormData();
    form.set("course_id", "test-course"); form.set("file", new File([content], "notes.txt", { type: "text/plain" }));
    const uploaded = await ingest.POST(new Request("http://localhost/api/rag/ingest-file", { method: "POST", headers: { authorization: `Bearer ${createSessionToken({ userId: a })}` }, body: form }));
    assert.equal(uploaded.status, 200);
    const data = await uploaded.json();
    const context = { params: Promise.resolve({ id: data.document_id }) };
    assert.equal((await documents.GET(request(b, "GET"), context)).status, 404);
    const download = await documents.GET(request(a, "GET", undefined, "http://localhost/api/documents/id?download=1"), context);
    assert.equal(await download.text(), content);
    const stored = db.prepare("SELECT stored_path FROM documents WHERE id = ?").get(data.document_id) as { stored_path: string };
    const file = path.join(process.cwd(), "uploads", stored.stored_path.replace(/^local:/, ""));
    await access(file);
    t.mock.method(globalThis, "fetch", async () => { throw new Error("AI offline"); });
    assert.equal((await quiz.POST(request(b, "POST", { course_id: "test-course" }))).status, 404);
    const result = await (await quiz.POST(request(a, "POST", { course_id: "test-course" }))).json();
    assert.equal(result.provider, "fallback");
    assert.equal(result.quiz.questions[0].source, 1);
    assert.equal((await quiz.POST(request(a, "POST", { course_id: "test-course", topic: "unrelated topic" }))).status, 422);
    const created = await (await tasks.POST(request(a, "POST", { course_id: "test-course", title: "Review algorithms", planned_minutes: 25 }))).json();
    assert.equal((await tasks.PATCH(request(b, "PATCH", { id: created.id, is_completed: true }))).status, 404);
    assert.equal((await tasks.PATCH(request(a, "PATCH", { id: created.id, is_completed: true, actual_minutes: -1 }))).status, 400);
    assert.equal((db.prepare("SELECT is_completed FROM study_tasks WHERE id = ?").get(created.id) as { is_completed: number }).is_completed, 0);
    assert.equal((await tasks.PATCH(request(a, "PATCH", { id: created.id, is_completed: true, actual_minutes: 25 }))).status, 200);
    assert.equal((await deletion.DELETE(request(a, "DELETE", { confirm: "DELETE" }))).status, 200);
    await assert.rejects(access(file));
    assert.equal((db.prepare("SELECT COUNT(*) AS count FROM users WHERE id = ?").get(b) as { count: number }).count, 1);
  } finally {
    await deletion.DELETE(request(a, "DELETE", { confirm: "DELETE" }));
    db.close();
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
    await rm(directory, { recursive: true, force: true });
  }
});
