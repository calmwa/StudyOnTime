import { knowledgeId } from "./knowledge-mirror-types.ts";
import { preparePracticePackage } from "./knowledge-mirror-practice-package.ts";

interface ReviewedChoiceQuestion {
  format: "reviewed-choice-question-v1";
  id: string;
  title: string;
  question: string;
  options: { id: string; label: string }[];
  correctOptionId: string;
  source: { hash: string; page: number; quote: string };
  review: { reference: string; reviewedAt: string };
}
interface BindingSnapshot {
  format: "practice-binding-snapshot-v1";
  userId: string;
  courseId: string;
  assignmentId: string;
  documentId: string;
  sourceHash: string;
  truncated: boolean;
  nodes: { id: string; name: string }[];
  evidence: { id: string; conceptId: string | null; documentId: string; hash: string; page: number; quote: string }[];
}
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const keys = (value: Record<string, unknown>, expected: string[]) => Object.keys(value).sort().join() === [...expected].sort().join();
const identifier = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,190}$/.test(value);
const digest = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const text = (value: unknown, maximum: number): value is string => typeof value === "string" && !!value.trim() && value.length <= maximum && !/[\u0000-\u001f\u007f]/.test(value);
const page = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) > 0 && Number(value) <= 100000;
const normalize = (value: string) => value.replace(/\s+/g, " ").trim();

function questionInput(input: unknown): ReviewedChoiceQuestion | null {
  if (!object(input) || !keys(input, ["format", "id", "title", "question", "options", "correctOptionId", "source", "review"]) || input.format !== "reviewed-choice-question-v1" || !identifier(input.id) || !text(input.title, 160) || !text(input.question, 2000) || !Array.isArray(input.options) || input.options.length < 2 || input.options.length > 10 || !identifier(input.correctOptionId) || !object(input.source) || !keys(input.source, ["hash", "page", "quote"]) || !digest(input.source.hash) || !page(input.source.page) || !text(input.source.quote, 300) || normalize(input.source.quote).length < 12 || !object(input.review) || !keys(input.review, ["reference", "reviewedAt"]) || !text(input.review.reference, 191) || typeof input.review.reviewedAt !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(input.review.reviewedAt) || !Number.isFinite(Date.parse(input.review.reviewedAt)) || new Date(input.review.reviewedAt).toISOString() !== input.review.reviewedAt) return null;
  if (input.options.some(option => !object(option) || !keys(option, ["id", "label"]) || !identifier(option.id) || !text(option.label, 400))) return null;
  const ids = input.options.map(option => option.id);
  if (new Set(ids).size !== ids.length || !ids.includes(input.correctOptionId)) return null;
  return input as unknown as ReviewedChoiceQuestion;
}
function snapshotInput(input: unknown): BindingSnapshot | null {
  if (!object(input) || !keys(input, ["format", "userId", "courseId", "assignmentId", "documentId", "sourceHash", "truncated", "nodes", "evidence"]) || input.format !== "practice-binding-snapshot-v1" || ![input.userId, input.courseId, input.assignmentId, input.documentId].every(identifier) || !digest(input.sourceHash) || typeof input.truncated !== "boolean" || !Array.isArray(input.nodes) || input.nodes.length > 200 || !Array.isArray(input.evidence) || input.evidence.length > 600) return null;
  if (input.nodes.some(node => !object(node) || !keys(node, ["id", "name"]) || !digest(node.id) || !text(node.name, 160)) || new Set(input.nodes.map(node => node.id)).size !== input.nodes.length) return null;
  if (input.evidence.some(item => !object(item) || !keys(item, ["id", "conceptId", "documentId", "hash", "page", "quote"]) || !digest(item.id) || !(item.conceptId === null || digest(item.conceptId)) || !identifier(item.documentId) || !digest(item.hash) || !page(item.page) || !text(item.quote, 300)) || new Set(input.evidence.map(item => item.id)).size !== input.evidence.length) return null;
  return input as unknown as BindingSnapshot;
}

/** Offline draft preparation, never authentication or semantic assessment.
 * Snapshots must come from authenticated owned workspace/graph reads. The live
 * owner preview revalidates canonical scope; only explicit approval provisions.
 * Match the full reviewed quote on its exact source/version/page. Never choose
 * a broader topic, lexical suggestion, relationship, or ambiguous concept. */
export function bindReviewedPracticeQuestion(question: unknown, snapshot: unknown) {
  const template = questionInput(question), scope = snapshotInput(snapshot);
  const blocked = (reason: "invalid_question" | "invalid_snapshot" | "incomplete_snapshot" | "source_version_mismatch" | "supporting_evidence_missing" | "ambiguous_evidence") => ({ status: "blocked" as const, reason, approval: "pending" as const });
  if (!template) return blocked("invalid_question");
  if (!scope) return blocked("invalid_snapshot");
  if (scope.truncated) return blocked("incomplete_snapshot");
  if (template.source.hash !== scope.sourceHash) return blocked("source_version_mismatch");
  const candidates = scope.evidence.filter(item => item.documentId === scope.documentId && item.hash === scope.sourceHash && item.page === template.source.page && item.conceptId && scope.nodes.some(node => node.id === item.conceptId) && normalize(item.quote).includes(normalize(template.source.quote)));
  if (!candidates.length) return blocked("supporting_evidence_missing");
  if (candidates.length !== 1) return blocked("ambiguous_evidence");
  const evidence = candidates[0], concept = scope.nodes.find(node => node.id === evidence.conceptId)!;
  const fingerprint = knowledgeId("reviewed-choice-question-v1", template.id, template.title, template.question, template.options.map(option => [option.id, option.label]), template.correctOptionId, [template.source.hash, template.source.page, template.source.quote], [template.review.reference, template.review.reviewedAt]);
  const packet = preparePracticePackage({
    format: "practice-package-v1",
    review: { ...template.review },
    rubric: {
      id: knowledgeId("source-bound-practice-v1", fingerprint, scope.userId, scope.courseId, scope.assignmentId, scope.documentId, evidence.id, concept.id),
      version: "source-bound-v1", itemId: template.id, itemVersion: fingerprint,
      userId: scope.userId, courseId: scope.courseId, assignmentId: scope.assignmentId, reviewStatus: "reviewed",
      criteria: [{ id: "answer", outcomeId: template.id, conceptId: concept.id, evidenceId: evidence.id, points: 1, rule: { kind: "choice", options: template.options.map(option => option.id), correct: template.correctOptionId } }],
    },
    presentation: { title: template.title, prompts: [{ criterionId: "answer", prompt: template.question, options: template.options.map(option => ({ ...option })) }] },
  });
  return { status: "ready" as const, approval: "pending" as const, packet, binding: { questionId: template.id, templateFingerprint: fingerprint, documentId: scope.documentId, sourceHash: scope.sourceHash, page: evidence.page, conceptId: concept.id, conceptName: concept.name, evidenceId: evidence.id, reviewedQuote: template.source.quote, evidenceQuote: evidence.quote } };
}
