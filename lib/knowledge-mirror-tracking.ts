import { knowledgeMirrorEnabled } from "./knowledge-mirror-release";
import { knowledgeQuery, knowledgeGraph, knowledgeBatch, KM_SOURCE_SCOPE } from "./knowledge-mirror-store";
import { knowledgeId, normalizeConcept } from "./knowledge-mirror-types";
import { isMysqlConfigured } from "./prisma";
import type { StudyMessage } from "./study-workspace";

/** Explicit lexical mentions only. Never mine assistant answers or infer weakness. */
export function explicitlyMentionsConcept(text: string, term: string) {
  const normalized = normalizeConcept(term);
  if (normalized.length < 3) return false;
  const escaped = normalized.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}+#])${escaped}(?![\\p{L}\\p{N}+#])`, "u").test(normalizeConcept(text));
}
interface Conversation { id: string; user_id: string; course_id: string; assignment_id: string; revision: number; messages_json: string; knowledge_tracked_revision: number; }
/** Stored conversation is the replayable outbox. No client text, role or assessment
 * fields enter this function. Events and checkpoint commit atomically. */
export async function trackStudyConversation(userId: string, assignmentId: string) {
  if (!knowledgeMirrorEnabled()) return { status: "paused" };
  const [conversation] = await knowledgeQuery<Conversation>(`SELECT s.* FROM study_conversations s JOIN courses c ON c.id=s.course_id AND c.user_id=s.user_id JOIN assignments a ON a.id=s.assignment_id AND a.user_id=s.user_id AND a.course_id=s.course_id WHERE s.user_id=? AND s.assignment_id=? AND c.is_hidden=0`, [userId, assignmentId]);
  if (!conversation || conversation.knowledge_tracked_revision >= conversation.revision) return { status: "unchanged" };
  const messages: StudyMessage[] = JSON.parse(conversation.messages_json);
  if (!Array.isArray(messages) || messages.length > 40) return { status: "unsupported" };
  const graph = await knowledgeGraph(userId, conversation.course_id);
  const aliases = await knowledgeQuery<{ concept_id: string; name: string }>("SELECT concept_id,name FROM knowledge_aliases WHERE user_id=? AND course_id=? ORDER BY id LIMIT 1000", [userId, conversation.course_id]);
  const statements: Parameters<typeof knowledgeBatch>[0] = [];
  for (const message of messages) {
    if (message.role !== "user" || !message.id || !message.createdAt || !Number.isFinite(Date.parse(message.createdAt)) || !message.interaction || !["question", "explain", "example"].includes(message.interaction.action)) continue;
    const scope = message.interaction.sourceVersions;
    if (!Array.isArray(scope) || scope.length > 10) continue;
    const text = message.interaction.action === "question" ? message.content : message.topic || "";
    let attributed = 0;
    for (const node of graph.nodes) {
      if (attributed >= 10) break;
      if (![node.name, ...aliases.filter(alias => alias.concept_id === node.id).map(alias => alias.name)].some(name => explicitlyMentionsConcept(text, name))) continue;
      const evidence = graph.evidence.find(item => item.conceptId === node.id && scope.some(source => source.id === item.documentId && source.hash === item.hash));
      if (!evidence) continue;
      attributed++;
      const kind = message.interaction.action === "question" ? "asked" : "explanation_requested";
      const id = knowledgeId("study-interaction-v1", conversation.id, message.id, node.id, kind);
      // Recheck ownership, version, access and evidence in the publication transaction.
      // Evidence extracted after the interaction cannot retroactively establish exposure.
      statements.push({ sql: `INSERT INTO knowledge_learning_events(id,user_id,course_id,run_id,concept_id,evidence_id,kind,occurred_at,verified,conversation_id,message_id,origin_kind)
        SELECT ?,e.user_id,e.course_id,e.run_id,e.concept_id,e.id,?,?,0,?,?,? FROM knowledge_evidence e
        JOIN knowledge_extraction_runs r ON r.id=e.run_id AND r.status='succeeded'
        JOIN documents d ON d.id=r.document_id AND d.user_id=e.user_id AND d.file_hash=r.source_hash
        JOIN courses c ON c.id=d.course_id
        WHERE e.id=? AND e.user_id=? AND e.course_id=? AND r.finished_at<=? AND d.file_hash=? AND ${KM_SOURCE_SCOPE}
        ${isMysqlConfigured() ? "ON DUPLICATE KEY UPDATE id=knowledge_learning_events.id" : "ON CONFLICT DO NOTHING"}`,
        values: [id, kind, new Date(message.createdAt), conversation.id, message.id, `study_${message.interaction.action}`, evidence.id, userId, conversation.course_id, new Date(message.createdAt), evidence.hash] });
    }
  }
  const committed = await knowledgeBatch(statements, { sql: "UPDATE study_conversations SET knowledge_tracked_revision=? WHERE id=? AND user_id=? AND revision=? AND knowledge_tracked_revision<?", values: [conversation.revision, conversation.id, userId, conversation.revision, conversation.revision] });
  return { status: committed ? "tracked" : "conflict" };
}
export async function reconcileStudyInteractions() {
  if (!knowledgeMirrorEnabled()) return { processed: 0 };
  const pending = await knowledgeQuery<{user_id: string; assignment_id: string}>(`SELECT s.user_id,s.assignment_id FROM study_conversations s JOIN courses c ON c.id=s.course_id AND c.user_id=s.user_id WHERE s.knowledge_tracked_revision<s.revision AND c.is_hidden=0 ORDER BY s.id LIMIT 20`);
  let processed = 0;
  for (const conversation of pending) {
    try { await trackStudyConversation(conversation.user_id, conversation.assignment_id); processed++; } catch { /* Other owners continue; durable revision remains pending. */ }
  }
  return { processed };
}
