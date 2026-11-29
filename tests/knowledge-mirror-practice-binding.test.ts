import test from "node:test";
import assert from "node:assert/strict";
import { bindReviewedPracticeQuestion } from "../lib/knowledge-mirror-practice-binding.ts";
import { publicPracticePresentation } from "../lib/knowledge-mirror-practice-package.ts";
import { bindingFixture } from "./fixtures/knowledge-practice-binding.ts";

test("bound practice drafts preserve reviewed content and require separate approval", () => {
  const fixture = bindingFixture(), before = structuredClone(fixture);
  const result = bindReviewedPracticeQuestion(fixture.question, fixture.snapshot);
  assert.equal(result.status, "ready"); if (result.status !== "ready") return;
  assert.equal(result.approval, "pending");
  assert.equal(result.packet.rubric.userId, fixture.snapshot.userId);
  assert.equal(result.packet.rubric.assignmentId, fixture.snapshot.assignmentId);
  assert.deepEqual(result.packet.rubric.criteria, [{ id: "answer", outcomeId: fixture.question.id, conceptId: fixture.snapshot.nodes[0].id, evidenceId: fixture.snapshot.evidence[0].id, points: 1, rule: { kind: "choice", options: ["a", "b"], correct: "a" } }]);
  assert.deepEqual(result.packet.review, fixture.question.review);
  assert.equal(result.packet.review.approvalId, undefined); assert.equal(result.packet.review.reviewerId, undefined);
  const presentation = publicPracticePresentation(result.packet);
  assert.equal(presentation.questions[0].prompt, fixture.question.question);
  assert.deepEqual(presentation.questions[0].options, fixture.question.options);
  assert.doesNotMatch(JSON.stringify(presentation), /"correct"|fixture-student|fictional-key-review/);
  assert.deepEqual(bindReviewedPracticeQuestion(fixture.question, fixture.snapshot), result);
  const reordered = { ...fixture.question, source: { quote: fixture.question.source.quote, page: 3, hash: fixture.question.source.hash }, review: { reviewedAt: fixture.question.review.reviewedAt, reference: fixture.question.review.reference } };
  assert.deepEqual(bindReviewedPracticeQuestion(reordered, fixture.snapshot), result, "JSON field order cannot change identity");
  assert.deepEqual(fixture, before);
  result.packet.presentation.prompts[0].options![0].label = "Changed output";
  assert.deepEqual(fixture, before, "output cannot mutate reviewed input");
});

test("binding rejects missing, foreign, wrong-page, stale and ambiguous evidence", () => {
  const { question, snapshot } = bindingFixture();
  const expectBlocked = (scope: unknown, reason: string) => assert.deepEqual(bindReviewedPracticeQuestion(question, scope), { status: "blocked", reason, approval: "pending" });
  expectBlocked({ ...snapshot, sourceHash: "d".repeat(64) }, "source_version_mismatch");
  expectBlocked({ ...snapshot, truncated: true }, "incomplete_snapshot");
  expectBlocked({ ...snapshot, nodes: [] }, "supporting_evidence_missing");
  expectBlocked({ ...snapshot, evidence: [] }, "supporting_evidence_missing");
  for (const change of [{ documentId: "foreign-document" }, { hash: "d".repeat(64) }, { page: 4 }, { conceptId: null }, { quote: "Force is an important topic in this course." }, { quote: "force is a push or pull acting on an object." }]) {
    expectBlocked({ ...snapshot, evidence: [{ ...snapshot.evidence[0], ...change }] }, "supporting_evidence_missing");
  }
  expectBlocked({ ...snapshot, evidence: [...snapshot.evidence, { ...snapshot.evidence[0], id: "e".repeat(64) }] }, "ambiguous_evidence");
  expectBlocked({ ...snapshot, evidence: [snapshot.evidence[0], snapshot.evidence[0]] }, "invalid_snapshot");
  expectBlocked({ ...snapshot, nodes: [...snapshot.nodes, snapshot.nodes[0]] }, "invalid_snapshot");
});

test("reviewed quotation matching normalizes whitespace without changing authored wording", () => {
  const { question, snapshot } = bindingFixture();
  snapshot.evidence[0].quote = "Force is a push or pull  acting on an object.";
  const result = bindReviewedPracticeQuestion(question, snapshot);
  assert.equal(result.status, "ready"); if (result.status !== "ready") return;
  assert.equal(result.binding.reviewedQuote, question.source.quote);
  assert.equal(result.binding.evidenceQuote, snapshot.evidence[0].quote);
  assert.equal(result.packet.presentation.prompts[0].prompt, question.question);
});

test("changed key, prompt, options or canonical scope create new immutable IDs", () => {
  const { question, snapshot } = bindingFixture();
  const original = bindReviewedPracticeQuestion(question, snapshot); assert.equal(original.status, "ready"); if (original.status !== "ready") return;
  for (const draft of [{ ...question, correctOptionId: "b" }, { ...question, question: "Updated fictional question?" }, { ...question, options: [...question.options].reverse() }]) {
    const result = bindReviewedPracticeQuestion(draft, snapshot); assert.equal(result.status, "ready"); if (result.status !== "ready") continue;
    assert.notEqual(result.packet.rubric.id, original.packet.rubric.id); assert.notEqual(result.packet.rubric.itemVersion, original.packet.rubric.itemVersion);
  }
  for (const changes of [{ userId: "other-student" }, { courseId: "other-course" }, { assignmentId: "other-assignment" }]) {
    const result = bindReviewedPracticeQuestion(question, { ...snapshot, ...changes }); assert.equal(result.status, "ready"); if (result.status !== "ready") continue;
    assert.notEqual(result.packet.rubric.id, original.packet.rubric.id);
  }
});

test("malformed inputs and reviewer authority injection cannot produce packages", () => {
  const { question, snapshot } = bindingFixture();
  for (const invalid of [null, [], {}, { ...question, reviewerId: "injected-owner" }, { ...question, correctOptionId: "missing" }, { ...question, source: { ...question.source, quote: "short" } }, { ...question, review: { ...question.review, reviewedAt: "2026-02-30T00:00:00.000Z" } }, { ...question, review: { ...question.review, approvalId: "forged" } }, { ...question, options: [question.options[0], question.options[0]] }]) {
    assert.equal(bindReviewedPracticeQuestion(invalid, snapshot).status, "blocked");
  }
  for (const invalid of [null, [], {}, { ...snapshot, assignmentId: "../escape" }, { ...snapshot, ownerApproved: true }, { ...snapshot, nodes: Array(201).fill(snapshot.nodes[0]) }, { ...snapshot, evidence: Array(601).fill(snapshot.evidence[0]) }]) {
    assert.deepEqual(bindReviewedPracticeQuestion(question, invalid), { status: "blocked", reason: "invalid_snapshot", approval: "pending" });
  }
});
