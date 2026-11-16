import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { engineeringPdf, beamLecture } from "../fixtures/engineering-pdf";

test("class-only tutoring rejects wrong arithmetic, retains follow-up scope and survives provider failure", async t => {
  const previous = { ...process.env }, mysql = process.env.RUN_STUDY_MYSQL_TESTS === "1", directory = await mkdtemp(path.join(tmpdir(), "study-reliability-"));
  if (mysql) { const url = new URL(process.env.DATABASE_URL!); assert.equal(url.hostname, "127.0.0.1"); assert.equal(url.pathname, "/study_budget_test"); }
  else Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory, "fixture.sqlite") });
  Object.assign(process.env, { NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", STUDY_WEB_RESEARCH_ENABLED: "false", STUDY_SEMANTIC_ENABLED: "false", KNOWLEDGE_MIRROR_ENABLED: "false", STORAGE_PROVIDER: "local", AUTH_DEV_USER_ID: "", AUTH_SESSION_SECRET: "study-reliability-fixture-secret-longer-than-32", AI_PROVIDER: "openai", OPENAI_API_KEY: "fixture-only", OPENAI_MODEL: "reliability-fixture", STUDY_COST_CONTROLS_ENABLED: "true", STUDY_USER_DAILY_USD: "1", STUDY_SITE_DAILY_USD: "5", STUDY_MODEL_RATES_JSON: JSON.stringify({ "openai:reliability-fixture": { input: "1", output: "2" } }) });
  const { getDb, ensureTenantUser } = await import("../../lib/db"), { prisma, ensurePrismaTenantUser } = await import("../../lib/prisma");
  const { knowledgeQuery, knowledgeWrite } = await import("../../lib/knowledge-mirror-store"), { createSessionToken } = await import("../../lib/auth");
  const { deleteStoredDocument } = await import("../../lib/storage");
  const ingest = await import("../../app/api/rag/ingest-file/route"), workspace = await import("../../app/api/study/workspace/route");
  const user = "reliability-owner", auth = { authorization: `Bearer ${createSessionToken({ userId: user })}`, "Content-Type": "application/json" };
  let mode = "wrong", calls = 0;
  t.mock.method(globalThis, "fetch", async (input: unknown, init?: RequestInit) => {
    assert.equal(String(input), "https://api.openai.com/v1/responses"); calls++;
    const payload = JSON.parse(String(init?.body));
    assert.equal(payload.store, false); assert.match(JSON.stringify(payload.input), /Bending stress uses sigma/);
    assert.doesNotMatch(JSON.stringify(payload.input), /ASSISTANT_ONLY_DIAGNOSTIC/);
    if (mode === "followup") { assert.match(payload.input[0].content, /GIVE AN EXAMPLE/); assert.match(payload.input.at(-1).content, /worked hypothetical example/i); }
    if (mode === "offline") throw new Error("PRIVATE_PROVIDER_ERROR");
    const answer = { status: "supported", explanation: "Hypothetical example: divide 2.5 by 0.000008. ASSISTANT_ONLY_DIAGNOSTIC", evidence: [{ source: 1, quote: "Bending stress uses sigma = M y / I." }], calculations: [{ expression: "2.5 / 0.000008", result: mode === "wrong" ? "312500000" : "312500", units: "", meaning: "Hypothetical division" }] };
    return Response.json({ status: "completed", usage: { input_tokens: 100, output_tokens: 50 }, output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(answer) }] }] });
  });
  const get = () => workspace.GET(new Request("http://localhost/api/study/workspace?assignment=reliability-assignment", { headers: auth }));
  const post = (body: unknown) => workspace.POST(new Request("http://localhost/api/study/workspace", { method: "POST", headers: auth, body: JSON.stringify(body) }));
  try {
    if (mysql) await ensurePrismaTenantUser(user); else ensureTenantUser(user);
    await knowledgeWrite("INSERT INTO courses(id,user_id,code,name) VALUES ('reliability-course',?,'TEST','Fictional mechanics')", [user]);
    await knowledgeWrite("INSERT INTO assignments(id,user_id,course_id,name,description) VALUES ('reliability-assignment',?,'reliability-course','Bending stress','Use consistent units.')", [user]);
    const form = new FormData(); form.set("course_id", "reliability-course"); form.set("file", new File([engineeringPdf(beamLecture)], "Lecture.pdf", { type: "application/pdf" }));
    const uploaded = await ingest.POST(new Request("http://localhost/api/rag/ingest-file", { method: "POST", headers: { authorization: auth.authorization }, body: form })); assert.equal(uploaded.status, 200);
    const id = (await uploaded.json()).document_id;
    const body = { assignment: "reliability-assignment", revision: 0, sourceIds: [id], query: "Explain bending stress using consistent units." };
    assert.equal((await post(body)).status, 502); assert.equal((await (await get()).json()).state.messages.length, 0);
    mode = "correct"; let response = await post(body); assert.equal(response.status, 200);
    let state = (await response.json()).state;
    assert.equal(state.messages[1].calculations[0].result, "312500"); assert.equal(state.messages[1].citations[0].page, 2);
    mode = "followup"; response = await post({ assignment: body.assignment, revision: state.revision, sourceIds: [id], action: "example", messageIndex: 1 }); assert.equal(response.status, 200);
    state = (await response.json()).state; assert.equal(state.messages.length, 4); assert.equal(state.messages[2].replyToId, state.messages[1].id);
    mode = "offline"; response = await post({ ...body, revision: state.revision }); assert.equal(response.status, 503); assert.doesNotMatch(await response.text(), /PRIVATE_PROVIDER/);
    assert.deepEqual((await (await get()).json()).state, state);
    assert.equal((await post({ ...body, query: "x", revision: state.revision })).status, 400); assert.equal(calls, 4);
    const ledger = await knowledgeQuery<{ status: string; input_tokens: number | null }>("SELECT status,input_tokens FROM study_usage WHERE user_id=?", [user]);
    assert.equal(ledger.length, 4); assert.equal(ledger.filter(row => row.status === "rejected" && Number(row.input_tokens) === 100).length, 1); assert.equal(ledger.filter(row => row.status === "failed").length, 1);
  } finally {
    for (const row of await knowledgeQuery<{ stored_path: string | null }>("SELECT stored_path FROM documents WHERE user_id=?", [user])) if (row.stored_path) await deleteStoredDocument(user, row.stored_path);
    if (mysql) { await prisma.user.deleteMany({ where: { id: user } }); await prisma.$disconnect(); } else getDb().close();
    await rm(directory, { recursive: true, force: true }); for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key]; Object.assign(process.env, previous);
  }
});
