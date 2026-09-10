import { databaseErrorResponse } from "@/lib/database-errors";
import { NextResponse } from "next/server";
import { CanvasConfigurationError, testCanvasConnection } from "@/lib/canvas";
import { getDb, ensureTenantUser } from "@/lib/db";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { decryptToken } from "@/lib/crypto";
import { ensurePrismaTenantUser, isMysqlConfigured, prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    let token = typeof body.token === "string" ? body.token.trim() : "";
    let domain = typeof body.domain === "string" ? body.domain.trim() : "";
    const userId = requireTenantUserId(req);
    if (isMysqlConfigured()) await ensurePrismaTenantUser(userId); else ensureTenantUser(userId);

    // Fallback to database stored token if not provided in request
    const db = isMysqlConfigured() ? null : getDb();
    const row = isMysqlConfigured() ? await prisma.userSettings.findUnique({ where: { userId }, select: { encryptedCanvasToken: true, canvasDomain: true } }) : db!.prepare("SELECT encrypted_canvas_token, canvas_domain FROM user_settings WHERE user_id = ?").get(userId) as { encrypted_canvas_token: string; canvas_domain: string } | undefined;
    if (!token) {
      token = row && ("encryptedCanvasToken" in row ? row.encryptedCanvasToken : row.encrypted_canvas_token) ? decryptToken(("encryptedCanvasToken" in row ? row.encryptedCanvasToken : row.encrypted_canvas_token) as string) : "";
    }
    if (!domain) domain = row && ("canvasDomain" in row ? row.canvasDomain : row.canvas_domain) || "";

    if (!token) {
      return NextResponse.json({ success: false, error: "Canvas API Token is required" }, { status: 400 });
    }

    domain = domain || "https://uncc.instructure.com";

    const result = await testCanvasConnection(token, domain);
    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (err: unknown) {
    const authResponse = authErrorResponse(err) || databaseErrorResponse(err);
    if (authResponse) return authResponse;
    const message = err instanceof Error ? err.message : "Unable to test Canvas connection";
    return NextResponse.json({ success: false, error: message }, { status: err instanceof CanvasConfigurationError ? 400 : 500 });
  }
}
