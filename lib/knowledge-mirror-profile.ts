import type { AssessmentResult } from "./knowledge-mirror-assessment";
import type { KnowledgeProgressEvent } from "./knowledge-mirror-progress";

type Scored = Extract<AssessmentResult, { status: "scored" }>;
type ProfileAttempt = { id: string; createdAt: string; result: Scored };
type ProfileGraph = {
  nodes: { id: string; name: string }[];
  evidence: { id: string; conceptId: string | null }[];
  events: (KnowledgeProgressEvent & { conceptId: string })[];
  truncated: boolean;
};
export type KnowledgeProfileCategory = "practice_strength" | "review" | "building_evidence" | "not_assessed";

/** StudyOnTime adaptation, not a fitted ability model. Counts the latest attempt
 * per distinct item, across rubric versions, then considers at most three recent
 * fully answered items per concept. Reads only current-source projections. */
export function deriveKnowledgeProfile(graph: ProfileGraph, history: { attempts: ProfileAttempt[]; truncated: boolean }) {
  const evidence = new Map(graph.evidence.map(row => [row.id, row.conceptId]));
  const attempts = [...new Map(history.attempts.filter(row => Number.isFinite(Date.parse(row.createdAt)))
    .map(row => [row.id, row])).values()]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id.localeCompare(a.id));
  const concepts = graph.nodes.map(node => {
    const items = new Set<string>();
    const recent: { fullMarks: boolean; occurredAt: string; attemptId: string; evidenceIds: string[] }[] = [];
    let incompleteItems = 0;
    for (const attempt of attempts) {
      const criteria = attempt.result.criteria.filter(row => row.conceptId === node.id);
      if (!criteria.length || items.has(attempt.result.itemId) || criteria.some(row => evidence.get(row.evidenceId) !== node.id)) continue;
      items.add(attempt.result.itemId);
      // A skipped part is missing evidence, not an incorrect answer.
      if (criteria.some(row => !row.answered)) { incompleteItems++; continue; }
      recent.push({ fullMarks: criteria.every(row => row.earnedPoints === row.possiblePoints), occurredAt: attempt.createdAt,
        attemptId: attempt.id, evidenceIds: [...new Set(criteria.map(row => row.evidenceId))] });
    }
    const window = recent.slice(0, 3);
    const selfReport = graph.events.filter(event => event.conceptId === node.id &&
      ["self_report_struggling", "self_report_resolved"].includes(event.kind) && Number.isFinite(Date.parse(event.occurredAt)))
      .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt) || b.id.localeCompare(a.id))[0];
    const reportedDifficulty = selfReport?.kind === "self_report_struggling";
    const category: KnowledgeProfileCategory = reportedDifficulty || window[0]?.fullMarks === false ? "review"
      : window.length === 3 && window.every(item => item.fullMarks) ? "practice_strength"
      : items.size ? "building_evidence" : "not_assessed";
    const practiceReason = !window.length ? "No fully answered reviewed practice items for this concept."
      : !window[0].fullMarks ? "The latest fully answered practice item lost points. Review it, then try another item."
      : window.length === 3 && window.every(item => item.fullMarks) ? "Full marks on the three most recent distinct, fully answered practice items."
      : "Recent correct practice is encouraging; more varied evidence is needed before highlighting a strength.";
    return { conceptId: node.id, name: node.name, category, reason: practiceReason,
      reportedDifficulty, selfReportOccurredAt: reportedDifficulty ? selfReport.occurredAt : null,
      distinctItems: items.size, fullyAnsweredItems: recent.length, incompleteItems,
      recentCorrectItems: window.filter(item => item.fullMarks).length, recentItems: window.length,
      latestPracticeAt: window[0]?.occurredAt || null,
      practiceEvidence: window.map(({ attemptId, evidenceIds, occurredAt, fullMarks }) => ({ attemptId, evidenceIds, occurredAt, fullMarks })) };
  });
  return { policy: "recent-reviewed-practice-v1", provisional: true,
    truncated: graph.truncated || history.truncated, concepts,
    counts: {
      practice_strength: concepts.filter(row => row.category === "practice_strength").length,
      review: concepts.filter(row => row.category === "review").length,
      building_evidence: concepts.filter(row => row.category === "building_evidence").length,
      not_assessed: concepts.filter(row => row.category === "not_assessed").length,
    } };
}
export type KnowledgeProfile = ReturnType<typeof deriveKnowledgeProfile>;
