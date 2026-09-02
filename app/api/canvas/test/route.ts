import { NextResponse } from "next/server";
import { CanvasConfigurationError, testCanvasConnection } from "@/lib/canvas";
import { getDb, ensureTenantUser } from "@/lib/db";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { decryptToken } from "@/lib/crypto";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    let token = typeof body.token === "string" ? body.token.trim() : "";
    let domain = typeof body.domain === "string" ? body.domain.trim() : "";
    const userId = requireTenantUserId(req);
    ensureTenantUser(userId);

    // Fallback to database stored token if not provided in request
    const db = getDb();
    const row = db.prepare("SELECT encrypted_canvas_token, canvas_domain FROM user_settings WHERE user_id = ?").get(userId) as { encrypted_canvas_token: string; canvas_domain: string } | undefined;
    if (!token) {
      token = row?.encrypted_canvas_token ? decryptToken(row.encrypted_canvas_token) : "";
    }
    if (!domain) domain = row?.canvas_domain || "";

    if (!token) {
      return NextResponse.json({ success: false, error: "Canvas API Token is required" }, { status: 400 });
    }

    domain = domain || "https://uncc.instructure.com";

    const result = await testCanvasConnection(token, domain);
    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (err: unknown) {
    const authResponse = authErrorResponse(err);
    if (authResponse) return authResponse;
    const message = err instanceof Error ? err.message : "Unable to test Canvas connection";
    return NextResponse.json({ success: false, error: message }, { status: err instanceof CanvasConfigurationError ? 400 : 500 });
  }
}
