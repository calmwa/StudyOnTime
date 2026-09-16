import test from "node:test";
import assert from "node:assert/strict";
import { assignmentStatus, assignmentGradeShare, assignmentOverview } from "../lib/assignment-overview.ts";

const assignment = { id: "a", name: "Essay", points_possible: 20, due_at: "2020-01-01" };
test("past deadlines are overdue only for outstanding work", () => {
  assert.equal(assignmentStatus(assignment), "Overdue");
  assert.equal(assignmentStatus({ ...assignment, is_submitted: true }), "Submitted — awaiting grade");
  assert.equal(assignmentStatus({ ...assignment, is_excused: true }), "Excused");
  assert.equal(assignmentStatus({ ...assignment, is_graded: true }), "Graded");
  assert.equal(assignmentStatus({ ...assignment, is_completed_locally: true }), "Marked done");
  assert.equal(assignmentStatus({ ...assignment, is_completed_locally: true, is_submitted: true }), "Submitted — awaiting grade");
  assert.equal(assignmentStatus({ ...assignment, due_at: null }), "Not submitted");
});
test("grade shares distinguish weighted and points courses and exclusions", () => {
  const categories = [{ weight: 40, assignments: [assignment, { ...assignment, id: "b", points_possible: 80 }] }, { weight: 60, assignments: [{ ...assignment, id: "c", points_possible: 100 }] }];
  assert.equal(assignmentGradeShare(assignment, categories, true), "8% estimated course weight");
  assert.equal(assignmentGradeShare(assignment, categories, false), "10% estimated course weight");
  assert.match(assignmentGradeShare({ ...assignment, points_possible: 0 }, categories, true), /0 base points/);
  assert.equal(assignmentGradeShare({ ...assignment, omit_from_final_grade: true }, categories), "Not counted toward grade");
  assert.match(assignmentGradeShare(assignment, []), /Unavailable/);
});
test("overview extracts requirements without inventing missing instructions", () => {
  const result = assignmentOverview({ ...assignment, description: '<script>alert(1)</script><p>Welcome.</p><p>Write an essay &amp; include three references.</p><p>Submit a PDF.</p>' });
  assert.equal(result.summary, "Write an essay & include three references. Submit a PDF.");
  assert.doesNotMatch(result.text, /alert|<script>/);
  assert.match(assignmentOverview(assignment).summary, /No assignment instructions/);
});
