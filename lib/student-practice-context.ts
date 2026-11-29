import type { PracticeAssistance, PracticeHelpKind, PracticeWorkView } from "./knowledge-practice-work-contract";

export const STUDENT_WORK_CONTEXT_LIMITS = Object.freeze({ reports: 3, steps: 3, stepCharacters: 160 });

/** Current retrospective reports, separate from the immutable scored answer.
 * Identifiers/revisions support server revalidation, never model authority. */
export interface StudentPracticeWork {
  revision: number;
  recordedAt: string;
  authorship: "student_report_after_submission";
  assistance: PracticeAssistance;
  helpKinds: PracticeHelpKind[];
  followUp: "not_reported" | "reported_earlier_same_course" | "unavailable";
  steps: { criterionId: string; conceptId: string; evidenceId: string; text: string; truncated: boolean }[];
  truncated: boolean;
}

export function projectStudentPracticeWork(view: PracticeWorkView | undefined,
  criteria: readonly { criterionId: string; conceptId: string; evidenceId: string }[]): StudentPracticeWork | null {
  const report = view?.current;
  if (!report) return null;
  const relevant = report.steps.flatMap(step => {
    const criterion = criteria.find(row => row.criterionId === step.criterionId);
    if (!criterion) return [];
    const normalized = step.text.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
    if (!normalized) return [];
    return [{ criterionId: criterion.criterionId, conceptId: criterion.conceptId, evidenceId: criterion.evidenceId,
      text: normalized.slice(0, STUDENT_WORK_CONTEXT_LIMITS.stepCharacters), truncated: normalized.length > STUDENT_WORK_CONTEXT_LIMITS.stepCharacters }];
  });
  const steps = relevant.slice(0, STUDENT_WORK_CONTEXT_LIMITS.steps);
  return {
    revision: view.revision, recordedAt: report.recordedAt, authorship: "student_report_after_submission",
    assistance: report.assistance, helpKinds: [...report.helpKinds],
    followUp: report.previousAttemptUnavailable ? "unavailable" : report.previousAttemptId ? "reported_earlier_same_course" : "not_reported",
    steps, truncated: relevant.length !== report.steps.length || relevant.length > steps.length || steps.some(step => step.truncated),
  };
}
