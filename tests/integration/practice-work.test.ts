import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { PracticeWorkInput } from "../../lib/knowledge-practice-work-contract";
import { syntheticKnowledgeExtraction, syntheticKnowledgeText } from "../fixtures/knowledge-mirror";

test("worked practice preserves scoring, versioned corrections, isolation and removal across adapters", { timeout: 60000 }, async t => {
  const previous = { ...process.env }, mysql = process.env.RUN_STUDY_MYSQL_TESTS === "1", directory = await mkdtemp(path.join(tmpdir(), "practice-work-"));
  if (mysql) { const url = new URL(process.env.DATABASE_URL!); assert.equal(url.hostname, "127.0.0.1"); assert.equal(url.pathname, "/study_budget_test"); }
  else Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory, "work.sqlite") });
  Object.assign(process.env, { KNOWLEDGE_MIRROR_ENABLED: "true", NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", STUDY_IMPORTS_ENABLED: "false", STUDY_SEMANTIC_ENABLED: "false", AI_PROVIDER: "openai", OPENAI_API_KEY: "fixture", OPENAI_MODEL: "work-fixture", AUTH_DEV_USER_ID: "", AUTH_SESSION_SECRET: "practice-work-fixture-secret-longer-than-thirty-two-characters", STORAGE_PROVIDER: "local", STUDY_COST_CONTROLS_ENABLED: "true", STUDY_USER_DAILY_USD: "1", STUDY_SITE_DAILY_USD: "5", STUDY_MODEL_RATES_JSON: JSON.stringify({ "openai:work-fixture": { input: "1", output: "2" } }) });
  const { getDb, ensureTenantUser } = await import("../../lib/db"), { prisma, ensurePrismaTenantUser } = await import("../../lib/prisma");
  const { createSessionToken } = await import("../../lib/auth");
  const { knowledgeWrite: write, knowledgeQuery: query, knowledgeSource, queueKnowledgeRun, knowledgeGraph } = await import("../../lib/knowledge-mirror-store");
  const { processKnowledgeExtraction } = await import("../../lib/knowledge-mirror");
  const { submitKnowledgePractice, knowledgePracticeHistory } = await import("../../lib/knowledge-mirror-practice");
  const { readPracticeWork, mutatePracticeWork } = await import("../../lib/knowledge-practice-work");
  const { deriveKnowledgeProfile } = await import("../../lib/knowledge-mirror-profile");
  const { buildStudentLearningContext } = await import("../../lib/student-learning-context");
  const deleteRoute = await import("../../app/api/account/data/route");
  const route = await import("../../app/api/knowledge-mirror/practice/work/route"), historyRoute = await import("../../app/api/knowledge-mirror/practice/route"), exportRoute = await import("../../app/api/account/export/route");
  const db = mysql ? null : getDb(), owner = "work-owner", foreign = "work-foreign", course = "work-course";
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => { calls++; return Response.json({ status: "completed", usage: { input_tokens: 80, output_tokens: 40 }, output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(syntheticKnowledgeExtraction) }] }] }); });
  const hash = (label: string) => createHash("sha256").update(label).digest("hex");
  const auth = (user = owner) => ({ authorization: `Bearer ${createSessionToken({ userId: user })}` });
  const get = (attemptId: string, user = owner) => route.GET(new Request(`http://localhost/api/knowledge-mirror/practice/work?attemptId=${attemptId}`, { headers: auth(user) }));
  const post = (body: unknown, user = owner, origin = "http://localhost") => route.POST(new Request("http://localhost/api/knowledge-mirror/practice/work", { method: "POST", headers: { ...auth(user), Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body) }));
  const baseWork: PracticeWorkInput = { steps: [{ criterionId: "method", text: "FIRST_WORK_SENTINEL: I used the chain rule on the outer function." }], assistance: "unknown", helpKinds: [], previousAttemptId: null };
  const saveInput = (attemptId: string, revision = 0, work = baseWork) => ({ attemptId, revision, action: "save", requestId: randomUUID(), work });
  try {
    for (const user of [owner, foreign]) if (mysql) await ensurePrismaTenantUser(user); else ensureTenantUser(user);
    const rubricByCourse = new Map<string, string>();
    for (const [courseId, user] of [[course, owner], ["work-second", owner], ["work-private", foreign]]) {
      await write("INSERT INTO courses(id,user_id,code,name) VALUES (?,?,'FIXTURE','Fictional worked practice')", [courseId, user]);
      await write("INSERT INTO assignments(id,user_id,course_id,name) VALUES (?,?,?,'Fictional practice')", [`${courseId}-assignment`, user, courseId]);
      await write("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path) VALUES (?,?,?,'Fictional.pdf','work-source-v1','fixture')", [`${courseId}-doc`, user, courseId]);
      await write("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES (?,?,?,?,0,2,?)", [`${courseId}-chunk`, user, courseId, `${courseId}-doc`, syntheticKnowledgeText]);
      const source = (await knowledgeSource(user, `${courseId}-doc`))!, run = await queueKnowledgeRun(source, "openai", "work-fixture");
      assert.equal((await processKnowledgeExtraction(run.id)).status, "succeeded");
      const graph = await knowledgeGraph(user, courseId), evidence = graph.evidence.find(e => e.conceptId === graph.nodes[0].id)!;
      const rubricId = hash(courseId), definition = { id: rubricId, version: "v1", itemId: `${courseId}-item`, itemVersion: "v1", userId: user, courseId, assignmentId: `${courseId}-assignment`, reviewStatus: "reviewed", criteria: [{ id: "method", outcomeId: "application", conceptId: graph.nodes[0].id, evidenceId: evidence.id, points: 1, rule: { kind: "choice", options: ["a", "b"], correct: "b" } }] };
      await write("INSERT INTO knowledge_practice_rubrics(id,user_id,course_id,assignment_id,evidence_id,item_id,item_version,rubric_version,review_state,definition) VALUES (?,?,?,?,?,?,'v1','v1','reviewed',?)", [rubricId, user, courseId, `${courseId}-assignment`, evidence.id, definition.itemId, JSON.stringify(definition)]);
      rubricByCourse.set(courseId, rubricId);
    }
    const attempt = async (courseId: string, user = owner, minute = 0) => {
      const result = await submitKnowledgePractice(user, rubricByCourse.get(courseId)!, { requestId: randomUUID(), rubricVersion: "v1", itemVersion: "v1", answers: [{ criterionId: "method", value: "b" }] });
      assert.equal(result.status, "recorded"); if (result.status !== "recorded" || result.result.status !== "scored") throw Error("Fixture attempt failed");
      await write("UPDATE knowledge_practice_attempts SET created_at=? WHERE id=?", [new Date(Date.UTC(2026, 10, 27, 12, minute)), result.result.attemptId]);
      return result.result.attemptId;
    };
    const prior = await attempt(course, owner, 0), target = await attempt(course, owner, 1), future = await attempt(course, owner, 2), other = await attempt("work-second"), privateId = await attempt("work-private", foreign);
    const baseline = await knowledgePracticeHistory(owner, `${course}-assignment`), graph = await knowledgeGraph(owner, course), profile = deriveKnowledgeProfile(graph, baseline);
    const learningInput = { userId: owner, courseId: course, assignmentId: `${course}-assignment`, selectedSources: [{ id: `${course}-doc`, hash: "work-source-v1" }], query: graph.nodes[0].name };
    const learningBefore = await buildStudentLearningContext(learningInput); assert.equal(learningBefore.status, "ready");
    const snapshotScores = await query("SELECT * FROM knowledge_practice_attempts WHERE user_id=? ORDER BY id", [owner]);
    const usage = await query("SELECT * FROM study_usage ORDER BY id");
    const initial = saveInput(target);
    await t.test("authenticated read is empty/unknown, native API saves and retries once", async () => {
      assert.equal((await route.GET(new Request(`http://localhost/api/knowledge-mirror/practice/work?attemptId=${target}`))).status, 401);
      assert.equal((await post(initial, owner, "https://untrusted.example")).status, 403);
      assert.equal((await get(target, foreign)).status, 404); assert.equal((await post(initial, foreign)).status, 404);
      assert.equal((await post({ ...initial, work: { ...baseWork, verified: true } })).status, 400);
      const first = await get(target); assert.equal(first.status, 200); assert.match(first.headers.get("cache-control")!, /no-store/);
      assert.deepEqual((await first.json()).work, { revision: 0, current: null, revisions: [] });
      assert.equal((await post(initial)).status, 201); assert.equal((await post(initial)).status, 200);
      assert.equal((await post({ ...initial, work: { ...baseWork, assistance: "independent" } })).status, 409);
      const current = (await (await get(target)).json()).work;
      assert.equal(current.revision, 1); assert.equal(current.current.authorship, "student_report_after_submission"); assert.equal(current.current.assistance, "unknown");
      const history = await historyRoute.GET(new Request(`http://localhost/api/knowledge-mirror/practice?assignmentId=${course}-assignment`, { headers: auth() }));
      assert.equal((await history.json()).attempts.find((a: { id: string }) => a.id === target).work.revision, 1);
    });
    await t.test("correction supersedes without overwriting and stale concurrent writers conflict", async () => {
      const correction = saveInput(target, 1, { steps: [{ criterionId: "method", text: "CORRECTED_WORK_SENTINEL: I checked the inner derivative." }], assistance: "assisted", helpKinds: ["ai"], previousAttemptId: prior });
      const alternate = { ...correction, requestId: randomUUID() };
      const results = await Promise.all([mutatePracticeWork(owner, correction), mutatePracticeWork(owner, alternate)]);
      assert.deepEqual(results.map(r => r.status).sort(), ["conflict", "recorded"]);
      assert.equal((await mutatePracticeWork(owner, results[0].status === "recorded" ? correction : alternate)).status, "replayed");
      assert.equal((await mutatePracticeWork(owner, results[0].status === "conflict" ? correction : alternate)).status, "conflict");
      const current = (await readPracticeWork(owner, target))!; assert.equal(current.revision, 2); assert.equal(current.revisions.length, 2);
      assert.match(current.current!.steps[0].text, /CORRECTED/); assert.equal(current.current!.previousAttemptId, prior);
      const raw = await query<{ payload_json: string }>("SELECT payload_json FROM knowledge_practice_work_revisions WHERE attempt_id=? ORDER BY revision", [target]);
      assert.match(raw[0].payload_json, /FIRST_WORK/); assert.match(raw[1].payload_json, /CORRECTED_WORK/);
      const exported = await (await exportRoute.GET(new Request("http://localhost/api/account/export", { headers: auth() }))).json();
      assert.equal(exported.knowledgeMirror.practiceWork.revisions.filter((r: { attemptId: string }) => r.attemptId === target).length, 2);
      assert.match(JSON.stringify(exported.knowledgeMirror.practiceWork), /FIRST_WORK/);
    });
    await t.test("follow-up references stay in the course, earlier, current and owned", async () => {
      await write("UPDATE knowledge_practice_attempts SET course_id='work-second',assignment_id='work-second-assignment' WHERE id=?", [target]);
      assert.equal(await readPracticeWork(owner, target), null, "direct attempt resolution has the same course/assignment fence as history");
      await write("UPDATE knowledge_practice_attempts SET course_id=?,assignment_id=? WHERE id=?", [course, `${course}-assignment`, target]);
      for (const id of [target, future, other, privateId, hash("missing")]) assert.equal((await mutatePracticeWork(owner, saveInput(target, 2, { ...baseWork, previousAttemptId: id }))).status, "invalid_link");
      assert.equal((await mutatePracticeWork(owner, saveInput(target, 2, { ...baseWork, steps: [{ criterionId: "invented", text: "Some steps" }] }))).status, "invalid");
      await write("UPDATE knowledge_practice_attempts SET result='broken' WHERE id=?", [prior]);
      const projected = (await readPracticeWork(owner, target))!; assert.equal(projected.current!.previousAttemptId, null); assert.equal(projected.current!.previousAttemptUnavailable, true);
      assert.equal((await mutatePracticeWork(owner, saveInput(target, 2, { ...baseWork, previousAttemptId: prior }))).status, "invalid_link");
      await write("UPDATE knowledge_practice_attempts SET result=? WHERE id=?", [JSON.stringify(baseline.attempts.find(a => a.id === prior)!.result), prior]);
    });
    await t.test("removal purges all payloads, retries safely and blocks stale resurrection", async () => {
      const deletion = { attemptId: target, action: "delete", revision: 2, requestId: randomUUID() };
      assert.equal((await post(deletion)).status, 201); assert.equal((await post(deletion)).status, 200);
      assert.equal((await post(initial)).status, 409);
      const removed = (await readPracticeWork(owner, target))!; assert.equal(removed.revision, 3); assert.equal(removed.current, null);
      const rows = await query("SELECT * FROM knowledge_practice_work_revisions WHERE attempt_id=?", [target]);
      assert.equal(rows.length, 1); assert.doesNotMatch(JSON.stringify(rows), /FIRST_WORK|CORRECTED_WORK|inner derivative|previousAttemptId|assisted/);
      assert.equal((await mutatePracticeWork(owner, saveInput(target, 3))).status, "recorded");
      assert.equal((await mutatePracticeWork(owner, deletion)).status, "replayed");
      assert.equal((await readPracticeWork(owner, target))!.revision, 4);
      assert.match((await readPracticeWork(owner, target))!.current!.steps[0].text, /FIRST_WORK/, "replaying an old removal cannot erase a newer deliberate save");
      assert.deepEqual(await knowledgePracticeHistory(owner, `${course}-assignment`), baseline);
      const learningAfter = await buildStudentLearningContext(learningInput); assert.equal(learningAfter.status, "ready");
      if (learningAfter.status === "ready" && learningBefore.status === "ready") {
        assert.notEqual(learningAfter.context.fingerprint, learningBefore.context.fingerprint, "current authored work now participates in private context freshness");
        const currentWork = learningAfter.context.practice.find(attempt => attempt.id === target)!.work!;
        assert.equal(currentWork.revision, 4); assert.match(currentWork.steps[0].text, /FIRST_WORK/);
        assert.doesNotMatch(JSON.stringify(learningAfter.context), /CORRECTED_WORK|inner derivative/);
        assert.equal(learningAfter.context.unknowns.workedSteps, "student_reports_only");
      }
      assert.deepEqual(deriveKnowledgeProfile(await knowledgeGraph(owner, course), await knowledgePracticeHistory(owner, `${course}-assignment`)), profile);
    });
    await t.test("unavailable source/rubric hides work but owner can still remove it", async () => {
      for (const [disable, restore] of [
        ["UPDATE documents SET study_available=0 WHERE id=?", "UPDATE documents SET study_available=1 WHERE id=?"],
        ["UPDATE documents SET file_hash='replaced' WHERE id=?", "UPDATE documents SET file_hash='work-source-v1' WHERE id=?"],
      ]) {
        await write(disable, [`${course}-doc`]); assert.equal(await readPracticeWork(owner, target), null);
        assert.equal((await mutatePracticeWork(owner, saveInput(target, 4))).status, "unavailable");
        const exported = await (await exportRoute.GET(new Request("http://localhost/api/account/export", { headers: auth() }))).json();
        assert.ok(!exported.knowledgeMirror.practiceWork.revisions.some((r: { attemptId: string }) => r.attemptId === target));
        await write(restore, [`${course}-doc`]);
      }
      await write("UPDATE knowledge_practice_rubrics SET review_state='unreviewed' WHERE id=?", [rubricByCourse.get(course)!]);
      assert.equal(await readPracticeWork(owner, target), null); assert.equal((await mutatePracticeWork(owner, saveInput(target, 4))).status, "unavailable");
      await write("UPDATE courses SET is_hidden=1 WHERE id=?", [course]);
      assert.equal((await mutatePracticeWork(owner, { attemptId: target, action: "delete", revision: 4, requestId: randomUUID() })).status, "recorded");
      await write("UPDATE courses SET is_hidden=0 WHERE id=?", [course]); await write("UPDATE knowledge_practice_rubrics SET review_state='reviewed' WHERE id=?", [rubricByCourse.get(course)!]);
      assert.equal((await readPracticeWork(owner, target))!.current, null);
    });
    await t.test("bounded revision history, read-only projection and cascades leave other owners intact", async () => {
      for (let revision = 0; revision < 20; revision++) assert.equal((await mutatePracticeWork(owner, saveInput(future, revision))).status, "recorded");
      assert.equal((await mutatePracticeWork(owner, saveInput(future, 20))).status, "revision_limit");
      assert.equal((await mutatePracticeWork(owner, { attemptId: future, action: "delete", revision: 20, requestId: randomUUID() })).status, "recorded");
      assert.equal((await mutatePracticeWork(foreign, saveInput(privateId))).status, "recorded");
      const beforeRead = await query("SELECT * FROM knowledge_practice_work_revisions ORDER BY id");
      await readPracticeWork(owner, target); await readPracticeWork(owner, future);
      assert.deepEqual(await query("SELECT * FROM knowledge_practice_work_revisions ORDER BY id"), beforeRead);
      assert.deepEqual(await query("SELECT * FROM knowledge_practice_attempts WHERE user_id=? ORDER BY id", [owner]), snapshotScores);
      assert.deepEqual(await query("SELECT * FROM study_usage ORDER BY id"), usage); assert.equal(calls, 3);
      const foreignBefore = await query("SELECT * FROM knowledge_practice_work_revisions WHERE user_id=?", [foreign]);
      // There are no real fixture objects; exercise the actual account endpoint
      // without presenting its synthetic placeholder paths as private files.
      await write("UPDATE documents SET stored_path=NULL WHERE user_id=?", [owner]);
      const deletion = await deleteRoute.DELETE(new Request("http://localhost/api/account/data", { method: "DELETE", headers: { ...auth(), "Content-Type": "application/json" }, body: JSON.stringify({ confirm: "DELETE" }) }));
      assert.equal(deletion.status, 200);
      assert.equal((await mutatePracticeWork(owner, initial)).status, "unavailable");
      assert.deepEqual(await query("SELECT * FROM knowledge_practice_work_revisions WHERE user_id=?", [owner]), []);
      assert.deepEqual(await query("SELECT * FROM knowledge_practice_work_revisions WHERE user_id=?", [foreign]), foreignBefore);
      process.env.KNOWLEDGE_MIRROR_ENABLED = "false"; assert.equal((await get(privateId, foreign)).status, 404);
    });
  } finally {
    if (mysql) { await prisma.user.deleteMany({ where: { id: { in: [owner, foreign] } } }); await prisma.$disconnect(); } else db!.close();
    await rm(directory, { recursive: true, force: true });
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key]; Object.assign(process.env, previous);
  }
});
