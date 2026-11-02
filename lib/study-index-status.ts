import { randomUUID } from "node:crypto";
import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";
import { studyDocumentScope, STUDY_DOCUMENT_SQL } from "./study-document-access";
import { VECTOR_PIPELINE } from "./study-vector-client";

export type StudyIndexState = "waiting" | "preparing" | "prepared" | "failed" | "unsupported";
export interface StudyIndexStatus { id: string; name: string; status: StudyIndexState; }
function indexState(marker: string | null, indexed: unknown): StudyIndexState {
  if (marker === `failed:${VECTOR_PIPELINE}`) return "failed";
  if (marker === `unsupported:${VECTOR_PIPELINE}`) return "unsupported";
  if (marker === "pending" || marker?.startsWith("queued:")) return "preparing";
  if (marker && /^[a-f0-9]{64}$/.test(marker) && indexed) return "prepared";
  return "waiting";
}
export async function ownsStudyCourse(userId: string, courseId: string) {
  return isMysqlConfigured()
    ? Boolean(await prisma.course.findFirst({ where: { id: courseId, userId }, select: { id: true } }))
    : Boolean(getDb().prepare("SELECT 1 FROM courses WHERE id=? AND user_id=?").get(courseId, userId));
}
export async function studyIndexStatuses(userId: string, courseId: string): Promise<StudyIndexStatus[]> {
  if (isMysqlConfigured()) {
    const rows = await prisma.document.findMany({ where: { ...await studyDocumentScope(userId, courseId), storedPath: { not: null }, chunks: { some: { pageNumber: { not: null } } } }, select: { id: true, fileName: true, vectorIndex: true, vectorIndexedAt: true }, orderBy: { fileName: "asc" }, take: 100 });
    return rows.map(row => ({ id: row.id, name: row.fileName, status: indexState(row.vectorIndex, row.vectorIndexedAt) }));
  }
  const rows = getDb().prepare(`SELECT d.id,d.file_name AS name,d.vector_index AS marker,d.vector_indexed_at AS indexed FROM documents d WHERE d.user_id=? AND d.course_id=? AND ${STUDY_DOCUMENT_SQL} AND d.stored_path IS NOT NULL AND EXISTS (SELECT 1 FROM document_chunks c WHERE c.document_id=d.id AND c.page_number IS NOT NULL) ORDER BY d.file_name LIMIT 100`).all(userId, courseId) as { id: string; name: string; marker: string | null; indexed: string | null }[];
  return rows.map(row => ({ id: row.id, name: row.name, status: indexState(row.marker, row.indexed) }));
}

/** Claim once before event delivery. A crash or failed delivery remains eligible
 * for reconciliation; concurrent clicks cannot create additional retry jobs. */
export async function queueFailedStudyIndex(userId: string, courseId: string, documentId: string): Promise<string | null> {
  const eventId = `retry:${randomUUID()}`;
  const marker = `queued:${eventId}`;
  const failed = `failed:${VECTOR_PIPELINE}`;
  if (isMysqlConfigured()) {
    const result = await prisma.document.updateMany({ where: { id: documentId, ...await studyDocumentScope(userId, courseId), vectorIndex: failed, storedPath: { not: null }, chunks: { some: { pageNumber: { not: null } } } }, data: { vectorIndex: marker, vectorIndexedAt: null } });
    return result.count === 1 ? eventId : null;
  }
  const result = getDb().prepare(`UPDATE documents AS d SET vector_index=?,vector_indexed_at=NULL WHERE d.id=? AND d.user_id=? AND d.course_id=? AND d.vector_index=? AND ${STUDY_DOCUMENT_SQL} AND d.stored_path IS NOT NULL AND EXISTS (SELECT 1 FROM document_chunks c WHERE c.document_id=d.id AND c.page_number IS NOT NULL)`).run(marker, documentId, userId, courseId, failed);
  return result.changes === 1 ? eventId : null;
}
