import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { syntheticKnowledgeExtraction, syntheticKnowledgeText } from "../fixtures/knowledge-mirror";

test("student memory inspects canonical evidence and corrects only future private teaching context", { timeout: 60000 }, async t => {
  const previous = { ...process.env }, mysql = process.env.RUN_STUDY_MYSQL_TESTS === "1", directory = await mkdtemp(path.join(tmpdir(), "student-memory-"));
  if (mysql) { const url = new URL(process.env.DATABASE_URL!); assert.equal(url.hostname, "127.0.0.1"); assert.equal(url.pathname, "/study_budget_test"); }
  else Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory, "fixture.sqlite") });
  Object.assign(process.env, { NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", KNOWLEDGE_MIRROR_ENABLED: "true", STUDY_IMPORTS_ENABLED: "false", STUDY_SEMANTIC_ENABLED: "false", STORAGE_PROVIDER: "local", AUTH_DEV_USER_ID: "", AUTH_SESSION_SECRET: "memory-fixture-secret-longer-than-thirty-two-characters", AI_PROVIDER: "openai", OPENAI_API_KEY: "fixture", OPENAI_MODEL: "memory-fixture", STUDY_COST_CONTROLS_ENABLED: "true", STUDY_USER_DAILY_USD: "1", STUDY_SITE_DAILY_USD: "5", STUDY_MODEL_RATES_JSON: JSON.stringify({ "openai:memory-fixture": { input: "1", output: "2" } }) });
  const { getDb, ensureTenantUser } = await import("../../lib/db"), { prisma, ensurePrismaTenantUser } = await import("../../lib/prisma");
  const { knowledgeQuery: query, knowledgeWrite: write, knowledgeSource, queueKnowledgeRun, knowledgeGraph } = await import("../../lib/knowledge-mirror-store");
  const { processKnowledgeExtraction } = await import("../../lib/knowledge-mirror"), { submitKnowledgePractice } = await import("../../lib/knowledge-mirror-practice");
  const { mutatePracticeWork } = await import("../../lib/knowledge-practice-work");
  const { appendKnowledgeSignal } = await import("../../lib/knowledge-mirror-signals"), { createSessionToken } = await import("../../lib/auth");
  const { readStudyMemoryControls: read, changeStudyMemory: change } = await import("../../lib/study-memory");
  const { prepareStudentLearningPrompt: prepare, revalidateStudentLearningPrompt: revalidate } = await import("../../lib/student-learning-prompt");
  const route = await import("../../app/api/study/memory/route"), account = await import("../../app/api/account/data/route"), exporting = await import("../../app/api/account/export/route");
  const coursesRoute = await import("../../app/api/courses/route");
  const owner = "memory-owner", foreign = "memory-foreign", course = "memory-course", second = "memory-second", other = "memory-foreign-course", assignment = "memory-assignment", document = "memory-doc", hash = "memory-hash-v1", key = "PRIVATE_MEMORY_SCORING_KEY";
  const db = mysql ? null : getDb(); let providerCalls = 0;
  t.mock.method(globalThis, "fetch", async (url: unknown) => { assert.equal(String(url), "https://api.openai.com/v1/responses"); providerCalls++; return Response.json({ status: "completed", usage: { input_tokens: 80, output_tokens: 40 }, output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(syntheticKnowledgeExtraction) }] }] }); });
  const headers = (user = owner) => ({ authorization: `Bearer ${createSessionToken({ userId: user })}`, "Content-Type": "application/json" });
  const post = (body: unknown, user = owner, origin = "http://localhost") => route.POST(new Request("http://localhost/api/study/memory", { method: "POST", headers: { ...headers(user), Origin: origin }, body: JSON.stringify(body) }));
  const scope = { courseId: course, assignmentId: assignment, selectedSources: [{ id: document, hash }], query: "Explain the Chain rule" };
  const inspect = (changes = {}, user = owner) => post({ action: "inspect", ...scope, ...changes }, user);
  const input = { ...scope, userId: owner };
  const reset = async () => { const current = (await read(owner, course))!; assert.equal((await change(owner, course, current.revision, { action: "reset" })).status, "saved"); };
  try {
    for (const user of [owner, foreign]) if (mysql) await ensurePrismaTenantUser(user); else ensureTenantUser(user);
    for (const [id, user] of [[course, owner], [second, owner], [other, foreign]]) await write("INSERT INTO courses(id,user_id,code,name,current_grade) VALUES (?,?,'QA','Fictional memory course',88)", [id, user]);
    await write("INSERT INTO assignments(id,user_id,course_id,name,description) VALUES (?,?,?,'Fictional assignment','Explain the chain rule.')", [assignment, owner, course]);
    await write("INSERT INTO assignments(id,user_id,course_id,name) VALUES (?,?,?,'Other course assignment')", ["memory-other-assignment", owner, second]);
    const storageKey = `local:documents/${createHash("sha256").update(owner).digest("hex")}/${createHash("sha256").update(document).digest("hex")}`;
    await write("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path) VALUES (?,?,?,'Fictional.pdf',?,?)", [document, owner, course, hash, storageKey]);
    await write("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES (?,?,?,?,0,2,?)", ["memory-chunk", owner, course, document, syntheticKnowledgeText]);
    const source = (await knowledgeSource(owner, document))!, run = await queueKnowledgeRun(source, "openai", "memory-fixture");
    assert.equal((await processKnowledgeExtraction(run.id)).status, "succeeded");
    const graph = await knowledgeGraph(owner, course), concept = graph.nodes.find(row => row.name === "Chain rule")!.id, evidence = graph.evidence.find(row => row.conceptId === concept)!;
    const rubricId = createHash("sha256").update("memory-rubric").digest("hex"), rubric = { id: rubricId, version: "v1", itemId: "memory-item", itemVersion: "v1", userId: owner, courseId: course, assignmentId: assignment, reviewStatus: "reviewed", criteria: [{ id: "method", outcomeId: "application", conceptId: concept, evidenceId: evidence.id, points: 2, rule: { kind: "choice", options: ["a", key], correct: key } }] };
    await write("INSERT INTO knowledge_practice_rubrics(id,user_id,course_id,assignment_id,evidence_id,item_id,item_version,rubric_version,review_state,definition) VALUES (?,?,?,?,?,?,'v1','v1','reviewed',?)", [rubricId, owner, course, assignment, evidence.id, rubric.itemId, JSON.stringify(rubric)]);
    assert.equal((await submitKnowledgePractice(owner, rubricId, { requestId: randomUUID(), rubricVersion: "v1", itemVersion: "v1", answers: [{ criterionId: "method", value: "a" }] })).status, "recorded");
    assert.equal(await appendKnowledgeSignal({ userId: owner, courseId: course, conceptId: concept, evidenceId: evidence.id, hash, requestId: randomUUID(), action: "struggling" }), "recorded");
    t.beforeEach(async () => { await write("DELETE FROM request_budgets WHERE user_id IN (?,?)", [owner, foreign]); });

    await t.test("preview is read-only, bounded, sourced and contains no keys/raw responses or foreign records", async () => {
      const tables = ["courses", "knowledge_practice_attempts", "knowledge_learning_events", "study_usage", "study_conversations"], snapshot = () => Promise.all(tables.map(table => query(`SELECT * FROM ${table} ORDER BY id`)));
      const before = await snapshot(), calls = providerCalls, response = await inspect(); assert.equal(response.status, 200); assert.match(response.headers.get("cache-control")!, /no-store/);
      const view = await response.json(), signal = view.concepts.find((row: { id: string }) => row.id === concept);
      assert.equal(signal.usedForTeaching, true); assert.equal(signal.basis, "self_report"); assert.equal(signal.difficulty.active, true);
      assert.equal(signal.practice[0].earnedPoints, 0); assert.equal(signal.practice[0].possiblePoints, 2); assert.equal(signal.sources[0].page, 2);
      assert.ok(JSON.stringify(view).length < 24000); assert.doesNotMatch(JSON.stringify(view), /PRIVATE_MEMORY|"response"|"quote"|"correct"|"rubric"|"expected"|memory-foreign/);
      assert.deepEqual(await snapshot(), before); assert.equal(providerCalls, calls);
    });
    await t.test("preview shows current bounded authored notes/help without leaking scoring keys or record identities", async () => {
      const [attempt] = await query<{ id: string }>("SELECT id FROM knowledge_practice_attempts WHERE user_id=? AND course_id=?", [owner, course]);
      const scored = await query("SELECT * FROM knowledge_practice_attempts"), calls = providerCalls;
      assert.equal((await mutatePracticeWork(owner, { action: "save", attemptId: attempt.id, revision: 0, requestId: randomUUID(),
        work: { steps: [{ criterionId: "method", text: `SAVED_MEMORY_WORK ${"x".repeat(400)}` }], assistance: "independent", helpKinds: [], previousAttemptId: null } })).status, "recorded");
      const response = await inspect(); assert.equal(response.status, 200); const view = await response.json();
      const work = view.concepts.find((row: { id: string }) => row.id === concept).practice[0].work;
      assert.equal(work.revision, 1); assert.equal(work.assistance, "independent"); assert.equal(work.authorship, "student_report_after_submission");
      assert.equal(work.steps[0].text.length, 160); assert.equal(work.steps[0].truncated, true); assert.equal(work.truncated, true);
      assert.match(work.steps[0].text, /SAVED_MEMORY_WORK/); assert.doesNotMatch(JSON.stringify(work), /criterionId|conceptId|evidenceId|PRIVATE_MEMORY/);
      assert.equal(view.controls.usePracticeWork, false); assert.doesNotMatch((await prepare(input)).text, /SAVED_MEMORY_WORK/);
      const enabled = await post({ action: "practice_work", courseId: course, revision: view.controls.revision, enabled: true });
      assert.equal(enabled.status, 200); assert.equal((await enabled.json()).usePracticeWork, true);
      const prepared = await prepare(input); if (prepared.status === "unavailable") throw new Error("Expected the opted-in fixture context");
      assert.match(prepared.text, /SAVED_MEMORY_WORK/);
      const controls = (await read(owner, course))!;
      assert.equal((await post({ action: "practice_work", courseId: course, revision: controls.revision, enabled: false })).status, 200);
      assert.equal(await revalidate(prepared.snapshot), false); assert.doesNotMatch((await prepare(input)).text, /SAVED_MEMORY_WORK/);
      assert.equal((await post({ action: "practice_work", courseId: course, revision: controls.revision, enabled: true })).status, 409);
      assert.equal((await mutatePracticeWork(owner, { action: "delete", attemptId: attempt.id, revision: 1, requestId: randomUUID() })).status, "recorded");
      const removed = await (await inspect()).json(); assert.equal(removed.concepts.find((row: { id: string }) => row.id === concept).practice[0].work, null);
      assert.doesNotMatch((await prepare(input)).text, /SAVED_MEMORY_WORK/); assert.deepEqual(await query("SELECT * FROM knowledge_practice_attempts"), scored); assert.equal(providerCalls, calls);
    });

    await t.test("transport and scope reject hostile, foreign, stale, unknown and authority-shaped input", async () => {
      assert.equal((await route.POST(new Request("http://localhost/api/study/memory", { method: "POST", body: "{}" }))).status, 401);
      assert.equal((await post({ action: "inspect", ...scope }, owner, "https://evil.example")).status, 403);
      for (const changes of [{ userId: foreign }, { mastery: true }, { selectedSources: [{ id: document, hash: "stale" }] }, { courseId: other }, { assignmentId: "memory-other-assignment" }]) assert.notEqual((await inspect(changes)).status, 200);
      assert.notEqual((await inspect({}, foreign)).status, 200);
      assert.equal((await post({ action: "goal", courseId: course, revision: 0, goal: "review", userId: foreign })).status, 400);
      assert.equal((await post({ action: "exclude", courseId: second, revision: 0, conceptId: concept })).status, 404);
      const response = await inspect({ selectedSources: [] }); assert.deepEqual((await response.json()).concepts, []);
    });
    await t.test("exclude/restore/reset propagate into private teaching without rewriting evidence or scores", async () => {
      const immutable = await query("SELECT * FROM knowledge_practice_attempts"), profileBefore = (await knowledgeGraph(owner, course)).nodes;
      let prepared = await prepare(input); assert.equal(prepared.status, "ready"); assert.match(prepared.text, /Chain rule/);
      const revision = (await read(owner, course))!.revision;
      assert.equal((await post({ action: "exclude", courseId: course, revision, conceptId: concept })).status, 200);
      assert.equal(await revalidate(prepared.snapshot), false);
      prepared = await prepare(input); assert.equal(prepared.text, "");
      const view = await (await inspect()).json(); assert.equal(view.concepts.find((row: { id: string }) => row.id === concept).usedForTeaching, false);
      assert.equal((await post({ action: "include", courseId: course, revision: revision + 1, conceptId: concept })).status, 200);
      assert.match((await prepare(input)).text, /Chain rule/);
      await reset(); assert.equal((await post({ action: "exclude", courseId: course, revision, conceptId: concept })).status, 409);
      assert.deepEqual(await query("SELECT * FROM knowledge_practice_attempts"), immutable); assert.deepEqual((await knowledgeGraph(owner, course)).nodes, profileBefore);
    });
    await t.test("course goals serialize writers, stay scoped, work with empty/off evidence and fail closed on corruption", async () => {
      const current = (await read(owner, course))!;
      const results = await Promise.all([change(owner, course, current.revision, { action: "goal", goal: "review" }), change(owner, course, current.revision, { action: "goal", goal: "understand_concepts" })]);
      assert.deepEqual(results.map(result => result.status).sort(), ["conflict", "saved"]); assert.equal((await read(owner, second))!.goal, null);
      process.env.KNOWLEDGE_MIRROR_ENABLED = "false";
      const prepared = await prepare({ ...input, selectedSources: [] }); assert.equal(prepared.status, "ready"); assert.match(prepared.text, /"studyGoal"/); assert.doesNotMatch(prepared.text, /memory-course|excludedConceptIds|revision/);
      const off = await (await inspect()).json(); assert.equal(off.learningStatus, "disabled"); assert.deepEqual(off.concepts, []);
      assert.notEqual((await inspect({ selectedSources: [{ id: document, hash: "stale" }] })).status, 200);
      await write("UPDATE courses SET study_memory_json='BROKEN_PRIVATE_MEMORY' WHERE id=?", [course]);
      assert.equal((await prepare(input)).status, "unavailable"); assert.equal((await read(owner, course))!.integrity, "reset_required");
      await reset(); assert.equal((await read(owner, course))!.integrity, "ready"); process.env.KNOWLEDGE_MIRROR_ENABLED = "true";
    });
    await t.test("withdrawal hides supporting content but owner reset remains available after hiding", async () => {
      let current = (await read(owner, course))!; await change(owner, course, current.revision, { action: "exclude", conceptId: concept });
      await write("UPDATE documents SET file_hash='withdrawn' WHERE id=?", [document]);
      assert.notEqual((await inspect()).status, 200); const empty = await (await inspect({ selectedSources: [] })).json(); assert.deepEqual(empty.concepts, []);
      await write("UPDATE courses SET is_hidden=1 WHERE id=?", [course]); assert.equal(await read(owner, course), null); assert.notEqual((await inspect()).status, 200);
      current = { ...current, revision: current.revision + 1 };
      assert.equal((await post({ action: "reset", courseId: course, revision: current.revision })).status, 200);
      await write("UPDATE courses SET is_hidden=0 WHERE id=?", [course]); await write("UPDATE documents SET file_hash=? WHERE id=?", [hash, document]);
    });
    await t.test("export/delete keep choices owned and sanitized without affecting other accounts or resurrecting rows", async () => {
      const current = (await read(owner, course))!; await change(owner, course, current.revision, { action: "goal", goal: "practice_problem_solving" });
      assert.equal((await change(foreign, other, 0, { action: "goal", goal: "review" })).status, "saved");
      const foreignBefore = await query("SELECT * FROM courses WHERE user_id=?", [foreign]);
      await write("UPDATE user_settings SET app_mode='live' WHERE user_id=?", [owner]);
      const dashboard = await coursesRoute.GET(new Request("http://localhost/api/courses", { headers: headers() })); assert.equal(dashboard.status, 200);
      assert.doesNotMatch(JSON.stringify(await dashboard.json()), /study_memory|studyMemory|practice_problem_solving/);
      const exported = await (await exporting.GET(new Request("http://localhost/api/account/export", { headers: headers() }))).json();
      assert.equal(exported.studyMemory.find((row: { courseId: string }) => row.courseId === course).controls.goal, "practice_problem_solving");
      assert.ok(exported.studyMemory.every((row: { courseId: string }) => row.courseId !== other));
      assert.doesNotMatch(JSON.stringify(exported.courses), /studyMemoryJson|study_memory_json/);
      assert.equal(Number((await query<{ current_grade: number }>("SELECT current_grade FROM courses WHERE id=?", [course]))[0].current_grade), 88);
      const deletion = await account.DELETE(new Request("http://localhost/api/account/data", { method: "DELETE", headers: headers(), body: JSON.stringify({ confirm: "DELETE" }) })); assert.equal(deletion.status, 200);
      assert.equal(await read(owner, course), null); assert.equal((await change(owner, course, current.revision + 1, { action: "reset" })).status, "unavailable");
      assert.deepEqual(await query("SELECT * FROM courses WHERE user_id=?", [foreign]), foreignBefore); assert.equal(providerCalls, 1, "only fixture extraction called the controlled provider");
    });
  } finally {
    if (mysql) { await prisma.user.deleteMany({ where: { id: { in: [owner, foreign] } } }); await prisma.$disconnect(); } else db!.close();
    await rm(directory, { recursive: true, force: true }); for (const name of Object.keys(process.env)) if (!(name in previous)) delete process.env[name]; Object.assign(process.env, previous);
  }
});
