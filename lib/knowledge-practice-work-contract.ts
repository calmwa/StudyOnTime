/** Authored work is a retrospective student report, never a scoring rule. */
export const PRACTICE_WORK_LIMITS = { steps: 8, stepCharacters: 600, revisions: 20 } as const;
export type PracticeAssistance = "unknown" | "independent" | "assisted";
export type PracticeHelpKind = "ai" | "person" | "materials";
export interface PracticeWorkInput {
  steps: { criterionId: string; text: string }[];
  assistance: PracticeAssistance;
  helpKinds: PracticeHelpKind[];
  previousAttemptId: string | null;
}
export interface PracticeWorkView {
  revision: number;
  current: null | (PracticeWorkInput & { authorship: "student_report_after_submission"; recordedAt: string; previousAttemptUnavailable: boolean });
  revisions: { revision: number; recordedAt: string }[];
}
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const keys = (v: Record<string, unknown>, expected: string[]) => Object.keys(v).sort().join() === [...expected].sort().join();
export const practiceAttemptId = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
export function parsePracticeWork(input: unknown): PracticeWorkInput | null {
  if (!object(input) || !keys(input, ["steps", "assistance", "helpKinds", "previousAttemptId"]) ||
    !Array.isArray(input.steps) || input.steps.length > PRACTICE_WORK_LIMITS.steps ||
    typeof input.assistance !== "string" || !["unknown", "independent", "assisted"].includes(input.assistance) ||
    !Array.isArray(input.helpKinds) || input.helpKinds.length > 3 || new Set(input.helpKinds).size !== input.helpKinds.length ||
    input.helpKinds.some(kind => !["ai", "person", "materials"].includes(kind)) ||
    (input.assistance === "assisted" ? !input.helpKinds.length : !!input.helpKinds.length) ||
    input.previousAttemptId !== null && !practiceAttemptId(input.previousAttemptId)) return null;
  for (const step of input.steps) if (!object(step) || !keys(step, ["criterionId", "text"]) ||
    typeof step.criterionId !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,190}$/.test(step.criterionId) ||
    typeof step.text !== "string" || !step.text.trim() || step.text.length > PRACTICE_WORK_LIMITS.stepCharacters || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(step.text)) return null;
  return { steps: input.steps.map(step => ({ criterionId: step.criterionId, text: step.text.trim() })),
    assistance: input.assistance as PracticeAssistance, helpKinds: [...input.helpKinds].sort() as PracticeHelpKind[], previousAttemptId: input.previousAttemptId as string | null };
}
export type PracticeWorkMutation = { attemptId: string; requestId: string; revision: number } &
  ({ action: "save"; work: PracticeWorkInput } | { action: "delete" });
export function parsePracticeWorkMutation(input: unknown): PracticeWorkMutation | null {
  if (!object(input) || !keys(input, input.action === "save" ? ["attemptId", "requestId", "revision", "action", "work"] : ["attemptId", "requestId", "revision", "action"]) ||
    !practiceAttemptId(input.attemptId) || typeof input.requestId !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(input.requestId) ||
    !Number.isSafeInteger(input.revision) || Number(input.revision) < 0 || Number(input.revision) > 1_000_000_000) return null;
  const base = { attemptId: input.attemptId, requestId: input.requestId.toLowerCase(), revision: Number(input.revision) };
  if (input.action === "delete") return { ...base, action: "delete" };
  const work = input.action === "save" ? parsePracticeWork(input.work) : null;
  return work ? { ...base, action: "save", work } : null;
}
