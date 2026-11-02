import type { KnowledgeRelationType } from "./knowledge-mirror-types";

export const correctionTypes = ["prerequisite_of", "part_of", "related_to", "applied_in", "depends_on"] as const satisfies readonly KnowledgeRelationType[];
export type CorrectionAction = "propose_reverse" | `propose_${KnowledgeRelationType}`;
export const correctionActions: readonly string[] = ["propose_reverse", ...correctionTypes.map(type => `propose_${type}`)];
export const feedbackActions: readonly string[] = ["direction", "type", "unsupported", "clear", ...correctionActions];
export type RelationshipFeedbackAction = "direction" | "type" | "unsupported" | "clear" | CorrectionAction;
type Edge = { id: string; from: string; to: string; type: string };

export function feedbackLabel(kind: string) {
  if (kind === "propose_reverse") return "Proposed reversed direction · unreviewed";
  if (correctionActions.includes(kind)) return `Proposed ${kind.slice(8).replaceAll("_", " ")} · unreviewed`;
  return ({ direction: "Possible wrong direction", type: "Possible wrong relationship type", unsupported: "Source does not support this relationship", clear: "Report cleared" } as Record<string,string>)[kind] || kind;
}

/** Structural checks over the current bounded graph. They never establish source
 * support or semantic correctness and never approve a prerequisite. */
export function previewRelationshipCorrection(edge: Edge, action: string, edges: Edge[], truncated = false): { proposed?: Edge; error?: string } {
  if (!correctionActions.includes(action)) return { error: "Choose a supported correction" };
  if (truncated) return { error: "The graph is partial. A correction needs a complete visible graph for structural checks." };
  if (action === "propose_reverse" && edge.type === "related_to") return { error: "Related to is symmetric; reversing it changes nothing." };
  const proposed = action === "propose_reverse" ? { ...edge, from: edge.to, to: edge.from } : { ...edge, type: action.slice(8) };
  if (proposed.from === proposed.to) return { error: "A relationship cannot connect a concept to itself." };
  if (proposed.from === edge.from && proposed.to === edge.to && proposed.type === edge.type) return { error: "Choose a change from the current relationship." };
  const others = edges.filter(item => item.id !== edge.id);
  if (others.some(item => item.type === proposed.type && ((item.from === proposed.from && item.to === proposed.to) || (proposed.type === "related_to" && item.to === proposed.from && item.from === proposed.to)))) return { error: "That relationship already exists." };
  // depends_on is the inverse prerequisite direction. Other relation families
  // carry no prerequisite meaning and are not included in this structural check.
  if (["prerequisite_of", "depends_on"].includes(proposed.type)) {
    const direction = (item: Edge) => item.type === "depends_on" ? [item.to,item.from] : [item.from,item.to];
    const [from,to] = direction(proposed), pending = [to], seen = new Set<string>();
    while (pending.length) {
      const current = pending.pop()!;
      if (current === from) return { error: "This proposal would create a prerequisite cycle in the visible graph." };
      if (seen.has(current)) continue;
      seen.add(current);
      for (const item of others.filter(item => ["prerequisite_of", "depends_on"].includes(item.type))) {
        const [start,end] = direction(item); if (start === current) pending.push(end);
      }
    }
  }
  return { proposed };
}
