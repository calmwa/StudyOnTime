import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensureTenantUser, getDb } from "@/lib/db";
import { chunkText } from "@/lib/rag";
import { extractDocumentText } from "@/lib/document-extract";

export async function POST(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    ensureTenantUser(userId);
    const form = await request.formData();
    const courseId = String(form.get("course_id") || "");
    const file = form.get("file");
    if (!courseId || !(file instanceof File)) return NextResponse.json({ error: "course_id and file are required" }, { status: 400 });
    if (file.size > 15 * 1024 * 1024) return NextResponse.json({ error: "Files must be 15 MB or smaller" }, { status: 413 });
    const db = getDb();
    if (!db.prepare("SELECT 1 FROM courses WHERE id = ? AND user_id = ?").get(courseId, userId)) return NextResponse.json({ error: "Course not found" }, { status: 404 });
    const buffer = Buffer.from(await file.arrayBuffer());
    const { text, format } = await extractDocumentText(buffer, file.name, file.type);
    const content = text.trim();
    if (content.length < 20) return NextResponse.json({ error: "No usable text was extracted from this file" }, { status: 422 });
    const hash = createHash("sha256").update(buffer).digest("hex");
    const documentId = `doc-${userId}-${hash.slice(0, 24)}`;
    db.prepare(`INSERT INTO documents (id,user_id,course_id,file_name,file_hash,content_type,size_bytes) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET file_name=excluded.file_name,size_bytes=excluded.size_bytes,content_type=excluded.content_type`).run(documentId, userId, courseId, file.name.slice(0, 255), hash, file.type || "application/octet-stream", buffer.length);
    const chunks = chunkText(content);
    const tx = db.transaction(() => {
      db.prepare("DELETE FROM document_chunks WHERE document_id = ? AND user_id = ?").run(documentId, userId);
      const insert = db.prepare("INSERT INTO document_chunks (id,user_id,document_id,course_id,chunk_index,content,token_count) VALUES (?,?,?,?,?,?,?)");
      chunks.forEach((chunk, index) => insert.run(`${documentId}-${index}`, userId, documentId, courseId, index, chunk, chunk.split(/\s+/).length));
    });
    tx();
    return NextResponse.json({ success: true, document_id: documentId, file_name: file.name, format, chunks: chunks.length, extracted_characters: content.length });
  } catch (error) {
    const authResponse = authErrorResponse(error);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: error instanceof Error ? error.message : "File ingestion failed" }, { status: 500 });
  }
}
