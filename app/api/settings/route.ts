import { NextResponse } from "next/server";
import { getDb, ensureTenantUser } from "@/lib/db";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { encryptToken, maskToken } from "@/lib/crypto";

export async function GET(request: Request) {
  try {
    const db = getDb();
    const userId = requireTenantUserId(request);
    ensureTenantUser(userId);

    const userSetting = db.prepare(`
      SELECT user_id, app_mode, canvas_domain, encrypted_canvas_token, ai_credits_used, last_synced_at
      FROM user_settings
      WHERE user_id = ?
    `).get(userId) as any;

    const encryptedToken = userSetting?.encrypted_canvas_token || "";
    const hasToken = Boolean(encryptedToken && encryptedToken.trim().length > 0);
    const tokenPreview = hasToken ? maskToken(encryptedToken) : "";

    return NextResponse.json({
      user_id: userId,
      app_mode: userSetting?.app_mode || "demo",
      canvas_domain: userSetting?.canvas_domain || "https://uncc.instructure.com",
      last_synced_at: userSetting?.last_synced_at || null,
      ai_credits_used: userSetting?.ai_credits_used || 0,
      has_token: hasToken,
      token_preview: tokenPreview,
    });
  } catch (err: any) {
    const authResponse = authErrorResponse(err);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const db = getDb();
    const userId = requireTenantUserId(req);
    ensureTenantUser(userId);

    const existing = db.prepare("SELECT * FROM user_settings WHERE user_id = ?").get(userId) as any;

    const requestedMode = body.app_mode;
    if (requestedMode !== undefined && requestedMode !== "demo" && requestedMode !== "live") {
      return NextResponse.json({ error: "app_mode must be either 'demo' or 'live'" }, { status: 400 });
    }

    const appMode = requestedMode ?? existing?.app_mode ?? "demo";
    const canvasDomain = typeof body.canvas_domain === "string" && body.canvas_domain.trim()
      ? body.canvas_domain.trim()
      : existing?.canvas_domain || "https://uncc.instructure.com";
    let encryptedToken = existing?.encrypted_canvas_token || "";

    if (body.canvas_token !== undefined && typeof body.canvas_token !== "string") {
      return NextResponse.json({ error: "canvas_token must be a string" }, { status: 400 });
    }

    if (typeof body.canvas_token === "string" && body.canvas_token.trim().length > 0) {
      encryptedToken = encryptToken(body.canvas_token.trim());
    }

    db.prepare(`
      INSERT INTO user_settings (user_id, app_mode, canvas_domain, encrypted_canvas_token, updated_at)
      VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(user_id) DO UPDATE SET
        app_mode = excluded.app_mode,
        canvas_domain = excluded.canvas_domain,
        encrypted_canvas_token = CASE WHEN excluded.encrypted_canvas_token != '' THEN excluded.encrypted_canvas_token ELSE user_settings.encrypted_canvas_token END,
        updated_at = CURRENT_TIMESTAMP
    `).run(userId, appMode, canvasDomain, encryptedToken);

    // Changing display mode must never replace or delete persisted tenant data.
    // Demo data is created only for a brand-new empty tenant by GET /api/courses.
    return NextResponse.json({ success: true });
  } catch (err: any) {
    const authResponse = authErrorResponse(err);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
