import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { syntheticKnowledgeExtraction, syntheticKnowledgeText } from "../fixtures/knowledge-mirror";
import type { StudentLearningContext, StudentLearningContextInput } from "../../lib/student-learning-context";

/** Synthetic current-source fixtures exercise the existing authenticated owner,
 * extraction, rubric scorer and profile policies. They are not human approval,
 * hosted evidence or a live-model/learning-quality evaluation. */
test("bounded learning context keeps selected-source evidence private, current and read only", { timeout: 60000 }, async t => {
  const previous = { ...process.env }, mysql = process.env.RUN_STUDY_MYSQL_TESTS === "1";
  const directory = await mkdtemp(path.join(tmpdir(), "student-learning-context-"));
  if (mysql) { const url = new URL(process.env.DATABASE_URL!); assert.equal(url.hostname, "127.0.0.1"); assert.equal(url.pathname, "/study_budget_test"); }
  else Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory, "context.sqlite") });
  Object.assign(process.env, {
    KNOWLEDGE_MIRROR_ENABLED: "true", NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", STUDY_IMPORTS_ENABLED: "false", STUDY_SEMANTIC_ENABLED: "false",
    AI_PROVIDER: "openai", OPENAI_API_KEY: "fixture", OPENAI_MODEL: "learning-context-fixture", AUTH_DEV_USER_ID: "",
    AUTH_SESSION_SECRET: "learning-context-fixture-secret-longer-than-thirty-two-characters", STORAGE_PROVIDER: "local",
    STUDY_COST_CONTROLS_ENABLED: "true", STUDY_USER_DAILY_USD: "1", STUDY_SITE_DAILY_USD: "5",
    STUDY_MODEL_RATES_JSON: JSON.stringify({ "openai:learning-context-fixture": { input: "1", output: "2" } }),
  });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { prisma, ensurePrismaTenantUser } = await import("../../lib/prisma");
  const { createSessionToken, requireTenantUserId } = await import("../../lib/auth");
  const { knowledgeWrite, knowledgeQuery, knowledgeSource, queueKnowledgeRun, knowledgeGraph } = await import("../../lib/knowledge-mirror-store");
  const { processKnowledgeExtraction } = await import("../../lib/knowledge-mirror");
  const { submitKnowledgePractice } = await import("../../lib/knowledge-mirror-practice");
  const { mutatePracticeWork, readPracticeWork } = await import("../../lib/knowledge-practice-work");
  const { appendKnowledgeSignal } = await import("../../lib/knowledge-mirror-signals");
  const { buildStudentLearningContext, STUDENT_CONTEXT_LIMITS } = await import("../../lib/student-learning-context");
  const db = mysql ? null : getDb(), owner = "learning-context-owner", foreign = "learning-context-foreign";
  const course = "learning-context-course", second = "learning-context-second", privateCourse = "learning-context-private";
  const assignment = `${course}-assignment`, otherAssignment = `${course}-other-assignment`;
  const selectedDoc = `${course}-selected`, excludedDoc = `${course}-excluded`, sourceHash = "learning-context-source-v1";
  const sourceSelection = [{ id: selectedDoc, hash: sourceHash }];
  let providerCalls = 0, clock = 0, extraction = syntheticKnowledgeExtraction;
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    assert.equal(String(input), "https://api.openai.com/v1/responses", "fixture rejects any unexpected network destination"); providerCalls++;
    return Response.json({ status: "completed", usage: { input_tokens: 80, output_tokens: 40 }, output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(extraction) }] }] });
  });
  const authenticated = (id: string) => requireTenantUserId(new Request("http://localhost/fixture", { headers: { authorization: `Bearer ${createSessionToken({ userId: id })}` } }));
  const input = (changes: Partial<StudentLearningContextInput> = {}): StudentLearningContextInput => ({ userId: authenticated(owner), courseId: course, assignmentId: assignment, selectedSources: sourceSelection, query: "Chain rule", ...changes });
  const read = async (changes: Partial<StudentLearningContextInput> = {}): Promise<StudentLearningContext> => {
    const result = await buildStudentLearningContext(input(changes)); assert.equal(result.status, "ready");
    if (result.status !== "ready") throw new Error(`Expected ready fixture context: ${JSON.stringify(result)}`);
    assert.ok(JSON.stringify(result.context).length <= STUDENT_CONTEXT_LIMITS.serializedCharacters);
    return result.context;
  };
  const unavailable = { status: "unavailable", reason: "scope_unavailable" };
  const hashId = (label: string) => createHash("sha256").update(label).digest("hex");
  try {
    for (const user of [owner, foreign]) if (mysql) await ensurePrismaTenantUser(user); else ensureTenantUser(user);
    for (const [id, user] of [[course, owner], [second, owner], [privateCourse, foreign]]) {
      await knowledgeWrite("INSERT INTO courses(id,user_id,code,name) VALUES (?,?,'FIXTURE','Fictional learning context course')", [id, user]);
      await knowledgeWrite("INSERT INTO assignments(id,user_id,course_id,name,description) VALUES (?,?,?,'Fictional assignment','<p>Explain the chain rule.</p>')", [`${id}-assignment`, user, id]);
    }
    await knowledgeWrite("INSERT INTO assignments(id,user_id,course_id,name) VALUES (?,?,?,'Other fictional assignment')", [otherAssignment, owner, course]);
    const excludedText = `EXCLUDED_SOURCE_SENTINEL. ${syntheticKnowledgeText}`;
    for (const [id, user, courseId, text] of [[selectedDoc, owner, course, syntheticKnowledgeText], [excludedDoc, owner, course, excludedText], [`${second}-doc`, owner, second, syntheticKnowledgeText], [`${privateCourse}-doc`, foreign, privateCourse, syntheticKnowledgeText]]) {
      await knowledgeWrite("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path) VALUES (?,?,?,'Fictional learning material.pdf',?,'fixture')", [id, user, courseId, sourceHash]);
      await knowledgeWrite("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES (?,?,?,?,0,2,?)", [`${id}-chunk`, user, courseId, id, text]);
    }
    for (const id of [selectedDoc, excludedDoc]) {
      extraction = id === selectedDoc ? syntheticKnowledgeExtraction : { ...syntheticKnowledgeExtraction,
        concepts: syntheticKnowledgeExtraction.concepts.map(row => row.name === "Chain rule" ? { ...row, quote: `EXCLUDED_SOURCE_SENTINEL. ${row.quote}` } : row) };
      const source = (await knowledgeSource(owner, id))!;
      const run = await queueKnowledgeRun(source, "openai", "learning-context-fixture");
      assert.equal((await processKnowledgeExtraction(run.id)).status, "succeeded");
    }
    const graph = await knowledgeGraph(owner, course), chain = graph.nodes.find(row => row.name === "Chain rule")!.id;
    const backprop = graph.nodes.find(row => row.name === "Backpropagation")!.id;
    const evidence = graph.evidence.find(row => row.documentId === selectedDoc && row.conceptId === chain)!;
    const excludedEvidence = graph.evidence.find(row => row.documentId === excludedDoc && row.conceptId === chain)!;
    assert.notEqual(evidence.id, excludedEvidence.id);
    const privateAnswer = "PRIVATE_ANSWER_KEY_SENTINEL";
    const addRubric = async (label: string, evidenceId = evidence.id, assignmentId = assignment, wide = false) => {
      const id = hashId(label), itemId = `fictional-item-${label}`;
      const criteria = wide ? Array.from({ length: 20 }, (_, index) => ({ id: `part-${index}-${"x".repeat(145)}`, outcomeId: `outcome-${index}`, conceptId: chain, evidenceId, points: 1, rule: { kind: "choice", options: ["a", privateAnswer], correct: privateAnswer } })) : [
        { id: "method", outcomeId: "application", conceptId: chain, evidenceId, points: 1, rule: { kind: "choice", options: ["a", privateAnswer], correct: privateAnswer } },
        { id: "value", outcomeId: "calculation", conceptId: chain, evidenceId, points: 3, rule: { kind: "numeric", expected: 8, absoluteTolerance: 0, unit: "N" } },
      ];
      const definition = { id, version: "v1", itemId, itemVersion: "v1", userId: owner, courseId: course, assignmentId, reviewStatus: "reviewed", criteria };
      await knowledgeWrite("INSERT INTO knowledge_practice_rubrics(id,user_id,course_id,assignment_id,evidence_id,item_id,item_version,rubric_version,review_state,definition) VALUES (?,?,?,?,?,?,'v1','v1','reviewed',?)", [id, owner, course, assignmentId, evidenceId, itemId, JSON.stringify(definition)]);
      return { id, criteria };
    };
    const submit = async (rubric: Awaited<ReturnType<typeof addRubric>>, numericValue = 8, incomplete = false) => {
      const response = { requestId: randomUUID(), rubricVersion: "v1", itemVersion: "v1", answers: rubric.criteria.filter(row => !incomplete || row.id !== "value").map(row => row.rule.kind === "choice" ? { criterionId: row.id, value: privateAnswer } : { criterionId: row.id, value: numericValue, unit: "N" }) };
      const saved = await submitKnowledgePractice(authenticated(owner), rubric.id, response);
      assert.equal(saved.status, "recorded");
      if (saved.status !== "recorded" || saved.result.status !== "scored") throw new Error("Synthetic scored fixture failed");
      await knowledgeWrite("UPDATE knowledge_practice_attempts SET created_at=? WHERE id=?", [new Date(Date.UTC(2026, 10, 1, 12, 0, clock++)), saved.result.attemptId]);
      return saved.result;
    };
    const signal = async (action: "struggling" | "clear", selected = true) => assert.equal(await appendKnowledgeSignal({ userId: authenticated(owner), courseId: course, conceptId: chain, evidenceId: selected ? evidence.id : excludedEvidence.id, hash: sourceHash, requestId: randomUUID(), action }), "recorded");
    const baselineRubrics: Awaited<ReturnType<typeof addRubric>>[] = [];
    for (let index = 0; index < 3; index++) { const rubric = await addRubric(`correct-${index}`, evidence.id, index === 2 ? otherAssignment : assignment); baselineRubrics.push(rubric); await submit(rubric); }
    const excludedRubric = await addRubric("excluded-partial", excludedEvidence.id);
    const excludedAttempt = await submit(excludedRubric, 4);
    assert.equal(excludedAttempt.earnedPoints, 1); assert.equal(excludedAttempt.possiblePoints, 4);
    await signal("struggling", false);

    await t.test("selected evidence fences same-concept partial credit and difficulty before profile derivation", async () => {
      const context = await read();
      assert.equal(context.concepts.length, 2);
      const concept = context.concepts.find(row => row.id === chain)!;
      assert.equal(concept.provisionalCategory, "practice_strength"); assert.equal(concept.categoryBasis, "practice");
      assert.equal(concept.distinctItems, 3); assert.equal(concept.fullyAnsweredItems, 3); assert.equal(concept.recentCorrectItems, 3);
      assert.equal(context.practice.length, 3); assert.equal(context.difficulty.length, 0);
      assert.ok(context.practice.every(row => row.earnedPoints === 4 && row.verified === false));
      assert.equal(context.practice.filter(row => row.assignmentRelation === "other_assignment_same_course").length, 1);
      assert.equal(context.practice.find(row => row.assignmentRelation === "other_assignment_same_course")!.assignmentId, otherAssignment);
      assert.equal(context.assignment!.id, assignment); assert.equal(context.assignment!.instructionsExcerpt, "Explain the chain rule.");
      assert.deepEqual(context.sources.map(row => row.id), [selectedDoc]);
      assert.ok(context.evidence.every(row => row.documentId === selectedDoc && row.hash === sourceHash));
      assert.ok(context.practice.every(row => row.criteria.every(criterion => criterion.evidenceId === evidence.id && criterion.conceptId === chain)));
      const json = JSON.stringify(context);
      for (const forbidden of [privateAnswer, "EXCLUDED_SOURCE_SENTINEL", excludedEvidence.id, excludedAttempt.attemptId, excludedRubric.id]) assert.ok(!json.includes(forbidden), `${forbidden} must remain outside selected output`);
      assert.doesNotMatch(json, /"response"|"answers"|"correct"|"expected"|absoluteTolerance|"definition"|"rule"|"confidence"|"verified":true/);
      assert.deepEqual(context.unknowns, { officialGrades: "not_included", instructorFeedback: "not_ingested", workedSteps: "not_reported", assistance: "unknown", preferences: "not_composed", hypotheses: "not_inferred", mastery: "not_established" });
      assert.equal(context.provisional, true); assert.equal(context.readSemantics, "current_projection_rebuild_before_use");
      assert.equal((await read()).fingerprint, context.fingerprint, "observation time does not change a stable projection fingerprint");
      const courseOnly = await read({ assignmentId: undefined });
      assert.equal(courseOnly.assignment, null); assert.ok(courseOnly.practice.every(row => row.assignmentRelation === "course_context"));
    });

    await t.test("empty choices and missing relevance never expand into whole-course learning context", async () => {
      for (const changes of [{ selectedSources: [], conceptIds: [chain] }, { query: undefined }, { query: "quasarzz unrelatedzz" }]) {
        const context = await read(changes);
        assert.deepEqual(context.concepts, []); assert.deepEqual(context.evidence, []); assert.deepEqual(context.practice, []); assert.deepEqual(context.difficulty, []);
        assert.equal(context.truncated, false);
      }
      assert.deepEqual((await read({ selectedSources: [] })).sources, []);
      assert.ok((await read({ query: undefined })).omissions.includes("learning_evidence_not_requested"));
      assert.ok((await read({ query: "quasarzz unrelatedzz" })).omissions.includes("no_relevant_concepts"));
      const narrowed = await read({ conceptIds: [chain] });
      assert.deepEqual(narrowed.concepts.map(row => row.id), [chain]); assert.ok(narrowed.evidence.every(row => row.conceptId === chain));
      assert.deepEqual(await buildStudentLearningContext(input({ conceptIds: [hashId("unknown-concept")] })), unavailable);
      assert.deepEqual((await read({ query: undefined, conceptIds: [backprop] })).concepts.map(row => row.id), [backprop]);
    });

    await t.test("server-owned authenticated scope rejects foreign, hidden, stale and ambiguous selections", async () => {
      assert.throws(() => requireTenantUserId(new Request("http://localhost/fixture")));
      for (const changes of [{ userId: authenticated(foreign) }, { courseId: privateCourse, assignmentId: `${privateCourse}-assignment` }, { assignmentId: otherAssignment, selectedSources: [{ id: `${second}-doc`, hash: sourceHash }] }, { assignmentId: `${second}-assignment` }, { selectedSources: [{ id: `${privateCourse}-doc`, hash: sourceHash }] }, { selectedSources: [{ id: selectedDoc, hash: "old-version" }] }]) assert.deepEqual(await buildStudentLearningContext(input(changes)), unavailable);
      for (const changes of [
        { selectedSources: [sourceSelection[0], sourceSelection[0]] }, { selectedSources: [sourceSelection[0], { id: selectedDoc, hash: "other-version" }] },
        { query: "q".repeat(2001) }, { conceptIds: Array.from({ length: 9 }, (_, index) => hashId(String(index))) }, { conceptIds: [chain, chain] },
      ]) assert.deepEqual(await buildStudentLearningContext(input(changes)), { status: "invalid", reason: "invalid_input" });
      assert.deepEqual(await buildStudentLearningContext({ ...input(), selectedSources: undefined } as unknown as StudentLearningContextInput), { status: "invalid", reason: "invalid_input" });
      assert.deepEqual(await buildStudentLearningContext({ ...input(), privateKey: privateAnswer } as unknown as StudentLearningContextInput), { status: "invalid", reason: "invalid_input" });
      await knowledgeWrite("UPDATE courses SET is_hidden=1 WHERE id=?", [course]);
      assert.deepEqual(await buildStudentLearningContext(input()), unavailable);
      await knowledgeWrite("UPDATE courses SET is_hidden=0 WHERE id=?", [course]);
      for (const flag of ["KNOWLEDGE_MIRROR_ENABLED", "NEXT_PUBLIC_STUDY_BUDDY_ENABLED"]) {
        process.env[flag] = "false";
        assert.deepEqual(await buildStudentLearningContext(input()), { status: "unavailable", reason: "disabled" });
        process.env[flag] = "true";
      }
    });

    await t.test("current rubric, corrected difficulty, source and assignment revisions change the projection", async () => {
      const initial = await read();
      await signal("struggling"); const reported = await read();
      assert.equal(reported.concepts.find(row => row.id === chain)!.provisionalCategory, "review");
      assert.equal(reported.concepts.find(row => row.id === chain)!.categoryBasis, "self_report");
      assert.equal(reported.difficulty[0].active, true); assert.notEqual(reported.fingerprint, initial.fingerprint);
      await signal("clear"); const resolved = await read();
      assert.equal(resolved.difficulty[0].active, false); assert.equal(resolved.difficulty[0].provenance, "student_self_report");
      assert.equal(resolved.concepts.find(row => row.id === chain)!.provisionalCategory, "practice_strength");
      assert.notEqual(resolved.fingerprint, reported.fingerprint);
      await knowledgeWrite("UPDATE knowledge_practice_rubrics SET review_state='unreviewed' WHERE id=?", [baselineRubrics[2].id]);
      const withdrawn = await read(); assert.equal(withdrawn.practice.length, 2);
      assert.equal(withdrawn.concepts.find(row => row.id === chain)!.provisionalCategory, "building_evidence");
      assert.notEqual(withdrawn.fingerprint, resolved.fingerprint);
      await knowledgeWrite("UPDATE knowledge_practice_rubrics SET review_state='reviewed' WHERE id=?", [baselineRubrics[2].id]);
      await knowledgeWrite("UPDATE assignments SET description='<p>Revised fictional instructions.</p>' WHERE id=?", [assignment]);
      const revised = await read(); assert.notEqual(revised.assignment!.revision, initial.assignment!.revision); assert.notEqual(revised.fingerprint, resolved.fingerprint);
      for (const [change, restore, values] of [
        ["study_available=0", "study_available=1", []], ["file_hash='new-version'", "file_hash=?", [sourceHash]],
      ] as [string, string, string[]][]) {
        await knowledgeWrite(`UPDATE documents SET ${change} WHERE id=?`, [selectedDoc]); assert.deepEqual(await buildStudentLearningContext(input()), unavailable);
        await knowledgeWrite(`UPDATE documents SET ${restore} WHERE id=?`, [...values, selectedDoc]);
      }
      await knowledgeWrite("UPDATE document_chunks SET content='Quotation was removed from the fictional source.' WHERE id=?", [`${selectedDoc}-chunk`]);
      const retracted = await read(); assert.deepEqual(retracted.concepts, []); assert.deepEqual(retracted.practice, []); assert.deepEqual(retracted.difficulty, []);
      await knowledgeWrite("UPDATE document_chunks SET content=? WHERE id=?", [syntheticKnowledgeText, `${selectedDoc}-chunk`]);
      const incomplete = await submit(baselineRubrics[2], 8, true); const missing = await read();
      assert.equal(incomplete.criteria.find(row => row.criterionId === "value")!.answered, false);
      assert.equal(missing.concepts.find(row => row.id === chain)!.incompleteItems, 1);
      assert.equal(missing.concepts.find(row => row.id === chain)!.provisionalCategory, "building_evidence");
      assert.notEqual(missing.fingerprint, revised.fingerprint);
    });

    await t.test("only current selected work is composed; corrections/removal change freshness without changing scoring", async () => {
      const initial = await read(), target = initial.practice[0];
      const save = async (attemptId: string, text: string) => {
        const revision = (await readPracticeWork(owner, attemptId))!.revision;
        assert.equal((await mutatePracticeWork(owner, { action: "save", attemptId, revision, requestId: randomUUID(),
          work: { steps: [{ criterionId: "method", text }], assistance: "assisted", helpKinds: ["materials"], previousAttemptId: null } })).status, "recorded");
      };
      await save(target.id, "CURRENT_WORK_SENTINEL: I differentiated the outer function.");
      await save(excludedAttempt.attemptId, "EXCLUDED_WORK_SENTINEL");
      const current = await read(), report = current.practice.find(row => row.id === target.id)!.work!;
      assert.equal(report.revision, 1); assert.equal(report.authorship, "student_report_after_submission"); assert.equal(report.assistance, "assisted");
      assert.equal(report.steps[0].conceptId, chain); assert.equal(report.steps[0].evidenceId, evidence.id);
      assert.equal(current.unknowns.workedSteps, "student_reports_only"); assert.equal(current.unknowns.assistance, "student_reports_only");
      assert.notEqual(current.fingerprint, initial.fingerprint); assert.doesNotMatch(JSON.stringify(current), /EXCLUDED_WORK_SENTINEL|PRIVATE_ANSWER_KEY_SENTINEL/);
      assert.deepEqual(current.concepts, initial.concepts, "work/help never changes the scoring-derived profile");
      assert.deepEqual(current.practice.map(({ work: _work, ...scored }) => scored), initial.practice.map(({ work: _work, ...scored }) => scored));
      for (const changes of [{ selectedSources: [] }, { query: "unrelatedzz" }]) assert.equal((await read(changes)).practice.length, 0);
      await save(target.id, `CORRECTED_WORK_SENTINEL ${"x".repeat(400)}`);
      const corrected = await read(), correctedReport = corrected.practice.find(row => row.id === target.id)!.work!;
      assert.equal(correctedReport.revision, 2); assert.equal(correctedReport.steps[0].text.length, 160); assert.equal(corrected.truncation.work, true);
      assert.doesNotMatch(JSON.stringify(corrected), /CURRENT_WORK_SENTINEL/); assert.notEqual(corrected.fingerprint, current.fingerprint);
      await save(target.id, `CORRECTED_WORK_SENTINEL ${"x".repeat(399)}y`);
      const sameExcerpt = await read(); assert.notEqual(sameExcerpt.fingerprint, corrected.fingerprint, "a correction outside the excerpt still changes its supporting revision");
      assert.equal((await mutatePracticeWork(owner, { action: "delete", attemptId: target.id, revision: 3, requestId: randomUUID() })).status, "recorded");
      const removed = await read(); assert.equal(removed.practice.find(row => row.id === target.id)!.work, null);
      assert.doesNotMatch(JSON.stringify(removed), /CURRENT_WORK_SENTINEL|CORRECTED_WORK_SENTINEL|EXCLUDED_WORK_SENTINEL/);
      assert.notEqual(removed.fingerprint, sameExcerpt.fingerprint);
    });

    await t.test("work selection is bounded to the most recent eligible reports", async () => {
      const initial = await read(); assert.ok(initial.practice.length > 3);
      for (const attempt of initial.practice) {
        assert.equal((await mutatePracticeWork(owner, { action: "save", attemptId: attempt.id, revision: (await readPracticeWork(owner, attempt.id))!.revision, requestId: randomUUID(),
          work: { steps: [{ criterionId: "method", text: `Report for ${attempt.id}` }], assistance: "unknown", helpKinds: [], previousAttemptId: null } })).status, "recorded");
      }
      const bounded = await read(); assert.equal(bounded.practice.filter(row => row.work).length, 3); assert.equal(bounded.truncation.work, true);
      assert.ok(bounded.practice.slice(0, 3).every(row => row.work)); assert.ok(bounded.practice.slice(3).every(row => row.work === null));
    });

    await t.test("long instructions and many scored criteria stay within deterministic output bounds", async () => {
      await knowledgeWrite("UPDATE assignments SET description=? WHERE id=?", [`<p>${"Fictional instruction. ".repeat(150)}</p>`, assignment]);
      const wide = await addRubric("wide-output-bound", evidence.id, assignment, true);
      for (let index = 0; index < 13; index++) await submit(wide);
      const bounded = await read();
      assert.equal(bounded.assignment!.instructionsExcerpt.length, STUDENT_CONTEXT_LIMITS.instructionCharacters);
      assert.equal(bounded.assignment!.instructionsTruncated, true); assert.equal(bounded.truncation.instructions, true);
      assert.equal(bounded.truncated, true); assert.equal(bounded.truncation.practice, true); assert.equal(bounded.truncation.output, true);
      assert.ok(bounded.practice.length < STUDENT_CONTEXT_LIMITS.attempts);
      assert.ok(bounded.concepts.length <= STUDENT_CONTEXT_LIMITS.concepts); assert.ok(bounded.evidence.length <= STUDENT_CONTEXT_LIMITS.evidence);
      assert.equal((await read()).fingerprint, bounded.fingerprint, "identical bounded reads choose the same evidence and attempts");
      assert.doesNotMatch(JSON.stringify(bounded), /PRIVATE_ANSWER_KEY_SENTINEL|"answers"|"expected"|absoluteTolerance/);
    });

    await t.test("successful and unavailable context reads make no writes or provider requests", async () => {
      const tables = ["courses", "assignments", "documents", "knowledge_practice_attempts", "knowledge_practice_work_revisions", "knowledge_learning_events", "knowledge_extraction_runs", "study_usage", "study_cost_budgets", "study_conversations"];
      const snapshot = () => Promise.all(tables.map(table => knowledgeQuery(`SELECT * FROM ${table} ORDER BY id`)));
      const before = await snapshot(), calls = providerCalls;
      await read(); await read({ selectedSources: [] }); await read({ query: undefined });
      assert.deepEqual(await buildStudentLearningContext(input({ selectedSources: [{ id: selectedDoc, hash: "stale" }] })), unavailable);
      assert.deepEqual(await snapshot(), before, "context projection changes none of the inspected academic, learning, conversation or usage records");
      assert.equal(providerCalls, calls); assert.equal(providerCalls, 2, "only two controlled source-extraction fixtures invoked the mocked provider");
    });
  } finally {
    if (mysql) { await prisma.user.deleteMany({ where: { id: { in: [owner, foreign] } } }); await prisma.$disconnect(); } else db!.close();
    await rm(directory, { recursive: true, force: true });
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key]; Object.assign(process.env, previous);
  }
});
