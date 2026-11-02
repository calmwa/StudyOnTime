import { studyDocumentScope, STUDY_DOCUMENT_SQL } from "@/lib/study-document-access";
import { downloadDocument } from "@/lib/storage";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensureTenantUser, getDb } from "@/lib/db";
import { ensurePrismaTenantUser, isMysqlConfigured, prisma } from "@/lib/prisma";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const userId = requireTenantUserId(_request);
    const { id } = await params;
    if (isMysqlConfigured()) {
      await ensurePrismaTenantUser(userId);
      const document = await prisma.document.findFirst({ where: { id, ...await studyDocumentScope(userId) }, include: { course: { select: { code: true, name: true } }, chunks: { orderBy: { chunkIndex: "asc" }, select: { content: true } } } });
      if (!document) return Response.json({ error: "Document not found" }, { status: 404 });
      if (document.storedPath && new URL(_request.url).searchParams.get("download") === "1") return downloadDocument(userId, document.storedPath, document.fileName);
      const body = `Course: ${document.course.code} — ${document.course.name}\nDocument: ${document.fileName}\n\n${document.chunks.map((chunk) => chunk.content).join("\n\n")}`;
      return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Content-Disposition": `inline; filename="${document.fileName.replace(/[^A-Za-z0-9._-]/g, "_")}"` } });
    }
    ensureTenantUser(userId);
    const db = getDb();
    const document = db.prepare(`SELECT d.file_name, d.content_type, d.stored_path, c.code AS course_code, c.name AS course_name FROM documents d JOIN courses c ON c.id = d.course_id WHERE d.id = ? AND d.user_id = ? AND ${STUDY_DOCUMENT_SQL}`).get(id, userId) as { file_name: string; content_type?: string; stored_path?: string; course_code: string; course_name: string } | undefined;
    if (!document) return Response.json({ error: "Document not found" }, { status: 404 });
    if (document.stored_path && new URL(_request.url).searchParams.get("download") === "1") return downloadDocument(userId, document.stored_path, document.file_name);
    const chunks = db.prepare("SELECT content FROM document_chunks WHERE document_id = ? AND user_id = ? ORDER BY chunk_index ASC").all(id, userId) as { content: string }[];
    const body = `Course: ${document.course_code} — ${document.course_name}\nDocument: ${document.file_name}\n\n${chunks.map((chunk) => chunk.content).join("\n\n")}`;
    return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Content-Disposition": `inline; filename="${document.file_name.replace(/[^A-Za-z0-9._-]/g, "_")}"` } });
  } catch (error) {
    const authResponse = authErrorResponse(error);
    if (authResponse) return authResponse;
    return Response.json({ error: "Document retrieval failed" }, { status: 500 });
  }
}
