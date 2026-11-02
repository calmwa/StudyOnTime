import test from "node:test";
import assert from "node:assert/strict";
import { assignmentStatus } from "../lib/assignment-status.ts";

test("status keeps local completion, submission, grading and excusal distinct", () => {
  const unfinished = { is_submitted: 0, is_graded: false, is_excused: 0, is_completed_locally: false };
  assert.equal(assignmentStatus(unfinished).status, "unfinished");
  assert.equal(assignmentStatus(unfinished).eligibleForStudyRecommendation, true);
  for (const [field, status] of [["is_submitted", "submitted"], ["is_graded", "graded"], ["is_excused", "excused"], ["is_completed_locally", "completed_locally"]] as const) {
    const result = assignmentStatus({ ...unfinished, [field]: 1 });
    assert.equal(result.status, status);
    assert.equal(result.eligibleForStudyRecommendation, false);
  }
  assert.equal(assignmentStatus({ ...unfinished, is_completed_locally: true }).submitted, false);
  assert.equal(assignmentStatus({ is_excused: 1, is_submitted: 1, is_graded: 1 }).status, "excused");
});

test("missing or invalid status flags remain unknown", () => {
  const result = assignmentStatus({ is_submitted: null, is_graded: 2 });
  assert.equal(result.submitted, null);
  assert.equal(result.graded, null);
  assert.equal(result.status, "unknown");
});
