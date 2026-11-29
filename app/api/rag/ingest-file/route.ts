import { dispatchStudyIndex } from "@/lib/inngest/client";
import { requestBudgetResponse } from "@/lib/request-budget";
import { storeDocument } from "@/lib/storage";
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensureTenantUser, getDb } from "@/lib/db";
import { ensurePrismaTenantUser, isMysqlConfigured, prisma } from "@/lib/prisma";
import { chunkExtractedDocument } from "@/lib/rag";
import { DocumentExtractionError, extractDocumentText } from "@/lib/document-extract";

export async function POST(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    if (isMysqlConfigured()) await ensurePrismaTenantUser(userId); else ensureTenantUser(userId);
    const limited = await requestBudgetResponse(userId, "documents"); if (limited) return limited;
    const form = await request.formData();
    const courseId = String(form.get("course_id") || "");
    const file = form.get("file");
    if (!courseId || !(file instanceof File)) return NextResponse.json({ error: "course_id and file are required" }, { status: 400 });
    if (file.size > 4 * 1024 * 1024) return NextResponse.json({ error: "Files must be 4 MB or smaller" }, { status: 413 });
    if (isMysqlConfigured()) {
      const course = await prisma.course.findFirst({ where: { id: courseId, userId } });
      if (!course) return NextResponse.json({ error: "Course not found" }, { status: 404 });
      const buffer = Buffer.from(await file.arrayBuffer());
      const extracted = await extractDocumentText(buffer, file.name, file.type);
      const { text, format } = extracted;
      const content = text.trim();
      if (content.length < 20) return NextResponse.json({ error: "No usable text was extracted from this file" }, { status: 422 });
      const hash = createHash("sha256").update(buffer).digest("hex");
      const documentId = `doc-${createHash("sha256").update(userId + ":" + courseId + ":" + hash).digest("hex")}`;
      const fileName = file.name.slice(0, 255);
      const storedPath = await storeDocument(userId, documentId, buffer, file.type || "application/octet-stream");
      const chunks = chunkExtractedDocument(extracted);
      await prisma.$transaction(async (tx) => {
        await tx.document.upsert({ where: { id: documentId }, update: { storedPath, fileName, fileHash: hash, contentType: file.type || "application/octet-stream", sizeBytes: buffer.length }, create: { storedPath, id: documentId, userId, courseId, fileName, fileHash: hash, contentType: file.type || "application/octet-stream", sizeBytes: buffer.length } });
        await tx.documentChunk.deleteMany({ where: { documentId, userId } });
        if (chunks.length) await tx.documentChunk.createMany({ data: chunks.map((chunk, index) => ({ id: `${documentId}-${index}`, userId, documentId, courseId, chunkIndex: index, content: chunk.content, pageNumber: chunk.pageNumber, tokenCount: chunk.content.split(/\s+/).length })) });
      });
      await dispatchStudyIndex(documentId).catch(() => console.warn("Study index delivery deferred to reconciliation"));
      return NextResponse.json({ success: true, document_id: documentId, file_name: file.name, format, chunks: chunks.length, extracted_characters: content.length });
    }
    const db = getDb();
    if (!db.prepare("SELECT 1 FROM courses WHERE id = ? AND user_id = ?").get(courseId, userId)) return NextResponse.json({ error: "Course not found" }, { status: 404 });
    const buffer = Buffer.from(await file.arrayBuffer());
    const extracted = await extractDocumentText(buffer, file.name, file.type);
    const { text, format } = extracted;
    const content = text.trim();
    if (content.length < 20) return NextResponse.json({ error: "No usable text was extracted from this file" }, { status: 422 });
    const hash = createHash("sha256").update(buffer).digest("hex");
    const documentId = `doc-${createHash("sha256").update(userId + ":" + courseId + ":" + hash).digest("hex")}`;
    const storedPath = await storeDocument(userId, documentId, buffer, file.type || "application/octet-stream");
    const chunks = chunkExtractedDocument(extracted);
    const tx = db.transaction(() => {
      db.prepare(`INSERT INTO documents (id,user_id,course_id,file_name,file_hash,content_type,size_bytes,stored_path) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET file_name=excluded.file_name,size_bytes=excluded.size_bytes,content_type=excluded.content_type,stored_path=excluded.stored_path`).run(documentId, userId, courseId, file.name.slice(0, 255), hash, file.type || "application/octet-stream", buffer.length, storedPath);
      db.prepare("DELETE FROM document_chunks WHERE document_id = ? AND user_id = ?").run(documentId, userId);
      const insert = db.prepare("INSERT INTO document_chunks (id,user_id,document_id,course_id,chunk_index,content,token_count,page_number) VALUES (?,?,?,?,?,?,?,?)");
      chunks.forEach((chunk, index) => insert.run(`${documentId}-${index}`, userId, documentId, courseId, index, chunk.content, chunk.content.split(/\s+/).length, chunk.pageNumber));
    });
    tx();
    await dispatchStudyIndex(documentId).catch(() => console.warn("Study index delivery deferred to reconciliation"));
    return NextResponse.json({ success: true, document_id: documentId, file_name: file.name, format, chunks: chunks.length, extracted_characters: content.length });
  } catch (error) {
    const authResponse = authErrorResponse(error);
    if (authResponse) return authResponse;
    if (error instanceof DocumentExtractionError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: "File ingestion failed" }, { status: 500 });
  }
}
