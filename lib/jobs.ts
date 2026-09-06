import { prisma } from "./prisma";

export type CanvasSyncPayload = { domain?: string; selectedCourseIds?: number[] };

export async function enqueueCanvasSync(userId: string, payload: CanvasSyncPayload = {}) {
  return prisma.syncJob.create({ data: { userId, jobType: "canvas_sync", payloadJson: JSON.stringify(payload) } });
}

/** Claim one available job. The lease prevents two workers from processing it simultaneously. */
export async function claimSyncJob(leaseMs = 5 * 60_000) {
  const now = new Date();
  const stale = new Date(Date.now() - leaseMs);
  const candidate = await prisma.syncJob.findFirst({ where: { OR: [{ status: "queued", availableAt: { lte: now } }, { status: "running", lockedAt: { lt: stale } } ] }, orderBy: { createdAt: "asc" } });
  if (!candidate) return null;
  const claimed = await prisma.syncJob.updateMany({ where: { id: candidate.id, OR: [{ status: "queued", availableAt: { lte: now } }, { status: "running", lockedAt: { lt: stale } }] }, data: { status: "running", lockedAt: now, attempts: { increment: 1 } } });
  if (!claimed.count) return null;
  return prisma.syncJob.findUnique({ where: { id: candidate.id } });
}

export async function completeSyncJob(id: string, lockedAt: Date) {
  return prisma.syncJob.updateMany({ where: { id, status: "running", lockedAt }, data: { status: "completed", lockedAt: null } });
}

export async function failSyncJob(id: string, lockedAt: Date, error: string, maxAttempts = 3) {
  const job = await prisma.syncJob.findUnique({ where: { id }, select: { attempts: true } });
  if (!job) return;
  const terminal = job.attempts >= maxAttempts;
  return prisma.syncJob.updateMany({ where: { id, status: "running", lockedAt }, data: { status: terminal ? "failed" : "queued", lastError: error.slice(0, 2000), lockedAt: null, availableAt: new Date(Date.now() + (terminal ? 0 : Math.min(15 * 60_000, 2 ** job.attempts * 30_000))) } });
}
