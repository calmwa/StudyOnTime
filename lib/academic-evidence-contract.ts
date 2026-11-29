export const ACADEMIC_EVIDENCE_LIMITS = Object.freeze({ comments: 10, criteria: 12, text: 1200, label: 240, serialized: 32000 });
export type AcademicAuthor = "self" | "grader" | "unconfirmed";
export interface AcademicEvidenceSnapshot {
  version: "canvas-academic-v1";
  assignmentName: string;
  sourceUrl: string;
  canvasUserId: number;
  attempt: number | null;
  grade: { state: "posted_current" | "not_posted_or_current" | "excused"; score: number | null; possible: number | null; gradedAt: string | null; postedAt: string | null };
  commentsReturned: boolean;
  comments: { id: number; authorId: number; authorName: string; authorRelation: AcademicAuthor; createdAt: string; editedAt: string | null; text: string; truncated: boolean }[];
  rubricReturned: boolean;
  rubric: { id: string; label: string; points: number | null; possible: number | null; comment: string; truncated: boolean }[];
  truncated: boolean;
}
export interface AcademicEvidenceView {
  assignmentId: string;
  availability: "ready" | "sync_required" | "not_canvas";
  revision: number;
  status: "not_refreshed" | "ready" | "unavailable" | "stale" | "removed";
  observedAt: string | null;
  snapshot: AcademicEvidenceSnapshot | null;
}
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const numeric = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 1e9;
const id = (v: unknown): v is number => Number.isSafeInteger(v) && Number(v) > 0;
const date = (v: unknown): string | null => typeof v === "string" && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : null;
const text = (v: unknown, max: number) => typeof v === "string" ? v.slice(0, max) : "";

/** Whitelist documented, visible own-submission data. Student bodies, quiz keys,
 * attachments and unrelated response fields never become stored evidence. */
export function parseCanvasAcademicEvidence(user: unknown, assignment: unknown, submission: unknown, scope: { courseId: number; assignmentId: number; domain: string }): AcademicEvidenceSnapshot | null {
  if (!object(user) || !id(user.id) || !object(assignment) || assignment.id !== scope.assignmentId || assignment.course_id !== scope.courseId ||
    typeof assignment.name !== "string" || !object(submission) || submission.user_id !== user.id || submission.assignment_id !== scope.assignmentId || submission.assignment_visible !== true) return null;
  const posted = date(submission.posted_at), current = submission.grade_matches_current_submission === true && submission.workflow_state === "graded" && !!posted;
  if (submission.score != null && !numeric(submission.score) || assignment.points_possible != null && (!numeric(assignment.points_possible) || assignment.points_possible < 0)) return null;
  const rawComments = submission.submission_comments;
  if (rawComments != null && !Array.isArray(rawComments)) return null;
  const comments: AcademicEvidenceSnapshot["comments"] = [];
  const commentIds = new Set<number>();
  for (const raw of (rawComments || [])) {
    if (!object(raw) || !id(raw.id) || !id(raw.author_id) || typeof raw.comment !== "string" || !date(raw.created_at) || raw.edited_at != null && !date(raw.edited_at)) return null;
    if (commentIds.has(raw.id)) return null; commentIds.add(raw.id);
    if (raw.draft === true) continue;
    if (comments.length < ACADEMIC_EVIDENCE_LIMITS.comments) comments.push({ id: raw.id, authorId: raw.author_id,
      authorName: text(raw.author_name, 160) || "Canvas commenter", authorRelation: raw.author_id === user.id ? "self" : raw.author_id === submission.grader_id ? "grader" : "unconfirmed",
      createdAt: date(raw.created_at)!, editedAt: date(raw.edited_at), text: text(raw.comment, ACADEMIC_EVIDENCE_LIMITS.text), truncated: raw.comment.length > ACADEMIC_EVIDENCE_LIMITS.text });
  }
  const assessment = submission.rubric_assessment, definitions = assignment.rubric;
  if (assessment != null && !object(assessment) || definitions != null && !Array.isArray(definitions)) return null;
  const rubric: AcademicEvidenceSnapshot["rubric"] = [];
  if (current && submission.excused !== true && object(assessment)) for (const [criterionId, raw] of Object.entries(assessment)) {
    if (!/^[A-Za-z0-9_.:-]{1,191}$/.test(criterionId)) return null;
    if (!object(raw) || raw.points != null && !numeric(raw.points) || raw.comments != null && typeof raw.comments !== "string") return null;
    const definition = (definitions || []).find((entry: unknown) => object(entry) && entry.id === criterionId);
    if (!object(definition) || typeof definition.description !== "string" || definition.points != null && !numeric(definition.points)) continue;
    if (rubric.length < ACADEMIC_EVIDENCE_LIMITS.criteria) rubric.push({ id: criterionId, label: text(definition.description, ACADEMIC_EVIDENCE_LIMITS.label),
      points: numeric(raw.points) ? raw.points : null, possible: numeric(definition.points) ? definition.points : null,
      comment: text(raw.comments, ACADEMIC_EVIDENCE_LIMITS.text), truncated: String(raw.comments || "").length > ACADEMIC_EVIDENCE_LIMITS.text || definition.description.length > ACADEMIC_EVIDENCE_LIMITS.label });
  }
  const snapshot: AcademicEvidenceSnapshot = { version: "canvas-academic-v1", assignmentName: assignment.name.slice(0,240),
    sourceUrl: `${scope.domain}/courses/${scope.courseId}/assignments/${scope.assignmentId}`, canvasUserId: user.id,
    attempt: Number.isSafeInteger(submission.attempt) && Number(submission.attempt) > 0 ? Number(submission.attempt) : null,
    grade: { state: submission.excused === true ? "excused" : current && numeric(submission.score) ? "posted_current" : "not_posted_or_current",
      score: current && submission.excused !== true && numeric(submission.score) ? submission.score : null,
      possible: numeric(assignment.points_possible) ? assignment.points_possible : null, gradedAt: date(submission.graded_at), postedAt: posted },
    commentsReturned: Array.isArray(rawComments), comments, rubricReturned: current && object(assessment), rubric,
    truncated: (rawComments || []).length > comments.length || comments.some(row => row.truncated) || (object(assessment) && current && Object.keys(assessment).length > rubric.length) || rubric.some(row => row.truncated),
  };
  return JSON.stringify(snapshot).length <= ACADEMIC_EVIDENCE_LIMITS.serialized ? snapshot : null;
}

/** Persisted payload validation is independent of network parsing and never
 * falls back to an older/superseded observation on corruption. */
export function validAcademicSnapshot(v: unknown): v is AcademicEvidenceSnapshot {
  if (!object(v) || v.version !== "canvas-academic-v1" || typeof v.assignmentName !== "string" || typeof v.sourceUrl !== "string" || !id(v.canvasUserId) ||
    !object(v.grade) || !["posted_current","not_posted_or_current","excused"].includes(String(v.grade.state)) ||
    v.grade.score !== null && !numeric(v.grade.score) || v.grade.possible !== null && !numeric(v.grade.possible) ||
    !Array.isArray(v.comments) || v.comments.length > 10 || !Array.isArray(v.rubric) || v.rubric.length > 12 || typeof v.truncated !== "boolean") return false;
  return v.comments.every(c => object(c) && typeof c.text === "string" && c.text.length <= 1200 && typeof c.authorName === "string" && ["self","grader","unconfirmed"].includes(String(c.authorRelation))) &&
    v.rubric.every(c => object(c) && typeof c.label === "string" && c.label.length <= 240 && typeof c.comment === "string" && c.comment.length <= 1200 && (c.points === null || numeric(c.points)) && (c.possible === null || numeric(c.possible))) && JSON.stringify(v).length <= 32000;
}
