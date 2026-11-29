import type { Prisma } from "@prisma/client";
import { getDb } from "./db";
import { prisma, isMysqlConfigured } from "./prisma";
import { STUDY_DOCUMENT_SQL } from "./study-document-access";
import { knowledgeId, KM_PIPELINE, KM_WINDOW_PIPELINE, KM_WINDOW_CHUNKS, KM_WINDOW_CHARACTERS, KM_MAX_WINDOWS, normalizeConcept, type KnowledgeExtraction, type KnowledgePassage } from "./knowledge-mirror-types";
import { deriveKnowledgeProgress, type KnowledgeProgressEvent } from "./knowledge-mirror-progress";

type Value = string | number | Date | null;
interface Statement { sql: string; values: Value[]; }
const localValues = (values: Value[]) => values.map(value => value instanceof Date ? value.toISOString() : value);
export async function knowledgeQuery<T>(sql: string, values: Value[] = []): Promise<T[]> {
  return isMysqlConfigured() ? prisma.$queryRawUnsafe<T[]>(sql, ...values) : getDb().prepare(sql).all(...localValues(values)) as T[];
}
export async function knowledgeWrite(sql: string, values: Value[] = []) {
  return isMysqlConfigured() ? prisma.$executeRawUnsafe(sql, ...values) : getDb().prepare(sql).run(...localValues(values)).changes;
}
async function batch(statements: Statement[], guard?: Statement) {
  if (isMysqlConfigured()) return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    if (guard && await tx.$executeRawUnsafe(guard.sql, ...guard.values) !== 1) return false;
    for (const statement of statements) await tx.$executeRawUnsafe(statement.sql, ...statement.values);
    return true;
  }, { maxWait: 5000, timeout: 20000 });
  return getDb().transaction(() => {
    const db = getDb();
    if (guard && db.prepare(guard.sql).run(...localValues(guard.values)).changes !== 1) return false;
    for (const statement of statements) db.prepare(statement.sql).run(...localValues(statement.values));
    return true;
  }).immediate();
}
function insert(table: string, values: Record<string, Value>): Statement {
  // Table and column names are internal constants, never request/model strings.
  const columns = Object.keys(values).map(column => `\`${column}\``).join(",");
  return { sql: `INSERT INTO ${table} (${columns}) VALUES (${Object.keys(values).map(() => "?").join(",")}) ${isMysqlConfigured() ? "ON DUPLICATE KEY UPDATE id=id" : "ON CONFLICT DO NOTHING"}`, values: Object.values(values) };
}
export const KM_SOURCE_SCOPE = `c.id=d.course_id AND c.user_id=d.user_id AND c.is_hidden=0 AND d.stored_path IS NOT NULL AND ${STUDY_DOCUMENT_SQL}`;
export interface KnowledgeSource { userId: string; courseId: string; documentId: string; hash: string; inputHash: string; passages: KnowledgePassage[]; truncated: boolean; pipeline?: string; windowIndex?: number | null; }
export async function knowledgeSource(userId: string, documentId: string, windowIndex?: number | null): Promise<KnowledgeSource | null> {
  if (windowIndex != null && (!Number.isInteger(windowIndex) || windowIndex < 0 || windowIndex >= KM_MAX_WINDOWS)) return null;
  const characters = windowIndex == null ? 1200 : KM_WINDOW_CHARACTERS;
  const offset = (windowIndex || 0) * KM_WINDOW_CHUNKS;
  const [document] = await knowledgeQuery<{ course_id: string; file_hash: string }>(`SELECT d.course_id,d.file_hash FROM documents d JOIN courses c ON c.id=d.course_id WHERE d.id=? AND d.user_id=? AND ${KM_SOURCE_SCOPE}`, [documentId, userId]);
  if (!document) return null;
  const lengthFunction = isMysqlConfigured() ? "CHAR_LENGTH" : "LENGTH";
  const rows = await knowledgeQuery<{ id: string; page: number; content: string; content_length: number }>(`SELECT id,page_number AS page,SUBSTR(content,1,${characters}) AS content,${lengthFunction}(content) AS content_length FROM document_chunks WHERE document_id=? AND user_id=? AND course_id=? AND page_number>0 ORDER BY chunk_index,id LIMIT 9 OFFSET ${offset}`, [documentId, userId, document.course_id]);
  const passages = rows.slice(0, 8).map(({ id, page, content }) => ({ id, page, content }));
  if (!passages.length) return null;
  return { userId, courseId: document.course_id, documentId, hash: document.file_hash, inputHash: windowIndex == null ? knowledgeId(passages) : knowledgeId(windowIndex,passages), passages, pipeline: windowIndex == null ? KM_PIPELINE : KM_WINDOW_PIPELINE, windowIndex: windowIndex ?? null, truncated: rows.length > 8 || rows.slice(0,8).some(row => Number(row.content_length) > characters) };
}
export interface KnowledgeRun { window_index: number | null; id: string; user_id: string; course_id: string; document_id: string; pipeline: string; source_hash: string; input_hash: string; provider: string; model: string; status: string; automatic_revision: number | null; automatic_domain: string | null; attempts: number; lease_token: string | null; lease_until: Date | string | null; created_at: Date | string; error_code: string | null; }
export async function knowledgeRun(id: string) { return (await knowledgeQuery<KnowledgeRun>("SELECT * FROM knowledge_extraction_runs WHERE id=?", [id]))[0] || null; }
export const knowledgeRecoveryId = (id: string) => knowledgeId(id, "owner-recovery-v1");
export const knowledgeSourceRunId = (source: KnowledgeSource, provider: string, model: string) => knowledgeId(source.userId, source.documentId, source.hash, source.inputHash, source.pipeline || KM_PIPELINE, provider, model);
export async function queueKnowledgeRun(source: KnowledgeSource, provider: string, model: string, automatic?: { revision: number; domain: string }) {
  const originalId = knowledgeSourceRunId(source, provider, model);
  const recovery = await knowledgeRun(knowledgeRecoveryId(originalId));
  const id = recovery?.id || originalId;
  await batch([insert("knowledge_extraction_runs", { id, user_id: source.userId, course_id: source.courseId, document_id: source.documentId, source_hash: source.hash, input_hash: source.inputHash, pipeline: source.pipeline || KM_PIPELINE, window_index: source.windowIndex ?? null, provider, model, status: "queued", automatic_revision: automatic?.revision ?? null, automatic_domain: automatic?.domain ?? null, attempts: 0, created_at: new Date() })]);
  await knowledgeWrite("UPDATE knowledge_extraction_runs SET status='queued',error_code=NULL,automatic_revision=?,automatic_domain=? WHERE id=? AND status IN ('failed','cancelled') AND attempts<3 AND (error_code IS NULL OR error_code!='provider_authentication_failed')", [automatic?.revision ?? null, automatic?.domain ?? null, id]);
  // Chunk replacement can legitimately cascade away evidence. A successful run
  // is reusable only while its published artifacts still exist; an empty valid
  // extraction (result_count=0) remains a cache hit.
  await knowledgeWrite("UPDATE knowledge_extraction_runs SET status=CASE WHEN attempts<3 THEN 'queued' ELSE 'failed' END,error_code='artifacts_withdrawn' WHERE id=? AND status='succeeded' AND (SELECT COUNT(*) FROM knowledge_evidence e WHERE e.run_id=knowledge_extraction_runs.id)<COALESCE(result_count,0)", [id]);
  return (await knowledgeRun(id))!;
}
/** One separately budgeted manual recovery, without changing the original run.
 * Caller enforces owner authority. Only legacy/manual runs are supported here. */
export async function recoverKnowledgeRun(run: KnowledgeRun, source: KnowledgeSource) {
  if (run.id !== knowledgeSourceRunId(source, run.provider, run.model) || run.course_id !== source.courseId || run.window_index != null || run.automatic_revision != null || run.status !== "failed" || !["provider_authentication_failed", "provider_unavailable", "provider_request_failed", "provider_timeout", "extraction_failed"].includes(run.error_code || "") || (run.attempts < 3 && run.error_code !== "provider_authentication_failed")) return null;
  const id = knowledgeRecoveryId(run.id);
  await batch([insert("knowledge_extraction_runs", { id, user_id: run.user_id, course_id: run.course_id, document_id: run.document_id, source_hash: run.source_hash, input_hash: run.input_hash, pipeline: run.pipeline, window_index: null, provider: run.provider, model: run.model, status: "queued", automatic_revision: null, automatic_domain: null, attempts: 0, created_at: new Date() })]);
  return (await knowledgeRun(id))!;
}
export async function finishKnowledgeRun(id: string, token: string, code: string, terminal = false) {
  await knowledgeWrite(`UPDATE knowledge_extraction_runs SET status='failed',error_code=?,lease_token=NULL,lease_until=NULL,finished_at=?${terminal ? ",attempts=3" : ""} WHERE id=? AND status='running' AND lease_token=?`, [code, new Date(), id, token]);
}

export async function publishKnowledgeExtraction(run: KnowledgeRun, token: string, source: KnowledgeSource, extraction: KnowledgeExtraction) {
  const statements: Statement[] = [], aliases: { key: string; conceptId: string }[] = [];
  const conceptIds = new Map(extraction.concepts.map(concept => [concept.key, knowledgeId(run.user_id, run.course_id, concept.key)]));
  for (const concept of extraction.concepts) {
    const conceptId = conceptIds.get(concept.key)!;
    statements.push(insert("knowledge_concepts", { id: conceptId, user_id: run.user_id, course_id: run.course_id, normalized_key: knowledgeId(concept.key), name: concept.name }));
    for (const alias of [concept.name, ...concept.aliases]) {
      const key = knowledgeId(normalizeConcept(alias)); aliases.push({ key, conceptId });
      const statement = insert("knowledge_aliases", { id: knowledgeId(run.user_id, run.course_id, key), user_id: run.user_id, course_id: run.course_id, alias_key: key, name: alias, concept_id: conceptId });
      // Enforce alias identity under concurrent extraction runs too. A conflicting
      // assignment deliberately violates NOT NULL and rolls back publication.
      statement.sql = statement.sql.replace(isMysqlConfigured() ? "ON DUPLICATE KEY UPDATE id=id" : "ON CONFLICT DO NOTHING", isMysqlConfigured()
        ? "ON DUPLICATE KEY UPDATE concept_id=CASE WHEN concept_id=VALUES(concept_id) THEN concept_id ELSE NULL END"
        : "ON CONFLICT(user_id,course_id,alias_key) DO UPDATE SET concept_id=CASE WHEN knowledge_aliases.concept_id=excluded.concept_id THEN knowledge_aliases.concept_id ELSE NULL END");
      statements.push(statement);
    }
    const evidenceId = knowledgeId(run.id, "concept", conceptId);
    const passage = source.passages[concept.passage - 1];
    statements.push(insert("knowledge_evidence", { id: evidenceId, user_id: run.user_id, course_id: run.course_id, run_id: run.id, concept_id: conceptId, relation_id: null, chunk_id: passage.id, page: passage.page, quote: concept.quote, confidence: concept.confidence }));
    statements.push(insert("knowledge_learning_events", { id: knowledgeId(run.id, conceptId, "material_available"), user_id: run.user_id, course_id: run.course_id, run_id: run.id, concept_id: conceptId, evidence_id: evidenceId, kind: "material_available", occurred_at: new Date(run.created_at), verified: 0 }));
  }
  for (const relation of extraction.relations) {
    const from = conceptIds.get(relation.from)!, to = conceptIds.get(relation.to)!;
    const relationId = knowledgeId(run.user_id, run.course_id, from, to, relation.type);
    statements.push(insert("knowledge_relations", { id: relationId, user_id: run.user_id, course_id: run.course_id, from_id: from, to_id: to, type: relation.type }));
    const passage = source.passages[relation.passage - 1];
    statements.push(insert("knowledge_evidence", { id: knowledgeId(run.id, "relation", relationId), user_id: run.user_id, course_id: run.course_id, run_id: run.id, concept_id: null, relation_id: relationId, chunk_id: passage.id, page: passage.page, quote: relation.quote, confidence: relation.confidence }));
  }
  // Lease + source + exact bounded passage checks are in the same transaction as
  // publication. A late provider response cannot revive withdrawn/changed data.
  const characters = run.window_index == null ? 1200 : KM_WINDOW_CHARACTERS;
  const passageChecks = source.passages.map(() => `EXISTS (SELECT 1 FROM document_chunks p WHERE p.document_id=d.id AND p.user_id=d.user_id AND p.course_id=d.course_id AND p.id=? AND p.page_number=? AND ${isMysqlConfigured() ? "BINARY " : ""}SUBSTR(p.content,1,${characters})=?)`);
  const aliasChecks = aliases.map(() => "NOT EXISTS (SELECT 1 FROM knowledge_aliases a WHERE a.user_id=? AND a.course_id=? AND a.alias_key=? AND a.concept_id!=?)");
  const guard = { sql: `UPDATE knowledge_extraction_runs SET status='succeeded',finished_at=?,result_count=?,error_code=NULL,lease_token=NULL,lease_until=NULL WHERE id=? AND status='running' AND lease_token=? AND lease_until>? AND EXISTS (SELECT 1 FROM documents d JOIN courses c ON c.id=d.course_id WHERE d.id=? AND d.user_id=? AND d.file_hash=? AND ${KM_SOURCE_SCOPE}${passageChecks.length ? " AND " + passageChecks.join(" AND ") : ""})${aliasChecks.length ? " AND " + aliasChecks.join(" AND ") : ""}`,
    values: [new Date(), extraction.concepts.length + extraction.relations.length, run.id, token, new Date(), source.documentId, source.userId, source.hash, ...source.passages.flatMap(passage => [passage.id, passage.page, passage.content]), ...aliases.flatMap(alias => [run.user_id, run.course_id, alias.key, alias.conceptId])] as Value[] };
  if (run.automatic_revision != null) {
    const { AUTOMATION_SCOPE } = await import("./knowledge-mirror-automation");
    guard.sql += ` AND EXISTS (SELECT 1 FROM knowledge_automation a WHERE a.course_id=? AND a.user_id=? AND a.enabled=1 AND a.revision=? AND a.domain=? AND ${AUTOMATION_SCOPE})`;
    guard.values.push(run.course_id, run.user_id, run.automatic_revision, run.automatic_domain);
  }
  return batch(statements, guard);
}

export async function knowledgeCourseOwned(userId: string, courseId: string) {
  return Boolean((await knowledgeQuery("SELECT id FROM courses WHERE id=? AND user_id=? AND is_hidden=0", [courseId, userId])).length);
}
interface EvidenceRow { document_name: string; id: string; concept_id: string | null; relation_id: string | null; document_id: string; source_hash: string; chunk_id: string; page: number; quote: string; confidence: string; content: string; }
export async function knowledgeGraph(userId: string, courseId: string) {
  const rows = await knowledgeQuery<EvidenceRow>(`SELECT e.*,r.document_id,r.source_hash,d.file_name AS document_name,SUBSTR(p.content,1,1800) AS content FROM knowledge_evidence e
    JOIN knowledge_extraction_runs r ON r.id=e.run_id AND r.user_id=e.user_id AND r.course_id=e.course_id AND r.status='succeeded'
    JOIN documents d ON d.id=r.document_id AND d.user_id=r.user_id AND d.course_id=r.course_id AND d.file_hash=r.source_hash
    JOIN courses c ON c.id=d.course_id
    JOIN document_chunks p ON p.id=e.chunk_id AND p.document_id=d.id AND p.user_id=d.user_id AND p.course_id=d.course_id AND p.page_number=e.page
    WHERE e.user_id=? AND e.course_id=? AND ${KM_SOURCE_SCOPE} ORDER BY e.id LIMIT 601`, [userId, courseId]);
  const evidence = rows.slice(0, 600).filter(row => row.content.replace(/\s+/g, " ").includes(row.quote));
  const conceptIds = [...new Set(evidence.flatMap(row => row.concept_id ? [row.concept_id] : []))];
  if (!conceptIds.length) return { nodes: [], edges: [], evidence: [], events: [], relationshipFeedback: [] as {id: string; relationId: string; evidenceId: string; kind: string; occurredAt: string}[], version: knowledgeId([]), truncated: rows.length > 600, coverage: "Legacy extracts sample the first eight chunks; explicit windows can cover more stored text. Inspect source coverage in assignment Sources. Diagrams are not assessed" };
  const nodes = await knowledgeQuery<{ id: string; name: string }>(`SELECT id,name FROM knowledge_concepts WHERE user_id=? AND course_id=? AND id IN (${conceptIds.map(() => "?").join(",")}) ORDER BY id LIMIT 201`, [userId, courseId, ...conceptIds]);
  const visibleNodes = nodes.slice(0, 200), nodeIds = new Set(visibleNodes.map(node => node.id));
  const relations = await knowledgeQuery<{ id: string; from_id: string; to_id: string; type: string }>("SELECT id,from_id,to_id,type FROM knowledge_relations WHERE user_id=? AND course_id=? ORDER BY id LIMIT 401", [userId, courseId]);
  const edgeEvidenceIds = new Set(evidence.map(row => row.relation_id));
  const edges = relations.slice(0, 400).filter(row => edgeEvidenceIds.has(row.id) && nodeIds.has(row.from_id) && nodeIds.has(row.to_id)).map(row => ({ id: row.id, from: row.from_id, to: row.to_id, type: row.type, reviewStatus: "unreviewed" }));
  const edgeIds = new Set(edges.map(edge => edge.id));
  const publicEvidence = evidence.filter(row => row.concept_id ? nodeIds.has(row.concept_id) : edgeIds.has(row.relation_id!)).map(row => ({ id: row.id, conceptId: row.concept_id, relationId: row.relation_id, documentId: row.document_id, documentName: row.document_name, hash: row.source_hash, page: row.page, quote: row.quote, confidence: row.confidence, confidenceOrigin: "model_self_report", sourceUrl: `/api/study/source?${new URLSearchParams({ id: row.document_id, hash: row.source_hash, page: String(row.page) })}` }));
  const evidenceIds = new Set(publicEvidence.map(row => row.id));
  const eventRows = await knowledgeQuery<{ id: string; concept_id: string; evidence_id: string; kind: KnowledgeProgressEvent["kind"]; occurred_at: Date | string; verified: number; conversation_id: string | null; message_id: string | null; origin_kind: string | null }>("SELECT id,concept_id,evidence_id,kind,occurred_at,verified,conversation_id,message_id,origin_kind FROM knowledge_learning_events WHERE user_id=? AND course_id=? ORDER BY occurred_at DESC,id DESC LIMIT 601", [userId, courseId]);
  const events = eventRows.slice(0, 600).filter(row => evidenceIds.has(row.evidence_id)).map(row => ({ id: row.id, conceptId: row.concept_id, evidenceId: row.evidence_id, kind: row.kind, occurredAt: new Date(row.occurred_at).toISOString(), verified: Boolean(row.verified), conversationId: row.conversation_id, messageId: row.message_id, originKind: row.origin_kind }));
  const feedbackRows = await knowledgeQuery<{id: string; relation_id: string; evidence_id: string; kind: string; occurred_at: Date | string}>("SELECT id,relation_id,evidence_id,kind,occurred_at FROM knowledge_relation_feedback WHERE user_id=? AND course_id=? ORDER BY occurred_at DESC,id DESC LIMIT 601", [userId,courseId]);
  const relationshipFeedback = feedbackRows.slice(0,600).filter(row => edgeIds.has(row.relation_id) && evidenceIds.has(row.evidence_id)).map(row => ({id: row.id,relationId: row.relation_id,evidenceId: row.evidence_id,kind: row.kind,occurredAt: new Date(row.occurred_at).toISOString()}));
  return { nodes: visibleNodes.map(node => ({ ...node, progress: deriveKnowledgeProgress(events.filter(event => event.conceptId === node.id)) })), edges, evidence: publicEvidence, events, relationshipFeedback,
    version: knowledgeId(publicEvidence.map(row => row.id), events.map(row => row.id), relationshipFeedback.map(row => row.id)), truncated: feedbackRows.length > 600 || rows.length > 600 || nodes.length > 200 || relations.length > 400 || eventRows.length > 600,
    coverage: "Legacy extracts sample the first eight chunks; explicit windows can cover more stored text. Inspect source coverage in assignment Sources. Diagrams are not assessed" };
}

/** Export currently authorized projections, with explicit bounds. Null while
 * paused preserves other account exports before an additive rollout. */
export async function exportKnowledgeMirror(userId: string) {
  const { knowledgeMirrorEnabled } = await import("./knowledge-mirror-release");
  if (!knowledgeMirrorEnabled()) return null;
  const courses = await knowledgeQuery<{ id: string }>("SELECT id FROM courses WHERE user_id=? AND is_hidden=0 ORDER BY id LIMIT 101", [userId]);
  const graphs = [];
  for (const course of courses.slice(0, 100)) graphs.push({ courseId: course.id, ...await knowledgeGraph(userId, course.id) });
  const automation = await knowledgeQuery("SELECT course_id,domain,enabled,revision FROM knowledge_automation WHERE user_id=? ORDER BY course_id LIMIT 101", [userId]);
  const { knowledgePracticeHistory } = await import("./knowledge-mirror-practice");
  const practice = await knowledgePracticeHistory(userId);
  const { exportPracticeWork } = await import("./knowledge-practice-work");
  const practiceWork = await exportPracticeWork(userId, practice.attempts.map(attempt => attempt.id));
  const { exportPracticeControls, exportSupersededPractice } = await import("./knowledge-practice-controls");
  const practiceControls = await exportPracticeControls(userId), supersededPractice = await exportSupersededPractice(userId);
  const supersededWork = await exportPracticeWork(userId,supersededPractice.attempts.map(attempt=>attempt.id));
  return { graphs, practice, practiceWork, practiceControls, supersededPractice, supersededWork, automation: automation.slice(0, 100), truncated: practice.truncated || practiceControls.truncated || supersededPractice.truncated || automation.length > 100 || courses.length > 100 || graphs.some(graph => graph.truncated), scope: "Currently accessible evidence-backed projections; paused/unavailable sources omitted; superseded originals separately labeled" };
}

export { batch as knowledgeBatch };
