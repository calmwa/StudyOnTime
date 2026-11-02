import type { KnowledgeProgressEvent } from "./knowledge-mirror-progress";
export interface ReviewEvidence { id: string; documentId: string; documentName: string; hash: string; page: number; quote: string; sourceUrl: string; }
export interface ReviewCandidate { id: string; name: string; events: KnowledgeProgressEvent[]; evidence: ReviewEvidence[]; association: "instructions" | "linked_source" | null; }
export interface KnowledgeReviewSuggestion { conceptId: string; name: string; reason: string; signalEventId: string; signalOccurredAt: string; basis: "self_report" | "verified_assessment"; association: string; evidence: ReviewEvidence; }
/** Suggestions require meaningful negative evidence plus explicit assignment
 * relevance. Questions, study minutes, practice alone and graph edges are absent. */
export function suggestKnowledgeReviews(candidates: ReviewCandidate[], now: Date): KnowledgeReviewSuggestion[] {
  return candidates.flatMap(candidate => {
    if (!candidate.association || !candidate.evidence.length) return [];
    const events = [...new Map(candidate.events.filter(event => Number.isFinite(Date.parse(event.occurredAt)) && Date.parse(event.occurredAt) <= now.getTime()).map(event => [event.id, event])).values()].sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt) || a.id.localeCompare(b.id));
    const assessment = events.filter(event => event.verified && ["assessed_correct", "assessed_incorrect"].includes(event.kind)).at(-1);
    const report = events.filter(event => ["self_report_struggling", "self_report_resolved"].includes(event.kind)).at(-1);
    const signal = assessment?.kind === "assessed_incorrect" ? assessment : report?.kind === "self_report_struggling" && (!assessment || Date.parse(report.occurredAt) >= Date.parse(assessment.occurredAt)) ? report : null;
    if (!signal) return [];
    return [{ conceptId: candidate.id, name: candidate.name, reason: signal.kind === "self_report_struggling" ? "You reported difficulty with this concept. This is your self-report, not an assessment of understanding." : "Your latest verified assessment for this concept was incorrect. Review its source before trying again.", signalEventId: signal.id, signalOccurredAt: signal.occurredAt, basis: signal.kind === "self_report_struggling" ? "self_report" as const : "verified_assessment" as const,
      association: candidate.association === "instructions" ? "The concept is explicitly mentioned in this assignment's title or instructions; check the instructions for what is required." : "Its source is linked from this assignment's instructions. The link does not confirm that this particular topic is required.", evidence: candidate.evidence[0] }];
  }).sort((a, b) => (a.basis === b.basis ? 0 : a.basis === "verified_assessment" ? -1 : 1) || Date.parse(b.signalOccurredAt) - Date.parse(a.signalOccurredAt) || a.conceptId.localeCompare(b.conceptId)).slice(0, 3);
}
export function knowledgeDeadlineReason(dueAt: string | null, now: Date) {
  if (!dueAt || !Number.isFinite(Date.parse(dueAt))) return "No due date provided; choose when to review.";
  const remaining = Date.parse(dueAt) - now.getTime();
  return remaining < 0 ? "This assignment is past due and still marked unfinished." : remaining <= 48 * 60 * 60_000 ? "This assignment is due within 48 hours." : "Review alongside this assignment's upcoming deadline.";
}
