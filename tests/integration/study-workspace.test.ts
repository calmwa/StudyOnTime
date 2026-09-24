import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { engineeringPdf, beamLecture, thermalLecture } from "../fixtures/engineering-pdf";

test("assignment study persists scoped answers with exact PDF pages and rejects stale or foreign sources", async t => {
  const previous = { ...process.env };
  const directory = await mkdtemp(path.join(tmpdir(), "study-workspace-"));
  Object.assign(process.env, { NODE_ENV: "test", NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", DATABASE_URL: "", AUTH_DEV_USER_ID: "", SQLITE_PATH: path.join(directory, "test.sqlite"), STORAGE_PROVIDER: "local", AI_PROVIDER: "openai", OPENAI_API_KEY: "fixture", AUTH_SESSION_SECRET: "study-workspace-test-secret-longer-than-32-characters" });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { createSessionToken } = await import("../../lib/auth");
  const ingest = await import("../../app/api/rag/ingest-file/route");
  const workspace = await import("../../app/api/study/workspace/route");
  const source = await import("../../app/api/study/source/route");
  const deletion = await import("../../app/api/account/data/route");
  const exporter = await import("../../app/api/account/export/route");
  const db = getDb();
  const req = (user: string, method: string, body?: unknown, suffix = "workspace?assignment=beam") => new Request(`http://localhost/api/study/${suffix}`, { method, headers: { authorization: `Bearer ${createSessionToken({ userId: user })}`, "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  let calls = 0, mode = "valid";
  try {
    ensureTenantUser("student"); ensureTenantUser("stranger");
    db.prepare("INSERT INTO courses(id,user_id,code,name) VALUES ('mechanics','student','MECH','Mechanics')").run();
    db.prepare("INSERT INTO assignments(id,user_id,course_id,name,description) VALUES ('beam','student','mechanics','Beam analysis','Calculate the maximum bending stress.')").run();
    const ids: string[] = [];
    for (const [name, pages] of [["Beam.pdf", beamLecture], ["Thermal.pdf", thermalLecture]] as const) {
      const form = new FormData(); form.set("course_id", "mechanics"); form.set("file", new File([engineeringPdf([...pages])], name, { type: "application/pdf" }));
      const response = await ingest.POST(new Request("http://localhost/api/rag/ingest-file", { method: "POST", headers: { authorization: `Bearer ${createSessionToken({ userId: "student" })}` }, body: form }));
      assert.equal(response.status, 200); ids.push((await response.json()).document_id);
    }
    assert.deepEqual(db.prepare("SELECT page_number FROM document_chunks WHERE document_id=? ORDER BY chunk_index").all(ids[0]), [{ page_number: 1 }, { page_number: 2 }]);
    t.mock.method(globalThis, "fetch", async (_url: unknown, init: RequestInit) => {
      calls++;
      if (mode === "offline") throw new Error("offline");
      const input = JSON.parse(String(init.body));
      assert.equal(input.max_output_tokens, 1600);
      assert.ok(input.input[1].content.includes("Calculate the maximum bending stress."));
      assert.ok(!input.input[1].content.includes("Thermal expansion"));
      if (calls === 2) assert.ok(input.input[1].content.includes("user: Which equation gives bending stress?"));
      return Response.json({ status: "completed", usage: { input_tokens: 120, output_tokens: 30 }, output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ explanation: "Substitute the bending moment, distance and second moment of area into the equation using consistent units.", evidence: [{ source: 1, quote: mode === "fabricated" ? "Full marks are guaranteed." : "Bending stress uses sigma = M y / I." }] }) }] }] });
    });
    assert.equal((await workspace.GET(new Request("http://localhost/api/study/workspace?assignment=beam"))).status, 401);
    assert.equal((await workspace.GET(req("stranger", "GET"))).status, 404);
    assert.equal((await workspace.POST(req("student", "POST", { assignment: "beam", sourceIds: ["foreign"], revision: 0, query: "bending stress" }))).status, 400);
    let context = await (await workspace.GET(req("student", "GET"))).json();
    assert.equal(context.sources.length, 2);
    const ask = (query: string, revision = context.state.revision) => workspace.POST(req("student", "POST", { assignment: "beam", sourceIds: [ids[0]], revision, query }));
    let response = await ask("Which equation gives bending stress?"); assert.equal(response.status, 200);
    context = await response.json();
    const citation = context.state.messages[1].citations[0];
    assert.equal(citation.page, 2); assert.equal(citation.documentId, ids[0]);
    assert.equal(context.state.messages[1].usage.inputTokens, 120);
    const suffix = `source?${new URLSearchParams({ id: citation.documentId, hash: citation.hash, page: String(citation.page) })}`;
    assert.equal((await source.GET(req("stranger", "GET", undefined, suffix))).status, 404);
    const pdf = await source.GET(req("student", "GET", undefined, suffix));
    assert.equal(pdf.status, 200); assert.equal(pdf.headers.get("Content-Type"), "application/pdf");
    assert.ok((await pdf.text()).startsWith("%PDF"));
    assert.equal((await source.GET(req("student", "GET", undefined, suffix.replace("page=2", "page=99")))).status, 404);
    assert.equal((await ask("Which units should I use?", 0)).status, 409); assert.equal(calls, 1);
    response = await ask("Which units should I use?"); assert.equal(response.status, 200); context = await response.json();
    const restored = await (await workspace.GET(req("student", "GET"))).json();
    assert.equal(restored.state.messages.length, 4); assert.deepEqual(restored.state.sourceIds, [ids[0]]);
    mode = "fabricated"; assert.equal((await ask("bending stress")).status, 502);
    mode = "offline"; assert.equal((await ask("bending stress")).status, 503);
    assert.equal((await (await workspace.GET(req("student", "GET"))).json()).state.messages.length, 4);
    assert.equal((await (await exporter.GET(req("student", "GET"))).json()).studyConversations.length, 1);
    db.prepare("UPDATE documents SET file_hash='changed' WHERE id=?").run(ids[0]);
    assert.equal((await source.GET(req("student", "GET", undefined, suffix))).status, 404);
    process.env.NEXT_PUBLIC_STUDY_BUDDY_ENABLED = "false";
    assert.equal((await workspace.GET(req("student", "GET"))).status, 404);
    assert.equal((await workspace.POST(req("student", "POST", {}))).status, 404);
    assert.equal((await source.GET(req("student", "GET", undefined, suffix))).status, 404);
    assert.equal((await deletion.DELETE(req("student", "DELETE", { confirm: "DELETE" }))).status, 200);
    assert.equal((db.prepare("SELECT COUNT(*) n FROM study_conversations").get() as { n: number }).n, 0);
  } finally {
    t.mock.restoreAll();
    await deletion.DELETE(req("student", "DELETE", { confirm: "DELETE" }));
    db.close(); await rm(directory, { recursive: true, force: true });
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  }
});
