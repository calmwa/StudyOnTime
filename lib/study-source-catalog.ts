import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";
import { studyDocumentScope, STUDY_DOCUMENT_SQL } from "./study-document-access";
import type { StudySource, StudyState } from "./study-workspace";

/** Catalog pagination is not source revocation. Resolve saved choices and past
 * citations through current permissions, without changing the selection/history.
 * Callers supply their bounded catalog (100 assignment / 40 course sources). */
export async function retainStudySources(userId: string, courseId: string, sources: StudySource[], state: StudyState): Promise<StudySource[]> {
  const retained = [...new Set([
    ...state.sourceIds.slice(0, 10),
    ...state.messages.filter(message => message.role === "assistant").flatMap(message => message.citations?.map(citation => citation.documentId) || []),
  ])].filter(id => typeof id === "string" && id.length > 0 && id.length <= 191).slice(0, 200);
  const listed = new Set(sources.map(source => source.id));
  const missing = retained.filter(id => !listed.has(id));
  if (!missing.length) return sources;

  const eligible = isMysqlConfigured()
    ? (await prisma.document.findMany({
      where: { ...await studyDocumentScope(userId, courseId), id: { in: missing }, storedPath: { not: null },
        course: { userId, isHidden: false }, chunks: { some: { userId, courseId, pageNumber: { gt: 0 } } } },
      select: { id: true, fileName: true, fileHash: true }, orderBy: { id: "asc" }, take: 200,
    })).map(document => ({ id: document.id, name: document.fileName, hash: document.fileHash }))
    : getDb().prepare(`SELECT d.id,d.file_name AS name,d.file_hash AS hash FROM documents d
      JOIN courses c ON c.id=d.course_id AND c.user_id=d.user_id AND c.is_hidden=0
      WHERE d.user_id=? AND d.course_id=? AND ${STUDY_DOCUMENT_SQL} AND d.stored_path IS NOT NULL
      AND EXISTS (SELECT 1 FROM document_chunks p WHERE p.document_id=d.id AND p.user_id=d.user_id AND p.course_id=d.course_id AND p.page_number>0)
      AND d.id IN (${missing.map(() => "?").join(",")}) ORDER BY d.id LIMIT 200`).all(userId, courseId, ...missing) as StudySource[];
  return [...sources, ...eligible];
}
