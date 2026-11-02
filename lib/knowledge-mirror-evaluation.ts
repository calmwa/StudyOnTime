import { knowledgeId, normalizeConcept, parseKnowledgeExtraction, type KnowledgePassage, type KnowledgeRelationType } from "./knowledge-mirror-types.ts";
export interface EvaluationConcept { name: string; aliases: string[]; evidence: { passage: number; quote: string }[]; }
export interface EvaluationRelation { from: string; to: string; type: KnowledgeRelationType; evidence: { passage: number; quote: string }[]; }
export interface EvaluationAttempt { id: string; sourceVersion: string; outcome: "completed" | "failed"; output: string | null; latencyMs: number | null; costMicros: number | null; }
export interface KnowledgeEvaluationCase { id: string; courseKey: string; sourceVersion: string; passages: KnowledgePassage[]; expected: { concepts: EvaluationConcept[]; relations: EvaluationRelation[] }; attempts: EvaluationAttempt[]; }
export interface KnowledgeEvaluationDataset { version: 1; labeling: "synthetic" | "human_reviewed_claim"; cases: KnowledgeEvaluationCase[]; }
const relations = ["prerequisite_of", "part_of", "related_to", "applied_in", "depends_on"];
const object = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const text = (value: unknown, max = 191): value is string => typeof value === "string" && value.trim().length > 0 && value.length <= max;
const keys = (value: Record<string, unknown>, expected: string[]) => Object.keys(value).sort().join() === expected.sort().join();
function invalid(): never { throw new Error("Invalid evaluation dataset; check the documented schema and bounds. Contents are not logged."); }
/** Local JSON only; never execute dataset code or echo private values. */
export function parseKnowledgeEvaluationDataset(value: unknown): KnowledgeEvaluationDataset {
  if (!object(value) || !keys(value, ["version", "labeling", "cases"]) || value.version !== 1 || !["synthetic", "human_reviewed_claim"].includes(String(value.labeling)) || !Array.isArray(value.cases) || !value.cases.length || value.cases.length > 100) invalid();
  const seen = new Set<string>(); let attempts = 0;
  for (const item of value.cases) {
    if (!object(item) || !keys(item, ["id", "courseKey", "sourceVersion", "passages", "expected", "attempts"]) || !text(item.id) || seen.has(item.id) || !text(item.courseKey) || !text(item.sourceVersion) || !Array.isArray(item.passages) || !item.passages.length || item.passages.length > 8 || !object(item.expected) || !keys(item.expected, ["concepts", "relations"]) || !Array.isArray(item.expected.concepts) || item.expected.concepts.length > 10 || !Array.isArray(item.expected.relations) || item.expected.relations.length > 15 || !Array.isArray(item.attempts) || !item.attempts.length || item.attempts.length > 20) invalid();
    seen.add(item.id);
    const passages = item.passages as unknown[];
    const passageIds = new Set<string>();
    for (const passage of passages) {
      if (!object(passage) || !keys(passage, ["id", "page", "content"]) || !text(passage.id) || passageIds.has(passage.id) || !Number.isInteger(passage.page) || Number(passage.page) < 1 || !text(passage.content, 1800)) invalid();
      passageIds.add(passage.id);
    }
    const supported = (evidence: unknown) => Array.isArray(evidence) && evidence.length > 0 && evidence.length <= 8 && evidence.every(entry => object(entry) && keys(entry, ["passage", "quote"]) && Number.isInteger(entry.passage) && Number(entry.passage) > 0 && Number(entry.passage) <= passages.length && text(entry.quote, 300) && (passages[Number(entry.passage) - 1] as KnowledgePassage).content.replace(/\s+/g, " ").includes(entry.quote.replace(/\s+/g, " ")));
    const names = new Set<string>(), aliases = new Map<string, string>();
    for (const concept of item.expected.concepts) {
      if (!object(concept) || !keys(concept, ["name", "aliases", "evidence"]) || !text(concept.name, 160) || names.has(normalizeConcept(concept.name)) || !Array.isArray(concept.aliases) || concept.aliases.length > 6 || concept.aliases.some(alias => !text(alias, 160)) || !supported(concept.evidence)) invalid();
      const key = normalizeConcept(concept.name); names.add(key);
      for (const alias of [concept.name, ...concept.aliases as string[]]) {
        const normalized = normalizeConcept(alias);
        if (aliases.has(normalized) && aliases.get(normalized) !== key) invalid();
        aliases.set(normalized, key);
      }
    }
    const seenRelations = new Set<string>();
    for (const relation of item.expected.relations) {
      if (!object(relation) || !keys(relation, ["from", "to", "type", "evidence"]) || !text(relation.from, 160) || !text(relation.to, 160) || !names.has(normalizeConcept(relation.from)) || !names.has(normalizeConcept(relation.to)) || normalizeConcept(relation.from) === normalizeConcept(relation.to) || !relations.includes(String(relation.type)) || !supported(relation.evidence)) invalid();
      const id = relationKey(normalizeConcept(relation.from), normalizeConcept(relation.to), String(relation.type));
      if (seenRelations.has(id)) invalid(); seenRelations.add(id);
    }
    const attemptIds = new Set<string>();
    for (const attempt of item.attempts) {
      if (!object(attempt) || !keys(attempt, ["id", "sourceVersion", "outcome", "output", "latencyMs", "costMicros"]) || !text(attempt.id) || attemptIds.has(attempt.id) || !text(attempt.sourceVersion) || !["completed", "failed"].includes(String(attempt.outcome)) || (attempt.outcome === "completed" ? typeof attempt.output !== "string" || attempt.output.length > 20000 : attempt.output !== null) || (attempt.latencyMs !== null && (typeof attempt.latencyMs !== "number" || !Number.isFinite(attempt.latencyMs) || attempt.latencyMs < 0 || attempt.latencyMs > 86400000)) || (attempt.costMicros !== null && (!Number.isSafeInteger(attempt.costMicros) || Number(attempt.costMicros) < 0 || Number(attempt.costMicros) > 1000000000))) invalid();
      attemptIds.add(attempt.id); attempts++;
    }
  }
  if (attempts > 500) invalid();
  return value as unknown as KnowledgeEvaluationDataset;
}
function relationKey(from: string, to: string, type: string) { return JSON.stringify([...(type === "related_to" ? [from, to].sort() : [from, to]), type]); }
export function evaluationRates(tp: number, fp: number, fn: number) {
  const precision = tp + fp ? tp / (tp + fp) : null, recall = tp + fn ? tp / (tp + fn) : null;
  return { tp, fp, fn, precision, recall, f1: 2 * tp + fp + fn ? 2 * tp / (2 * tp + fp + fn) : null };
}
const quote = (value: string) => value.replace(/\s+/g, " ").trim();
/** Exact approved identities and labels, not another model's judgment. Parser
 * acceptance is measured separately from semantic correctness. */
export function scoreKnowledgeAttempt(item: KnowledgeEvaluationCase, attempt: EvaluationAttempt) {
  const empty = { tp: 0, fp: 0, fn: 0 };
  const result = { caseRef: knowledgeId(item.id).slice(0, 16), attemptRef: knowledgeId(item.id, attempt.id).slice(0, 16), status: "accepted" as "accepted" | "provider_failed" | "stale_source" | "invalid_output", concepts: { ...empty, fn: item.expected.concepts.length }, relations: { ...empty, fn: item.expected.relations.length }, attribution: { correct: 0, incorrect: 0 }, identity: { merges: 0, splits: 0, unapprovedAliases: 0 }, relationErrors: { direction: 0, type: 0 }, expectedAbstention: item.expected.concepts.length === 0 && item.expected.relations.length === 0, usefulAbstention: false, overAbstention: false, latencyMs: attempt.latencyMs, costMicros: attempt.costMicros };
  if (attempt.outcome === "failed") { result.status = "provider_failed"; return result; }
  if (attempt.sourceVersion !== item.sourceVersion) { result.status = "stale_source"; return result; }
  let extracted;
  try { extracted = parseKnowledgeExtraction(attempt.output!, item.passages); } catch { result.status = "invalid_output"; return result; }
  const approved = new Map(item.expected.concepts.flatMap(concept => [concept.name, ...concept.aliases].map(alias => [normalizeConcept(alias), normalizeConcept(concept.name)] as const)));
  const mapped = new Map<string, string>(), matched = new Set<string>();
  const goldEvidence = [...item.expected.concepts, ...item.expected.relations].flatMap(label => label.evidence);
  for (const claim of [...extracted.concepts, ...extracted.relations]) {
    const correct = goldEvidence.some(label => item.passages[label.passage - 1].page === item.passages[claim.passage - 1].page && quote(label.quote) === quote(claim.quote));
    result.attribution[correct ? "correct" : "incorrect"]++;
  }
  for (const concept of extracted.concepts) {
    const candidates = new Set([concept.name, ...concept.aliases].flatMap(name => approved.has(normalizeConcept(name)) ? [approved.get(normalizeConcept(name))!] : []));
    if (candidates.size > 1) { result.identity.merges++; result.concepts.fp++; continue; }
    const target = [...candidates][0];
    result.identity.unapprovedAliases += concept.aliases.filter(alias => !approved.has(normalizeConcept(alias))).length;
    if (!target) { result.concepts.fp++; continue; }
    mapped.set(concept.key, target);
    if (matched.has(target)) { result.identity.splits++; result.concepts.fp++; } else { matched.add(target); result.concepts.tp++; result.concepts.fn--; }
  }
  const gold = new Map(item.expected.relations.map(relation => [relationKey(normalizeConcept(relation.from), normalizeConcept(relation.to), relation.type), relation]));
  const matchedEdges = new Set<string>();
  for (const relation of extracted.relations) {
    const from = mapped.get(relation.from), to = mapped.get(relation.to), key = from && to ? relationKey(from, to, relation.type) : "";
    const target = gold.get(key);
    if (target && !matchedEdges.has(key)) { matchedEdges.add(key); result.relations.tp++; result.relations.fn--; }
    else {
      result.relations.fp++;
      if (from && to && from !== to) {
        if (relation.type !== "related_to" && gold.has(relationKey(to, from, relation.type))) result.relationErrors.direction++;
        else if (item.expected.relations.some(edge => [normalizeConcept(edge.from), normalizeConcept(edge.to)].sort().join("\0") === [from, to].sort().join("\0") && edge.type !== relation.type)) result.relationErrors.type++;
      }
    }
  }
  const abstained = extracted.concepts.length === 0 && extracted.relations.length === 0;
  result.usefulAbstention = result.expectedAbstention && abstained;
  result.overAbstention = !result.expectedAbstention && abstained;
  return result;
}
export function evaluateKnowledgeDataset(dataset: KnowledgeEvaluationDataset) {
  const validated = parseKnowledgeEvaluationDataset(dataset);
  const results = validated.cases.flatMap(item => item.attempts.map(attempt => scoreKnowledgeAttempt(item, attempt)));
  const total = (field: "concepts" | "relations") => evaluationRates(...(["tp", "fp", "fn"] as const).map(key => results.reduce((sum, result) => sum + result[field][key], 0)) as [number, number, number]);
  const costs = results.filter(result => result.costMicros !== null), latencies = results.flatMap(result => result.latencyMs === null ? [] : [result.latencyMs]).sort((a, b) => a - b);
  const knownMicros = costs.reduce((sum, result) => sum + result.costMicros!, 0);
  return { schemaVersion: 1, datasetFingerprint: knowledgeId(validated), labelingClaim: validated.labeling, releaseDecision: "not_evaluated", courseCount: new Set(validated.cases.map(item => item.courseKey)).size, caseCount: validated.cases.length, attemptCount: results.length,
    concepts: total("concepts"), relations: total("relations"), attribution: { correct: results.reduce((sum, row) => sum + row.attribution.correct, 0), incorrect: results.reduce((sum, row) => sum + row.attribution.incorrect, 0) },
    identity: { merges: results.reduce((sum, row) => sum + row.identity.merges, 0), splits: results.reduce((sum, row) => sum + row.identity.splits, 0), unapprovedAliases: results.reduce((sum, row) => sum + row.identity.unapprovedAliases, 0) },
    relationErrors: { direction: results.reduce((sum, row) => sum + row.relationErrors.direction, 0), type: results.reduce((sum, row) => sum + row.relationErrors.type, 0) },
    statuses: Object.fromEntries(["accepted", "invalid_output", "stale_source", "provider_failed"].map(status => [status, results.filter(result => result.status === status).length])),
    abstention: { expected: results.filter(row => row.expectedAbstention).length, useful: results.filter(row => row.usefulAbstention).length, excessive: results.filter(row => row.overAbstention).length },
    recordedCost: { knownMicros, unknownAttempts: results.length - costs.length, totalMicros: costs.length === results.length ? knownMicros : null },
    recordedProviderLatency: { knownAttempts: latencies.length, unknownAttempts: results.length - latencies.length, p50Ms: latencies.length ? latencies[Math.ceil(latencies.length * 0.5) - 1] : null, p95Ms: latencies.length ? latencies[Math.ceil(latencies.length * 0.95) - 1] : null },
    results, limitations: ["All attempts included, including invalid, failed and stale outputs", "Labels and recorded cost/latency are supplied, not independently audited", "Confidence is not ground truth", "Exact approved names/aliases and quotations; no paraphrase matching", "Attribution checks approved quote and physical PDF page independently of semantic correctness", "No live provider, tutoring quality, worker throughput or release approval is measured", "Report excludes source text, raw output, names and raw case/course/attempt identifiers"] };
}
