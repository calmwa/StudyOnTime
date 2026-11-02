import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";
import { KM_SOURCE_SCOPE } from "./knowledge-mirror-store";
import { knowledgeId } from "./knowledge-mirror-types";

type Existing = { concept_id: string; kind: string; origin_kind: string | null };
/** Caller supplies only server-resolved, currently accessible concept evidence.
 * The per-concept lock serializes timestamps, including same-millisecond clears.
 * Retry IDs are scoped to the actor and immutable across concepts/actions. */
export async function appendKnowledgeSignal(input: { userId: string; courseId: string; conceptId: string; evidenceId: string; hash: string; requestId: string; action: "struggling" | "clear" }) {
  const id = knowledgeId("knowledge-self-report-v1", input.userId, input.requestId.toLowerCase());
  const kind = input.action === "struggling" ? "self_report_struggling" : "self_report_resolved";
  const existingSql = "SELECT concept_id,kind,origin_kind FROM knowledge_learning_events WHERE id=? AND user_id=?";
  const lastSql = "SELECT MAX(occurred_at) AS latest FROM knowledge_learning_events WHERE user_id=? AND course_id=? AND concept_id=? AND origin_kind='self_report'";
  const priorValues = [input.userId, input.courseId, input.conceptId];
  const result = (existing: Existing) => existing.concept_id === input.conceptId && existing.kind === kind && existing.origin_kind === "self_report" ? "replayed" as const : "conflict" as const;
  const timestamp = (value: Date | string | null) => new Date(Math.max(Date.now(), value ? new Date(value).getTime() + 1 : 0));
  const sql = `INSERT INTO knowledge_learning_events(id,user_id,course_id,run_id,concept_id,evidence_id,kind,occurred_at,verified,origin_kind)
    SELECT ?,e.user_id,e.course_id,e.run_id,e.concept_id,e.id,?,?,0,'self_report' FROM knowledge_evidence e
    JOIN knowledge_extraction_runs r ON r.id=e.run_id AND r.status='succeeded'
    JOIN documents d ON d.id=r.document_id AND d.user_id=e.user_id AND d.file_hash=r.source_hash
    JOIN courses c ON c.id=d.course_id
    WHERE e.id=? AND e.user_id=? AND e.course_id=? AND e.concept_id=? AND d.file_hash=? AND ${KM_SOURCE_SCOPE}
    ${isMysqlConfigured() ? "ON DUPLICATE KEY UPDATE id=knowledge_learning_events.id" : "ON CONFLICT DO NOTHING"}`;
  const values = (now: Date | string) => [id, kind, now, input.evidenceId, input.userId, input.courseId, input.conceptId, input.hash];
  if (isMysqlConfigured()) return prisma.$transaction(async tx => {
    const locked = await tx.$queryRawUnsafe<unknown[]>("SELECT id FROM knowledge_concepts WHERE id=? AND user_id=? AND course_id=? FOR UPDATE", input.conceptId, input.userId, input.courseId);
    if (!locked.length) return "unavailable" as const;
    const [existing] = await tx.$queryRawUnsafe<Existing[]>(existingSql, id, input.userId);
    if (existing) return result(existing);
    const [last] = await tx.$queryRawUnsafe<{latest: Date | null}[]>(lastSql, ...priorValues);
    const changed = await tx.$executeRawUnsafe(sql, ...values(timestamp(last.latest)));
    const [saved] = await tx.$queryRawUnsafe<Existing[]>(existingSql, id, input.userId);
    return !saved ? "unavailable" as const : result(saved) === "conflict" ? "conflict" as const : changed ? "recorded" as const : "replayed" as const;
  }, { maxWait: 5000, timeout: 10000 });
  const db = getDb();
  return db.transaction(() => {
    const existing = db.prepare(existingSql).get(id, input.userId) as Existing | undefined;
    if (existing) return result(existing);
    const last = db.prepare(lastSql).get(...priorValues) as {latest: string | null};
    const changed = db.prepare(sql).run(...values(timestamp(last.latest).toISOString())).changes;
    const saved = db.prepare(existingSql).get(id, input.userId) as Existing | undefined;
    return !saved ? "unavailable" as const : result(saved) === "conflict" ? "conflict" as const : changed ? "recorded" as const : "replayed" as const;
  }).immediate();
}
