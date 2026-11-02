import { studyDocumentScope, STUDY_DOCUMENT_SQL } from "@/lib/study-document-access";
import { requireTenantUserId, authErrorResponse } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { isMysqlConfigured, prisma } from "@/lib/prisma";
import { databaseErrorResponse } from "@/lib/database-errors";
import { latePolicyExcerpts } from "@/lib/course-policies";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const userId = requireTenantUserId(request);
    const { id } = await context.params;
    let sources: { title: string; url: string | null; text: string }[];
    if (isMysqlConfigured()) {
      if (!await prisma.course.findFirst({ where: { id, userId }, select: { id: true } })) return Response.json({ error: "Course not found" }, { status: 404 });
      const documents = await prisma.document.findMany({ where: await studyDocumentScope(userId, id), include: { chunks: { orderBy: { chunkIndex: "asc" } } } });
      sources = documents.filter(d => /syllabus|polic/i.test(d.fileName)).map(d => ({ title: d.fileName, url: d.canvasUrl, text: d.chunks.map(c => c.content).join("\n") }));
    } else {
      const db = getDb();
      if (!db.prepare("SELECT id FROM courses WHERE id = ? AND user_id = ?").get(id, userId)) return Response.json({ error: "Course not found" }, { status: 404 });
      const documents = db.prepare(`SELECT id, file_name, canvas_url FROM documents d WHERE course_id = ? AND user_id = ? AND ${STUDY_DOCUMENT_SQL}`).all(id, userId) as { id: string; file_name: string; canvas_url: string | null }[];
      sources = documents.filter(d => /syllabus|polic/i.test(d.file_name)).map(d => ({ title: d.file_name, url: d.canvas_url, text: (db.prepare("SELECT content FROM document_chunks WHERE document_id = ? AND user_id = ? ORDER BY chunk_index").all(d.id, userId) as { content: string }[]).map(c => c.content).join("\n") }));
    }
    return Response.json({ sources: sources.map(s => ({ title: s.title, url: s.url, excerpts: latePolicyExcerpts(s.text) })), note: "Assignment-specific instructions and instructor-approved exceptions may override the general policy. An open Canvas submission box does not guarantee late credit." }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return authErrorResponse(error) || databaseErrorResponse(error) || Response.json({ error: "Unable to load course policies. Please retry." }, { status: 500 });
  }
}
