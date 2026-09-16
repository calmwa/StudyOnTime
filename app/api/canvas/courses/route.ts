import { databaseErrorResponse } from "@/lib/database-errors";
import { NextResponse } from "next/server";
import { CanvasApiError, CanvasConfigurationError, fetchCanvasCourses, normalizeCanvasDomain } from "@/lib/canvas";
import { getCanvasCourseSelection } from "@/lib/canvas-course-selection";
import { getDb, ensureTenantUser } from "@/lib/db";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { decryptToken } from "@/lib/crypto";
import { ensurePrismaTenantUser, isMysqlConfigured, prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    const deadline = Date.now() + 15_000;
    if (isMysqlConfigured()) {
      await ensurePrismaTenantUser(userId);
      const userSetting = await prisma.userSettings.findUnique({ where: { userId }, select: { encryptedCanvasToken: true, canvasDomain: true } });
      const token = userSetting?.encryptedCanvasToken ? decryptToken(userSetting.encryptedCanvasToken) : "";
      if (!token) return NextResponse.json({ error: "No Canvas API token configured" }, { status: 400 });
      const domain = normalizeCanvasDomain(userSetting?.canvasDomain || undefined);
      return NextResponse.json({ courses: await fetchCanvasCourses(token, domain, deadline), selectedCourseIds: await getCanvasCourseSelection(userId, domain) });
    }
    const db = getDb();
    ensureTenantUser(userId);

    const userSetting = db.prepare(`
      SELECT encrypted_canvas_token, canvas_domain
      FROM user_settings
      WHERE user_id = ?
    `).get(userId) as { encrypted_canvas_token: string; canvas_domain: string } | undefined;

    const token = userSetting?.encrypted_canvas_token ? decryptToken(userSetting.encrypted_canvas_token) : "";

    if (!token) {
      return NextResponse.json({ error: "No Canvas API token configured" }, { status: 400 });
    }

    const domain = userSetting?.canvas_domain || "https://uncc.instructure.com";
    const courses = await fetchCanvasCourses(token, domain, deadline);

    return NextResponse.json({ courses, selectedCourseIds: await getCanvasCourseSelection(userId, normalizeCanvasDomain(domain)) });
  } catch (err: unknown) {
    const authResponse = authErrorResponse(err) || databaseErrorResponse(err);
    if (authResponse) return authResponse;
    const message = err instanceof CanvasConfigurationError || err instanceof CanvasApiError ? err.message : "Unable to load Canvas courses";
    const status = err instanceof CanvasConfigurationError ? 400 : err instanceof CanvasApiError ? 502 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
