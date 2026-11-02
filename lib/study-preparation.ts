import { assignmentOverview } from "./assignment-overview";
import type { StudyContext } from "./study-workspace";

export interface StudyPreparation {
  instructions: string;
  suggestedSourceIds: string[];
  questions: { label: string; query: string }[];
}

/** Prepare a starting point from existing course evidence, without generation
 * or a write. Saved source choices, including an empty choice, take precedence. */
export function prepareStudyAssignment(context: StudyContext): StudyPreparation {
  const overview = assignmentOverview({ ...context.assignment, points_possible: 0 });
  const suggestedSourceIds = [...new Set((context.suggestions || [])
    .filter(suggestion => context.sources.some(source => source.id === suggestion.documentId && source.hash === suggestion.hash))
    .map(suggestion => suggestion.documentId))].slice(0, 3);
  const topic = context.assignment.name.slice(0, 300);
  return {
    instructions: overview.summary,
    suggestedSourceIds,
    questions: [
      { label: "Help me get started", query: `How should I start ${topic}? Use the assignment instructions and selected lectures. Separate actual requirements from suggested study steps and identify missing evidence.` },
      { label: "Explain the key concept", query: `Explain a key concept in the selected lectures that is relevant to ${topic}. Cite the supporting passage and distinguish general explanation from course facts.` },
      { label: "What should I review?", query: `Which passages in the selected lectures should I review for ${topic}, and why? Cite the pages and do not invent required reading.` },
    ],
  };
}

export function startingStudySources(context: StudyContext): string[] {
  const saved = context.state.sourceIds.filter(id => context.sources.some(source => source.id === id));
  if (context.state.revision !== 0 || context.state.messages.length || context.state.sourceIds.length) return saved;
  return context.preparation?.suggestedSourceIds.filter(id => context.sources.some(source => source.id === id)) || [];
}
