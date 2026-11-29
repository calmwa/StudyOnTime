import { identifyStudyMessages } from "./study-message-identity";
import type { StudySuggestion } from "./study-suggestions";
import type { StudyPreparation } from "./study-preparation";
import { academicAssignmentContext, type AcademicAssignmentContext } from "./academic-context";
import { linkedAssignmentSources } from "./assignment-file-links";
import { studyDocumentScope, STUDY_DOCUMENT_SQL } from "./study-document-access";
import { createHash } from "node:crypto";
import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";
import type { RetrievedChunk } from "./rag";
import type { StudyWebCitation, StudyResearchSnapshot, StudyLesson, StudyAnswerDepth } from "./study-research-contract";
import { retainStudySources } from "./study-source-catalog";

export interface StudySource { id: string; name: string; hash: string; assignmentLink?: { page: number; excerpt: string; origin?: "assignment_link" | "module_context" }; }
export interface StudyCitation { documentId: string; name: string; hash: string; page: number; }
export interface StudyMessage { calculations?: import("./study-calculation").StudyCalculation[]; id?: string; createdAt?: string; replyToId?: string; interaction?: { action: "question" | "explain" | "example"; sourceVersions: { id: string; hash: string }[] }; role: "user" | "assistant"; content: string; citations?: StudyCitation[]; webCitations?: StudyWebCitation[]; lesson?: StudyLesson; answerDepth?: StudyAnswerDepth; researchMode?: "calculation" | "web" | "cached" | "class" | "course_requirement" | "unavailable"; researchSnapshot?: StudyResearchSnapshot; assignmentEvidence?: {quote:string;revision:string}[]; assignmentRevision?: string; usage?: { inputTokens: number; outputTokens: number }; provider?: string; model?: string; status?: "supported" | "insufficient" | "conflicting"; sourceIds?: string[]; saved?: boolean; unavailable?: boolean; topic?: string; retrieval?: { mode:string; inputTokens:number }; }
export interface StudyState { revision: number; sourceIds: string[]; messages: StudyMessage[]; }
export interface StudyContext { assignment: AcademicAssignmentContext; sources: StudySource[]; state: StudyState; suggestions?: StudySuggestion[]; preparation?: StudyPreparation; research?: { enabled:boolean;webAvailable:boolean }; }
export type StudyChunk = RetrievedChunk & { page: number; hash: string };
const emptyState = (): StudyState => ({ revision: 0, sourceIds: [], messages: [] });

/** Owned course projection for the existing ephemeral dashboard study panel.
 * No synthetic assignment, conversation or learning event is created. */
export async function studyCourseResearchContext(userId: string, courseId?: string) {
  if (!courseId) return { assignment: null, sources: [] as StudySource[], state: { messages: [] as StudyMessage[] }, courseName: "" };
  if (isMysqlConfigured()) {
    const course = await prisma.course.findFirst({ where: { id: courseId, userId, isHidden: false }, select: { name: true } });
    if (!course) return null;
    const documents = await prisma.document.findMany({ where: { ...await studyDocumentScope(userId, courseId), storedPath: { not: null }, chunks: { some: { pageNumber: { not: null } } } }, select: { id: true, fileName: true, fileHash: true }, orderBy: { fileName: "asc" }, take: 40 });
    return { assignment: null, sources: documents.map(document => ({ id: document.id, name: document.fileName, hash: document.fileHash })), state: { messages: [] as StudyMessage[] }, courseName: course.name };
  }
  const db = getDb(), course = db.prepare("SELECT name FROM courses WHERE id=? AND user_id=? AND is_hidden=0").get(courseId, userId) as {name:string} | undefined;
  if (!course) return null;
  const sources = db.prepare(`SELECT d.id,d.file_name AS name,d.file_hash AS hash FROM documents d WHERE d.user_id=? AND d.course_id=? AND ${STUDY_DOCUMENT_SQL} AND d.stored_path IS NOT NULL AND EXISTS (SELECT 1 FROM document_chunks c WHERE c.document_id=d.id AND c.page_number>0) ORDER BY d.file_name LIMIT 40`).all(userId, courseId) as StudySource[];
  return { assignment: null, sources, state: { messages: [] as StudyMessage[] }, courseName: course.name };
}
function conversationId(userId: string, assignmentId: string) { return createHash("sha256").update(JSON.stringify([userId, assignmentId])).digest("hex"); }

export async function studyContext(userId: string, assignmentId: string): Promise<StudyContext | null> {
  const assignment = await academicAssignmentContext(userId, assignmentId);
  if (!assignment) return null;
  const linked = (await linkedAssignmentSources(userId, assignmentId)).map(({ page, excerpt, origin, ...source }) => ({ ...source, assignmentLink: { page, excerpt, origin } }));
  const withLinks = (sources: StudySource[]): StudySource[] => [...linked, ...sources.filter(source => !linked.some(link => link.id === source.id))].slice(0, 100);
  if (isMysqlConfigured()) {
    const saved = await prisma.studyConversation.findUnique({ where: { userId_assignmentId: { userId, assignmentId } } });
    const savedIds: string[] = saved ? JSON.parse(saved.sourcesJson).slice(0, 10) : [];
    const where = { ...await studyDocumentScope(userId, assignment.courseId), storedPath: { not: null }, chunks: { some: { pageNumber: { not: null } } } };
    const documents = await prisma.document.findMany({ where, orderBy: { fileName: "asc" }, take: 100 });
    const selected = savedIds.length ? await prisma.document.findMany({ where: { ...where, id: { in: savedIds } }, take: 10 }) : [];
    const sources = [...selected, ...documents.filter(document => !selected.some(source => source.id === document.id))];
    const state = saved ? { revision: saved.revision, sourceIds: JSON.parse(saved.sourcesJson), messages: identifyStudyMessages(userId, assignmentId, JSON.parse(saved.messagesJson)) } : emptyState();
    return { assignment, sources: await retainStudySources(userId, assignment.courseId, withLinks(sources.map(d => ({ id: d.id, name: d.fileName, hash: d.fileHash }))), state), state };
  }
  const db = getDb();
  const sources = db.prepare(`SELECT id,file_name AS name,file_hash AS hash FROM documents d WHERE user_id=? AND course_id=? AND ${STUDY_DOCUMENT_SQL} AND stored_path IS NOT NULL AND EXISTS (SELECT 1 FROM document_chunks c WHERE c.document_id=d.id AND c.page_number IS NOT NULL) ORDER BY file_name LIMIT 100`).all(userId, assignment.courseId) as StudySource[];
  const saved = db.prepare("SELECT revision,sources_json,messages_json FROM study_conversations WHERE user_id=? AND assignment_id=?").get(userId, assignmentId) as { revision: number; sources_json: string; messages_json: string } | undefined;
  const savedIds: string[] = saved ? JSON.parse(saved.sources_json).slice(0, 10) : [];
  const selected = savedIds.length ? db.prepare(`SELECT id,file_name AS name,file_hash AS hash FROM documents d WHERE user_id=? AND course_id=? AND ${STUDY_DOCUMENT_SQL} AND stored_path IS NOT NULL AND EXISTS (SELECT 1 FROM document_chunks c WHERE c.document_id=d.id AND c.page_number IS NOT NULL) AND id IN (${savedIds.map(() => "?").join(",")}) LIMIT 10`).all(userId, assignment.courseId, ...savedIds) as StudySource[] : [];
  const state = saved ? { revision: saved.revision, sourceIds: JSON.parse(saved.sources_json), messages: identifyStudyMessages(userId, assignmentId, JSON.parse(saved.messages_json)) } : emptyState();
  return { assignment, sources: await retainStudySources(userId, assignment.courseId, withLinks([...selected, ...sources.filter(source => !selected.some(document => document.id === source.id))]), state), state };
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

/** Saved teaching must not expose material that is no longer accessible. Keep
 * raw storage intact; only the response projection is redacted. */
export function publicStudyContext(context: StudyContext): StudyContext {
  return { ...context, state: { ...context.state, messages: publicStudyMessages(context.state.messages,context.sources,context.assignment.revision) } };
}

export function publicStudyMessages(messages: StudyMessage[], sources: Pick<StudySource,"id" | "hash">[], assignmentRevision?: string): StudyMessage[] {
  return messages.map(message => {
    const visible = { ...message }; delete visible.researchSnapshot;
    if (message.role !== "assistant") return visible;
    if (assignmentRevision && message.assignmentRevision && assignmentRevision !== message.assignmentRevision) return { id: message.id, createdAt: message.createdAt, role: "assistant", content: "This answer used assignment context that has changed. Review the current instructions and ask again.", citations: [], saved: message.saved, unavailable: true };
    if (!message.citations?.some(c => !sources.some(s => s.id === c.documentId && s.hash === c.hash))) return visible;
    return { id: message.id, createdAt: message.createdAt, role: "assistant", content: "This answer used a source that is no longer available. Select current material and ask again.", citations: [], saved: message.saved, unavailable: true };
  });
}
