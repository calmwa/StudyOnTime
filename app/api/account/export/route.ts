import { NextResponse } from "next/server";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensureTenantUser, getDb } from "@/lib/db";

/** Export only the authenticated tenant's non-secret academic data. */
export async function GET(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    ensureTenantUser(userId);
    const db = getDb();
    const rows = (table: string) => db.prepare(`SELECT * FROM ${table} WHERE user_id = ?`).all(userId);
    const settings = db.prepare("SELECT user_id, app_mode, canvas_domain, ai_credits_used, last_synced_at, updated_at FROM user_settings WHERE user_id = ?").get(userId);
    return NextResponse.json({ exported_at: new Date().toISOString(), user_id: userId, settings, courses: rows("courses"), categories: rows("assignment_categories"), assignments: rows("assignments"), tasks: rows("study_tasks"), announcements: rows("announcements"), documents: rows("documents") }, { headers: { "Cache-Control": "no-store", "Content-Disposition": `attachment; filename=academic-copilot-${userId}.json` } });
  } catch (error) {
    const authResponse = authErrorResponse(error);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Export failed" }, { status: 500 });
  }
}
