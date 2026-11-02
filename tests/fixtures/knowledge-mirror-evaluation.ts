import type { KnowledgeEvaluationDataset, KnowledgeEvaluationCase } from "../../lib/knowledge-mirror-evaluation";
/** Intentionally mixed correct/incorrect synthetic outputs. Not model results,
 * human-reviewed coursework, or a student account seed. */
const sentence = "The Chain rule is a prerequisite of Backpropagation. Backpropagation depends on the Chain rule.";
const concept = (name: string) => ({ name, aliases: [], passage: 1, quote: sentence, confidence: "high" });
const output = () => ({ concepts: [concept("Chain rule"), concept("Backpropagation")], relations: [{ from: "Chain rule", to: "Backpropagation", type: "prerequisite_of", passage: 1, quote: sentence, confidence: "high" }] });
function sample(id: string, mutate?: (value: ReturnType<typeof output>) => void): KnowledgeEvaluationCase {
  const value = output(); mutate?.(value);
  return { id, courseKey: "fictional-calculus", sourceVersion: "synthetic-v1", passages: [{ id: "fictional-p1", page: 2, content: sentence }, { id: "fictional-p2", page: 9, content: sentence }], expected: { concepts: ["Chain rule", "Backpropagation"].map(name => ({ name, aliases: [], evidence: [{ passage: 1, quote: sentence }] })), relations: [{ from: "Chain rule", to: "Backpropagation", type: "prerequisite_of", evidence: [{ passage: 1, quote: sentence }] }] }, attempts: [{ id: "first", sourceVersion: "synthetic-v1", outcome: "completed", output: JSON.stringify(value), latencyMs: 100, costMicros: 10 }] };
}
const exact = sample("exact");
const direction = sample("reversed-direction", value => { value.relations[0].from = "Backpropagation"; value.relations[0].to = "Chain rule"; });
const type = sample("wrong-type", value => { value.relations[0].type = "related_to"; });
const page = sample("wrong-page", value => { value.concepts[0].passage = 2; });
const missing = sample("over-abstention", value => { value.concepts = []; value.relations = []; });
const invalid = sample("unsupported-quotation", value => { value.concepts[0].quote = "The Chain rule guarantees a perfect grade."; });
const stale = sample("stale-source"); stale.attempts[0].sourceVersion = "synthetic-old";
const failure = sample("failed-then-retried"); failure.attempts.unshift({ id: "failed", sourceVersion: "synthetic-v1", outcome: "failed", output: null, latencyMs: 200, costMicros: null });
const abstain: KnowledgeEvaluationCase = { id: "useful-abstention", courseKey: "fictional-materials", sourceVersion: "synthetic-v1", passages: [{ id: "blank", page: 1, content: "This fictional page has no academic concept assertions." }], expected: { concepts: [], relations: [] }, attempts: [{ id: "empty", sourceVersion: "synthetic-v1", outcome: "completed", output: JSON.stringify({ concepts: [], relations: [] }), latencyMs: null, costMicros: 0 }] };
const merge: KnowledgeEvaluationCase = { id: "false-merge", courseKey: "fictional-materials", sourceVersion: "synthetic-v1", passages: [{ id: "distinct", page: 3, content: "Force and Mass are distinct physical quantities." }], expected: { concepts: ["Force", "Mass"].map(name => ({ name, aliases: [], evidence: [{ passage: 1, quote: "Force and Mass are distinct physical quantities." }] })), relations: [] }, attempts: [{ id: "merged", sourceVersion: "synthetic-v1", outcome: "completed", output: JSON.stringify({ concepts: [{ name: "Force", aliases: ["Mass"], passage: 1, quote: "Force and Mass are distinct physical quantities.", confidence: "high" }], relations: [] }), latencyMs: 100, costMicros: 10 }] };
export const syntheticKnowledgeEvaluation: KnowledgeEvaluationDataset = { version: 1, labeling: "synthetic", cases: [exact, direction, type, page, missing, invalid, stale, failure, abstain, merge] };
