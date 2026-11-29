import { createHash } from "node:crypto";
import { academicAssignmentContext, type AcademicAssignmentContext } from "./academic-context";
import { assignmentText } from "./assignment-overview";
import { knowledgeMirrorEnabled } from "./knowledge-mirror-release";
import { knowledgeGraph } from "./knowledge-mirror-store";
import { knowledgePracticeHistory } from "./knowledge-mirror-practice";
import { deriveKnowledgeProfile } from "./knowledge-mirror-profile";
import { studyTerms } from "./study-retrieval";
import { retainStudySources } from "./study-source-catalog";
import { studyCourseResearchContext } from "./study-workspace";
import { practiceWorkForHistory } from "./knowledge-practice-work";
import { projectStudentPracticeWork, STUDENT_WORK_CONTEXT_LIMITS, type StudentPracticeWork } from "./student-practice-context";

export const STUDENT_CONTEXT_LIMITS = Object.freeze({
  sources: 10, requestedConcepts: 8, concepts: 8, attempts: 12, evidence: 16,
  queryCharacters: 2000, instructionCharacters: 1800, serializedCharacters: 16000,
} as const);

/** Server-owned input: the caller must obtain userId from verified authentication.
 * This module does not authenticate browser payloads or create a public endpoint. */
export interface StudentLearningContextInput {
  userId: string;
  courseId: string;
  assignmentId?: string;
  selectedSources: { id: string; hash: string }[];
  query?: string;
  conceptIds?: string[];
}
type Graph = Awaited<ReturnType<typeof knowledgeGraph>>;
type History = Awaited<ReturnType<typeof knowledgePracticeHistory>>;
type Attempt = History["attempts"][number];
type ConceptSignal = ReturnType<typeof deriveKnowledgeProfile>["concepts"][number];
type ContextScope = NonNullable<Awaited<ReturnType<typeof resolveScope>>>;
type Work = Awaited<ReturnType<typeof practiceWorkForHistory>>;

export interface StudentLearningContext {
  version: "student-learning-context-v3";
  observedAt: string;
  fingerprint: string;
  readSemantics: "current_projection_rebuild_before_use";
  scope: { userId: string; courseId: string; assignmentId: string | null; sourceSelection: "explicit" };
  course: { name: string };
  assignment: null | {
    id: string; name: string; instructionsExcerpt: string; instructionsTruncated: boolean;
    dueAt: string | null; status: AcademicAssignmentContext["status"];
    provenance: "canvas" | "local"; lastSyncedAt: string | null; revision: string;
  };
  sources: { id: string; hash: string; name: string }[];
  evidence: { id: string; conceptId: string; documentId: string; hash: string; page: number; quote: string }[];
  concepts: {
    id: string; name: string; provisionalCategory: ConceptSignal["category"];
    categoryBasis: "self_report" | "practice" | "none"; practiceReason: string;
    distinctItems: number; fullyAnsweredItems: number; incompleteItems: number;
    recentCorrectItems: number; recentItems: number; latestPracticeAt: string | null;
    practiceEvidence: { attemptId: string; evidenceIds: string[]; occurredAt: string; fullMarks: boolean }[];
  }[];
  practice: {
    id: string; assignmentId: string; origin: "submitted_response" | "student_correction";
    assignmentRelation: "current_assignment" | "other_assignment_same_course" | "course_context";
    itemId: string; itemVersion: string; rubricId: string; rubricVersion: string;
    occurredAt: string; scoringPolicy: string; verified: false; earnedPoints: number; possiblePoints: number;
    criteria: { criterionId: string; conceptId: string; evidenceId: string; answered: boolean; earnedPoints: number; possiblePoints: number }[];
    work: StudentPracticeWork | null;
  }[];
  difficulty: { conceptId: string; eventId: string; evidenceId: string; occurredAt: string; active: boolean; provenance: "student_self_report" }[];
  provisional: true;
  unknowns: {
    officialGrades: "not_included"; instructorFeedback: "not_ingested"; workedSteps: "not_reported" | "student_reports_only";
    assistance: "unknown" | "student_reports_only"; preferences: "not_composed"; hypotheses: "not_inferred"; mastery: "not_established";
  };
  omissions: string[];
  truncated: boolean;
  truncation: { graph: boolean; history: boolean; concepts: boolean; evidence: boolean; practice: boolean; work: boolean; instructions: boolean; output: boolean };
  limits: typeof STUDENT_CONTEXT_LIMITS;
}
export type StudentLearningContextResult =
  | { status: "ready"; context: StudentLearningContext }
  | { status: "invalid"; reason: "invalid_input" }
  | { status: "unavailable"; reason: "disabled" | "scope_unavailable" | "context_changed" | "context_exceeds_bound" };

const identifier = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,190}$/.test(value);
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
export function validStudentLearningInput(rawInput: unknown): rawInput is StudentLearningContextInput {
  const input = rawInput as StudentLearningContextInput;
  return !!input && typeof input === "object" && !Array.isArray(input) &&
    Object.keys(input).every(key => ["userId", "courseId", "assignmentId", "selectedSources", "query", "conceptIds"].includes(key)) &&
    identifier(input.userId) && identifier(input.courseId) && (input.assignmentId === undefined || identifier(input.assignmentId)) &&
    Array.isArray(input.selectedSources) && input.selectedSources.length <= STUDENT_CONTEXT_LIMITS.sources &&
    input.selectedSources.every(source => source && typeof source === "object" && Object.keys(source).sort().join() === "hash,id" &&
      identifier(source.id) && typeof source.hash === "string" && /^[A-Za-z0-9._:-]{1,255}$/.test(source.hash)) &&
    new Set(input.selectedSources.map(source => source.id)).size === input.selectedSources.length &&
    (input.query === undefined || typeof input.query === "string" && input.query.length <= STUDENT_CONTEXT_LIMITS.queryCharacters) &&
    (input.conceptIds === undefined || Array.isArray(input.conceptIds) && input.conceptIds.length <= STUDENT_CONTEXT_LIMITS.requestedConcepts &&
      input.conceptIds.every(id => typeof id === "string" && /^[a-f0-9]{64}$/.test(id)) && new Set(input.conceptIds).size === input.conceptIds.length);
}

/** Scope-only validation for an inspector when the learning feature is off. */
export async function validateStudentLearningScope(input: StudentLearningContextInput) {
  return validStudentLearningInput(input) && Boolean(await resolveScope(input));
}

async function resolveScope(input: StudentLearningContextInput) {
  const course = await studyCourseResearchContext(input.userId, input.courseId);
  if (!course) return null;
  const assignment = input.assignmentId ? await academicAssignmentContext(input.userId, input.assignmentId) : null;
  if (input.assignmentId && (!assignment || assignment.courseId !== input.courseId || assignment.courseHidden)) return null;
  const available = await retainStudySources(input.userId, input.courseId, course.sources,
    { revision: 0, messages: [], sourceIds: input.selectedSources.map(source => source.id) });
  const sources = input.selectedSources.map(selected => available.find(source => source.id === selected.id && source.hash === selected.hash));
  if (sources.some(source => !source)) return null;
  return { courseName: course.courseName, assignment, sources: sources.map(source => ({ id: source!.id, hash: source!.hash, name: source!.name.slice(0, 120) })) };
}
function scopeFingerprint(scope: ContextScope) {
  return digest({ course: scope.courseName, assignmentRevision: scope.assignment?.revision || null, sources: scope.sources });
}

function compose(input: StudentLearningContextInput, scope: ContextScope, graph: Graph, chosenIds: string[], chosenEvidence: Graph["evidence"], attempts: Attempt[], work: Work,
  truncation: StudentLearningContext["truncation"], omissions: string[]): StudentLearningContext {
  const ids = new Set(chosenIds), evidenceById = new Map(chosenEvidence.map(row => [row.id, row.conceptId]));
  const nodes = chosenIds.map(id => graph.nodes.find(node => node.id === id)!).filter(Boolean);
  const events = graph.events.filter(event => ids.has(event.conceptId) && evidenceById.get(event.evidenceId) === event.conceptId && ["self_report_struggling", "self_report_resolved"].includes(event.kind));
  const projectedGraph = { nodes, evidence: chosenEvidence, events, truncated: truncation.graph || truncation.history || truncation.concepts || truncation.evidence || truncation.practice || truncation.output };
  const profile = deriveKnowledgeProfile(projectedGraph, { attempts, truncated: projectedGraph.truncated });
  const instructions = assignmentText(scope.assignment?.description), excerpt = instructions.slice(0, STUDENT_CONTEXT_LIMITS.instructionCharacters);
  let workCount = 0;
  const reports = new Map(attempts.flatMap(attempt => {
    const report = projectStudentPracticeWork(work.get(attempt.id), attempt.result.criteria);
    if (!report) return [];
    workCount++;
    if (workCount > STUDENT_WORK_CONTEXT_LIMITS.reports) return [];
    return [[attempt.id, report] as const];
  }));
  const workTruncated = workCount > reports.size || [...reports.values()].some(report => report.truncated);
  const context: StudentLearningContext = {
    version: "student-learning-context-v3", observedAt: new Date().toISOString(), fingerprint: "0".repeat(64), readSemantics: "current_projection_rebuild_before_use",
    scope: { userId: input.userId, courseId: input.courseId, assignmentId: input.assignmentId || null, sourceSelection: "explicit" },
    course: { name: scope.courseName.slice(0, 160) },
    assignment: scope.assignment ? { id: scope.assignment.id, name: scope.assignment.name.slice(0, 160), instructionsExcerpt: excerpt,
      instructionsTruncated: instructions.length > excerpt.length, dueAt: scope.assignment.dueAt, status: scope.assignment.status,
      provenance: scope.assignment.provenance, lastSyncedAt: scope.assignment.lastSyncedAt, revision: scope.assignment.revision } : null,
    sources: scope.sources,
    evidence: chosenEvidence.map(row => ({ id: row.id, conceptId: row.conceptId!, documentId: row.documentId, hash: row.hash, page: row.page, quote: row.quote })),
    concepts: profile.concepts.map(row => ({ id: row.conceptId, name: row.name.slice(0, 160), provisionalCategory: row.category,
      categoryBasis: row.reportedDifficulty ? "self_report" : row.distinctItems ? "practice" : "none", practiceReason: row.reason,
      distinctItems: row.distinctItems, fullyAnsweredItems: row.fullyAnsweredItems, incompleteItems: row.incompleteItems,
      recentCorrectItems: row.recentCorrectItems, recentItems: row.recentItems, latestPracticeAt: row.latestPracticeAt,
      practiceEvidence: row.practiceEvidence.map(item => ({ attemptId: item.attemptId, evidenceIds: [...item.evidenceIds], occurredAt: item.occurredAt, fullMarks: item.fullMarks })) })),
    practice: attempts.map(attempt => ({ id: attempt.id, assignmentId: attempt.assignmentId, origin: attempt.correctionOf ? "student_correction" : "submitted_response",
      assignmentRelation: !input.assignmentId ? "course_context" : attempt.assignmentId === input.assignmentId ? "current_assignment" : "other_assignment_same_course",
      itemId: attempt.result.itemId, itemVersion: attempt.result.itemVersion, rubricId: attempt.rubricId, rubricVersion: attempt.result.rubricVersion,
      occurredAt: attempt.createdAt, scoringPolicy: attempt.result.policy, verified: false, earnedPoints: attempt.result.earnedPoints, possiblePoints: attempt.result.possiblePoints,
      criteria: attempt.result.criteria.map(criterion => ({ criterionId: criterion.criterionId, conceptId: criterion.conceptId, evidenceId: criterion.evidenceId,
        answered: criterion.answered, earnedPoints: criterion.earnedPoints, possiblePoints: criterion.possiblePoints })), work: reports.get(attempt.id) || null })),
    difficulty: nodes.flatMap(node => {
      const latest = events.filter(event => event.conceptId === node.id).sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt) || b.id.localeCompare(a.id))[0];
      return latest ? [{ conceptId: node.id, eventId: latest.id, evidenceId: latest.evidenceId, occurredAt: latest.occurredAt, active: latest.kind === "self_report_struggling", provenance: "student_self_report" as const }] : [];
    }),
    provisional: true,
    unknowns: { officialGrades: "not_included", instructorFeedback: "not_ingested",
      workedSteps: [...reports.values()].some(report => report.steps.length) ? "student_reports_only" : "not_reported",
      assistance: [...reports.values()].some(report => report.assistance !== "unknown") ? "student_reports_only" : "unknown",
      preferences: "not_composed", hypotheses: "not_inferred", mastery: "not_established" },
    omissions: [...omissions], truncated: Object.values(truncation).some(Boolean), truncation: { ...truncation }, limits: STUDENT_CONTEXT_LIMITS,
  };
  context.truncation.instructions = Boolean(context.assignment?.instructionsTruncated);
  context.truncation.work = workTruncated;
  context.truncated = Object.values(context.truncation).some(Boolean);
  const { observedAt: _observedAt, fingerprint: _fingerprint, ...stable } = context;
  context.fingerprint = digest(stable);
  return context;
}

/** Read-only current evidence projection, not a teaching prompt or authorization
 * token. Rebuild before later use; its fingerprint is not a lock or cache grant. */
export async function buildStudentLearningContext(rawInput: StudentLearningContextInput): Promise<StudentLearningContextResult> {
  if (!validStudentLearningInput(rawInput)) return { status: "invalid", reason: "invalid_input" };
  const input = structuredClone(rawInput);
  if (!knowledgeMirrorEnabled()) return { status: "unavailable", reason: "disabled" };
  const scope = await resolveScope(input);
  if (!scope) return { status: "unavailable", reason: "scope_unavailable" };
  const terms = studyTerms(input.query || ""), requested = new Set(input.conceptIds || []), omissions: string[] = [];
  const truncation = { graph: false, history: false, concepts: false, evidence: false, practice: false, work: false, instructions: false, output: false };
  let graph: Graph = { nodes: [], edges: [], evidence: [], events: [], relationshipFeedback: [], version: "", truncated: false, coverage: "" };
  let chosenIds: string[] = [], evidence: Graph["evidence"] = [], attempts: Attempt[] = [];
  if (!input.selectedSources.length) omissions.push("source_selection_empty");
  else if (!terms.length && !requested.size) omissions.push("learning_evidence_not_requested");
  else {
    graph = await knowledgeGraph(input.userId, input.courseId);
    truncation.graph = graph.truncated;
    const sourceVersions = new Map(scope.sources.map(source => [source.id, source.hash]));
    const selectedEvidence = graph.evidence.filter(row => row.conceptId && sourceVersions.get(row.documentId) === row.hash);
    const allowedConcepts = new Set(selectedEvidence.map(row => row.conceptId));
    if ([...requested].some(id => !allowedConcepts.has(id))) return { status: "unavailable", reason: "scope_unavailable" };
    const ranked = graph.nodes.filter(node => allowedConcepts.has(node.id) && (!requested.size || requested.has(node.id))).map(node => {
      const names = studyTerms(node.name), quotes = studyTerms(selectedEvidence.filter(row => row.conceptId === node.id).map(row => row.quote).join(" "));
      return { id: node.id, score: terms.reduce((sum, term) => sum + (names.includes(term) ? 4 : quotes.includes(term) ? 1 : 0), 0) };
    }).filter(row => requested.has(row.id) || row.score > 0).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
    chosenIds = ranked.slice(0, STUDENT_CONTEXT_LIMITS.concepts).map(row => row.id);
    truncation.concepts = ranked.length > chosenIds.length;
    if (!chosenIds.length) omissions.push("no_relevant_concepts");
    else {
      evidence = chosenIds.flatMap(id => selectedEvidence.filter(row => row.conceptId === id).slice(0, 2)).slice(0, STUDENT_CONTEXT_LIMITS.evidence);
      truncation.evidence = selectedEvidence.filter(row => chosenIds.includes(row.conceptId!)).length > evidence.length;
      const history = await knowledgePracticeHistory(input.userId, undefined, input.courseId);
      truncation.history = history.truncated;
      const evidenceIds = new Set(evidence.map(row => row.id));
      const relevant = history.attempts.filter(attempt => attempt.result.criteria.length > 0 && attempt.result.criteria.every(criterion => chosenIds.includes(criterion.conceptId) && evidenceIds.has(criterion.evidenceId)));
      attempts = relevant.slice(0, STUDENT_CONTEXT_LIMITS.attempts); truncation.practice = relevant.length > attempts.length;
      if (history.truncated) omissions.push("history_window_limited");
    }
  }
  const work = await practiceWorkForHistory(input.userId, attempts.map(attempt => attempt.id));
  let context = compose(input, scope, graph, chosenIds, evidence, attempts, work, truncation, omissions);
  while (JSON.stringify(context).length > STUDENT_CONTEXT_LIMITS.serializedCharacters && (attempts.length || chosenIds.length)) {
    truncation.output = true;
    if (attempts.length) { attempts = attempts.slice(0, -1); truncation.practice = true; }
    else {
      chosenIds = chosenIds.slice(0, -1); truncation.concepts = true;
      evidence = evidence.filter(row => chosenIds.includes(row.conceptId!));
    }
    context = compose(input, scope, graph, chosenIds, evidence, attempts, work, truncation, omissions);
  }
  if (JSON.stringify(context).length > STUDENT_CONTEXT_LIMITS.serializedCharacters) return { status: "unavailable", reason: "context_exceeds_bound" };
  const current = await resolveScope(input);
  if (!current || scopeFingerprint(current) !== scopeFingerprint(scope)) return { status: "unavailable", reason: "context_changed" };
  return { status: "ready", context };
}
