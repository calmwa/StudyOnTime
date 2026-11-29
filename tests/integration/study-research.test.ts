import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { researchResponse, researchAnswer, researchUrl } from "../fixtures/study-research";

test("web-backed tutoring isolates private context, persists references and bounds actual expense", { timeout: 60000 }, async t => {
  const previous = { ...process.env }, mysql = process.env.RUN_STUDY_MYSQL_TESTS === "1", directory = await mkdtemp(path.join(tmpdir(), "study-research-"));
  if (mysql) { const url = new URL(process.env.DATABASE_URL!); assert.equal(url.hostname, "127.0.0.1"); assert.equal(url.pathname, "/study_budget_test"); }
  else Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory, "db.sqlite") });
  Object.assign(process.env, { NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", KNOWLEDGE_MIRROR_ENABLED: "false", STUDY_WEB_RESEARCH_ENABLED: "true", STUDY_SEMANTIC_ENABLED: "false", AI_PROVIDER: "openai", OPENAI_API_KEY: "fixture", OPENAI_MODEL: "research-fixture", STUDY_TUTOR_MODEL:"tutor-fixture", AUTH_DEV_USER_ID: "", AUTH_SESSION_SECRET: "research-fixture-secret-longer-than-thirty-two-characters", STUDY_COST_CONTROLS_ENABLED: "true", STUDY_USER_DAILY_USD: "5", STUDY_SITE_DAILY_USD: "10", STUDY_WEB_SEARCH_USD: "0.01", STUDY_MODEL_RATES_JSON: JSON.stringify({ "openai:research-fixture": { input: "0.05", output: "0.40" }, "openai:tutor-fixture": {input:"0.75",output:"4.50"} }) });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { prisma, ensurePrismaTenantUser } = await import("../../lib/prisma");
  const { knowledgeWrite, knowledgeQuery } = await import("../../lib/knowledge-mirror-store");
  const { createSessionToken } = await import("../../lib/auth");
  const workspace = await import("../../app/api/study/workspace/route");
  const db = mysql ? null : getDb();
  let mode = "web", plans = 0, searches = 0, answers = 0;
  const privateQuote = "Gradient descent follows the negative gradient. PRIVATE_COURSE_NOTES_TOKEN";
  t.mock.method(globalThis, "fetch", async (url: unknown, init?: RequestInit) => {
    assert.equal(String(url), "https://api.openai.com/v1/responses");
    const input = JSON.parse(String(init?.body)); assert.equal(input.store, false);
    const messages = JSON.stringify(input.input);
    if (input.tools) {
      assert.equal(input.model,"research-fixture"); searches++; assert.doesNotMatch(messages, /PRIVATE_|research-owner|research-other|private-domain/);
      assert.equal(input.tools[0].type, "web_search"); assert.equal(input.max_tool_calls, 1); assert.equal(input.tool_choice, "required");
      if (mode === "web_outage") return Response.json({ error: { message: "PRIVATE_PROVIDER_ERROR" } }, { status: 401 });
      return Response.json(researchResponse());
    }
    assert.equal(input.tools, undefined, "private planning and synthesis never have search tools");
    if (input.text.format.name === "study_research_plan") {
      assert.equal(input.model,"research-fixture"); plans++;
      return Response.json({ status: "completed", usage: { input_tokens: 100, output_tokens: 30 }, output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify({ intent: mode === "requirement" ? "course_requirement" : "learning", searchQuery: mode === "requirement" ? null : mode === "web_outage" ? "gradient descent learning rate" : "gradient descent intuition" }) }] }] });
    }
    assert.equal(input.model,"tutor-fixture"); answers++;
    if (mode === "assignment_changed") await knowledgeWrite("UPDATE assignments SET name='Changed research assignment' WHERE id='research-assignment'");
    const web = messages.includes("Public web research notes"), detailed = input.input[0].content.includes("Depth: lesson");
    const answer = researchAnswer(detailed);
    if (!web) {
      answer.answer = mode === "requirement" ? "Submit a written comparison by Friday. [Assignment]" : "Your lecture discusses the negative gradient. [Class 1]";
      answer.evidence = mode === "requirement" ? [{ kind: "assignment", source: 1, quote: "Submit a written comparison of the two methods by Friday." }] : [{ kind: "class", source: 1, quote: "Gradient descent follows the negative gradient." }];
    } else if (messages.includes(privateQuote)) {
      answer.courseConnection = "Your lecture also uses the negative gradient. [Class 1]";
      answer.evidence.push({ kind: "class", source: 1, quote: "Gradient descent follows the negative gradient." });
    }
    if (mode === "invented_reference") answer.answer = "An invented fact. [Web 99]";
    return Response.json({ status: "completed", usage: { input_tokens: 120, output_tokens: 80 }, output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(answer) }] }] });
  });
  const request = (body?: unknown, user = "research-owner", origin?: string) => new Request("http://localhost/api/study/workspace?assignment=research-assignment", { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${createSessionToken({ userId: user })}`, "Content-Type": "application/json", ...(origin ? { origin } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const read = async () => { const response = await workspace.GET(request()); assert.equal(response.status, 200); return response.json(); };
  const send = async (extra: Record<string, unknown> = {}, user?: string, origin?: string) => { const state = await read(); return workspace.POST(request({ assignment: "research-assignment", revision: state.state.revision, sourceIds: [], query: "Explain gradient descent for PRIVATE_CONTEXT_123", ...extra }, user, origin)); };
  const resetRequestFixture = () => knowledgeWrite("DELETE FROM request_budgets WHERE user_id='research-owner'");
  try {
    for (const user of ["research-owner", "research-other"]) if (mysql) await ensurePrismaTenantUser(user); else ensureTenantUser(user);
    await knowledgeWrite("INSERT INTO courses(id,user_id,code,name) VALUES ('research-course','research-owner','RESEARCH','Fictional class')");
    await knowledgeWrite("INSERT INTO assignments(id,user_id,course_id,name,description) VALUES ('research-assignment','research-owner','research-course','PRIVATE_ASSIGNMENT_TITLE_FOR_THIS_STUDENT','Submit a written comparison of the two methods by Friday.')");
    await knowledgeWrite("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path) VALUES ('research-document','research-owner','research-course','Fictional.pdf','research-hash','fixture')");
    await knowledgeWrite("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES ('research-chunk','research-owner','research-course','research-document',0,2,?)", [privateQuote]);
    assert.equal((await read()).research.webAvailable, true);
    assert.equal((await workspace.GET(request(undefined, "research-other"))).status, 404);
    assert.equal((await send({ depth: "huge" })).status, 400);
    assert.equal((await send({}, "research-owner", "https://foreign.example")).status, 403);
    assert.equal((await send({ sourceIds: ["foreign"] })).status, 400); assert.equal(plans + searches + answers, 0);
    const offline = await send({query:"Compute 0.05 * 100",preview:true}); assert.equal(offline.status,200);
    const offlineAnswer=(await offline.json()).state.messages.at(-1);assert.equal(offlineAnswer.researchMode,"calculation");assert.equal(offlineAnswer.calculations[0].result,"5");assert.equal(plans+searches+answers,0,"pure arithmetic never calls a model or search");
    let response = await send({ researchSnapshot: { text: "CLIENT_FORGED" } }); assert.equal(response.status, 200);
    let context = await response.json(), answer = context.state.messages.at(-1);
    assert.equal(searches, 1); assert.equal(plans, 1); assert.equal(answers, 1);
    assert.equal(answer.webCitations[0].url, researchUrl); assert.deepEqual(answer.citations, []); assert.equal(answer.researchSnapshot, undefined);
    assert.deepEqual(context.state.sourceIds, []); assert.equal(answer.answerDepth, "quick"); assert.equal(answer.lesson, undefined);
    const [stored] = await knowledgeQuery<{ messages_json: string }>("SELECT messages_json FROM study_conversations WHERE assignment_id='research-assignment'");
    assert.ok(JSON.parse(stored.messages_json).at(-1).researchSnapshot);
    const [usage] = await knowledgeQuery<{ cost_rates_json: string; estimated_cost_micros: number; cost_reservation_micros: number }>("SELECT cost_rates_json,estimated_cost_micros,cost_reservation_micros FROM study_usage WHERE user_id='research-owner' AND feature='web_research'");
    assert.equal(JSON.parse(usage.cost_rates_json).webSearch.calls, 1); assert.ok(usage.estimated_cost_micros >= 10000); assert.ok(usage.cost_reservation_micros >= usage.estimated_cost_micros);
    response = await send({ query: undefined, action: "lesson", messageIndex: 1 }); assert.equal(response.status, 200);
    context = await response.json(); answer = context.state.messages.at(-1);
    assert.equal(answer.answerDepth, "lesson"); assert.ok(answer.lesson.intuition); assert.equal(answer.researchMode, "cached");
    assert.equal(searches, 1); assert.equal(plans, 1); assert.equal(answers, 2, "explicit lessons reuse bounded recent research");
    response = await send({ preview: true, sourceIds: ["research-document"] }); assert.equal(response.status, 200);
    const preview = await response.json(); assert.equal(preview.preview, true); assert.equal(preview.state.messages.at(-1).researchMode, "cached", "new questions with the exact same planned public topic reuse fresh research"); assert.equal(preview.state.revision, context.state.revision);
    assert.equal(preview.state.messages.at(-1).citations[0].page, 2); assert.equal((await read()).state.messages.length, context.state.messages.length);
    await resetRequestFixture();
    mode = "requirement"; const beforeSearch = searches;
    response = await send({ query: "When is my assignment due?", preview: true }); assert.equal(response.status, 200);
    answer = (await response.json()).state.messages.at(-1); assert.equal(answer.researchMode, "course_requirement"); assert.equal(searches, beforeSearch);
    assert.equal(answer.assignmentEvidence[0].quote, "Submit a written comparison of the two methods by Friday.");
    mode = "web_outage"; response = await send({ sourceIds: ["research-document"], preview: true }); assert.equal(response.status, 200);
    answer = (await response.json()).state.messages.at(-1); assert.equal(answer.researchMode, "unavailable"); assert.deepEqual(answer.webCitations, []); assert.equal(answer.citations[0].page, 2);
    assert.doesNotMatch(JSON.stringify(answer), /PRIVATE_PROVIDER_ERROR/);
    mode = "invented_reference"; response = await send({ preview: true }); assert.equal(response.status, 502);
    assert.equal((await read()).state.messages.length, context.state.messages.length);
    mode = "assignment_changed"; response = await send(); assert.equal(response.status, 409);
    const changed = await read(); assert.equal(changed.state.messages.at(-1).unavailable, true, "answers using changed assignment context are invalidated");
    await resetRequestFixture();
    mode = "web";
    const dashboard = await import("../../app/api/study/research/route");
    const dashboardRequest = (body?: unknown, user = "research-owner") => new Request("http://localhost/api/study/research", { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${createSessionToken({ userId: user })}`, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
    assert.equal((await dashboard.GET(dashboardRequest())).status, 200);
    assert.equal((await dashboard.POST(dashboardRequest({ query: "Explain gradient descent", courseId: "research-course" }, "research-other"))).status, 404);
    assert.equal((await dashboard.POST(dashboardRequest({ query: "Explain gradient descent", forged: true }))).status, 400);
    response = await dashboard.POST(dashboardRequest({ query: "Explain gradient descent", depth: "lesson" }));
    assert.equal(response.status, 200);
    const general = (await response.json()).message;
    assert.ok(general.lesson.intuition); assert.equal(general.researchSnapshot, undefined); assert.equal(general.webCitations[0].url, researchUrl);
    response = await dashboard.POST(dashboardRequest({ query: "Explain gradient descent", courseId: "research-course" }));
    assert.equal(response.status, 200); assert.equal((await response.json()).message.citations[0].page, 2);
    assert.equal((await read()).state.messages.length, context.state.messages.length, "dashboard research is ephemeral");
    await resetRequestFixture();
    const courseRoute = await import("../../app/api/study/course/route");
    const courseRequest = (body?: unknown, user = "research-owner") => new Request("http://localhost/api/study/course?course=research-course", { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${createSessionToken({ userId: user })}`, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
    assert.equal((await courseRoute.GET(courseRequest(undefined, "research-other"))).status, 404);
    const initialCourse = await (await courseRoute.GET(courseRequest())).json();
    assert.deepEqual(initialCourse.state, { revision: 0, sourceIds: [], messages: [] });
    response = await courseRoute.POST(courseRequest({ courseId: "research-course", revision: 0, sourceIds: [], query: "Explain gradient descent" }));
    assert.equal(response.status, 200);
    const courseAnswer = await response.json();
    assert.equal(courseAnswer.state.messages.length, 2); assert.equal(courseAnswer.state.messages[1].researchSnapshot, undefined);
    assert.deepEqual((await (await courseRoute.GET(courseRequest())).json()).state, courseAnswer.state);
    response = await courseRoute.POST(courseRequest({ courseId: "research-course", revision: 1, sourceIds: [], action: "save_note", messageId: courseAnswer.state.messages[1].id }));
    assert.equal(response.status, 200); assert.equal((await response.json()).state.messages[1].saved, true);
    const beforeCourseSearch = searches;
    response = await courseRoute.POST(courseRequest({ courseId: "research-course", revision: 2, sourceIds: [], action: "lesson", messageId: courseAnswer.state.messages[1].id }));
    assert.equal(response.status, 200); const courseLesson = await response.json();
    assert.ok(courseLesson.state.messages.at(-1).lesson); assert.equal(searches, beforeCourseSearch);
    assert.equal((await courseRoute.POST(courseRequest({ courseId: "research-course", revision: 0, sourceIds: [] }))).status, 409);
    assert.equal((await courseRoute.POST(courseRequest({ courseId: "research-course", revision: 3, sourceIds: ["foreign"] }))).status, 400);
    const saves = await Promise.all([0, 1].map(() => courseRoute.POST(courseRequest({ courseId: "research-course", revision: 3, sourceIds: ["research-document"] }))));
    assert.deepEqual(saves.map(r => r.status).sort(), [200, 409]);
    response=await courseRoute.POST(courseRequest({courseId:"research-course",revision:4,sourceIds:["research-document"],query:"Explain gradient descent",research:"class"}));
    assert.equal(response.status,200);assert.equal((await response.json()).state.messages.at(-1).citations[0].documentId,"research-document");
    for(let i=0;i<41;i++) {
      await knowledgeWrite("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path) VALUES (?,'research-owner','research-course',?,'catalog-hash','fixture')",[`course-catalog-${i}`,`A catalog ${i}.pdf`]);
      await knowledgeWrite("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES (?,'research-owner','research-course',?,0,1,'Other course text')",[`course-catalog-chunk-${i}`,`course-catalog-${i}`]);
    }
    const grownCourse=await(await courseRoute.GET(courseRequest())).json();
    assert.deepEqual(grownCourse.state.sourceIds,["research-document"]);
    assert.ok(grownCourse.sources.some((source:{id:string})=>source.id==="research-document"),"saved eligible sources survive bounded catalog growth");
    response=await courseRoute.POST(courseRequest({courseId:"research-course",revision:5,sourceIds:[]}));assert.equal(response.status,200);
    const deselected=await response.json();assert.deepEqual(deselected.state.sourceIds,[]);
    assert.equal(deselected.state.messages.at(-1).unavailable,undefined,"deselecting a source does not revoke historical citations beyond the initial catalog");
    assert.ok(deselected.sources.some((source:{id:string})=>source.id==="research-document"));
    assert.equal((await read()).state.messages.length, context.state.messages.length, "course sessions never overwrite assignment chat");
    await resetRequestFixture();
    mode = "web"; process.env.STUDY_USER_DAILY_USD = "0.000001"; const callsBefore = plans + searches + answers;
    assert.equal((await send()).status, 429); assert.equal(plans + searches + answers, callsBefore, "admission fails before paid calls");
    process.env.NEXT_PUBLIC_STUDY_BUDDY_ENABLED = "false"; assert.equal((await workspace.GET(request())).status, 404);
  } finally {
    if (mysql) { await prisma.user.deleteMany({ where: { id: { in: ["research-owner", "research-other"] } } }); await prisma.$disconnect(); } else db!.close();
    await rm(directory, { recursive: true, force: true }); for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key]; Object.assign(process.env, previous);
  }
});
