import { createHash } from "node:crypto";
import { getDb } from "./db";
import { knowledgeQuery } from "./knowledge-mirror-store";
import { isMysqlConfigured, prisma } from "./prisma";
import { decryptToken } from "./crypto";
import { canvasConnectionFingerprint } from "./canvas-evidence-identity";
import { fetchCanvasAcademicEvidence, normalizeCanvasDomain } from "./canvas";
import { validAcademicSnapshot, type AcademicEvidenceView, type AcademicEvidenceSnapshot } from "./academic-evidence-contract";

const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const iso = (value: string | Date | null) => value ? new Date(value).toISOString() : null;
type ScopeRow = { id: string; user_id: string; course_id: string; canvas_id: number | null; course_canvas_id: number | null;
  name: string; description: string | null; due_at: string | Date | null; points_possible: number; points_possible_known: number | boolean;
  score_received: number | null; is_graded: number | boolean; is_excused: number | boolean; is_hidden: number | boolean;
  canvas_snapshot_domain: string | null; canvas_snapshot_connection: string | null; canvas_snapshot_at: string | Date | null;
  encrypted_canvas_token: string | null; canvas_domain: string | null; canvas_course_selection_json: string | null };
type Row = { revision: number; status: string; scope_fingerprint: string | null; source_hash: string | null; payload_json: string | null; request_id: string; action_fingerprint: string; observed_at: string | Date | null };
const scopeSql = `SELECT a.id,a.user_id,a.course_id,a.canvas_id,a.name,a.description,a.due_at,a.points_possible,a.points_possible_known,a.score_received,a.is_graded,a.is_excused,
 c.canvas_id AS course_canvas_id,c.is_hidden,c.canvas_snapshot_domain,c.canvas_snapshot_connection,c.canvas_snapshot_at,
 s.encrypted_canvas_token,s.canvas_domain,s.canvas_course_selection_json FROM assignments a
 JOIN courses c ON c.id=a.course_id AND c.user_id=a.user_id LEFT JOIN user_settings s ON s.user_id=a.user_id WHERE a.id=? AND a.user_id=?`;
const rowSql = "SELECT * FROM assignment_academic_evidence WHERE assignment_id=? AND user_id=?";
function eligibleScope(row: ScopeRow) {
  try {
    if (row.is_hidden || !row.canvas_id || !row.course_canvas_id || !row.encrypted_canvas_token || !row.canvas_snapshot_at) return null;
    const domain = normalizeCanvasDomain(row.canvas_domain || undefined), token = decryptToken(row.encrypted_canvas_token);
    const selection = row.canvas_course_selection_json ? JSON.parse(row.canvas_course_selection_json) : null;
    if (row.canvas_course_selection_json !== null && (!selection || typeof selection !== "object" || selection.domain !== domain || !Array.isArray(selection.ids) ||
      selection.ids.some((id:unknown)=>!Number.isSafeInteger(id)||Number(id)<=0) || !selection.ids.includes(row.course_canvas_id))) return null;
    if (row.canvas_snapshot_domain !== domain || canvasConnectionFingerprint(domain,token) !== row.canvas_snapshot_connection) return null;
    const fingerprint = digest({ assignment: row.id, course: row.course_id, canvasAssignment: row.canvas_id, canvasCourse: row.course_canvas_id,
      name: row.name, description: row.description, due: iso(row.due_at), points: row.points_possible, known: Boolean(row.points_possible_known),
      score: row.score_received, graded: Boolean(row.is_graded), excused: Boolean(row.is_excused), connection: row.canvas_snapshot_connection });
    return { domain, token, fingerprint };
  } catch { return null; }
}
function view(assignmentId: string, scope: ScopeRow, row: Row | undefined): AcademicEvidenceView {
  const revision = Number(row?.revision || 0);
  const eligible = eligibleScope(scope);
  const availability: AcademicEvidenceView["availability"] = !scope.canvas_id || !scope.course_canvas_id ? "not_canvas" : eligible ? "ready" : "sync_required";
  const base = { assignmentId, revision, availability, observedAt: row ? iso(row.observed_at) : null, snapshot: null };
  if (!row) return { ...base, status: "not_refreshed" };
  if (row.status === "removed") return { ...base, status: "removed" };
  if (!eligible || row.scope_fingerprint !== eligible.fingerprint) return { ...base, status: "stale" };
  if (row.status !== "ready") return { ...base, status: "unavailable" };
  try {
    const snapshot: unknown = JSON.parse(row.payload_json || "null");
    if (validAcademicSnapshot(snapshot) && digest(snapshot) === row.source_hash && snapshot.assignmentName === scope.name.slice(0,240) &&
      snapshot.sourceUrl === `${eligible.domain}/courses/${scope.course_canvas_id}/assignments/${scope.canvas_id}`)
      return { ...base, status: "ready", snapshot };
  } catch { /* Corruption never recovers older or unverified feedback. */ }
  return { ...base, status: "unavailable" };
}
export async function readAcademicEvidence(userId: string, assignmentId: string): Promise<AcademicEvidenceView | null> {
  const [scope] = await knowledgeQuery<ScopeRow>(scopeSql,[assignmentId,userId]);
  if (!scope) return null;
  const [row] = await knowledgeQuery<Row>(rowSql,[assignmentId,userId]);
  return view(assignmentId,scope,row);
}
export async function academicEvidenceForLearning(userId: string, courseId: string, assignmentId?: string) {
  if (!assignmentId) return { view: null, fingerprint: "no_assignment_selected" };
  const [scope] = await knowledgeQuery<ScopeRow>(scopeSql,[assignmentId,userId]);
  if (!scope || scope.course_id !== courseId) return { view: null, fingerprint: "scope_unavailable" };
  const [row] = await knowledgeQuery<Row>(rowSql,[assignmentId,userId]);
  const current = view(assignmentId,scope,row);
  return { view: current, fingerprint: digest({ current, scope: eligibleScope(scope)?.fingerprint || null }) };
}
export interface AcademicEvidenceAction { action: "refresh" | "remove"; assignmentId: string; revision: number; requestId: string }
export function validAcademicEvidenceAction(v: unknown): v is AcademicEvidenceAction {
  const x = v as AcademicEvidenceAction;
  return !!x && typeof x === "object" && !Array.isArray(x) && Object.keys(x).sort().join() === "action,assignmentId,requestId,revision" &&
    ["refresh","remove"].includes(x.action) && typeof x.assignmentId === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,190}$/.test(x.assignmentId) &&
    Number.isSafeInteger(x.revision) && x.revision >= 0 && x.revision < 1e9 && typeof x.requestId === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x.requestId);
}
export async function mutateAcademicEvidence(userId: string, raw: unknown) {
  if (!validAcademicEvidenceAction(raw)) return { status: "invalid" as const };
  const action = structuredClone(raw), fingerprint = digest([userId,action]);
  const [scope] = await knowledgeQuery<ScopeRow>(scopeSql,[action.assignmentId,userId]);
  if (!scope) return { status: "unavailable" as const };
  const [prior] = await knowledgeQuery<Row>(rowSql,[action.assignmentId,userId]);
  if (prior?.request_id === action.requestId) return { status: prior.action_fingerprint === fingerprint ? "replayed" as const : "conflict" as const };
  if (Number(prior?.revision || 0) !== action.revision) return { status: "conflict" as const };
  const eligible = eligibleScope(scope);
  if (action.action === "refresh" && !eligible) return { status: "sync_required" as const };
  let snapshot: AcademicEvidenceSnapshot | null = null;
  if (action.action === "refresh") {
    try {
      snapshot = await fetchCanvasAcademicEvidence(scope.course_canvas_id!,scope.canvas_id!,eligible!.token,eligible!.domain,
        { name: scope.name, description: scope.description || "", dueAt: iso(scope.due_at) });
      if (scope.points_possible_known && snapshot.grade.possible !== scope.points_possible) snapshot = null;
    } catch { /* Retain prior data, but suppress it until a successful refresh. */ }
  }
  const decide = (freshScope: ScopeRow | undefined, fresh: Row | undefined) => {
    if (!freshScope) return { status: "unavailable" as const };
    if (fresh?.request_id === action.requestId) return { status: fresh.action_fingerprint === fingerprint ? "replayed" as const : "conflict" as const };
    if (Number(fresh?.revision || 0) !== action.revision || action.action === "refresh" &&
      (eligibleScope(freshScope)?.fingerprint !== eligible!.fingerprint || freshScope.encrypted_canvas_token !== scope.encrypted_canvas_token ||
       iso(freshScope.canvas_snapshot_at) !== iso(scope.canvas_snapshot_at))) return { status: "conflict" as const };
    const remove = action.action === "remove", observed = snapshot ? new Date() : remove ? null : fresh?.observed_at || null;
    const values = [action.revision+1, remove ? "removed" : snapshot ? "ready" : "unavailable", remove ? null : eligible!.fingerprint,
      remove ? null : snapshot ? digest(snapshot) : fresh?.source_hash || null, remove ? null : snapshot ? JSON.stringify(snapshot) : fresh?.payload_json || null,
      action.requestId,fingerprint,observed];
    return { status: "saved" as const, values };
  };
  const update = "UPDATE assignment_academic_evidence SET revision=?,status=?,scope_fingerprint=?,source_hash=?,payload_json=?,request_id=?,action_fingerprint=?,observed_at=? WHERE assignment_id=? AND user_id=?";
  const insert = "INSERT INTO assignment_academic_evidence(id,user_id,course_id,assignment_id,revision,status,scope_fingerprint,source_hash,payload_json,request_id,action_fingerprint,observed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)";
  if (isMysqlConfigured()) return prisma.$transaction(async tx => {
    await tx.$queryRawUnsafe("SELECT id FROM courses WHERE id=? AND user_id=? FOR UPDATE",scope.course_id,userId);
    await tx.$queryRawUnsafe("SELECT id FROM assignments WHERE id=? AND user_id=? FOR UPDATE",action.assignmentId,userId);
    // Read settings without locking them after the course: course selection
    // locks settings first. The source/connection receipt is checked below.
    const [freshScope] = await tx.$queryRawUnsafe<ScopeRow[]>(scopeSql,action.assignmentId,userId);
    const [fresh] = await tx.$queryRawUnsafe<Row[]>(rowSql,action.assignmentId,userId);
    const result = decide(freshScope,fresh);
    if (result.status !== "saved") return result;
    if (fresh) await tx.$executeRawUnsafe(update,...result.values,action.assignmentId,userId);
    else await tx.$executeRawUnsafe(insert,digest(["academic-evidence",userId,action.assignmentId]),userId,scope.course_id,action.assignmentId,...result.values);
    return { status: "saved" as const };
  },{maxWait:5000,timeout:10000});
  const db = getDb();
  return db.transaction(() => {
    const freshScope = db.prepare(scopeSql).get(action.assignmentId,userId) as ScopeRow | undefined;
    const fresh = db.prepare(rowSql).get(action.assignmentId,userId) as Row | undefined;
    const result = decide(freshScope,fresh); if (result.status !== "saved") return result;
    const values = result.values.map(value => value instanceof Date ? value.toISOString() : value);
    if (fresh) db.prepare(update).run(...values,action.assignmentId,userId);
    else db.prepare(insert).run(digest(["academic-evidence",userId,action.assignmentId]),userId,scope.course_id,action.assignmentId,...values);
    return { status: "saved" as const };
  }).immediate();
}
export async function exportAcademicEvidence(userId: string) {
  const rows = await knowledgeQuery<{ assignment_id: string }>("SELECT assignment_id FROM assignment_academic_evidence WHERE user_id=? ORDER BY assignment_id LIMIT 201",[userId]);
  const evidence = [];
  for (const row of rows.slice(0,200)) { const current = await readAcademicEvidence(userId,row.assignment_id); if (current) evidence.push(current); }
  return { evidence, truncated: rows.length > 200, scope: "Current authorized own-submission observations; unavailable/removed text omitted" };
}
