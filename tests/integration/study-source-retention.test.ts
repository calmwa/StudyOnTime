import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("assignment history retains current citation sources beyond the library window without restoring a cleared selection", async t => {
  const previous = { ...process.env }, mysql = process.env.RUN_STUDY_MYSQL_TESTS === "1";
  const directory = await mkdtemp(path.join(tmpdir(), "study-retention-"));
  if (mysql) { const url = new URL(process.env.DATABASE_URL!); assert.equal(url.hostname, "127.0.0.1"); assert.equal(url.pathname, "/study_budget_test"); }
  else Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory, "retention.sqlite") });
  Object.assign(process.env, { NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", KNOWLEDGE_MIRROR_ENABLED: "false", STUDY_IMPORTS_ENABLED: "false", STUDY_SEMANTIC_ENABLED: "false", STUDY_WEB_RESEARCH_ENABLED: "false", AUTH_DEV_USER_ID: "", AUTH_SESSION_SECRET: "retention-fixture-secret-longer-than-thirty-two-characters" });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { prisma, ensurePrismaTenantUser } = await import("../../lib/prisma");
  const { createSessionToken } = await import("../../lib/auth");
  const { knowledgeWrite, knowledgeQuery } = await import("../../lib/knowledge-mirror-store");
  const { studyContext, saveStudyState } = await import("../../lib/study-workspace");
  const workspace = await import("../../app/api/study/workspace/route");
  const db = mysql ? null : getDb(), user = "retention-owner";
  let outboundCalls = 0;
  t.mock.method(globalThis, "fetch", async () => { outboundCalls++; throw new Error("No external calls are allowed"); });
  const request = (body?: unknown, owner = user) => new Request("http://localhost/api/study/workspace?assignment=retention-assignment", { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${createSessionToken({ userId: owner })}`, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const read = async () => {
    const response = await workspace.GET(request()); assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control")!, /no-store/);
    return await response.json() as NonNullable<Awaited<ReturnType<typeof studyContext>>>;
  };
  const addDocument = async (id: string, name: string, owner = user, course = "retention-course") => {
    await knowledgeWrite("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path) VALUES (?,?,?,?,?,'fixture')", [id, owner, course, name, `${id}-hash`]);
    await knowledgeWrite("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES (?,?,?,?,0,2,'Fictional retained source evidence.')", [`${id}-chunk`, owner, course, id]);
  };
  try {
    for (const owner of [user, "retention-other"]) if (mysql) await ensurePrismaTenantUser(owner); else ensureTenantUser(owner);
    await knowledgeWrite("INSERT INTO courses(id,user_id,code,name) VALUES ('retention-course','retention-owner','FIXTURE','Retention fixture'),('retention-second','retention-owner','SECOND','Other course'),('retention-private','retention-other','PRIVATE','Foreign course')");
    await knowledgeWrite("INSERT INTO assignments(id,user_id,course_id,name) VALUES ('retention-assignment','retention-owner','retention-course','Fictional assignment')");
    await addDocument("retention-original", "ZZ original.pdf");
    await addDocument("retention-cross-course", "Foreign to this course.pdf", user, "retention-second");
    await addDocument("retention-cross-user", "Foreign account.pdf", "retention-other", "retention-private");
    const context = (await studyContext(user, "retention-assignment"))!;
    const citation = (documentId: string) => ({ documentId, name: "Fictional source.pdf", hash: `${documentId}-hash`, page: 2 });
    const messages = [
      { role: "user" as const, content: "Explain the historical lecture topic." },
      { role: "assistant" as const, content: "Saved source-backed explanation.", status: "supported" as const, sourceIds: ["retention-original"], citations: [citation("retention-original")] },
      { role: "assistant" as const, content: "Cross-course fixture must be unavailable.", citations: [citation("retention-cross-course")] },
      { role: "assistant" as const, content: "Cross-account fixture must be unavailable.", citations: [citation("retention-cross-user")] },
    ];
    assert.equal(await saveStudyState(user, context, { revision: 1, sourceIds: [], messages }), true);
    assert.equal((await read()).state.messages[1].unavailable, undefined);
    for (let index = 0; index < 105; index++) await addDocument(`retention-new-${index}`, `A ${String(index).padStart(3, "0")}.pdf`);
    const before = await knowledgeQuery("SELECT * FROM study_conversations WHERE user_id=?", [user]);
    const grown = await read();
    assert.equal(grown.state.messages[1].unavailable, undefined, "library growth must not make a current historical citation unavailable");
    assert.equal(grown.state.messages[1].content, "Saved source-backed explanation.");
    assert.ok(grown.sources.some(source => source.id === "retention-original"), "retained source is available to restore explicitly");
    assert.ok(grown.sources.length <= 300, "initial assignment catalog plus historical retention remain bounded");
    assert.deepEqual(grown.state.sourceIds, [], "reading history never restores a cleared selection");
    assert.equal(grown.state.messages[2].unavailable, true); assert.equal(grown.state.messages[3].unavailable, true);
    assert.ok(grown.sources.every(source => !["retention-cross-course", "retention-cross-user"].includes(source.id)));
    assert.deepEqual(await knowledgeQuery("SELECT * FROM study_conversations WHERE user_id=?", [user]), before, "history reads do not change stored records");
    assert.equal((await workspace.GET(request(undefined, "retention-other"))).status, 404);
    // The restored citation remains a normal owned source, without generating an answer.
    const selected = await workspace.POST(request({ assignment: "retention-assignment", revision: grown.state.revision, sourceIds: ["retention-original"] }));
    assert.equal(selected.status, 200); assert.deepEqual((await read()).state.sourceIds, ["retention-original"]);
    const current = await read();
    assert.equal((await workspace.POST(request({ assignment: "retention-assignment", revision: current.state.revision, sourceIds: ["retention-original"], action: "save_note", messageIndex: 1 }))).status, 200);
    assert.equal((await read()).state.messages[1].saved, true);
    await knowledgeWrite("UPDATE documents SET study_available=0 WHERE id='retention-original'");
    assert.equal((await read()).state.messages[1].unavailable, true, "retention cannot restore withdrawn evidence");
    await knowledgeWrite("UPDATE documents SET study_available=1,file_hash='replacement-version' WHERE id='retention-original'");
    assert.equal((await read()).state.messages[1].unavailable, true, "retention cannot validate an old hash against a new version");
    assert.equal(outboundCalls, 0);
  } finally {
    if (mysql) { await prisma.user.deleteMany({ where: { id: { in: [user, "retention-other"] } } }); await prisma.$disconnect(); } else db!.close();
    await rm(directory, { recursive: true, force: true });
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key]; Object.assign(process.env, previous);
  }
});
