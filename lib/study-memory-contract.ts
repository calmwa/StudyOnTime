import type { StudyPreferencesView } from "./study-preferences-contract";
import type { StudentPracticeWork } from "./student-practice-context";

export const STUDY_GOALS = { understand_concepts: "Understand concepts", practice_problem_solving: "Practice solving problems", review: "Review what I have studied" } as const;
export type StudyGoal = keyof typeof STUDY_GOALS;
export const STUDY_MEMORY_MAX_EXCLUSIONS = 100;
export interface StudyMemoryChoices { goal: StudyGoal | null; excludedConceptIds: string[]; usePracticeWork: boolean; useAcademicEvidence: boolean }
export interface StudyMemoryControls extends StudyMemoryChoices { revision: number; integrity: "ready" | "reset_required" }
export type StudyMemoryChange = { action: "goal"; goal: StudyGoal | null } | { action: "exclude" | "include"; conceptId: string } | { action: "practice_work" | "academic_evidence"; enabled: boolean } | { action: "reset" };
export const memoryIdentifier = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,190}$/.test(v);
export const memoryConceptId = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
export const memoryRevision = (v: unknown): v is number => Number.isSafeInteger(v) && Number(v) >= 0 && Number(v) <= 1_000_000_000;
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
export const studyGoal = (v: unknown): v is StudyGoal | null => v === null || typeof v === "string" && Object.hasOwn(STUDY_GOALS, v);
export function parseStudyMemoryChoices(v: unknown): StudyMemoryChoices | null {
  if (!record(v) || !["excludedConceptIds,goal", "excludedConceptIds,goal,usePracticeWork", "excludedConceptIds,goal,useAcademicEvidence,usePracticeWork"].includes(Object.keys(v).sort().join()) ||
    Object.hasOwn(v, "usePracticeWork") && typeof v.usePracticeWork !== "boolean" || !studyGoal(v.goal) ||
    Object.hasOwn(v, "useAcademicEvidence") && typeof v.useAcademicEvidence !== "boolean" ||
    !Array.isArray(v.excludedConceptIds) || v.excludedConceptIds.length > STUDY_MEMORY_MAX_EXCLUSIONS ||
    !v.excludedConceptIds.every(memoryConceptId) || new Set(v.excludedConceptIds).size !== v.excludedConceptIds.length) return null;
  return { goal: v.goal, excludedConceptIds: [...v.excludedConceptIds].sort(), usePracticeWork: v.usePracticeWork === true, useAcademicEvidence: v.useAcademicEvidence === true };
}
export function parseStudyMemoryChange(v: unknown): StudyMemoryChange | null {
  if (!record(v)) return null;
  const keys = Object.keys(v).sort().join();
  if (keys === "action" && v.action === "reset") return { action: "reset" };
  if (keys === "action,goal" && v.action === "goal" && studyGoal(v.goal)) return { action: "goal", goal: v.goal };
  if (keys === "action,enabled" && (v.action === "practice_work" || v.action === "academic_evidence") && typeof v.enabled === "boolean") return { action: v.action, enabled: v.enabled };
  if (keys === "action,conceptId" && (v.action === "exclude" || v.action === "include") && memoryConceptId(v.conceptId)) return { action: v.action, conceptId: v.conceptId };
  return null;
}

export interface StudentMemoryView {
  controls: StudyMemoryControls;
  preferences: StudyPreferencesView;
  observedAt: string;
  learningStatus: "ready" | "disabled";
  omissions: string[];
  truncated: boolean;
  concepts: {
    id: string; name: string; usedForTeaching: boolean;
    category: "practice_strength" | "review" | "building_evidence" | "not_assessed";
    basis: "self_report" | "practice" | "none"; reason: string;
    distinctItems: number; incompleteItems: number; latestPracticeAt: string | null;
    difficulty: null | { active: boolean; occurredAt: string };
    practice: { occurredAt: string; earnedPoints: number; possiblePoints: number; assignmentRelation: "current_assignment" | "other_assignment_same_course" | "course_context";
      work: null | (Omit<StudentPracticeWork, "steps"> & { steps: { text: string; truncated: boolean }[] }) }[];
    sources: { documentId: string; hash: string; page: number; name: string }[];
  }[];
}
