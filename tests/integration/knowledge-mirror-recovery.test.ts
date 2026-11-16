import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { syntheticKnowledgeExtraction } from "../fixtures/knowledge-mirror";

test("provider authentication stops attempts; owner recovery is explicit, isolated and finite", { timeout: 60000 }, async t => {
  const previous = { ...process.env }, mysql = process.env.RUN_STUDY_MYSQL_TESTS === "1";
  const directory = await mkdtemp(path.join(tmpdir(), "km-recovery-"));
  if (mysql) { const url = new URL(process.env.DATABASE_URL!); assert.equal(url.hostname, "127.0.0.1"); assert.equal(url.pathname, "/study_budget_test"); }
  else Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory, "test.sqlite") });
  Object.assign(process.env, { KNOWLEDGE_MIRROR_ENABLED: "true", NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", STUDY_IMPORTS_ENABLED: "false", STUDY_SEMANTIC_ENABLED: "false", INNGEST_DEV: "1", INNGEST_EVENT_KEY: "", INNGEST_SIGNING_KEY: "", AI_PROVIDER: "openai", OPENAI_API_KEY: "fixture", OPENAI_MODEL: "recovery-fixture", AUTH_DEV_USER_ID: "", AUTH_SESSION_SECRET: "recovery-fixture-session-secret-longer-than-32-characters", STORAGE_PROVIDER: "local", STUDY_COST_CONTROLS_ENABLED: "true", STUDY_USER_DAILY_USD: "1", STUDY_SITE_DAILY_USD: "5", STUDY_MODEL_RATES_JSON: JSON.stringify({ "openai:recovery-fixture": { input: "1", output: "2" } }), KNOWLEDGE_EXTRACTION_RECOVERY_OWNER_ID: "" });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { prisma, ensurePrismaTenantUser } = await import("../../lib/prisma");
  const { createSessionToken } = await import("../../lib/auth");
  const { inngest } = await import("../../lib/inngest/client");
  const { knowledgeWrite, knowledgeQuery, knowledgeRun, knowledgeSource, queueKnowledgeRun } = await import("../../lib/knowledge-mirror-store");
  const { processKnowledgeExtraction, pendingKnowledgeExtractions } = await import("../../lib/knowledge-mirror");
  const runs = await import("../../app/api/knowledge-mirror/extractions/route");
  const recovery = await import("../../app/api/knowledge-mirror/extractions/recovery/route");
  const statuses = await import("../../app/api/knowledge-mirror/status/route");
  const coverage = await import("../../app/api/knowledge-mirror/coverage/route");
  const { syntheticKnowledgeText } = await import("../fixtures/knowledge-mirror");
  const db = mysql ? null : getDb(); let calls = 0, mode = "auth";
  t.mock.method(inngest, "send", async () => { throw new Error("Controlled delivery outage"); });
  t.mock.method(globalThis, "fetch", async (input: unknown) => {
    assert.equal(String(input), "https://api.openai.com/v1/responses"); calls++;
    if (mode === "auth") return Response.json({ error: { code: "invalid_api_key", message: "PRIVATE_PROVIDER_BODY" } }, { status: 401 });
    if (mode === "offline") throw new Error("Controlled provider outage");
    return Response.json({ status: "completed", usage: { input_tokens: 80, output_tokens: 40 }, output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(syntheticKnowledgeExtraction) }] }] });
  });
  const request = (suffix: string, body?: unknown, user = "recovery-owner", origin?: string) => new Request(`http://localhost/api/knowledge-mirror/${suffix}`, { method: body === undefined ? "GET" : "POST", headers: { authorization: `Bearer ${createSessionToken({ userId: user })}`, "Content-Type": "application/json", ...(origin ? { origin } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const recover = (runId: string, user = "recovery-owner", origin?: string) => recovery.POST(request("extractions/recovery", { runId }, user, origin));
  // Request budgets are reset only inside this disposable fixture, never by recovery.
  const resetRequestFixture = () => knowledgeWrite("DELETE FROM request_budgets WHERE user_id='recovery-owner'");
  try {
    for (const user of ["recovery-owner", "recovery-other"]) if (mysql) await ensurePrismaTenantUser(user); else ensureTenantUser(user);
    await knowledgeWrite("INSERT INTO courses(id,user_id,code,name) VALUES ('recovery-course','recovery-owner','FIXTURE','Fictional course')");
    for (const id of ["recovery-doc", "recovery-legacy", "recovery-stale", "recovery-window"]) {
      await knowledgeWrite("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path) VALUES (?,'recovery-owner','recovery-course','Fictional.pdf',?,'fixture')", [id, `hash-${id}`]);
      await knowledgeWrite("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES (?,'recovery-owner','recovery-course',?,0,1,?)", [`chunk-${id}`, id, syntheticKnowledgeText]);
    }
    const source = (await knowledgeSource("recovery-owner", "recovery-doc"))!;
    const original = await queueKnowledgeRun(source, "openai", "recovery-fixture");
    const result = await processKnowledgeExtraction(original.id);
    assert.equal(result.status, "failed"); assert.equal(result.errorCode, "provider_authentication_failed");
    const failedOriginal = await knowledgeRun(original.id);
    assert.equal(failedOriginal!.attempts, 1);
    await processKnowledgeExtraction(original.id); assert.equal(calls, 1, "duplicate worker delivery cannot spend on broken authentication");
    assert.equal((await queueKnowledgeRun(source, "openai", "recovery-fixture")).status, "failed");
    assert.equal((await runs.POST(request("extractions", { documentId: "recovery-doc" }))).status, 409);
    assert.ok(!(await pendingKnowledgeExtractions()).some(run => run.id === original.id));
    const state = await (await statuses.GET(request("status?courseId=recovery-course&documentId=recovery-doc"))).json();
    assert.equal(state.documents[0].errorCode, "provider_authentication_failed"); assert.equal(state.documents[0].canRequest, false);
    assert.doesNotMatch(JSON.stringify(state), /PRIVATE_PROVIDER_BODY|invalid_api_key/);
    const retainedUsage = await knowledgeQuery("SELECT * FROM study_usage WHERE user_id='recovery-owner'"); assert.equal(retainedUsage.length, 1);
    assert.equal((await recovery.POST(new Request("http://localhost/api/knowledge-mirror/extractions/recovery", { method: "POST" }))).status, 401);
    assert.equal((await recover(original.id)).status, 403, "unset recovery owner grants no authority");
    process.env.KNOWLEDGE_EXTRACTION_RECOVERY_OWNER_ID = "recovery-owner";
    assert.equal((await recover(original.id, "recovery-other")).status, 403);
    assert.equal((await recover(original.id, "recovery-owner", "https://foreign.example")).status, 403);
    process.env.KNOWLEDGE_EXTRACTION_RECOVERY_OWNER_ID = "recovery-other";
    assert.equal((await recover(original.id, "recovery-other")).status, 404, "operator cannot recover another tenant's run");
    process.env.KNOWLEDGE_EXTRACTION_RECOVERY_OWNER_ID = "recovery-owner";
    assert.equal((await recovery.POST(request("extractions/recovery", { runId: original.id, reset: true }))).status, 400);
    process.env.OPENAI_API_KEY = ""; assert.equal((await recover(original.id)).status, 503); process.env.OPENAI_API_KEY = "fixture";
    await resetRequestFixture();
    const replies = await Promise.all([recover(original.id), recover(original.id)]);
    assert.deepEqual(replies.map(reply => reply.status), [202, 202]);
    const ids = await Promise.all(replies.map(reply => reply.json())); assert.equal(ids[0].runId, ids[1].runId);
    const recoveredId = ids[0].runId; assert.notEqual(recoveredId, original.id);
    assert.equal(calls, 1, "recovery saves a queue, not a provider call");
    assert.deepEqual(await knowledgeRun(original.id), failedOriginal); assert.deepEqual(await knowledgeQuery("SELECT * FROM study_usage WHERE user_id='recovery-owner'"), retainedUsage);
    assert.equal((await queueKnowledgeRun(source, "openai", "recovery-fixture")).id, recoveredId);
    assert.equal((await (await statuses.GET(request("status?courseId=recovery-course&documentId=recovery-doc"))).json()).documents[0].runId, recoveredId);
    mode = "offline";
    for (let attempt = 0; attempt < 3; attempt++) await assert.rejects(processKnowledgeExtraction(recoveredId));
    const spent = calls; await processKnowledgeExtraction(recoveredId); assert.equal(calls, spent);
    assert.equal((await recover(recoveredId)).status, 409, "recovery cannot create another recovery");
    const replay = await (await recover(original.id)).json(); assert.equal(replay.runId, recoveredId); assert.equal(replay.attempts, 3); assert.equal(replay.status, "failed");
    assert.deepEqual(await knowledgeRun(original.id), failedOriginal);
    assert.equal((await knowledgeQuery("SELECT id FROM study_usage WHERE user_id='recovery-owner'")).length, 4);
    // Existing generic exhausted runs remain recoverable once, without resetting them.
    const legacySource = (await knowledgeSource("recovery-owner", "recovery-legacy"))!;
    const legacy = await queueKnowledgeRun(legacySource, "openai", "recovery-fixture");
    await knowledgeWrite("UPDATE knowledge_extraction_runs SET status='failed',attempts=3,error_code='extraction_failed' WHERE id=?", [legacy.id]);
    await resetRequestFixture();
    const legacyRecovery = await (await recover(legacy.id)).json(); assert.ok(legacyRecovery.runId);
    mode = "valid"; assert.equal((await processKnowledgeExtraction(legacyRecovery.runId)).status, "succeeded");
    assert.equal((await queueKnowledgeRun(legacySource, "openai", "recovery-fixture")).status, "succeeded");
    assert.equal((await knowledgeRun(legacy.id))!.attempts, 3);
    const stale = await queueKnowledgeRun((await knowledgeSource("recovery-owner", "recovery-stale"))!, "openai", "recovery-fixture");
    await knowledgeWrite("UPDATE knowledge_extraction_runs SET status='failed',attempts=3,error_code='extraction_failed' WHERE id=?", [stale.id]);
    await knowledgeWrite("UPDATE documents SET study_available=0 WHERE id='recovery-stale'"); assert.equal((await recover(stale.id)).status, 409);
    // Authentication blocking applies to explicit windows too; they cannot consume retries.
    mode = "auth";
    const plan = await (await coverage.GET(request("coverage?documentId=recovery-window"))).json();
    const body = { documentId: "recovery-window", windowToken: plan.nextWindow.token };
    const window = await (await coverage.POST(request("coverage", body))).json();
    assert.equal((await processKnowledgeExtraction(window.runId)).status, "failed");
    assert.equal((await coverage.POST(request("coverage", body))).status, 409);
    assert.equal((await (await coverage.GET(request("coverage?documentId=recovery-window"))).json()).nextWindow.canRequest, false);
    assert.equal((await knowledgeRun(window.runId))!.attempts, 1);
    process.env.KNOWLEDGE_MIRROR_ENABLED = "false"; assert.equal((await recover(original.id)).status, 404);
  } finally {
    if (mysql) { await prisma.user.deleteMany({ where: { id: { in: ["recovery-owner", "recovery-other"] } } }); await prisma.$disconnect(); } else db!.close();
    await rm(directory, { recursive: true, force: true });
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key]; Object.assign(process.env, previous);
  }
});
