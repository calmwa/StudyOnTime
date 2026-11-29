import { createHash } from "node:crypto";
import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";
import { canvasImportContext } from "./study-imports";
import { getStudyImport } from "./study-import-store";
import { fetchCanvasModules, fetchCanvasPageBody, CanvasApiError } from "./canvas";
import { canvasAssignmentFileReferences, assignmentInstructionsHash } from "./canvas-file-references";

export function moduleLinksEnabled() { return process.env.STUDY_MODULE_LINKS_ENABLED === "true"; }
/** Module co-occurrence is a suggestion, never proof of required reading. A
 * complete snapshot replaces only module-origin links; explicit links win. */
export async function refreshStudyModuleLinks(userId: string, courseId: string) {
  const canvas = await canvasImportContext(userId, courseId), record = await getStudyImport(courseId);
  if (!moduleLinksEnabled() || !canvas?.token || !record?.enabled || record.userId !== userId || record.domain !== canvas.domain) throw new Error("Enable course imports and module discovery first");
  const assignments = isMysqlConfigured() ? await prisma.assignment.findMany({ where: { userId, courseId, canvasId: { not: null } }, select: { id: true, canvasId: true, description: true }, take: 1001 }) : getDb().prepare("SELECT id,canvas_id AS canvasId,description FROM assignments WHERE user_id=? AND course_id=? AND canvas_id IS NOT NULL LIMIT 1001").all(userId, courseId) as { id: string; canvasId: number; description: string | null }[];
  if (assignments.length > 1000) throw new Error("Module discovery supports up to 1,000 assignments per course");
  let modules;
  try { modules = await fetchCanvasModules(canvas.canvasId, canvas.token, canvas.domain); }
  catch (error) {
    if (error instanceof CanvasApiError && [401, 403, 404].includes(error.status)) {
      if (isMysqlConfigured()) await prisma.assignmentFileLink.deleteMany({ where: { userId, courseId, origin: "module_context" } });
      else getDb().prepare("DELETE FROM assignment_file_links WHERE user_id=? AND course_id=? AND origin='module_context'").run(userId, courseId);
    }
    throw error;
  }
  const links = new Map<string, { id: string; userId: string; courseId: string; assignmentId: string; canvasFileId: number; domain: string; origin: string; upstreamReference: string; instructionsHash: string }>();
  const pages = new Map<string, string>(), deadline = Date.now() + 30000;
  // Pages in modules with no known assignment cannot yield an assignment link.
  const relevantModules = modules.filter(courseModule => courseModule.items.some(item => item.type === "Assignment" && assignments.some(assignment => assignment.canvasId === item.content_id)));
  const pageSlugs = [...new Set(relevantModules.flatMap(courseModule => courseModule.items.filter(item => item.type === "Page").map(item => item.page_url)))];
  if (pageSlugs.some(slug => typeof slug !== "string") || pageSlugs.length > 50) throw new Error("Module discovery supports up to fifty linked pages in assignment modules per course");
  for (let offset = 0; offset < pageSlugs.length; offset += 3) {
    const batch = pageSlugs.slice(offset, offset + 3) as string[];
    const fetched = await Promise.allSettled(batch.map(slug => fetchCanvasPageBody(canvas.canvasId, slug, canvas.token, canvas.domain, deadline)));
    for (let index = 0; index < fetched.length; index++) {
      const result = fetched[index]; if (result.status !== "fulfilled") throw result.reason;
      pages.set(batch[index], result.value);
    }
  }
  for (const courseModule of relevantModules.slice().sort((a, b) => a.id - b.id)) {
    const ids = new Set<number>();
    for (const item of courseModule.items) {
      if (item.type === "File") {
        if (!Number.isSafeInteger(item.content_id) || item.content_id! < 1 || item.content_id! > 2147483647) throw new Error("Incomplete module file metadata");
        ids.add(item.content_id!);
      } else if (item.type === "Page") {
        if (typeof item.page_url !== "string") throw new Error("Incomplete module page metadata");
        for (const reference of canvasAssignmentFileReferences(pages.get(item.page_url)!, canvas.domain, canvas.canvasId)) ids.add(reference.canvasFileId);
      }
    }
    for (const item of courseModule.items.filter(item => item.type === "Assignment")) {
      if (!Number.isSafeInteger(item.content_id) || item.content_id! < 1) throw new Error("Incomplete module assignment metadata");
      const assignment = assignments.find(assignment => assignment.canvasId === item.content_id); if (!assignment) continue;
      for (const file of ids) {
        const id = createHash("sha256").update(JSON.stringify([userId, assignment.id, file])).digest("hex");
        if (!links.has(id)) links.set(id, { id, userId, courseId, assignmentId: assignment.id, canvasFileId: file, domain: canvas.domain, origin: "module_context", upstreamReference: `/courses/${canvas.canvasId}/modules/${courseModule.id}`, instructionsHash: assignmentInstructionsHash(assignment.description || "", canvas.domain, canvas.canvasId) });
        if (links.size > 300) throw new Error("Module discovery supports up to 300 assignment/file associations");
      }
    }
  }
  const current = await canvasImportContext(userId, courseId), enabled = await getStudyImport(courseId);
  if (!enabled?.enabled || enabled.runId !== record.runId || current?.domain !== canvas.domain || current.token !== canvas.token) throw new Error("Course connection changed during discovery");
  if (isMysqlConfigured()) await prisma.$transaction(async tx => {
    const active = await tx.studyImport.findFirst({ where: { userId, courseId, enabled: true, runId: record.runId, domain: canvas.domain } });
    if (!active) throw new Error("Course imports changed");
    await tx.assignmentFileLink.deleteMany({ where: { userId, courseId, origin: "module_context" } });
    if (links.size) await tx.assignmentFileLink.createMany({ data: [...links.values()], skipDuplicates: true });
  });
  else getDb().transaction(() => {
    const active = getDb().prepare("SELECT 1 FROM study_imports WHERE course_id=? AND user_id=? AND enabled=1 AND run_id=? AND domain=?").get(courseId, userId, record.runId, canvas.domain);
    if (!active) throw new Error("Course imports changed");
    getDb().prepare("DELETE FROM assignment_file_links WHERE user_id=? AND course_id=? AND origin='module_context'").run(userId, courseId);
    const insert = getDb().prepare("INSERT OR IGNORE INTO assignment_file_links(id,user_id,course_id,assignment_id,canvas_file_id,domain,origin,upstream_reference,instructions_hash,updated_at) VALUES (?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)");
    for (const link of links.values()) insert.run(link.id, userId, courseId, link.assignmentId, link.canvasFileId, link.domain, link.origin, link.upstreamReference, link.instructionsHash);
  }).immediate();
  return { modules: modules.length, pages: pages.size, proposedAssociations: links.size };
}
