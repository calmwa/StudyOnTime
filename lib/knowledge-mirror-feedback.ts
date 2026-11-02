import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";
import { KM_SOURCE_SCOPE } from "./knowledge-mirror-store";
import { knowledgeId } from "./knowledge-mirror-types";

import type { RelationshipFeedbackAction } from "./knowledge-mirror-corrections";

type Existing = { relation_id: string; kind: string; evidence_id: string };
/** Caller supplies only server-resolved, currently accessible relationship evidence.
 * The per-relationship lock serializes timestamps, including same-millisecond clears.
 * Retry IDs are scoped to the actor and immutable across relationships/actions. */
export async function appendRelationshipFeedback(input: { userId: string; courseId: string; relationId: string; evidenceId: string; hash: string; requestId: string; action: RelationshipFeedbackAction }) {
  const id = knowledgeId("knowledge-relationship-feedback-v1", input.userId, input.requestId.toLowerCase());
  const kind = input.action;
  const existingSql = "SELECT relation_id,kind,evidence_id FROM knowledge_relation_feedback WHERE id=? AND user_id=?";
  const lastSql = "SELECT MAX(occurred_at) AS latest FROM knowledge_relation_feedback WHERE user_id=? AND course_id=? AND relation_id=?";
  const priorValues = [input.userId, input.courseId, input.relationId];
  const result = (existing: Existing) => existing.relation_id === input.relationId && existing.kind === kind && existing.evidence_id === input.evidenceId ? "replayed" as const : "conflict" as const;
  const timestamp = (value: Date | string | null) => new Date(Math.max(Date.now(), value ? new Date(value).getTime() + 1 : 0));
  const sql = `INSERT INTO knowledge_relation_feedback(id,user_id,course_id,relation_id,evidence_id,kind,occurred_at)
    SELECT ?,e.user_id,e.course_id,e.relation_id,e.id,?,? FROM knowledge_evidence e
    JOIN knowledge_extraction_runs r ON r.id=e.run_id AND r.status='succeeded'
    JOIN documents d ON d.id=r.document_id AND d.user_id=e.user_id AND d.file_hash=r.source_hash
    JOIN courses c ON c.id=d.course_id
    WHERE e.id=? AND e.user_id=? AND e.course_id=? AND e.relation_id=? AND d.file_hash=? AND ${KM_SOURCE_SCOPE}
    ${isMysqlConfigured() ? "ON DUPLICATE KEY UPDATE id=knowledge_relation_feedback.id" : "ON CONFLICT DO NOTHING"}`;
  const values = (now: Date | string) => [id, kind, now, input.evidenceId, input.userId, input.courseId, input.relationId, input.hash];
  if (isMysqlConfigured()) return prisma.$transaction(async tx => {
    const locked = await tx.$queryRawUnsafe<unknown[]>("SELECT id FROM knowledge_relations WHERE id=? AND user_id=? AND course_id=? FOR UPDATE", input.relationId, input.userId, input.courseId);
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
