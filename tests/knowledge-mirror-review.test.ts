import test from "node:test";
import assert from "node:assert/strict";
import { suggestKnowledgeReviews, knowledgeDeadlineReason, type ReviewCandidate } from "../lib/knowledge-mirror-review-policy.ts";
import { deriveKnowledgeProgress, type KnowledgeProgressEvent } from "../lib/knowledge-mirror-progress.ts";
const now = new Date("2026-10-21T12:00:00Z");
const event = (id: string, kind: KnowledgeProgressEvent["kind"], occurredAt = "2026-10-20T12:00:00Z", verified = false) => ({ id, kind, occurredAt, verified });
const candidate = (events: KnowledgeProgressEvent[], id = "one"): ReviewCandidate => ({ id, name: id, events, association: "instructions", evidence: [{ id: "e", documentId: "d", documentName: "Fictional.pdf", hash: "v", page: 2, quote: "Fictional source evidence.", sourceUrl: "/api/study/source?id=d&hash=v&page=2" }] });
test("review suggestions require meaningful negative evidence and assignment relevance", () => {
  assert.deepEqual(suggestKnowledgeReviews([candidate(Array.from({ length: 40 }, (_, i) => event(String(i), "asked")))], now), []);
  assert.deepEqual(suggestKnowledgeReviews([candidate([event("p", "practice_completed"), event("m", "material_available"), event("u", "assessed_incorrect")])], now), []);
  const report = candidate([event("s", "self_report_struggling")]);
  const result = suggestKnowledgeReviews([report], now); assert.equal(result.length, 1); assert.equal(result[0].basis, "self_report"); assert.equal(result[0].signalEventId, "s");
  assert.equal(result[0].evidence.id, "e");
  assert.deepEqual(suggestKnowledgeReviews([{ ...report, association: null }, { ...report, evidence: [] }], now), []);
});
test("clearing a self-report preserves history and never changes mastery or verified incorrect evidence", () => {
  const report = event("s", "self_report_struggling"), clear = event("c", "self_report_resolved", "2026-10-21T11:00:00Z");
  assert.equal(deriveKnowledgeProgress([report]).needsReview, true);
  assert.equal(deriveKnowledgeProgress([report, clear]).needsReview, false);
  assert.equal(deriveKnowledgeProgress([report, clear]).status, "not_assessed");
  assert.deepEqual(suggestKnowledgeReviews([candidate([report, clear])], now), []);
  const incorrect = event("i", "assessed_incorrect", "2026-10-20T13:00:00Z", true);
  assert.equal(suggestKnowledgeReviews([candidate([report, incorrect, clear])], now)[0].basis, "verified_assessment");
  assert.equal(deriveKnowledgeProgress([incorrect, clear]).needsReview, true);
});
test("later verified success clears prior assessment review; later explicit difficulty can reintroduce it", () => {
  const failed = event("i", "assessed_incorrect", "2026-10-20T12:00:00Z", true), passed = event("c", "assessed_correct", "2026-10-20T14:00:00Z", true);
  assert.deepEqual(suggestKnowledgeReviews([candidate([failed, passed])], now), []);
  const report = event("s", "self_report_struggling", "2026-10-20T16:00:00Z");
  assert.equal(suggestKnowledgeReviews([candidate([passed, report])], now)[0].basis, "self_report");
});
test("review ranking is deterministic, bounded, source-backed and ignores invalid or future signals", () => {
  const candidates = Array.from({ length: 8 }, (_, i) => candidate([event(`s${i}`, "self_report_struggling")], `c${i}`));
  assert.equal(suggestKnowledgeReviews(candidates, now).length, 3);
  assert.deepEqual(suggestKnowledgeReviews(candidates, now), suggestKnowledgeReviews([...candidates].reverse(), now));
  assert.deepEqual(suggestKnowledgeReviews([candidate([event("bad", "self_report_struggling", "invalid"), event("future", "self_report_struggling", "2030-01-01T00:00:00Z")])], now), []);
  assert.match(knowledgeDeadlineReason("2026-10-22T12:00:00Z", now), /48 hours/);
  assert.match(knowledgeDeadlineReason("2026-10-20T12:00:00Z", now), /past due/);
  assert.match(knowledgeDeadlineReason(null, now), /No due date/);
});
