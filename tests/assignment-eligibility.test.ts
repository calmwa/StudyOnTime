import assert from "node:assert/strict";
import test from "node:test";
import { categoryPriorityWeight, isActionableAssignment } from "../lib/assignment-eligibility.ts";
import { assignmentStatus } from "../lib/assignment-status.ts";

test("recommendations exclude graded, submitted, and excused assignments", () => {
  assert.equal(isActionableAssignment({ is_graded: true }), false);
  assert.equal(isActionableAssignment({ is_submitted: true }), false);
  assert.equal(isActionableAssignment({ is_excused: true }), false);
  assert.equal(isActionableAssignment({ omit_from_final_grade: true }), false);
  const omitted = { omit_from_final_grade: true, is_submitted: false };
  assert.equal(assignmentStatus(omitted).eligibleForStudyRecommendation, true, "grade omission does not establish study completion");
  assert.equal(isActionableAssignment({}), true);
});

test("priority falls back to points when assignment group weights are unavailable", () => {
  const categories = [{ weight: 0, assignments: [{ points_possible: 25 }] }, { weight: 0, assignments: [{ points_possible: 75 }] }];
  assert.deepEqual(categoryPriorityWeight(categories[0], categories), { percent: 25, basis: "points" });
  assert.deepEqual(categoryPriorityWeight(categories[1], categories, false), { percent: 75, basis: "points" });
});

test("explicit group weighting stays group-based when all weights are zero", () => {
  const categories = [{ weight: 0, assignments: [{ points_possible: 25 }] }, { weight: 0, assignments: [{ points_possible: 75 }] }];
  assert.deepEqual(categoryPriorityWeight(categories[0], categories, true), { percent: 0, basis: "group" });
});

test("point fallback excludes excused and omitted assignments", () => {
  const categories = [
    { weight: 0, assignments: [{ points_possible: 20, is_excused: true }, { points_possible: 30 }] },
    { weight: 0, assignments: [{ points_possible: 70, omit_from_final_grade: true }, { points_possible: 70 }] },
  ];
  assert.deepEqual(categoryPriorityWeight(categories[0], categories), { percent: 30, basis: "points" });
  assert.deepEqual(categoryPriorityWeight(categories[1], categories), { percent: 70, basis: "points" });
});
