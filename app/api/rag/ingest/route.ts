import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensureTenantUser, getDb } from "@/lib/db";
import { chunkText } from "@/lib/rag";

export async function POST(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    ensureTenantUser(userId);
    const body = await request.json();
    const content = typeof body.content === "string" ? body.content.trim() : "";
    if (content.length < 20 || content.length > 2_000_000) return NextResponse.json({ error: "content must be between 20 and 2,000,000 characters" }, { status: 400 });
    if (typeof body.course_id !== "string" || !body.course_id) return NextResponse.json({ error: "course_id is required" }, { status: 400 });
    const db = getDb();
    if (!db.prepare("SELECT 1 FROM courses WHERE id = ? AND user_id = ?").get(body.course_id, userId)) return NextResponse.json({ error: "Course not found" }, { status: 404 });
    const fileName = typeof body.file_name === "string" && body.file_name.trim() ? body.file_name.trim().slice(0, 255) : "uploaded-document.txt";
    const hash = createHash("sha256").update(content).digest("hex");
    const documentId = `doc-${userId}-${hash.slice(0, 24)}`;
    db.prepare(`INSERT INTO documents (id,user_id,course_id,file_name,file_hash,content_type,size_bytes) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET file_name=excluded.file_name, size_bytes=excluded.size_bytes`).run(documentId, userId, body.course_id, fileName, hash, body.content_type || "text/plain", Buffer.byteLength(content));
    const chunks = chunkText(content);
    const tx = db.transaction(() => {
      db.prepare("DELETE FROM document_chunks WHERE document_id = ? AND user_id = ?").run(documentId, userId);
      const insert = db.prepare("INSERT INTO document_chunks (id,user_id,document_id,course_id,chunk_index,content,token_count) VALUES (?,?,?,?,?,?,?)");
      chunks.forEach((chunk, index) => insert.run(`${documentId}-${index}`, userId, documentId, body.course_id, index, chunk, chunk.split(/\s+/).length));
    });
    tx();
    return NextResponse.json({ success: true, document_id: documentId, file_name: fileName, hash, chunks: chunks.length });
  } catch (error) {
    const authResponse = authErrorResponse(error);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Document ingestion failed" }, { status: 500 });
  }
}
