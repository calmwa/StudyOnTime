import test from "node:test";
import assert from "node:assert/strict";
import { parseStudyResearchAnswer, parseStudyResearchPlan, parseStudyWebResearch, safeStudySearchTopic, STUDY_RESEARCH_PLAN_SCHEMA, studyResearchAnswerSchema, safeStudyWebUrl } from "../lib/study-research-contract.ts";
import { estimateStudyCost, quoteStudyCost, recordedStudyCostRates } from "../lib/study-cost.ts";
import { researchAnswer, researchResponse, researchUrl } from "./fixtures/study-research.ts";

test("public topic planning drops private requirements and rejects identifiers", () => {
  assert.deepEqual(parseStudyResearchPlan(JSON.stringify({ intent: "course_requirement", searchQuery: "Should never be searched" })), { intent: "course_requirement", query: null });
  assert.equal(safeStudySearchTopic("gradient descent intuition"), "gradient descent intuition");
  for (const query of ["student@example.edu gradient", "https://private.example.edu/file?token=x", "student 12345678 gradient", "user_secret gradients", "Bearer secret value", "x".repeat(161), "PRIVATE ASSIGNMENT PROJECT"]) assert.equal(safeStudySearchTopic(query, ["PRIVATE ASSIGNMENT PROJECT"]), null);
  assert.throws(() => parseStudyResearchPlan('{"intent":"learning","searchQuery":"gradient descent","tools":true}'));
});
test("web references accept only safe public link forms", () => {
  assert.equal(safeStudyWebUrl(researchUrl + "?utm_source=tracker#example"), researchUrl + "#example");
  for (const value of ["javascript:alert(1)", "data:text/html,x", "https://user:secret@example.edu", "http://localhost/a", "http://127.0.0.1/a", "https://[::1]/a", "https://example.local/a", "https://example.edu:8080/a", "https://example.edu/a?access_token=secret", "https://example.edu/a?x-amz-signature=x"]) assert.equal(safeStudyWebUrl(value), null);
});
test("research notes require actual completed searches and consulted URL annotations", () => {
  const snapshot = parseStudyWebResearch(researchResponse(), "gradient descent", new Date("2026-11-11T12:00:00.000Z"));
  assert.equal(snapshot.sources[0].url, researchUrl); assert.match(snapshot.text, /\[Web 1\]/);
  for (const change of ["no_search", "unknown_url", "bad_offset", "two_searches", "incomplete"] as const) {
    const data = researchResponse();
    if (change === "no_search") data.output = data.output.filter(item => item.type !== "web_search_call");
    if (change === "two_searches") data.output.push(data.output[0]);
    if (change === "unknown_url") data.output[1].content![0].annotations[0].url = "https://unconsulted.example.edu/";
    if (change === "bad_offset") data.output[1].content![0].annotations[0].end_index = 999999;
    if (change === "incomplete") data.status = "incomplete";
    assert.throws(() => parseStudyWebResearch(data, "gradient descent"));
  }
});
const input = () => ({ web: parseStudyWebResearch(researchResponse(), "gradient descent").sources, passages: ["The instructor uses the negative gradient in this lecture."], assignment: "Submit a written comparison of the two methods by Friday.", depth: "quick" as "quick" | "lesson" });
test("hybrid answer preserves web references and validates actual course quotation support", () => {
  const answer = researchAnswer();
  answer.courseConnection = "Your lecture uses the negative gradient. [Class 1]";
  answer.evidence.push({ kind: "class", source: 1, quote: "The instructor uses the negative gradient in this lecture." });
  const result = parseStudyResearchAnswer(JSON.stringify(answer), input());
  assert.deepEqual(result.webNumbers, [1]); assert.deepEqual(result.sourceNumbers, [1]);
  assert.match(result.content, /\[Source 1\]/); assert.match(result.content, /\[Web 1\]/);
  answer.evidence[1].quote = "You will receive full marks."; assert.throws(() => parseStudyResearchAnswer(JSON.stringify(answer), input()));
});
test("lessons are optional and require cited sections and hypothetical examples", () => {
  const answer = researchAnswer(true), scope = { ...input(), depth: "lesson" as const };
  assert.ok(parseStudyResearchAnswer(JSON.stringify(answer), scope).lesson?.intuition);
  assert.throws(() => parseStudyResearchAnswer(JSON.stringify(answer), input()));
  assert.throws(() => parseStudyResearchAnswer(JSON.stringify(researchAnswer()), scope));
  answer.lesson!.example = "The instructor assigned these values. [Web 1]"; assert.throws(() => parseStudyResearchAnswer(JSON.stringify(answer), scope));
});
test("invented citations and unsupported course authority never become answer references", () => {
  for (const text of ["Claim [Web 99]", "Claim [Web -1]", "Claim [Source 1]", "Claim https://invented.example.edu [Web 1]"]) {
    const answer = researchAnswer(); answer.answer = text; assert.throws(() => parseStudyResearchAnswer(JSON.stringify(answer), input()));
  }
  const answer = researchAnswer(); answer.courseConnection = "Your professor requires this method. [Web 1]";
  assert.throws(() => parseStudyResearchAnswer(JSON.stringify(answer), input()));
  const insufficient = { ...researchAnswer(), status: "insufficient", answer: "Fabricated assigned value is 99." };
  assert.doesNotMatch(parseStudyResearchAnswer(JSON.stringify(insufficient), input()).content, /99/);
});
test("search reservation includes tool fee and full bounded search context; unknown calls stay unknown", () => {
  const previous = { ...process.env };
  try {
    Object.assign(process.env, { NODE_ENV: "test", STUDY_COST_CONTROLS_ENABLED: "true", STUDY_MODEL_RATES_JSON: JSON.stringify({ "openai:fixture": { input: "1", output: "2" } }), STUDY_USER_DAILY_USD: "1", STUDY_SITE_DAILY_USD: "5", STUDY_WEB_SEARCH_USD: "0.01" });
    const plain = quoteStudyCost("openai", "fixture", { texts: ["question"], maxOutputTokens: 1800 })!;
    const web = quoteStudyCost("openai", "fixture", { texts: ["question"], maxOutputTokens: 1800, webSearch: true })!;
    assert.equal(web.reservation - plain.reservation, 138000);
    const rates = JSON.stringify(web.rates);
    assert.equal(estimateStudyCost(rates, 100, 10, "fixture"), null);
    assert.equal(estimateStudyCost(recordedStudyCostRates(rates, 0), 100, 10, "fixture"), 120);
    assert.equal(estimateStudyCost(recordedStudyCostRates(rates, 1), 100, 10, "fixture"), 10120);
    assert.equal(estimateStudyCost(recordedStudyCostRates(rates, 2), 100, 10, "fixture"), null);
  } finally { for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key]; Object.assign(process.env, previous); }
});

 test("research accepts a bounded broader citation set and typographic academic topics", () => {
  assert.equal(safeStudySearchTopic("Weber’s law in chart design"), "Weber’s law in chart design");
  const response = researchResponse();
  const search = response.output.find(item => item.type === "web_search_call")!;
  const block = response.output.find(item => item.type === "message")!.content![0];
  const citation = block.annotations![0];
  search.action!.sources = Array.from({ length: 10 }, (_, i) => ({ url: `https://teaching.example.edu/topic-${i}` }));
  block.annotations = search.action!.sources.map(source => ({ ...citation, url: source.url }));
  assert.equal(parseStudyWebResearch(response, "Weber law").sources.length, 10);
  search.action!.sources = Array.from({ length: 13 }, (_, i) => ({ url: `https://teaching.example.edu/topic-${i}` }));
  block.annotations = search.action!.sources.map(source => ({ ...citation, url: source.url }));
  assert.throws(() => parseStudyWebResearch(response, "Weber law"), /Too many/);
 });

test("provider schema requires lesson sections only for the requested lesson depth", () => {
  assert.equal(studyResearchAnswerSchema("quick").schema.properties.lesson.type, "null");
  assert.equal(studyResearchAnswerSchema("lesson").schema.properties.lesson.type, "object");
  assert.deepEqual(studyResearchAnswerSchema("lesson").schema.properties.evidence.items.anyOf[0].properties.quote, { type: "string", enum: [""] });
});

test("wrong declared arithmetic rejects an otherwise cited answer", () => {
  const answer = researchAnswer(true);
  answer.calculations[0].result = "1.9";
  assert.throws(() => parseStudyResearchAnswer(JSON.stringify(answer), { web: parseStudyWebResearch(researchResponse(), "gradient descent").sources, passages: [], assignment: "", depth: "lesson" }), /Calculation/);
});

test("provider topic projection is structurally bounded to short plain queries", () => {
  const schema = STUDY_RESEARCH_PLAN_SCHEMA.schema.properties.searchQuery.anyOf[0];
  const pattern = new RegExp(schema.pattern!);
  assert.equal(schema.maxLength,160);
  assert.ok(pattern.test("Weber’s law relative perceptual thresholds"));
  assert.ok(!pattern.test("private@example.edu"));
  assert.ok(!pattern.test("deltaI=kI"));
  assert.ok(!pattern.test(Array.from({length:13},()=>"topic").join(" ")));
});
