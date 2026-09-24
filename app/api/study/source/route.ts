import { studyDocumentScope, STUDY_DOCUMENT_SQL } from "@/lib/study-document-access";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { studyBuddyUnavailable } from "@/lib/study-buddy-release";
import { isMysqlConfigured, prisma } from "@/lib/prisma";
import { getDb } from "@/lib/db";
import { readStoredDocument } from "@/lib/storage";

export async function GET(request: Request) {
  const paused = studyBuddyUnavailable(); if (paused) return paused;
  try {
    const userId = requireTenantUserId(request);
    const params = new URL(request.url).searchParams;
    const id = params.get("id") || "", hash = params.get("hash") || "", page = Number(params.get("page"));
    if (!id || !hash || !Number.isInteger(page) || page < 1) return Response.json({ error: "Invalid source location" }, { status: 400 });
    let path: string | null = null;
    if (isMysqlConfigured()) {
      const document = await prisma.document.findFirst({ where: { ...await studyDocumentScope(userId), id, fileHash: hash, chunks: { some: { userId, pageNumber: page } } }, select: { storedPath: true } });
      path = document?.storedPath || null;
    } else {
      const document = getDb().prepare(`SELECT stored_path FROM documents d WHERE id=? AND user_id=? AND file_hash=? AND ${STUDY_DOCUMENT_SQL} AND EXISTS (SELECT 1 FROM document_chunks c WHERE c.document_id=d.id AND c.user_id=? AND c.page_number=?)`).get(id, userId, hash, userId, page) as { stored_path: string | null } | undefined;
      path = document?.stored_path || null;
    }
    if (!path) return Response.json({ error: "This source version or page is no longer available" }, { status: 404 });
    const bytes = await readStoredDocument(userId, path);
    return new Response(bytes as BodyInit, { headers: { "Content-Type": "application/pdf", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) { return authErrorResponse(error) || Response.json({ error: "Source preview unavailable" }, { status: 503 }); }
}
