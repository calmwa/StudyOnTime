export type StudyAnswerDepth = "quick" | "lesson";
export interface StudyPreferences {
  defaultDepth: StudyAnswerDepth;
  explanationStyle: "direct" | "step_by_step";
  examples: "when_useful" | "prefer_examples";
}
export interface StudyPreferencesView { revision: number; preferences: StudyPreferences | null; provenance: "student_selected" | "not_set" }
export const DEFAULT_STUDY_PREFERENCES: StudyPreferences = { defaultDepth: "quick", explanationStyle: "direct", examples: "when_useful" };
const object = (v: unknown): v is Record<string,unknown> => !!v && typeof v === "object" && !Array.isArray(v);
export function parseStudyPreferences(value: unknown): StudyPreferences | null {
  if (!object(value) || Object.keys(value).sort().join() !== "defaultDepth,examples,explanationStyle" ||
    !["quick","lesson"].includes(value.defaultDepth as string) || !["direct","step_by_step"].includes(value.explanationStyle as string) ||
    !["when_useful","prefer_examples"].includes(value.examples as string)) return null;
  return { defaultDepth: value.defaultDepth as StudyAnswerDepth, explanationStyle: value.explanationStyle as StudyPreferences["explanationStyle"], examples: value.examples as StudyPreferences["examples"] };
}
