export type KnowledgeEventKind = "material_available" | "encountered" | "asked" | "explanation_requested" | "practice_completed" | "assessed_correct" | "assessed_incorrect" | "self_report_struggling" | "self_report_resolved";
export interface KnowledgeProgressEvent { id: string; kind: KnowledgeEventKind; occurredAt: string; verified: boolean; }
/** Evidence policy v1, replaceable without rewriting events. Verified assessment
 * producers are server-only and are not implemented by the Phase 1 client API. */
export function deriveKnowledgeProgress(input: KnowledgeProgressEvent[]) {
  const events = [...new Map(input.filter(event => Number.isFinite(Date.parse(event.occurredAt))).map(event => [event.id, event])).values()]
    .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt) || a.id.localeCompare(b.id));
  const assessment = events.filter(event => event.verified && ["assessed_correct", "assessed_incorrect"].includes(event.kind)).at(-1);
  const struggle = events.filter(event => ["self_report_struggling", "self_report_resolved"].includes(event.kind)).at(-1);
  const status = assessment ? assessment.kind === "assessed_correct" ? "demonstrated" : "developing"
    : events.some(event => event.kind === "practice_completed") ? "practicing"
    : events.some(event => ["encountered", "asked", "explanation_requested"].includes(event.kind)) ? "introduced" : "not_assessed";
  return { modelVersion: "evidence-v2", status, needsReview: assessment?.kind === "assessed_incorrect" || Boolean(struggle?.kind === "self_report_struggling" && (!assessment || Date.parse(struggle.occurredAt) >= Date.parse(assessment.occurredAt))),
    reason: assessment ? "Latest verified assessment evidence" : status === "practicing" ? "Recorded practice; understanding has not been assessed" : status === "introduced" ? "Recorded student interaction; understanding has not been assessed" : "Course material available; student exposure and understanding are not established",
    evidenceEventIds: assessment ? [assessment.id] : events.map(event => event.id),
  };
}
