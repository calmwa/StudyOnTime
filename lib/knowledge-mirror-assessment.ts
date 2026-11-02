import { createHash } from "node:crypto";

export const ASSESSMENT_POLICY = "reviewed-practice-v1";
type Choice = { kind: "choice"; options: string[]; correct: string };
type Numeric = { kind: "numeric"; expected: number; absoluteTolerance: number; unit: string };
interface Criterion { id: string; outcomeId: string; conceptId: string; evidenceId: string; points: number; rule: Choice | Numeric }
interface Rubric { id: string; version: string; itemId: string; itemVersion: string; userId: string; courseId: string; assignmentId: string; reviewStatus: "reviewed" | "unreviewed"; criteria: Criterion[] }
interface Answer { criterionId: string; value: string | number; unit?: string }
/** Must be resolved by a trusted server caller using current owned assignment,
 * rubric and source records. This pure scorer is not an authorization boundary. */
export interface AssessmentScope {
  userId: string; courseId: string; assignmentId: string; itemId: string; itemVersion: string;
  evidence: { id: string; conceptId: string }[];
}
type DeferredReason = "invalid_rubric" | "unreviewed_rubric" | "scope_unavailable" | "stale_version" | "invalid_response";
export type AssessmentResult = { status: "deferred"; reason: DeferredReason; policy: typeof ASSESSMENT_POLICY; verified: false } | {
  status: "scored"; policy: typeof ASSESSMENT_POLICY; verified: false;
  attemptId: string; inputFingerprint: string; rubricId: string; rubricVersion: string; itemId: string; itemVersion: string;
  earnedPoints: number; possiblePoints: number; score: number;
  criteria: { criterionId: string; outcomeId: string; conceptId: string; evidenceId: string; answered: boolean; earnedPoints: number; possiblePoints: number }[];
  outcomes: { outcomeId: string; earnedPoints: number; possiblePoints: number; score: number }[];
};
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const keys = (value: Record<string, unknown>, expected: string[]) => Object.keys(value).sort().join() === [...expected].sort().join();
const id = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,190}$/.test(value);
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 1e12;
const unit = (value: unknown): value is string => typeof value === "string" && value.length <= 40 && !/[\u0000-\u001f\u007f]/.test(value);
const digest = (...values: unknown[]) => createHash("sha256").update(JSON.stringify(values)).digest("hex");
const normalizeUnit = (value: string) => value.normalize("NFKC").trim();

function parseRubric(input: unknown): Rubric | null {
  if (!object(input) || !keys(input,["id","version","itemId","itemVersion","userId","courseId","assignmentId","reviewStatus","criteria"]) || ![input.id,input.version,input.itemId,input.itemVersion,input.userId,input.courseId,input.assignmentId].every(id) || !["reviewed","unreviewed"].includes(String(input.reviewStatus)) || !Array.isArray(input.criteria) || input.criteria.length < 1 || input.criteria.length > 20) return null;
  const seen = new Set<string>();
  for (const criterion of input.criteria) {
    if (!object(criterion) || !keys(criterion,["id","outcomeId","conceptId","evidenceId","points","rule"]) || ![criterion.id,criterion.outcomeId,criterion.conceptId,criterion.evidenceId].every(id) || !Number.isInteger(criterion.points) || Number(criterion.points) < 1 || Number(criterion.points) > 100 || seen.has(String(criterion.id)) || !object(criterion.rule)) return null;
    seen.add(String(criterion.id));
    const rule = criterion.rule;
    if (rule.kind === "choice") {
      if (!keys(rule,["kind","options","correct"]) || !Array.isArray(rule.options) || rule.options.length < 2 || rule.options.length > 10 || !rule.options.every(id) || new Set(rule.options).size !== rule.options.length || !id(rule.correct) || !rule.options.includes(rule.correct)) return null;
    } else if (rule.kind === "numeric") {
      if (!keys(rule,["kind","expected","absoluteTolerance","unit"]) || !finite(rule.expected) || !finite(rule.absoluteTolerance) || rule.absoluteTolerance < 0 || !unit(rule.unit) || rule.unit !== normalizeUnit(rule.unit)) return null;
    } else return null;
  }
  return input as unknown as Rubric;
}

/** Scored means mechanically evaluated against a reviewed key, not verified
 * understanding. No event, mastery update, model call or persistence occurs. */
export function assessKnowledgePractice(rubricInput: unknown, responseInput: unknown, scope: AssessmentScope): AssessmentResult {
  const defer = (reason: DeferredReason): AssessmentResult => ({ status: "deferred", reason, policy: ASSESSMENT_POLICY, verified: false });
  const rubric = parseRubric(rubricInput);
  if (!rubric) return defer("invalid_rubric");
  if (rubric.reviewStatus !== "reviewed") return defer("unreviewed_rubric");
  if (rubric.userId !== scope.userId || rubric.courseId !== scope.courseId || rubric.assignmentId !== scope.assignmentId || rubric.itemId !== scope.itemId || !rubric.criteria.every(criterion => scope.evidence.some(item => item.id === criterion.evidenceId && item.conceptId === criterion.conceptId))) return defer("scope_unavailable");
  if (!object(responseInput) || !keys(responseInput,["requestId","rubricVersion","itemVersion","answers"]) || typeof responseInput.requestId !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(responseInput.requestId) || !id(responseInput.rubricVersion) || !id(responseInput.itemVersion) || !Array.isArray(responseInput.answers) || responseInput.answers.length < 1 || responseInput.answers.length > rubric.criteria.length) return defer("invalid_response");
  if (rubric.itemVersion !== scope.itemVersion || responseInput.itemVersion !== rubric.itemVersion || responseInput.rubricVersion !== rubric.version) return defer("stale_version");
  const answers = new Map<string,Answer>();
  for (const answer of responseInput.answers) {
    if (!object(answer) || !id(answer.criterionId) || answers.has(answer.criterionId)) return defer("invalid_response");
    const criterion = rubric.criteria.find(item => item.id === answer.criterionId);
    if (!criterion) return defer("invalid_response");
    if (criterion.rule.kind === "choice") {
      if (!keys(answer,["criterionId","value"]) || !id(answer.value) || !criterion.rule.options.includes(answer.value)) return defer("invalid_response");
    } else if (!keys(answer,["criterionId","value","unit"]) || !finite(answer.value) || !unit(answer.unit)) return defer("invalid_response");
    answers.set(answer.criterionId, answer as unknown as Answer);
  }
  const criteria = [...rubric.criteria].sort((a,b) => a.id.localeCompare(b.id)).map(criterion => {
    const answer = answers.get(criterion.id), rule = criterion.rule;
    const correct = !!answer && (rule.kind === "choice" ? answer.value === rule.correct : typeof answer.value === "number" && normalizeUnit(answer.unit!) === rule.unit && Math.abs(answer.value - rule.expected) <= rule.absoluteTolerance);
    return { criterionId: criterion.id, outcomeId: criterion.outcomeId, conceptId: criterion.conceptId, evidenceId: criterion.evidenceId, answered: !!answer, earnedPoints: correct ? criterion.points : 0, possiblePoints: criterion.points };
  });
  const earnedPoints = criteria.reduce((sum,item) => sum + item.earnedPoints,0), possiblePoints = criteria.reduce((sum,item) => sum + item.possiblePoints,0);
  const outcomes = [...new Set(criteria.map(item => item.outcomeId))].sort().map(outcomeId => {
    const items = criteria.filter(item => item.outcomeId === outcomeId), earnedPoints = items.reduce((sum,item) => sum + item.earnedPoints,0), possiblePoints = items.reduce((sum,item) => sum + item.possiblePoints,0);
    return { outcomeId, earnedPoints, possiblePoints, score: earnedPoints / possiblePoints };
  });
  return { status: "scored", policy: ASSESSMENT_POLICY, verified: false,
    attemptId: digest(ASSESSMENT_POLICY,scope.userId,scope.courseId,scope.assignmentId,rubric.itemId,responseInput.requestId.toLowerCase()),
    inputFingerprint: digest(ASSESSMENT_POLICY,[rubric.id,rubric.version,rubric.itemId,rubric.itemVersion,rubric.userId,rubric.courseId,rubric.assignmentId,rubric.reviewStatus], [...rubric.criteria].sort((a,b)=>a.id.localeCompare(b.id)).map(item => [item.id,item.outcomeId,item.conceptId,item.evidenceId,item.points,item.rule.kind === "choice" ? ["choice",[...item.rule.options].sort(),item.rule.correct] : ["numeric",item.rule.expected,item.rule.absoluteTolerance,item.rule.unit]]),[...answers.values()].sort((a,b)=>a.criterionId.localeCompare(b.criterionId)).map(answer=>[answer.criterionId,answer.value,answer.unit === undefined ? null : normalizeUnit(answer.unit)])),
    rubricId: rubric.id, rubricVersion: rubric.version, itemId: rubric.itemId, itemVersion: rubric.itemVersion, earnedPoints, possiblePoints, score: earnedPoints / possiblePoints, criteria, outcomes };
}
