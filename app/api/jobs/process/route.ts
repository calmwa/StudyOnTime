import { NextResponse } from "next/server";
import { authErrorResponse } from "@/lib/auth";
import { isMysqlConfigured, prisma } from "@/lib/prisma";
import { claimSyncJob, completeSyncJob, failSyncJob } from "@/lib/jobs";
import { normalizeCanvasDomain, syncCanvasToDatabase } from "@/lib/canvas";
import { decryptToken } from "@/lib/crypto";

export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    if (!isMysqlConfigured()) return NextResponse.json({ error: "MySQL is required for background jobs" }, { status: 503 });
    const workerSecret = process.env.JOB_WORKER_SECRET || process.env.CRON_SECRET;
    const suppliedSecret = request.headers.get("x-job-worker-secret") || request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!workerSecret || suppliedSecret !== workerSecret) return NextResponse.json({ error: "Worker authentication required" }, { status: 401 });
    const job = await claimSyncJob();
    if (!job) return NextResponse.json({ success: true, processed: 0 });
    try {
      if (job.jobType !== "canvas_sync") throw new Error(`Unsupported job type: ${job.jobType}`);
      const settings = await prisma.userSettings.findUnique({ where: { userId: job.userId }, select: { encryptedCanvasToken: true, canvasDomain: true, canvasCourseSelectionJson: true } });
      const token = settings?.encryptedCanvasToken ? decryptToken(settings.encryptedCanvasToken) : "";
      if (!token) throw new Error("No Canvas API token configured");
      const payload = job.payloadJson ? JSON.parse(job.payloadJson) as { domain?: string; selectedCourseIds?: number[] } : {};
      const domain = normalizeCanvasDomain(settings?.canvasDomain || undefined);
      if (payload.domain && normalizeCanvasDomain(payload.domain) !== domain) throw new Error("Canvas school changed since this job was queued; start a new sync");
      const result = await syncCanvasToDatabase(token, domain, settings?.canvasCourseSelectionJson != null ? undefined : payload.selectedCourseIds, job.userId, true);
      if (result.errors.length) throw new Error("Canvas sync did not finish all resources");
      await completeSyncJob(job.id, job.lockedAt!);
      return NextResponse.json({ success: true, processed: 1, job_id: job.id, result });
    } catch (error) {
      await failSyncJob(job.id, job.lockedAt!, "Canvas sync failed; verify the connection and retry");
      return NextResponse.json({ success: false, processed: 1, job_id: job.id, error: "Job failed" }, { status: 502 });
    }
  } catch (error) {
    const authResponse = authErrorResponse(error);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: "Job processing failed" }, { status: 500 });
  }
}

// Vercel Cron and similar schedulers issue GET requests by default. The same
// secret check and single-job lease behavior are reused for both methods.
export async function GET(request: Request) {
  return POST(request);
}
