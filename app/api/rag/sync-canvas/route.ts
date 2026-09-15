import { readBoundedResponse } from "@/lib/bounded-response";
import { requestBudgetResponse } from "@/lib/request-budget";
import { storeDocument } from "@/lib/storage";
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensureTenantUser, getDb } from "@/lib/db";
import { decryptToken } from "@/lib/crypto";
import { fetchCanvasCourseFiles, normalizeCanvasDomain } from "@/lib/canvas";
import { extractDocumentText } from "@/lib/document-extract";
import { chunkText } from "@/lib/rag";
import { ensurePrismaTenantUser, isMysqlConfigured, prisma } from "@/lib/prisma";

const MAX_FILE_BYTES = 15 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    if (isMysqlConfigured()) await ensurePrismaTenantUser(userId); else ensureTenantUser(userId);
    const limited = await requestBudgetResponse(userId, "documents"); if (limited) return limited;
    const body = await request.json().catch(() => ({}));
    const courseId = typeof body.course_id === "string" ? body.course_id : "";
    if (isMysqlConfigured()) {
      const course = await prisma.course.findFirst({ where: { id: courseId, userId }, select: { id: true, canvasId: true } });
      if (!course || !course.canvasId) return NextResponse.json({ error: "A synced Canvas course is required" }, { status: 404 });
      const setting = await prisma.userSettings.findUnique({ where: { userId }, select: { encryptedCanvasToken: true, canvasDomain: true } });
      const token = setting?.encryptedCanvasToken ? decryptToken(setting.encryptedCanvasToken) : "";
      if (!token) return NextResponse.json({ error: "No Canvas API token configured" }, { status: 400 });
      const files = await fetchCanvasCourseFiles(course.canvasId, token, normalizeCanvasDomain(setting?.canvasDomain));
      const results: { file_name: string; status: "indexed" | "skipped" | "error"; chunks?: number; reason?: string }[] = [];
      for (const file of files) {
        try {
          const fileUrl = new URL(file.url); const domain = normalizeCanvasDomain(setting?.canvasDomain); if (fileUrl.origin !== domain) throw new Error("Canvas file URL is outside the configured Canvas origin");
          const response = await fetch(fileUrl, { headers: { Authorization: `Bearer ${token}`, Accept: "*/*" }, redirect: "error", signal: AbortSignal.timeout(30_000) }); if (!response.ok) throw new Error(`download returned ${response.status}`);
          const buffer = await readBoundedResponse(response, MAX_FILE_BYTES); if (buffer.byteLength > MAX_FILE_BYTES) { results.push({ file_name: file.display_name, status: "skipped", reason: "file exceeds 15 MB limit" }); continue; }
          const { text, format } = await extractDocumentText(buffer, file.display_name, file.content_type); const content = text.trim(); if (content.length < 20) { results.push({ file_name: file.display_name, status: "skipped", reason: "no usable text" }); continue; }
          const hash = createHash("sha256").update(buffer).digest("hex");
          const existing = await prisma.document.findUnique({ where: { userId_canvasFileId: { userId, canvasFileId: file.id } }, select: { id: true, courseId: true } });
          if (existing && existing.courseId !== course.id) throw new Error("Canvas file belongs to a different course");
          const documentId = existing?.id || `doc-${createHash("sha256").update(`${userId}:${course.id}:canvas-file:${file.id}`).digest("hex")}`; const fileName = file.display_name.slice(0, 255); const contentType = file.content_type || `application/${format}`;
          const storedPath = await storeDocument(userId, documentId, buffer, contentType);
      await prisma.document.upsert({ where: { userId_canvasFileId: { userId, canvasFileId: file.id }, courseId: course.id }, update: { storedPath, fileName, fileHash: hash, canvasUrl: file.url, contentType, sizeBytes: buffer.byteLength, canvasFileId: file.id }, create: { storedPath, id: documentId, userId, courseId: course.id, canvasFileId: file.id, fileName, fileHash: hash, canvasUrl: file.url, contentType, sizeBytes: buffer.byteLength } });
          const chunks = chunkText(content); await prisma.$transaction(async (tx) => { await tx.documentChunk.deleteMany({ where: { documentId, userId } }); if (chunks.length) await tx.documentChunk.createMany({ data: chunks.map((chunk, index) => ({ id: `${documentId}-${index}`, userId, documentId, courseId: course.id, chunkIndex: index, content: chunk, tokenCount: chunk.split(/\s+/).length })) }); });
          results.push({ file_name: file.display_name, status: "indexed", chunks: chunks.length });
        } catch (error) { results.push({ file_name: file.display_name, status: "error", reason: "File processing failed; check its size and format." }); }
      }
      return NextResponse.json({ success: true, course_id: course.id, discovered: files.length, indexed: results.filter((result) => result.status === "indexed").length, results });
    }
    const db = getDb();
    const course = db.prepare("SELECT id, canvas_id FROM courses WHERE id = ? AND user_id = ?").get(courseId, userId) as { id: string; canvas_id: number } | undefined;
    if (!course || !course.canvas_id) return NextResponse.json({ error: "A synced Canvas course is required" }, { status: 404 });
    const setting = db.prepare("SELECT encrypted_canvas_token, canvas_domain FROM user_settings WHERE user_id = ?").get(userId) as { encrypted_canvas_token?: string; canvas_domain?: string } | undefined;
    const token = setting?.encrypted_canvas_token ? decryptToken(setting.encrypted_canvas_token) : "";
    if (!token) return NextResponse.json({ error: "No Canvas API token configured" }, { status: 400 });
    const domain = normalizeCanvasDomain(setting?.canvas_domain);
    const files = await fetchCanvasCourseFiles(course.canvas_id, token, domain);
    const results: { file_name: string; status: "indexed" | "skipped" | "error"; chunks?: number; reason?: string }[] = [];
    for (const file of files) {
      try {
        const fileUrl = new URL(file.url);
        if (fileUrl.origin !== domain) throw new Error("Canvas file URL is outside the configured Canvas origin");
        const response = await fetch(fileUrl, { headers: { Authorization: `Bearer ${token}`, Accept: "*/*" }, redirect: "error", signal: AbortSignal.timeout(30_000) });
        if (!response.ok) throw new Error(`download returned ${response.status}`);
        const buffer = await readBoundedResponse(response, MAX_FILE_BYTES);
        if (buffer.byteLength > MAX_FILE_BYTES) { results.push({ file_name: file.display_name, status: "skipped", reason: "file exceeds 15 MB limit" }); continue; }
        const { text, format } = await extractDocumentText(buffer, file.display_name, file.content_type);
        const content = text.trim();
        if (content.length < 20) { results.push({ file_name: file.display_name, status: "skipped", reason: "no usable text" }); continue; }
        const hash = createHash("sha256").update(buffer).digest("hex");
        const existing = db.prepare("SELECT id,course_id FROM documents WHERE user_id=? AND canvas_file_id=?").get(userId, file.id) as { id: string; course_id: string } | undefined;
        if (existing && existing.course_id !== course.id) throw new Error("Canvas file belongs to a different course");
        const documentId = existing?.id || `doc-${createHash("sha256").update(`${userId}:${course.id}:canvas-file:${file.id}`).digest("hex")}`;
        db.prepare(`INSERT INTO documents (id,user_id,course_id,canvas_file_id,file_name,file_hash,canvas_url,content_type,size_bytes) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET file_name=excluded.file_name,file_hash=excluded.file_hash,canvas_url=excluded.canvas_url,size_bytes=excluded.size_bytes,content_type=excluded.content_type`).run(documentId, userId, course.id, file.id, file.display_name.slice(0, 255), hash, file.url, file.content_type || `application/${format}`, buffer.byteLength);
        const chunks = chunkText(content);
        const tx = db.transaction(() => {
          db.prepare("DELETE FROM document_chunks WHERE document_id = ? AND user_id = ?").run(documentId, userId);
          const insert = db.prepare("INSERT INTO document_chunks (id,user_id,document_id,course_id,chunk_index,content,token_count) VALUES (?,?,?,?,?,?,?)");
          chunks.forEach((chunk, index) => insert.run(`${documentId}-${index}`, userId, documentId, course.id, index, chunk, chunk.split(/\s+/).length));
        });
        tx();
        results.push({ file_name: file.display_name, status: "indexed", chunks: chunks.length });
      } catch (error) {
        results.push({ file_name: file.display_name, status: "error", reason: "File processing failed; check its size and format." });
      }
    }
    return NextResponse.json({ success: true, course_id: course.id, discovered: files.length, indexed: results.filter((result) => result.status === "indexed").length, results });
  } catch (error) {
    const authResponse = authErrorResponse(error);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: "Canvas document sync failed" }, { status: 500 });
  }
}
