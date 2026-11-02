import { studyDocumentScope, STUDY_DOCUMENT_SQL } from "./study-document-access";
import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";
import { assignmentText } from "./assignment-overview";
import type { SummaryKind, SummarySource } from "./summary-content";

export async function summarySources(userId: string, kind: SummaryKind, id: string): Promise<{ courseId: string; sources: SummarySource[] } | null> {
  let courseId: string;
  let source: SummarySource;
  if (isMysqlConfigured()) {
    if (kind === "announcement") {
      const item = await prisma.announcement.findFirst({ where: { id, userId } });
      if (!item) return null;
      return { courseId: item.courseId, sources: [{ title: item.title, text: assignmentText(item.message), url: null }] };
    }
    const item = await prisma.assignment.findFirst({ where: { id, userId } });
    if (!item) return null;
    courseId = item.courseId;
    source = { title: item.name, text: assignmentText(item.description), url: null };
  } else {
    const db = getDb();
    if (kind === "announcement") {
      const item = db.prepare("SELECT course_id, title, message FROM announcements WHERE id=? AND user_id=?").get(id, userId) as { course_id: string; title: string; message: string } | undefined;
      if (!item) return null;
      return { courseId: item.course_id, sources: [{ title: item.title, text: assignmentText(item.message), url: null }] };
    }
    const item = db.prepare("SELECT course_id, name, description FROM assignments WHERE id=? AND user_id=?").get(id, userId) as { course_id: string; name: string; description: string | null } | undefined;
    if (!item) return null;
    courseId = item.course_id;
    source = { title: item.name, text: assignmentText(item.description), url: null };
  }
  if (kind === "assignment") return { courseId, sources: [source] };
  const sources = [source];
  if (isMysqlConfigured()) {
    const docs = await prisma.document.findMany({ where: { AND: [await studyDocumentScope(userId, courseId)], OR: [{ fileName: { contains: "syllabus" } }, { fileName: { contains: "polic" } }] }, orderBy: { id: "asc" }, take: 11, include: { chunks: { where: { userId }, orderBy: { chunkIndex: "asc" }, take: 101 } } });
    if (docs.length > 10 || docs.some(d => d.chunks.length > 100)) throw new Error("Source material too large");
    sources.push(...docs.map(d => ({ title: d.fileName, text: d.chunks.map(c => c.content).join("\n"), url: `/api/documents/${encodeURIComponent(d.id)}` })));
  } else {
    const db = getDb();
    const docs = db.prepare(`SELECT id,file_name FROM documents d WHERE user_id=? AND course_id=? AND (LOWER(file_name) LIKE '%syllabus%' OR LOWER(file_name) LIKE '%polic%') AND ${STUDY_DOCUMENT_SQL} ORDER BY id LIMIT 11`).all(userId, courseId) as { id: string; file_name: string }[];
    if (docs.length > 10) throw new Error("Source material too large");
    for (const d of docs) {
      const chunks = db.prepare("SELECT content FROM document_chunks WHERE document_id=? AND user_id=? ORDER BY chunk_index LIMIT 101").all(d.id, userId) as { content: string }[];
      if (chunks.length > 100) throw new Error("Source material too large");
      sources.push({ title: d.file_name, text: chunks.map(c => c.content).join("\n"), url: `/api/documents/${encodeURIComponent(d.id)}` });
    }
  }
  return { courseId, sources };
}
