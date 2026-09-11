import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";
import { assignmentText } from "./assignment-overview";
import { hashFile } from "./crypto";

export async function saveCanvasSyllabus(userId: string, courseId: string, canvasId: number, domain: string, html?: string) {
  if (!html?.trim()) return;
  const text = assignmentText(html);
  if (!text) return;
  const id = `doc-syllabus-canvas-${canvasId}-${userId}`;
  const url = `${domain}/courses/${canvasId}/assignments/syllabus`;
  if (isMysqlConfigured()) {
    await prisma.$transaction(async tx => {
      await tx.document.upsert({ where: { id }, update: { fileHash: hashFile(text), canvasUrl: url }, create: { id, userId, courseId, fileName: "Canvas syllabus", fileHash: hashFile(text), canvasUrl: url, contentType: "text/plain", sizeBytes: Buffer.byteLength(text) } });
      await tx.documentChunk.deleteMany({ where: { userId, documentId: id } });
      await tx.documentChunk.create({ data: { id: `${id}-0`, userId, documentId: id, courseId, chunkIndex: 0, content: text, tokenCount: Math.ceil(text.length / 4) } });
    });
  } else {
    const db = getDb();
    db.transaction(() => {
      db.prepare("INSERT INTO documents (id,user_id,course_id,file_name,file_hash,canvas_url,content_type,size_bytes) VALUES (?,?,?,'Canvas syllabus',?,?,'text/plain',?) ON CONFLICT(id) DO UPDATE SET file_hash=excluded.file_hash,canvas_url=excluded.canvas_url").run(id,userId,courseId,hashFile(text),url,Buffer.byteLength(text));
      db.prepare("DELETE FROM document_chunks WHERE user_id=? AND document_id=?").run(userId,id);
      db.prepare("INSERT INTO document_chunks (id,user_id,document_id,course_id,chunk_index,content,token_count) VALUES (?,?,?,?,0,?,?)").run(`${id}-0`,userId,id,courseId,text,Math.ceil(text.length/4));
    })();
  }
}
