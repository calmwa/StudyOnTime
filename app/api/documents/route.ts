import { studyDocumentScope, STUDY_DOCUMENT_SQL } from "@/lib/study-document-access";
import { NextResponse } from "next/server";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensureTenantUser, getDb } from "@/lib/db";
import { ensurePrismaTenantUser, isMysqlConfigured, prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    if (isMysqlConfigured()) {
      await ensurePrismaTenantUser(userId);
      const documents = await prisma.document.findMany({ where: await studyDocumentScope(userId), orderBy: { createdAt: "desc" }, include: { course: { select: { code: true, name: true } } } });
      return NextResponse.json({ documents: documents.map((document) => ({ ...document, user_id: document.userId, course_id: document.courseId, canvas_file_id: document.canvasFileId, file_name: document.fileName, file_hash: document.fileHash, canvas_url: document.canvasUrl, content_type: document.contentType, size_bytes: document.sizeBytes, stored_path: document.storedPath, vector_indexed_at: document.vectorIndexedAt, created_at: document.createdAt, course_code: document.course.code, course_name: document.course.name })) }, { headers: { "Cache-Control": "no-store" } });
    }
    ensureTenantUser(userId);
    const documents = getDb().prepare(`SELECT d.*, c.code AS course_code, c.name AS course_name FROM documents d JOIN courses c ON c.id = d.course_id WHERE d.user_id = ? AND ${STUDY_DOCUMENT_SQL} ORDER BY d.created_at DESC`).all(userId);
    return NextResponse.json({ documents }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const authResponse = authErrorResponse(error);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: "Document listing failed" }, { status: 500 });
  }
}
