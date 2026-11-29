import { buildStudentLearningContext, validateStudentLearningScope, type StudentLearningContextInput } from "./student-learning-context";
import { readStudyMemoryControls } from "./study-memory";
import { readStudyPreferences } from "./study-preferences";
import type { StudentMemoryView } from "./study-memory-contract";

/** Explicit, bounded inspection. The raw builder stays an evidence projection;
 * student exclusions affect private teaching, not canonical scoring/profile. */
export async function inspectStudentMemory(input: StudentLearningContextInput): Promise<StudentMemoryView | null> {
  const [controls, preferences, result] = await Promise.all([
    readStudyMemoryControls(input.userId, input.courseId), readStudyPreferences(input.userId), buildStudentLearningContext(input),
  ]);
  if (!controls || !preferences) return null;
  if (result.status !== "ready") {
    if (result.status !== "unavailable" || result.reason !== "disabled" || !await validateStudentLearningScope(input)) return null;
    return { controls, preferences, observedAt: new Date().toISOString(), learningStatus: "disabled", omissions: ["knowledge_mirror_disabled"], truncated: false, concepts: [] };
  }
  const context = result.context;
  const view: StudentMemoryView = {
    controls, preferences, observedAt: context.observedAt, learningStatus: "ready", omissions: context.omissions, truncated: context.truncated,
    concepts: context.concepts.map(concept => {
      const difficulty = context.difficulty.find(row => row.conceptId === concept.id);
      return { id: concept.id, name: concept.name, category: concept.provisionalCategory, basis: concept.categoryBasis,
        usedForTeaching: controls.integrity === "ready" && !controls.excludedConceptIds.includes(concept.id) && Boolean(concept.distinctItems || difficulty),
        reason: concept.practiceReason, distinctItems: concept.distinctItems, incompleteItems: concept.incompleteItems, latestPracticeAt: concept.latestPracticeAt,
        difficulty: difficulty ? { active: difficulty.active, occurredAt: difficulty.occurredAt } : null,
        practice: context.practice.filter(attempt => attempt.criteria.some(criterion => criterion.conceptId === concept.id)).map(attempt => {
          const criteria = attempt.criteria.filter(row => row.conceptId === concept.id);
          return { occurredAt: attempt.occurredAt, earnedPoints: criteria.reduce((sum, row) => sum + row.earnedPoints, 0), possiblePoints: criteria.reduce((sum, row) => sum + row.possiblePoints, 0), assignmentRelation: attempt.assignmentRelation,
            work: attempt.work ? { revision: attempt.work.revision, recordedAt: attempt.work.recordedAt, authorship: attempt.work.authorship,
              assistance: attempt.work.assistance, helpKinds: [...attempt.work.helpKinds], followUp: attempt.work.followUp, truncated: attempt.work.truncated,
              steps: attempt.work.steps.filter(step => step.conceptId === concept.id).map(step => ({ text: step.text, truncated: step.truncated })) } : null };
        }),
        sources: context.evidence.filter(row => row.conceptId === concept.id).map(row => ({ documentId: row.documentId, hash: row.hash, page: row.page, name: context.sources.find(source => source.id === row.documentId)!.name })),
      };
    }),
  };
  const current = await readStudyMemoryControls(input.userId, input.courseId);
  return current?.revision === controls.revision && current.integrity === controls.integrity ? view : null;
}
