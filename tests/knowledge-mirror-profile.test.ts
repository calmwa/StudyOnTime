import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { assessKnowledgePractice } from "../lib/knowledge-mirror-assessment.ts";
import { deriveKnowledgeProfile } from "../lib/knowledge-mirror-profile.ts";
import { assessmentRubric, assessmentScope, assessmentResponse } from "./fixtures/knowledge-assessment.ts";

const graph = () => ({ nodes: [{ id: "concept-a", name: "Method" }, { id: "concept-b", name: "Calculation" }],
  evidence: assessmentScope.evidence.map(row => ({ ...row, conceptId: row.conceptId })), events: [], truncated: false });
function attempt(item: string, day: number, answers = assessmentResponse.answers) {
  const result = assessKnowledgePractice({ ...assessmentRubric, itemId: item }, { ...assessmentResponse, requestId: randomUUID(), answers }, { ...assessmentScope, itemId: item });
  assert.equal(result.status, "scored");
  if (result.status !== "scored") throw new Error("Invalid fixture");
  return { id: result.attemptId, result, createdAt: `2026-11-${String(day).padStart(2, "0")}T12:00:00Z` };
}
const profile = (attempts: ReturnType<typeof attempt>[], input = graph()) => deriveKnowledgeProfile(input, { attempts, truncated: false });

test("only varied fully answered reviewed practice can highlight provisional strengths", () => {
  const first = attempt("item-a", 1), second = attempt("item-b", 2), third = attempt("item-c", 3);
  assert.equal(profile([]).counts.not_assessed, 2);
  assert.equal(profile([first]).counts.building_evidence, 2);
  assert.equal(profile([first, second, third]).counts.practice_strength, 2);
  assert.equal(profile([first, second, third]).provisional, true);
  assert.equal(profile([first, first, first]).counts.practice_strength, 0, "delivery replays add no evidence");
  assert.equal(profile([first, attempt("item-a", 2), attempt("item-a", 3)]).counts.practice_strength, 0, "same item never counts as variety");
});

test("a recent mistake replaces an earlier correct attempt and is scoped to its concept", () => {
  const good = [attempt("item-a", 1), attempt("item-b", 2), attempt("item-c", 3)];
  const wrong = attempt("item-c", 4, [{ criterionId: "method", value: "method-b" }, { criterionId: "value", value: 4, unit: "N" }]);
  const result = profile([...good, wrong]);
  assert.equal(result.concepts[0].category, "practice_strength");
  assert.equal(result.concepts[1].category, "review");
  assert.equal(result.concepts[1].fullyAnsweredItems, 3);
  assert.deepEqual(result.concepts[1].practiceEvidence[0].attemptId, wrong.id);
  const recovered = profile([...good, wrong, attempt("item-c", 5)]);
  assert.equal(recovered.concepts[1].category, "practice_strength", "old mistakes do not fix a permanent weakness label");
});

test("skipped criteria are missing evidence and cannot inherit a previous attempt's success", () => {
  const skipped = attempt("item-a", 3, [{ criterionId: "method", value: "method-b" }]);
  const result = profile([attempt("item-a", 1), skipped]);
  assert.equal(result.concepts[0].fullyAnsweredItems, 1);
  assert.equal(result.concepts[1].category, "building_evidence");
  assert.equal(result.concepts[1].fullyAnsweredItems, 0);
  assert.equal(result.concepts[1].incompleteItems, 1);
});

test("all concept criteria must be answered; partial credit is not full marks", () => {
  const row = attempt("item-a", 1);
  row.result.criteria[1].conceptId = "concept-a";
  row.result.criteria[1].evidenceId = "evidence-a";
  row.result.criteria[1].answered = false;
  row.result.criteria[1].earnedPoints = 0;
  assert.equal(profile([row]).concepts[0].category, "building_evidence");
  row.result.criteria[1].answered = true;
  row.result.criteria[1].earnedPoints = 1;
  assert.equal(profile([row]).concepts[0].category, "review");
});

test("activity never implies mastery; self-reports remain distinct and can be cleared", () => {
  const input: Parameters<typeof deriveKnowledgeProfile>[0] = graph();
  input.events = (["asked", "encountered", "practice_completed"] as const).map((kind, index) => ({ id: String(index), kind, occurredAt: "2026-11-01T12:00:00Z", conceptId: "concept-a", verified: false }));
  assert.equal(deriveKnowledgeProfile(input, { attempts: [], truncated: false }).counts.not_assessed, 2);
  const successes = [attempt("a", 1), attempt("b", 2), attempt("c", 3)];
  input.events.push({ id: "report", kind: "self_report_struggling", occurredAt: "2026-11-04T12:00:00Z", conceptId: "concept-a", verified: false });
  let result = deriveKnowledgeProfile(input, { attempts: successes, truncated: false });
  assert.equal(result.concepts[0].category, "review");
  assert.equal(result.concepts[0].reportedDifficulty, true);
  assert.match(result.concepts[0].reason, /Full marks/);
  input.events.unshift({ id: "clear", kind: "self_report_resolved", occurredAt: "2026-11-05T12:00:00Z", conceptId: "concept-a", verified: false });
  result = deriveKnowledgeProfile(input, { attempts: successes, truncated: false });
  assert.equal(result.concepts[0].category, "practice_strength");
  assert.equal(result.concepts[0].reportedDifficulty, false);
});

test("current evidence, bounded history and deterministic ordering control the projection", () => {
  const rows = [attempt("a", 1), attempt("b", 2), attempt("c", 3)];
  const input = graph(); input.evidence = input.evidence.filter(row => row.id !== "evidence-a");
  assert.equal(profile(rows, input).concepts[0].category, "not_assessed");
  assert.equal(profile(rows, input).concepts[1].category, "practice_strength");
  assert.equal(deriveKnowledgeProfile(graph(), { attempts: rows, truncated: true }).truncated, true);
  assert.equal(profile(rows, { ...graph(), truncated: true }).truncated, true);
  assert.deepEqual(profile(rows), profile([...rows].reverse()));
  assert.equal(profile([{ ...rows[0], createdAt: "invalid" }]).counts.not_assessed, 2);
  const laterVersion = attempt("a", 4); laterVersion.result.itemVersion = "item-v2";
  assert.equal(profile([rows[0], laterVersion]).concepts[0].fullyAnsweredItems, 1);
});
