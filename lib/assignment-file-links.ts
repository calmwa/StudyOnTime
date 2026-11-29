import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { getDb } from "./db";
import { assignmentInstructionsHash, canvasAssignmentFileReferences } from "./canvas-file-references";

export interface AssignmentLinkSnapshot {
  userId: string; courseId: string; courseCanvasId: number; domain: string;
  assignments: { id: string; description: string }[];
}
function linksFor(snapshot: AssignmentLinkSnapshot) {
  return snapshot.assignments.flatMap(assignment => {
    const instructionsHash = assignmentInstructionsHash(assignment.description, snapshot.domain, snapshot.courseCanvasId);
    return canvasAssignmentFileReferences(assignment.description, snapshot.domain, snapshot.courseCanvasId)
    .map(reference => ({ id: createHash("sha256").update(JSON.stringify([snapshot.userId, assignment.id, reference.canvasFileId])).digest("hex"),
      userId: snapshot.userId, courseId: snapshot.courseId, assignmentId: assignment.id, ...reference, domain: snapshot.domain,
      origin: "assignment_link", instructionsHash }));
  });
}

/** Called only inside the course snapshot transaction, for assignments whose
 * instruction field was actually returned. Missing/denied listings do not clear
 * associations. Targets resolve to current permitted source versions at read. */
export async function replaceAssignmentFileLinksMysql(tx: Prisma.TransactionClient, snapshot: AssignmentLinkSnapshot) {
  for (let offset = 0; offset < snapshot.assignments.length; offset += 100) {
    const batch = { ...snapshot, assignments: snapshot.assignments.slice(offset, offset + 100) };
    await tx.assignmentFileLink.deleteMany({ where: { userId: snapshot.userId, courseId: snapshot.courseId, origin: "assignment_link", assignmentId: { in: batch.assignments.map(a => a.id) } } });
    const links = linksFor(batch);
    for (let i = 0; i < links.length; i += 500) {
      const part = links.slice(i, i + 500);
      await tx.assignmentFileLink.deleteMany({where:{userId:snapshot.userId,id:{in:part.map(link=>link.id)}}});
      await tx.assignmentFileLink.createMany({ data: part });
    }
  }
}

export function replaceAssignmentFileLinksSqlite(db: ReturnType<typeof getDb>, snapshot: AssignmentLinkSnapshot) {
  const remove = db.prepare("DELETE FROM assignment_file_links WHERE user_id=? AND course_id=? AND assignment_id=? AND origin='assignment_link'");
  for (const assignment of snapshot.assignments) remove.run(snapshot.userId, snapshot.courseId, assignment.id);
  const insert = db.prepare("INSERT OR REPLACE INTO assignment_file_links(id,user_id,course_id,assignment_id,canvas_file_id,domain,origin,upstream_reference,instructions_hash) VALUES (?,?,?,?,?,?,?,?,?)");
  for (const link of linksFor(snapshot)) insert.run(link.id, link.userId, link.courseId, link.assignmentId, link.canvasFileId, link.domain, link.origin, link.upstreamReference, link.instructionsHash);
}

export interface LinkedAssignmentSource { id: string; name: string; hash: string; page: number; excerpt: string; origin?: "assignment_link" | "module_context"; }

/** Resolve persisted upstream associations through the current owned import and
 * document, never by filename or by a file ID belonging to another course. */
export async function linkedAssignmentSources(userId: string, assignmentId: string): Promise<LinkedAssignmentSource[]> {
  const { isMysqlConfigured, prisma } = await import("./prisma");
  if (isMysqlConfigured()) {
    const assignment = await prisma.assignment.findFirst({ where: { id: assignmentId, userId, course: { userId } },
      select: { description: true, canvasId: true, courseId: true, course: { select: { canvasId: true } } } });
    if (!assignment?.canvasId || !assignment.course.canvasId) return [];
    const settings = await prisma.userSettings.findUnique({ where: { userId }, select: { canvasDomain: true, encryptedCanvasToken: true } });
    if (!settings?.encryptedCanvasToken) return [];
    const domain = settings.canvasDomain;
    const links = await prisma.assignmentFileLink.findMany({ where: { userId, assignmentId, courseId: assignment.courseId, domain,
      instructionsHash: assignmentInstructionsHash(assignment.description || "", domain, assignment.course.canvasId), OR:[{origin:"assignment_link"},{origin:"module_context",updatedAt:{gte:new Date(Date.now()-86400000)}}] }, orderBy: { canvasFileId: "asc" }, take: 50 });
    if (!links.length) return [];
    const materials = await prisma.studyMaterial.findMany({ where: { userId, courseId: assignment.courseId, status: "ready",
      canvasFileId: { in: links.map(link => link.canvasFileId) }, course: { userId, studyImport: { is: { userId, enabled: true, domain } } } },
      select: { id: true, documentId: true, canvasFileId: true }, take: 50 });
    if (!materials.length) return [];
    const documents = await prisma.document.findMany({ where: { userId, courseId: assignment.courseId, studyAvailable: true,
      storedPath: { not: null }, id: { in: materials.flatMap(material => material.documentId ? [material.documentId] : []) },
      materialId: { in: materials.map(material => material.id) }, chunks: { some: { userId, courseId: assignment.courseId, pageNumber: { gt: 0 } } } },
      select: { id: true, fileName: true, fileHash: true, materialId: true,
        chunks: { where: { userId, courseId: assignment.courseId, pageNumber: { gt: 0 } }, orderBy: [{ pageNumber: "asc" }, { chunkIndex: "asc" }], take: 1, select: { pageNumber: true, content: true } } },
      orderBy: { id: "asc" }, take: 50 });
    return documents.filter(document => materials.some(material => material.id === document.materialId && material.documentId === document.id))
      .map(document => ({ id: document.id, name: document.fileName, hash: document.fileHash, page: document.chunks[0].pageNumber!, origin: links.find(link=>link.canvasFileId === materials.find(material=>material.id===document.materialId)?.canvasFileId)?.origin as "assignment_link" | "module_context", excerpt: document.chunks[0].content.replace(/\s+/g, " ").trim().slice(0, 240) }));
  }
  const db = getDb();
  const assignment = db.prepare(`SELECT a.description,a.canvas_id,c.canvas_id AS courseCanvasId,s.canvas_domain AS domain
    FROM assignments a JOIN courses c ON c.id=a.course_id AND c.user_id=a.user_id
    JOIN user_settings s ON s.user_id=a.user_id WHERE a.user_id=? AND a.id=? AND s.encrypted_canvas_token IS NOT NULL AND s.encrypted_canvas_token!=''`)
    .get(userId, assignmentId) as { description: string | null; canvas_id: number | null; courseCanvasId: number | null; domain: string } | undefined;
  if (!assignment?.canvas_id || !assignment.courseCanvasId) return [];
  const rows = db.prepare(`SELECT d.id,d.file_name AS name,d.file_hash AS hash,c.page_number AS page,c.content AS excerpt,l.origin
    FROM assignment_file_links l JOIN assignments a ON a.id=l.assignment_id AND a.user_id=l.user_id AND a.course_id=l.course_id
    JOIN study_materials m ON m.user_id=l.user_id AND m.course_id=l.course_id AND m.canvas_file_id=l.canvas_file_id
    JOIN study_imports i ON i.course_id=l.course_id AND i.user_id=l.user_id AND i.domain=l.domain AND i.enabled=1
    JOIN documents d ON d.id=m.document_id AND d.material_id=m.id AND d.user_id=l.user_id AND d.course_id=l.course_id
    JOIN document_chunks c ON c.id=(SELECT p.id FROM document_chunks p WHERE p.document_id=d.id AND p.user_id=d.user_id AND p.course_id=d.course_id AND p.page_number>0 ORDER BY p.page_number,p.chunk_index LIMIT 1)
    WHERE l.user_id=? AND l.assignment_id=? AND l.domain=? AND l.instructions_hash=? AND (l.origin='assignment_link' OR (l.origin='module_context' AND julianday(l.updated_at)>=julianday('now','-1 day')))
    AND m.status='ready' AND d.study_available=1 AND d.stored_path IS NOT NULL ORDER BY d.id LIMIT 50`)
    .all(userId, assignmentId, assignment.domain, assignmentInstructionsHash(assignment.description || "", assignment.domain, assignment.courseCanvasId)) as LinkedAssignmentSource[];
  return rows.map(row => ({ ...row, excerpt: row.excerpt.replace(/\s+/g, " ").trim().slice(0, 240) }));
}
