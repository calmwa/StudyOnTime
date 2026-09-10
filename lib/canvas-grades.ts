export interface CanvasGradeFields {
  apply_assignment_group_weights?: boolean;
  hide_final_grades?: boolean;
  enrollments?: {
    type: string;
    enrollment_state?: string;
    computed_current_score?: number | null;
    computed_current_grade?: string | null;
  }[];
}

/** Use only the requesting student's published current totals, never final/unposted totals. */
export function canvasCourseGrade(course: CanvasGradeFields) {
  const weighted = typeof course.apply_assignment_group_weights === "boolean" ? course.apply_assignment_group_weights : null;
  const unavailable = { currentGrade: null, canvasCurrentGrade: null, canvasGradeStatus: "unavailable" as "available" | "unavailable" | "hidden", applyAssignmentGroupWeights: weighted };
  if (course.hide_final_grades === true) return { ...unavailable, canvasGradeStatus: "hidden" as const };
  const students = (course.enrollments || []).filter(enrollment =>
    ["student", "StudentEnrollment"].includes(enrollment.type) &&
    (!enrollment.enrollment_state || enrollment.enrollment_state === "active"));
  if (!students.length) return unavailable;
  const scores = students.map(enrollment => typeof enrollment.computed_current_score === "number" && Number.isFinite(enrollment.computed_current_score) ? enrollment.computed_current_score : null);
  // Conflicting totals from multiple sections need an explicit upstream answer.
  if (!scores.every(score => score === scores[0])) return unavailable;
  const letters = students.map(enrollment => typeof enrollment.computed_current_grade === "string" && enrollment.computed_current_grade.trim() ? enrollment.computed_current_grade.trim() : null);
  const letter = letters.every(value => value === letters[0]) ? letters[0] : null;
  return { currentGrade: scores[0], canvasCurrentGrade: letter,
    canvasGradeStatus: scores[0] !== null || letter !== null ? "available" as const : "unavailable" as const,
    applyAssignmentGroupWeights: weighted };
}

export interface CanvasSubmissionFields {
  omit_from_final_grade?: boolean;
  grading_type?: string;
  submission?: { submitted_at?: string | null; workflow_state?: string; excused?: boolean } | null;
}

export function canvasAssignmentStatus(assignment: CanvasSubmissionFields) {
  const submission = assignment.submission;
  return {
    ...(submission && ("submitted_at" in submission || "workflow_state" in submission)
      ? { isSubmitted: Boolean(submission.submitted_at) || ["submitted", "pending_review", "graded"].includes(submission.workflow_state || "") } : {}),
    ...(submission && typeof submission.excused === "boolean" ? { isExcused: submission.excused } : {}),
    ...("omit_from_final_grade" in assignment || "grading_type" in assignment
      ? { omitFromFinalGrade: assignment.omit_from_final_grade === true || assignment.grading_type === "not_graded" } : {}),
  };
}
