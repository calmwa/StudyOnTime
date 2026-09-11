import test from "node:test";
import assert from "node:assert/strict";
import { latePolicyExcerpts } from "../lib/course-policies.ts";
import { assignmentGradeShare, assignmentPointsLabel } from "../lib/assignment-overview.ts";
test("late policy preserves exceptions and excludes unrelated sections", () => {
  assert.equal(latePolicyExcerpts("Arriving late may affect attendance.").length, 0);
  const [excerpt] = latePolicyExcerpts("Attendance\nLate Submission:\n20% per day, up to 3 days.\nExams and Make-Ups:\nOther rules");
  assert.match(excerpt, /up to 3 days/); assert.doesNotMatch(excerpt, /Other rules/);
  assert.match(latePolicyExcerpts("Assignment Due Dates and Grace Period\n48 hours for labs; not final exams.\nDrop Rule\nLowest score dropped")[0], /not final exams/);
});
test("missing Canvas points are distinct from an explicit zero", () => {
  assert.equal(assignmentPointsLabel({points_possible:0,points_possible_known:false}), "Points not specified");
  assert.equal(assignmentPointsLabel({points_possible:0,points_possible_known:true}), "0 pts");
  assert.match(assignmentGradeShare({id:"x",name:"Reading",points_possible:0,points_possible_known:false},[]), /not specified/);
});
