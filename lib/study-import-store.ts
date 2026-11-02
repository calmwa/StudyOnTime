import { randomUUID } from "node:crypto";
import type { Prisma, StudyImport, StudyMaterial } from "@prisma/client";
import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";

type LocalDb = ReturnType<typeof getDb>;
const importColumns = "course_id AS courseId,user_id AS userId,domain,enabled,run_id AS runId,status,requested_at AS requestedAt,synced_at AS syncedAt,last_error AS lastError,revision";
const materialColumns = "id,user_id AS userId,course_id AS courseId,canvas_file_id AS canvasFileId,fingerprint,name,status,message,document_id AS documentId,page_count AS pageCount,text_pages AS textPages";
export async function getStudyImport(courseId: string): Promise<StudyImport | null> {
  if (isMysqlConfigured()) return prisma.studyImport.findUnique({ where: { courseId } });
  const row = getDb().prepare(`SELECT ${importColumns} FROM study_imports WHERE course_id=?`).get(courseId) as StudyImport | undefined;
  return row ? { ...row, enabled: Boolean(row.enabled) } : null;
}
export async function listStudyMaterials(userId: string, courseId: string): Promise<StudyMaterial[]> {
  if (isMysqlConfigured()) return prisma.studyMaterial.findMany({ where: { userId, courseId }, orderBy: { name: "asc" } });
  return getDb().prepare(`SELECT ${materialColumns} FROM study_materials WHERE user_id=? AND course_id=? ORDER BY name`).all(userId, courseId) as StudyMaterial[];
}
export async function getStudyMaterial(id: string): Promise<StudyMaterial | null> {
  if (isMysqlConfigured()) return prisma.studyMaterial.findUnique({ where: { id } });
  return getDb().prepare(`SELECT ${materialColumns} FROM study_materials WHERE id=?`).get(id) as StudyMaterial | undefined || null;
}

/** The import row acts as the durable outbox. A failed send leaves queued work for reconciliation. */
export async function queueStudyImport(userId: string, courseId: string, domain: string, enabled: boolean) {
  const old = await getStudyImport(courseId);
  if (old && old.userId !== userId) throw new Error("Course ownership changed");
  if (enabled && old?.enabled && old.domain === domain && ["queued", "running"].includes(old.status) && old.requestedAt > Date.now() - (old.status === "running" ? 6 : 1) * 3_600_000) return old;
  const next = { courseId, userId, domain, enabled, runId: randomUUID(), status: enabled ? "queued" : "disabled", requestedAt: Date.now(), syncedAt: old?.syncedAt ?? null, lastError: null, revision: (old?.revision ?? 0) + 1 };
  if (isMysqlConfigured()) {
    await prisma.$transaction(async tx => {
      if (old) {
        const result = await tx.studyImport.updateMany({ where: { courseId, userId, revision: old.revision }, data: next });
        if (!result.count) throw new Error("Import changed; retry");
      } else await tx.studyImport.create({ data: next });
      if (!enabled || (old && old.domain !== domain)) await tx.document.updateMany({ where: { userId, courseId, materialId: { not: null } }, data: { studyAvailable: false } });
    });
  } else getDb().transaction(() => {
    const db = getDb();
    if (old) {
      const result = db.prepare("UPDATE study_imports SET domain=?,enabled=?,run_id=?,status=?,requested_at=?,last_error=NULL,revision=? WHERE course_id=? AND user_id=? AND revision=?").run(domain, Number(enabled), next.runId, next.status, next.requestedAt, next.revision, courseId, userId, old.revision);
      if (!result.changes) throw new Error("Import changed; retry");
    } else db.prepare("INSERT INTO study_imports(course_id,user_id,domain,enabled,run_id,status,requested_at,revision) VALUES (?,?,?,?,?,?,?,?)").run(courseId, userId, domain, Number(enabled), next.runId, next.status, next.requestedAt, next.revision);
    if (!enabled || (old && old.domain !== domain)) db.prepare("UPDATE documents SET study_available=0 WHERE user_id=? AND course_id=? AND material_id IS NOT NULL").run(userId, courseId);
  })();
  return next;
}

/** Fence every write with the current run. Disabling or restarting invalidates old workers. */
export async function withStudyRun<T>(courseId: string, runId: string, mysql: (tx: Prisma.TransactionClient) => Promise<T>, sqlite: (db: LocalDb) => T): Promise<T | null> {
  if (isMysqlConfigured()) return prisma.$transaction(async tx => {
    const guard = await tx.studyImport.updateMany({ where: { courseId, runId, enabled: true, status: { in: ["queued", "running"] } }, data: { revision: { increment: 1 } } });
    return guard.count ? mysql(tx) : null;
  });
  return getDb().transaction(() => {
    const db = getDb();
    const guard = db.prepare("UPDATE study_imports SET revision=revision+1 WHERE course_id=? AND run_id=? AND enabled=1 AND status IN ('queued','running')").run(courseId, runId);
    return guard.changes ? sqlite(db) : null;
  })();
}
export async function finishStudyImport(courseId: string, runId: string, failed = false) {
  const status = failed ? "failed" : "completed";
  const lastError = failed ? "Import could not finish. Check the Canvas connection and retry." : null;
  const now = Date.now();
  await withStudyRun(courseId, runId,
    async tx => {
      if (!failed && await tx.studyMaterial.count({ where: { courseId, status: { in: ["queued", "processing", "failed"] } } })) throw new Error("Import still has unfinished files");
      await tx.studyImport.update({ where: { courseId }, data: { status, lastError, ...(!failed ? { syncedAt: now } : {}) } }); return true;
    },
    db => {
      if (!failed && db.prepare("SELECT 1 FROM study_materials WHERE course_id=? AND status IN ('queued','processing','failed') LIMIT 1").get(courseId)) throw new Error("Import still has unfinished files");
      db.prepare("UPDATE study_imports SET status=?,last_error=?,synced_at=CASE WHEN ?=0 THEN ? ELSE synced_at END WHERE course_id=?").run(status, lastError, Number(failed), now, courseId); return true;
    });
}
export async function dueStudyImports(): Promise<StudyImport[]> {
  // Failed imports need an explicit retry. Recover abandoned runs after six hours.
  const threshold = Date.now() - 6 * 3_600_000;
  if (isMysqlConfigured()) return prisma.studyImport.findMany({ where: { enabled: true, OR: [{ status: "queued" }, { status: { in: ["completed", "running"] }, requestedAt: { lt: threshold } }] }, orderBy: { requestedAt: "asc" }, take: 50 });
  return getDb().prepare(`SELECT ${importColumns} FROM study_imports WHERE enabled=1 AND (status='queued' OR (status IN ('completed','running') AND requested_at<?)) ORDER BY requested_at LIMIT 50`).all(threshold) as StudyImport[];
}
