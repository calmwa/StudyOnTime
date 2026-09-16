import { databaseErrorResponse } from "@/lib/database-errors";
import { requestBudgetResponse } from "@/lib/request-budget";
import { NextResponse } from "next/server";
import { CanvasApiError, CanvasConfigurationError, normalizeCanvasDomain, syncCanvasToDatabase } from "@/lib/canvas";
import { getDb, ensureTenantUser } from "@/lib/db";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { decryptToken } from "@/lib/crypto";
import { ensurePrismaTenantUser, isMysqlConfigured, prisma } from "@/lib/prisma";
import { enqueueCanvasSync } from "@/lib/jobs";
import { saveCanvasCourseSelection } from "@/lib/canvas-course-selection";

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const userId = requireTenantUserId(req);
    if (isMysqlConfigured()) await ensurePrismaTenantUser(userId); else ensureTenantUser(userId);
    const limited = await requestBudgetResponse(userId, "canvas"); if (limited) return limited;

    let token = typeof body.token === "string" ? body.token.trim() : "";
    let domain = typeof body.domain === "string" ? body.domain.trim() : "";
    let selectedCourseIds: number[] | undefined;
    if (body.selectedCourseIds !== undefined) {
      if (!Array.isArray(body.selectedCourseIds) || body.selectedCourseIds.length > 500 ||
          body.selectedCourseIds.some((id: unknown) => !Number.isSafeInteger(id) || Number(id) <= 0)) {
        return NextResponse.json({ success: false, error: "selectedCourseIds must be an array of valid Canvas course IDs" }, { status: 400 });
      }
      selectedCourseIds = [...new Set(body.selectedCourseIds as number[])];
    }

    const db = isMysqlConfigured() ? null : getDb();
    const row = isMysqlConfigured() ? await prisma.userSettings.findUnique({ where: { userId }, select: { encryptedCanvasToken: true, canvasDomain: true } }) : db!.prepare("SELECT encrypted_canvas_token, canvas_domain FROM user_settings WHERE user_id = ?").get(userId) as { encrypted_canvas_token: string; canvas_domain: string } | undefined;
    if (!token) {
      const savedDomain = row && ("canvasDomain" in row ? row.canvasDomain : row.canvas_domain);
      if (domain && normalizeCanvasDomain(domain) !== normalizeCanvasDomain(savedDomain || undefined)) return NextResponse.json({ success: false, error: "Enter a new Canvas token when changing schools." }, { status: 400 });
      token = row && ("encryptedCanvasToken" in row ? row.encryptedCanvasToken : row.encrypted_canvas_token) ? decryptToken(("encryptedCanvasToken" in row ? row.encryptedCanvasToken : row.encrypted_canvas_token) as string) : "";
    }
    if (!domain) domain = row && ("canvasDomain" in row ? row.canvasDomain : row.canvas_domain) || "";

    if (!token) {
      return NextResponse.json({ error: "Canvas API Token is required to sync" }, { status: 400 });
    }

    domain = domain || "https://uncc.instructure.com";

    if (isMysqlConfigured() && body.async === true) {
      if (process.env.BACKGROUND_SYNC_ENABLED !== "true" || !(process.env.JOB_WORKER_SECRET || process.env.CRON_SECRET)) {
        return NextResponse.json({ error: "Background sync is not configured. Use synchronous sync." }, { status: 503 });
      }
      const savedDomain = row && ("canvasDomain" in row ? row.canvasDomain : row.canvas_domain);
      const savedToken = row && ("encryptedCanvasToken" in row ? row.encryptedCanvasToken : row.encrypted_canvas_token);
      if (!savedToken || normalizeCanvasDomain(domain) !== normalizeCanvasDomain(savedDomain || undefined) || token !== decryptToken(savedToken)) return NextResponse.json({ error: "Save your Canvas connection before starting a background sync." }, { status: 400 });
      if (selectedCourseIds !== undefined) await saveCanvasCourseSelection(userId, normalizeCanvasDomain(domain), selectedCourseIds, true);
      // Jobs use the latest saved selection, so an old retry cannot restore a
      // selection the student has since changed.
      const job = await enqueueCanvasSync(userId, { domain: normalizeCanvasDomain(domain) });
      return NextResponse.json({ success: true, queued: true, job_id: job.id }, { status: 202 });
    }

    // Normal refreshes use the JIT window; changing course selection takes effect
    // immediately, with the same request budget and synchronous time limit.
    const result = await syncCanvasToDatabase(token, domain, selectedCourseIds, userId, false);
    if (isMysqlConfigured()) await prisma.userSettings.update({ where: { userId }, data: { appMode: "live" } });
    else db!.prepare(`
      INSERT INTO user_settings (user_id, app_mode) VALUES (?, 'live')
      ON CONFLICT(user_id) DO UPDATE SET app_mode='live'
    `).run(userId);
    if (result.errors.length) {
      const partial = (result.savedCoursesCount ?? result.syncedCoursesCount) > 0;
      return NextResponse.json({ success: false, partial, ...result, error: `Some Canvas resources could not sync: ${result.errors.join("; ")}` }, { status: partial ? 207 : 502 });
    }
    return NextResponse.json({ success: true, partial: false, ...result });
  } catch (err: unknown) {
    const authResponse = authErrorResponse(err) || databaseErrorResponse(err);
    if (authResponse) return authResponse;
    const message = err instanceof CanvasConfigurationError || err instanceof CanvasApiError ? err.message : "Unable to sync Canvas";
    const status = err instanceof CanvasConfigurationError ? 400 : err instanceof CanvasApiError ? 502 : 500;
    return NextResponse.json({ success: false, error: message }, { status });
  }
}
