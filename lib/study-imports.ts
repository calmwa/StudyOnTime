import { createHash, randomUUID } from "node:crypto";
import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";
import { decryptToken } from "./crypto";
import { CanvasApiError, fetchCanvasCourseFiles, normalizeCanvasDomain, type CanvasFile } from "./canvas";
import { downloadCanvasFile, CanvasFileDownloadError } from "./canvas-file-download";
import { readBoundedResponse } from "./bounded-response";
import { extractDocumentText } from "./document-extract";
import { chunkExtractedDocument } from "./rag";
import { storeDocument, deleteStoredDocument } from "./storage";
import { studyBuddyEnabled } from "./study-buddy-release";
import { getStudyImport, getStudyMaterial, listStudyMaterials, withStudyRun } from "./study-import-store";

const MAX_BYTES = 4 * 1024 * 1024;
export function studyImportsEnabled() { return studyBuddyEnabled() && process.env.STUDY_IMPORTS_ENABLED === "true"; }
export async function canvasImportContext(userId: string, courseId: string) {
  if (isMysqlConfigured()) {
    const course = await prisma.course.findFirst({ where: { id: courseId, userId }, select: { canvasId: true } });
    if (!course?.canvasId) return null;
    const settings = await prisma.userSettings.findUnique({ where: { userId } });
    return { canvasId: course.canvasId, domain: normalizeCanvasDomain(settings?.canvasDomain), token: settings?.encryptedCanvasToken ? decryptToken(settings.encryptedCanvasToken) : "" };
  }
  const row = getDb().prepare("SELECT c.canvas_id AS canvasId,s.canvas_domain AS domain,s.encrypted_canvas_token AS token FROM courses c JOIN user_settings s ON s.user_id=c.user_id WHERE c.id=? AND c.user_id=?").get(courseId, userId) as { canvasId: number | null; domain: string; token: string | null } | undefined;
  return row?.canvasId ? { canvasId: row.canvasId, domain: normalizeCanvasDomain(row.domain), token: row.token ? decryptToken(row.token) : "" } : null;
}
async function activeContext(courseId: string, runId: string) {
  if (!studyImportsEnabled()) throw new Error("Background imports are paused");
  const record = await getStudyImport(courseId);
  if (!record?.enabled || record.runId !== runId || !["queued", "running"].includes(record.status)) return null;
  const canvas = await canvasImportContext(record.userId, courseId);
  if (!canvas?.token || canvas.domain !== record.domain) throw new Error("Canvas connection changed");
  return { record, canvas };
}
export function materialFingerprint(file: CanvasFile, domain: string) {
  return createHash("sha256").update(JSON.stringify(["pdf-pages-v1", domain, file.id, file.updated_at, file.size, file.content_type, file.display_name])).digest("hex");
}
function blocked(file: CanvasFile & { locked_for_user?: boolean; hidden_for_user?: boolean; hidden?: boolean }) {
  return Boolean(file.locked || file.locked_for_user || file.hidden || file.hidden_for_user || (file.unlock_at && Date.parse(file.unlock_at) > Date.now()));
}
function validFile(file: CanvasFile) {
  return file && Number.isSafeInteger(file.id) && file.id > 0 && typeof file.display_name === "string" && typeof file.updated_at === "string" && Boolean(file.updated_at) && typeof file.url === "string" && Number.isFinite(file.size);
}
function unsupported(file: CanvasFile) {
  if (!file.display_name.toLowerCase().endsWith(".pdf")) return "This preview imports text PDFs only. PowerPoint and other formats are not processed yet.";
  if (!Number.isFinite(file.size) || file.size < 0 || file.size > MAX_BYTES) return "This preview supports PDFs up to 4 MB.";
  return null;
}

/** Discovery is all-or-nothing: never infer deletion from a failed or truncated listing. */
export async function discoverStudyMaterials(courseId: string, runId: string) {
  const context = await activeContext(courseId, runId); if (!context) return [];
  const { record, canvas } = context;
  let files: CanvasFile[];
  try { files = await fetchCanvasCourseFiles(canvas.canvasId, canvas.token, canvas.domain, true); }
  catch (error) {
    if (error instanceof CanvasApiError && [401,403,404].includes(error.status)) {
      await withStudyRun(courseId,runId,async tx => {
        await tx.studyMaterial.updateMany({ where: { courseId }, data: { status: "removed", message: "Canvas no longer permits access to course files." } });
        await tx.document.updateMany({ where: { courseId, materialId: { not: null } }, data: { studyAvailable: false } });
      },db => {
        db.prepare("UPDATE study_materials SET status='removed',message='Canvas no longer permits access to course files.' WHERE course_id=?").run(courseId);
        db.prepare("UPDATE documents SET study_available=0 WHERE course_id=? AND material_id IS NOT NULL").run(courseId);
      });
    }
    throw new Error("Unable to discover Canvas course files");
  }
  if (files.length > 100 || files.some(f => !validFile(f)) || new Set(files.map(f => f.id)).size !== files.length) throw new Error("Course file listing exceeds preview limits or is incomplete");
  const previous = await listStudyMaterials(record.userId, courseId);
  const materials = files.map(file => {
    const old = previous.find(m => m.canvasFileId === file.id);
    const fingerprint = materialFingerprint(file,canvas.domain);
    const inaccessible = blocked(file);
    const message = inaccessible ? "This file is not accessible in Canvas." : unsupported(file);
    const unchanged = old?.fingerprint === fingerprint && old.status === "ready" && !message;
    return { id: old?.id || createHash("sha256").update(`${record.userId}:${courseId}:${file.id}`).digest("hex"), userId: record.userId, courseId, canvasFileId: file.id, fingerprint, name: file.display_name.slice(0, 255), status: inaccessible ? "removed" : message ? "unsupported" : unchanged ? "ready" : "queued", message: message || (unchanged ? old.message : null), documentId: old?.documentId || null, pageCount: unchanged ? old.pageCount : 0, textPages: unchanged ? old.textPages : 0 };
  });
  const kept = new Set(materials.map(m => m.id));
  const removed = previous.filter(m => !kept.has(m.id));
  const result = await withStudyRun(courseId, runId, async tx => {
    await tx.studyImport.update({ where: { courseId }, data: { status: "running", lastError: null } });
    // Discovery is bounded to 100 files. Publish the manifest in a few statements
    // rather than hundreds of round trips inside the run-fenced transaction.
    if (materials.length) {
      const columns = ["id", "user_id", "course_id", "canvas_file_id", "fingerprint", "name", "status", "message", "document_id", "page_count", "text_pages"];
      await tx.$executeRawUnsafe(
        `INSERT INTO study_materials (${columns.join(",")}) VALUES ${materials.map(() => "(?,?,?,?,?,?,?,?,?,?,?)").join(",")}
         ON DUPLICATE KEY UPDATE ${columns.slice(1).map(column => `${column}=VALUES(${column})`).join(",")}`,
        ...materials.flatMap(m => [m.id, m.userId, m.courseId, m.canvasFileId, m.fingerprint, m.name, m.status, m.message, m.documentId, m.pageCount, m.textPages]),
      );
    }
    if (removed.length) await tx.studyMaterial.updateMany({
      where: { userId: record.userId, courseId, id: { in: removed.map(m => m.id) } },
      data: { status: "removed", message: "No longer listed among accessible course files." },
    });
    await tx.document.updateMany({
      where: { userId: record.userId, courseId, materialId: { not: null } },
      data: { studyAvailable: false },
    });
    await tx.$executeRawUnsafe(
      `UPDATE documents d JOIN study_materials m ON m.id=d.material_id AND m.document_id=d.id
       SET d.study_available=1
       WHERE d.user_id=? AND d.course_id=? AND m.user_id=? AND m.course_id=? AND m.status='ready'`,
      record.userId, courseId, record.userId, courseId,
    );
    return materials.filter(m => m.status === "queued").map(m => m.id);
  }, db => {
    db.prepare("UPDATE study_imports SET status='running',last_error=NULL WHERE course_id=?").run(courseId);
    for (const m of materials) {
      db.prepare("INSERT INTO study_materials(id,user_id,course_id,canvas_file_id,fingerprint,name,status,message,document_id,page_count,text_pages) VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET fingerprint=excluded.fingerprint,name=excluded.name,status=excluded.status,message=excluded.message,page_count=excluded.page_count,text_pages=excluded.text_pages").run(m.id,m.userId,m.courseId,m.canvasFileId,m.fingerprint,m.name,m.status,m.message,m.documentId,m.pageCount,m.textPages);
      db.prepare("UPDATE documents SET study_available=0 WHERE material_id=?").run(m.id);
      if (m.status === "ready" && m.documentId) db.prepare("UPDATE documents SET study_available=1 WHERE id=? AND user_id=? AND material_id=?").run(m.documentId,record.userId,m.id);
    }
    for (const m of removed) {
      db.prepare("UPDATE study_materials SET status='removed',message='No longer listed among accessible course files.' WHERE id=?").run(m.id);
      db.prepare("UPDATE documents SET study_available=0 WHERE material_id=?").run(m.id);
    }
    return materials.filter(m => m.status === "queued").map(m => m.id);
  });
  return result || [];
}

async function markMaterial(courseId: string, runId: string, id: string, status: string, message: string | null) {
  return withStudyRun(courseId,runId, async tx => { await tx.studyMaterial.update({ where: { id }, data: { status, message } }); return true; }, db => { db.prepare("UPDATE study_materials SET status=?,message=? WHERE id=?").run(status,message,id); return true; });
}

/** One bounded PDF per durable step. No credentials, signed URLs or text leave in step results. */
export async function prepareStudyMaterial(courseId: string, runId: string, id: string) {
  const context = await activeContext(courseId,runId); if (!context) return;
  const material = await getStudyMaterial(id);
  if (!material || material.courseId !== courseId || material.userId !== context.record.userId) throw new Error("Material ownership mismatch");
  if (["ready", "removed", "unsupported"].includes(material.status)) return;
  if (!await markMaterial(courseId,runId,id,"processing",null)) return;
  let stagedPath: string | null = null;
  try {
    const { canvas, record } = context;
    // Fetch fresh authorized metadata; never persist a signed download URL in events.
    const metadata = await fetch(`${canvas.domain}/api/v1/files/${material.canvasFileId}`, { headers: { Authorization: `Bearer ${canvas.token}` }, redirect: "error", signal: AbortSignal.timeout(20_000) });
    if ([401,403,404].includes(metadata.status)) { await metadata.body?.cancel(); await markMaterial(courseId,runId,id,"removed","Canvas no longer permits access to this file."); return; }
    if (!metadata.ok) throw new Error("Canvas metadata unavailable");
    const file = JSON.parse((await readBoundedResponse(metadata,256 * 1024)).toString("utf8")) as CanvasFile;
    if (!validFile(file)) throw new Error("Invalid Canvas file metadata");
    if (file.id !== material.canvasFileId || blocked(file)) { await markMaterial(courseId,runId,id,"removed","Canvas no longer permits access to this file."); return; }
    if (materialFingerprint(file,canvas.domain) !== material.fingerprint) throw new Error("Source changed during import; retry discovery");
    const url = new URL(file.url);
    if (url.origin !== canvas.domain || url.username || url.password) { await markMaterial(courseId,runId,id,"unsupported","This file uses an external download host that this preview does not support."); return; }
    let bytes: Buffer;
    try { bytes = await downloadCanvasFile(url.toString(),canvas.token,canvas.domain,MAX_BYTES); }
    catch(error) {
      if(error instanceof CanvasFileDownloadError && [401,403,404].includes(error.status)) { await markMaterial(courseId,runId,id,"removed","Canvas no longer permits access to this file.");return; }
      throw error;
    }
    const extracted = await extractDocumentText(bytes,material.name,"application/pdf");
    const chunks = chunkExtractedDocument(extracted);
    if (extracted.text.trim().length < 20 || !chunks.length) { await markMaterial(courseId,runId,id,"unsupported","No readable text found. Scanned slides need OCR, which is not available in this preview."); return; }
    const hash = createHash("sha256").update(bytes).digest("hex");
    const documentId = `doc-${createHash("sha256").update(`${id}:${hash}`).digest("hex")}`;
    const pageCount = extracted.pages?.length || 0, textPages = extracted.pages?.filter(page => page.text.trim()).length || 0;
    const message = textPages < pageCount ? `Text found on ${textPages} of ${pageCount} pages. Image-only pages and diagrams are not interpreted.` : "Text extracted. Diagrams and images are not interpreted.";
    // Each attempt gets its own staging key so cancellation cannot delete another run's file.
    stagedPath = await storeDocument(record.userId,`${documentId}:${randomUUID()}`,bytes,"application/pdf");
    if (!await activeContext(courseId,runId)) { await deleteStoredDocument(record.userId,stagedPath); stagedPath = null; return; }
    const storedPath = stagedPath;
    const promoted = await withStudyRun(courseId,runId,async tx => {
      const previous = await tx.document.findUnique({ where: { id: documentId }, select: { storedPath: true } });
      await tx.document.updateMany({ where: { materialId: id }, data: { studyAvailable: false } });
      await tx.document.upsert({ where: { id: documentId }, create: { id: documentId,userId:record.userId,courseId,fileName:material.name,fileHash:hash,storedPath,contentType:"application/pdf",sizeBytes:bytes.length,materialId:id,studyAvailable:true }, update: { storedPath,studyAvailable:true } });
      await tx.documentChunk.deleteMany({ where: { documentId } });
      await tx.documentChunk.createMany({ data: chunks.map((chunk,index) => ({ id:`${documentId}-${index}`,userId:record.userId,courseId,documentId,chunkIndex:index,content:chunk.content,pageNumber:chunk.pageNumber,tokenCount:chunk.content.split(/\s+/).length })) });
      await tx.studyMaterial.update({ where: { id }, data: { status:"ready",documentId,pageCount,textPages,message } }); return { previousPath: previous?.storedPath };
    },db => {
      const previous = db.prepare("SELECT stored_path FROM documents WHERE id=?").get(documentId) as { stored_path: string | null } | undefined;
      db.prepare("UPDATE documents SET study_available=0 WHERE material_id=?").run(id);
      db.prepare("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path,content_type,size_bytes,material_id,study_available) VALUES (?,?,?,?,?,?,'application/pdf',?,?,1) ON CONFLICT(id) DO UPDATE SET stored_path=excluded.stored_path,study_available=1").run(documentId,record.userId,courseId,material.name,hash,storedPath,bytes.length,id);
      db.prepare("DELETE FROM document_chunks WHERE document_id=?").run(documentId);
      const insert = db.prepare("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,content,page_number,token_count) VALUES (?,?,?,?,?,?,?,?)");
      chunks.forEach((chunk,index) => insert.run(`${documentId}-${index}`,record.userId,courseId,documentId,index,chunk.content,chunk.pageNumber,chunk.content.split(/\s+/).length));
      db.prepare("UPDATE study_materials SET status='ready',document_id=?,page_count=?,text_pages=?,message=? WHERE id=?").run(documentId,pageCount,textPages,message,id); return { previousPath: previous?.stored_path };
    });
    if (!promoted) await deleteStoredDocument(record.userId,stagedPath);
    stagedPath = null;
    // A cleanup failure must never roll back or delete the newly promoted original.
    if (promoted?.previousPath && promoted.previousPath !== storedPath) await deleteStoredDocument(record.userId,promoted.previousPath).catch(() => console.warn("Study import superseded-object cleanup failed"));
  } catch {
    if (stagedPath) await deleteStoredDocument(context.record.userId,stagedPath).catch(() => undefined);
    await markMaterial(courseId,runId,id,"failed","File processing failed. The background job will retry; you can retry the import if it stops.");
    throw new Error("Study material processing failed");
  }
}
