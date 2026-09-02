import { NextResponse } from "next/server";
import { getDb, ensureTenantUser } from "@/lib/db";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    const db = getDb();
    const userId = requireTenantUserId(request);
    ensureTenantUser(userId);

    const announcements = db.prepare(`
      SELECT a.*, c.code as course_code, c.name as course_name, c.color as course_color
      FROM announcements a
      JOIN courses c ON a.course_id = c.id
      WHERE a.user_id = ?
      ORDER BY a.posted_at DESC
    `).all(userId);

    return NextResponse.json({ announcements });
  } catch (err: any) {
    const authResponse = authErrorResponse(err);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const { id, is_read } = await req.json();
    const db = getDb();
    const userId = requireTenantUserId(req);
    ensureTenantUser(userId);

    if (!id) {
      return NextResponse.json({ error: "Announcement ID is required" }, { status: 400 });
    }

    db.prepare("UPDATE announcements SET is_read = ? WHERE id = ? AND user_id = ?").run(is_read ? 1 : 0, id, userId);
    return NextResponse.json({ success: true });
  } catch (err: any) {
    const authResponse = authErrorResponse(err);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
