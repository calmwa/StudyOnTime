import test from "node:test";
import assert from "node:assert/strict";
import { canvasCourseGrade, canvasAssignmentStatus } from "../lib/canvas-grades.ts";

test("Canvas grade normalization preserves published zero and letters without substituting final totals", () => {
  assert.deepEqual(canvasCourseGrade({ apply_assignment_group_weights: false, enrollments: [{ type: "student", computed_current_score: 0, computed_current_grade: "F" }] }), {
    currentGrade: 0, canvasCurrentGrade: "F", canvasGradeStatus: "available", applyAssignmentGroupWeights: false,
  });
  const grade = canvasCourseGrade({ enrollments: [{ type: "teacher", computed_current_score: 100 }, { type: "student", computed_current_score: 87.67, computed_current_grade: "B+" }] });
  assert.equal(grade.currentGrade, 87.67);
  assert.equal(grade.canvasCurrentGrade, "B+");
  assert.equal(canvasCourseGrade({ enrollments: [{ type: "student", computed_current_score: null }] }).canvasGradeStatus, "unavailable");
});

test("hidden, absent and conflicting Canvas totals remain unavailable", () => {
  assert.equal(canvasCourseGrade({ hide_final_grades: true, enrollments: [{ type: "student", computed_current_score: 95 }] }).currentGrade, null);
  assert.equal(canvasCourseGrade({ hide_final_grades: true }).canvasGradeStatus, "hidden");
  assert.equal(canvasCourseGrade({}).canvasGradeStatus, "unavailable");
  assert.equal(canvasCourseGrade({ enrollments: [{ type: "student", computed_current_score: 90 }, { type: "student", computed_current_score: 80 }] }).canvasGradeStatus, "unavailable");
  assert.equal(canvasCourseGrade({ enrollments: [{ type: "student", computed_current_score: NaN }] }).currentGrade, null);
});

test("submission state handles offline grading and excused work without erasing omitted fields", () => {
  assert.deepEqual(canvasAssignmentStatus({ submission: { workflow_state: "graded", submitted_at: null, excused: true }, omit_from_final_grade: false }), { isSubmitted: true, isExcused: true, omitFromFinalGrade: false });
  assert.equal(canvasAssignmentStatus({ submission: { workflow_state: "pending_review" } }).isSubmitted, true);
  assert.equal(canvasAssignmentStatus({ submission: { workflow_state: "unsubmitted", submitted_at: null, excused: false } }).isSubmitted, false);
  assert.deepEqual(canvasAssignmentStatus({}), {});
  assert.deepEqual(canvasAssignmentStatus({ submission: null }), {});
  assert.equal(canvasAssignmentStatus({ grading_type: "not_graded" }).omitFromFinalGrade, true);
});
