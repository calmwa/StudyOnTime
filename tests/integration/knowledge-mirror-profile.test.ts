import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { syntheticKnowledgeText, syntheticKnowledgeExtraction } from "../fixtures/knowledge-mirror";
import type { KnowledgeProfile } from "../../lib/knowledge-mirror-profile";

test("course profile reuses current reviewed practice without leaking keys, crossing tenants or generating AI", { timeout: 40000 }, async t => {
  const previous = { ...process.env }, mysql = process.env.RUN_STUDY_MYSQL_TESTS === "1";
  const directory = await mkdtemp(path.join(tmpdir(), "knowledge-profile-"));
  if (mysql) { const url = new URL(process.env.DATABASE_URL!); assert.equal(url.hostname, "127.0.0.1"); assert.equal(url.pathname, "/study_budget_test"); }
  else Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory, "profile.sqlite") });
  Object.assign(process.env, { KNOWLEDGE_MIRROR_ENABLED: "true", NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", STUDY_IMPORTS_ENABLED: "false", STUDY_SEMANTIC_ENABLED: "false", AI_PROVIDER: "openai", OPENAI_API_KEY: "fixture", OPENAI_MODEL: "profile-fixture", AUTH_DEV_USER_ID: "", AUTH_SESSION_SECRET: "profile-fixture-secret-longer-than-thirty-two-characters", STORAGE_PROVIDER: "local", STUDY_COST_CONTROLS_ENABLED: "true", STUDY_USER_DAILY_USD: "1", STUDY_SITE_DAILY_USD: "5", STUDY_MODEL_RATES_JSON: JSON.stringify({ "openai:profile-fixture": { input: "1", output: "2" } }) });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { prisma, ensurePrismaTenantUser } = await import("../../lib/prisma");
  const { createSessionToken } = await import("../../lib/auth");
  const { knowledgeWrite, knowledgeQuery, knowledgeSource, queueKnowledgeRun, knowledgeGraph } = await import("../../lib/knowledge-mirror-store");
  const { processKnowledgeExtraction } = await import("../../lib/knowledge-mirror");
  const { submitKnowledgePractice } = await import("../../lib/knowledge-mirror-practice");
  const graphRoute = await import("../../app/api/knowledge-mirror/graph/route");
  const db = mysql ? null : getDb();
  let providerCalls = 0, clock = 0;
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    assert.equal(String(input), "https://api.openai.com/v1/responses"); providerCalls++;
    return Response.json({ status: "completed", usage: { input_tokens: 80, output_tokens: 40 }, output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(syntheticKnowledgeExtraction) }] }] });
  });
  const request = (course = "profile-course", user = "profile-owner") => new Request(`http://localhost/api/knowledge-mirror/graph?courseId=${course}`, { headers: { authorization: `Bearer ${createSessionToken({ userId: user })}` } });
  const read = async (course = "profile-course", user = "profile-owner") => {
    const response = await graphRoute.GET(request(course, user)); assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control")!, /no-store/);
    return await response.json() as Awaited<ReturnType<typeof knowledgeGraph>> & { profile: KnowledgeProfile };
  };
  try {
    for (const user of ["profile-owner", "profile-foreign"]) if (mysql) await ensurePrismaTenantUser(user); else ensureTenantUser(user);
    const graphs = new Map<string, Awaited<ReturnType<typeof knowledgeGraph>>>();
    for (const [course, user] of [["profile-course", "profile-owner"], ["profile-second", "profile-owner"], ["profile-private", "profile-foreign"]]) {
      await knowledgeWrite("INSERT INTO courses(id,user_id,code,name) VALUES (?,?,'FIXTURE','Fictional profile course')", [course, user]);
      await knowledgeWrite("INSERT INTO assignments(id,user_id,course_id,name) VALUES (?,?,?,'Fictional practice')", [`${course}-assignment`, user, course]);
      await knowledgeWrite("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path) VALUES (?,?,?,'Fictional.pdf',?,'fixture')", [`${course}-doc`, user, course, `${course}-hash`]);
      await knowledgeWrite("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES (?,?,?,?,0,2,?)", [`${course}-chunk`, user, course, `${course}-doc`, syntheticKnowledgeText]);
      const source = (await knowledgeSource(user, `${course}-doc`))!;
      const run = await queueKnowledgeRun(source, "openai", "profile-fixture");
      assert.equal((await processKnowledgeExtraction(run.id)).status, "succeeded");
      graphs.set(course, await knowledgeGraph(user, course));
    }
    const graph = graphs.get("profile-course")!, concept = graph.nodes[0].id, otherConcept = graph.nodes[1].id;
    const addRubric = async (id: string, itemId: string, course = "profile-course", conceptId = concept) => {
      const current = graphs.get(course)!, evidence = current.evidence.find(row => row.conceptId === conceptId)!;
      const definition = { id, version: "v1", itemId, itemVersion: "v1", userId: "profile-owner", courseId: course, assignmentId: `${course}-assignment`, reviewStatus: "reviewed", criteria: [
        { id: "method", outcomeId: "application", conceptId, evidenceId: evidence.id, points: 1, rule: { kind: "choice", options: ["a", "b"], correct: "b" } },
        { id: "value", outcomeId: "calculation", conceptId, evidenceId: evidence.id, points: 3, rule: { kind: "numeric", expected: 8, absoluteTolerance: 0, unit: "N" } },
      ] };
      await knowledgeWrite("INSERT INTO knowledge_practice_rubrics(id,user_id,course_id,assignment_id,evidence_id,item_id,item_version,rubric_version,review_state,definition) VALUES (?,'profile-owner',?,?,?,?,'v1','v1','reviewed',?)", [id, course, `${course}-assignment`, evidence.id, itemId, JSON.stringify(definition)]);
    };
    const submit = async (rubricId: string, value = 8, complete = true) => {
      const response = { requestId: randomUUID(), rubricVersion: "v1", itemVersion: "v1", answers: [{ criterionId: "method", value: "b" }, ...(complete ? [{ criterionId: "value", value, unit: "N" }] : [])] };
      const saved = await submitKnowledgePractice("profile-owner", rubricId, response);
      assert.equal(saved.status, "recorded");
      if (saved.status !== "recorded" || saved.result.status !== "scored") throw new Error("Fixture was not recorded");
      await knowledgeWrite("UPDATE knowledge_practice_attempts SET created_at=? WHERE id=?", [new Date(Date.UTC(2026, 10, 1, 12, 0, clock++)), saved.result.attemptId]);
      return { saved: saved.result, response };
    };
    assert.equal((await graphRoute.GET(new Request(request().url))).status, 401);
    assert.equal((await graphRoute.GET(request("profile-course", "profile-foreign"))).status, 404);
    assert.equal((await graphRoute.GET(request("profile-private"))).status, 404);
    assert.equal((await read()).profile.counts.not_assessed, 2);
    const keys = ["1", "2", "3"].map(character => character.repeat(64));
    for (let index = 0; index < keys.length; index++) { await addRubric(keys[index], `item-${index}`); await submit(keys[index]); }
    const mistakeKey = "4".repeat(64); await addRubric(mistakeKey, "mistake-item", "profile-course", otherConcept);
    const mistake = await submit(mistakeKey, 4);
    let body = await read();
    assert.equal(body.profile.counts.practice_strength, 1); assert.equal(body.profile.counts.review, 1);
    assert.equal(body.profile.provisional, true);
    assert.doesNotMatch(JSON.stringify(body.profile), /"correct"|"expected"|absoluteTolerance|"response"|"rubricId"|"verified":true/);
    assert.ok(body.nodes.every(node => node.progress.status === "not_assessed"), "the provisional profile never promotes mastery events");
    const reports = await import("../../app/api/knowledge-mirror/review-signals/route");
    const report = (action: string) => reports.POST(new Request("http://localhost/api/knowledge-mirror/review-signals", { method: "POST", headers: { authorization: `Bearer ${createSessionToken({ userId: "profile-owner" })}`, "Content-Type": "application/json" }, body: JSON.stringify({ courseId: "profile-course", conceptId: concept, action, requestId: randomUUID() }) }));
    assert.equal((await report("struggling")).status, 200);
    body = await read(); assert.equal(body.profile.counts.review, 2);
    assert.equal(body.profile.concepts.find(row => row.conceptId === concept)!.reportedDifficulty, true);
    assert.equal((await report("clear")).status, 200);
    assert.equal((await read()).profile.counts.practice_strength, 1);
    // A stored score is not trusted in preference to its current rubric/response.
    await knowledgeWrite("UPDATE knowledge_practice_attempts SET result=? WHERE id=?", [JSON.stringify({ ...mistake.saved, score: 1, criteria: mistake.saved.criteria.map(row => ({ ...row, earnedPoints: row.possiblePoints })) }), mistake.saved.attemptId]);
    assert.equal((await read()).profile.counts.review, 1);
    await knowledgeWrite("UPDATE knowledge_practice_attempts SET result='malformed' WHERE id=?", [mistake.saved.attemptId]);
    assert.equal((await read()).profile.counts.not_assessed, 1, "one malformed result cannot break the graph");
    await knowledgeWrite("UPDATE knowledge_practice_attempts SET result=? WHERE id=?", [JSON.stringify(mistake.saved), mistake.saved.attemptId]);
    // A newer incomplete attempt replaces this item's earlier success.
    await submit(keys[2], 8, false);
    body = await read(); assert.equal(body.profile.counts.practice_strength, 0); assert.equal(body.profile.counts.building_evidence, 1);
    await submit(keys[2]); assert.equal((await read()).profile.counts.practice_strength, 1);
    await knowledgeWrite("UPDATE knowledge_practice_rubrics SET review_state='unreviewed' WHERE id=?", [keys[2]]);
    assert.equal((await read()).profile.counts.practice_strength, 0);
    await knowledgeWrite("UPDATE knowledge_practice_rubrics SET review_state='reviewed' WHERE id=?", [keys[2]]);

    // More than the history bound in a different course cannot crowd this one out.
    const secondConcept = graphs.get("profile-second")!.nodes[0].id, secondKey = "5".repeat(64);
    await addRubric(secondKey, "second-item", "profile-second", secondConcept);
    for (let index = 0; index < 102; index++) await submit(secondKey);
    body = await read(); assert.equal(body.profile.counts.practice_strength, 1); assert.equal(body.profile.truncated, false);
    const second = await read("profile-second"); assert.equal(second.profile.truncated, true);
    assert.equal(second.profile.counts.practice_strength, 0, "102 repetitions of one item remain limited evidence");
    assert.ok(second.profile.concepts.every(row => row.conceptId !== concept));
    const countsBefore = await Promise.all(["knowledge_practice_attempts", "knowledge_learning_events", "knowledge_extraction_runs", "study_usage"].map(table => knowledgeQuery(`SELECT COUNT(*) AS total FROM ${table}`)));
    await read();
    assert.deepEqual(await Promise.all(["knowledge_practice_attempts", "knowledge_learning_events", "knowledge_extraction_runs", "study_usage"].map(table => knowledgeQuery(`SELECT COUNT(*) AS total FROM ${table}`))), countsBefore, "profile GET writes nothing");
    assert.equal(providerCalls, 3, "only the explicit fixture extractions called a provider");
    for (const [sql, restore] of [
      ["UPDATE documents SET study_available=0 WHERE id='profile-course-doc'", "UPDATE documents SET study_available=1 WHERE id='profile-course-doc'"],
      ["UPDATE documents SET file_hash='replaced' WHERE id='profile-course-doc'", "UPDATE documents SET file_hash='profile-course-hash' WHERE id='profile-course-doc'"],
      ["UPDATE document_chunks SET content='Replaced quotation' WHERE id='profile-course-chunk'", "UPDATE document_chunks SET content=? WHERE id='profile-course-chunk'"],
    ]) {
      await knowledgeWrite(sql); assert.deepEqual((await read()).profile.concepts, [], "source withdrawal removes all derived profile evidence");
      await knowledgeWrite(restore, restore.includes("?") ? [syntheticKnowledgeText] : []);
    }
    await knowledgeWrite("UPDATE courses SET is_hidden=1 WHERE id='profile-course'"); assert.equal((await graphRoute.GET(request())).status, 404);
    process.env.KNOWLEDGE_MIRROR_ENABLED = "false"; assert.equal((await graphRoute.GET(request())).status, 404);
  } finally {
    if (mysql) { await prisma.user.deleteMany({ where: { id: { in: ["profile-owner", "profile-foreign"] } } }); await prisma.$disconnect(); } else db!.close();
    await rm(directory, { recursive: true, force: true });
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key]; Object.assign(process.env, previous);
  }
});
