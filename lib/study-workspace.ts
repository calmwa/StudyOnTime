import { studyDocumentScope, STUDY_DOCUMENT_SQL } from "./study-document-access";
import { createHash } from "node:crypto";
import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";
import type { RetrievedChunk } from "./rag";

export interface StudySource { id: string; name: string; hash: string; }
export interface StudyCitation { documentId: string; name: string; hash: string; page: number; }
export interface StudyMessage { role: "user" | "assistant"; content: string; citations?: StudyCitation[]; usage?: { inputTokens: number; outputTokens: number }; provider?: string; model?: string; }
export interface StudyState { revision: number; sourceIds: string[]; messages: StudyMessage[]; }
export interface StudyContext { assignment: { id: string; name: string; description: string; courseId: string; courseName: string }; sources: StudySource[]; state: StudyState; }
export type StudyChunk = RetrievedChunk & { page: number; hash: string };
const emptyState = (): StudyState => ({ revision: 0, sourceIds: [], messages: [] });
function conversationId(userId: string, assignmentId: string) { return createHash("sha256").update(JSON.stringify([userId, assignmentId])).digest("hex"); }

export async function studyContext(userId: string, assignmentId: string): Promise<StudyContext | null> {
  if (isMysqlConfigured()) {
    const assignment = await prisma.assignment.findFirst({ where: { id: assignmentId, userId }, include: { course: { select: { code: true, name: true } } } });
    if (!assignment) return null;
    const documents = await prisma.document.findMany({ where: { ...await studyDocumentScope(userId, assignment.courseId), storedPath: { not: null }, chunks: { some: { pageNumber: { not: null } } } }, orderBy: { fileName: "asc" }, take: 100 });
    const saved = await prisma.studyConversation.findUnique({ where: { userId_assignmentId: { userId, assignmentId } } });
    return { assignment: { id: assignment.id, name: assignment.name, description: assignment.description || "", courseId: assignment.courseId, courseName: `${assignment.course.code} — ${assignment.course.name}` }, sources: documents.map(d => ({ id: d.id, name: d.fileName, hash: d.fileHash })), state: saved ? { revision: saved.revision, sourceIds: JSON.parse(saved.sourcesJson), messages: JSON.parse(saved.messagesJson) } : emptyState() };
  }
  const db = getDb();
  const assignment = db.prepare("SELECT a.id,a.name,COALESCE(a.description,'') AS description,a.course_id AS courseId,c.code || ' — ' || c.name AS courseName FROM assignments a JOIN courses c ON c.id=a.course_id WHERE a.id=? AND a.user_id=?").get(assignmentId, userId) as StudyContext["assignment"] | undefined;
  if (!assignment) return null;
  const sources = db.prepare(`SELECT id,file_name AS name,file_hash AS hash FROM documents d WHERE user_id=? AND course_id=? AND ${STUDY_DOCUMENT_SQL} AND stored_path IS NOT NULL AND EXISTS (SELECT 1 FROM document_chunks c WHERE c.document_id=d.id AND c.page_number IS NOT NULL) ORDER BY file_name LIMIT 100`).all(userId, assignment.courseId) as StudySource[];
  const saved = db.prepare("SELECT revision,sources_json,messages_json FROM study_conversations WHERE user_id=? AND assignment_id=?").get(userId, assignmentId) as { revision: number; sources_json: string; messages_json: string } | undefined;
  return { assignment, sources, state: saved ? { revision: saved.revision, sourceIds: JSON.parse(saved.sources_json), messages: JSON.parse(saved.messages_json) } : emptyState() };
}

export async function studyChunks(userId: string, courseId: string, sourceIds: string[]): Promise<StudyChunk[]> {
  if (!sourceIds.length) return [];
  if (isMysqlConfigured()) {
    const rows = await prisma.documentChunk.findMany({ where: { userId, courseId, documentId: { in: sourceIds }, pageNumber: { not: null }, document: { ...await studyDocumentScope(userId,courseId), storedPath: { not: null } } }, include: { document: { select: { fileName: true, fileHash: true } } }, orderBy: { id: "asc" }, take: 2000 });
    return rows.map(r => ({ id: r.id, document_id: r.documentId, file_name: r.document.fileName, hash: r.document.fileHash, course_id: r.courseId, chunk_index: r.chunkIndex, content: r.content, page: r.pageNumber!, score: 0 }));
  }
  return getDb().prepare(`SELECT c.id,c.document_id,d.file_name,d.file_hash AS hash,c.course_id,c.chunk_index,c.content,c.page_number AS page,0 AS score FROM document_chunks c JOIN documents d ON d.id=c.document_id WHERE c.user_id=? AND c.course_id=? AND d.user_id=? AND d.course_id=? AND ${STUDY_DOCUMENT_SQL} AND d.stored_path IS NOT NULL AND c.page_number IS NOT NULL AND c.document_id IN (${sourceIds.map(() => "?").join(",")}) ORDER BY c.id LIMIT 2000`).all(userId, courseId, userId, courseId, ...sourceIds) as StudyChunk[];
}

/** Optimistic writes prevent concurrent browser tabs from overwriting a conversation. */
export async function saveStudyState(userId: string, context: StudyContext, next: StudyState) {
  const id = conversationId(userId, context.assignment.id);
  if (isMysqlConfigured()) {
    await prisma.studyConversation.upsert({ where: { id }, update: {}, create: { id, userId, courseId: context.assignment.courseId, assignmentId: context.assignment.id, messagesJson: "[]", sourcesJson: "[]" } });
    const result = await prisma.studyConversation.updateMany({ where: { id, userId, revision: context.state.revision }, data: { messagesJson: JSON.stringify(next.messages), sourcesJson: JSON.stringify(next.sourceIds), revision: { increment: 1 } } });
    return result.count === 1;
  }
  const db = getDb();
  return db.transaction(() => {
    db.prepare("INSERT OR IGNORE INTO study_conversations(id,user_id,course_id,assignment_id,messages_json,sources_json) VALUES (?,?,?,?, '[]','[]')").run(id, userId, context.assignment.courseId, context.assignment.id);
    return db.prepare("UPDATE study_conversations SET messages_json=?,sources_json=?,revision=revision+1 WHERE id=? AND user_id=? AND revision=?").run(JSON.stringify(next.messages), JSON.stringify(next.sourceIds), id, userId, context.state.revision).changes === 1;
  })();
}
