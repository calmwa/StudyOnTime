import { demoCourseIds } from "@/lib/demo-data";
import { courseStatus, onDashboard } from "@/lib/canvas-participation";
import { databaseErrorResponse } from "@/lib/database-errors";
import { NextResponse } from "next/server";
import { getDb, ensureTenantUser } from "@/lib/db";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensurePrismaTenantUser, isMysqlConfigured, prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    const now = Date.now();
    const dashboard = request.headers.get("X-Course-View") === "active";
    if (isMysqlConfigured()) {
      await ensurePrismaTenantUser(userId);
      const rows = await prisma.announcement.findMany({ where: { userId, course: { userId, isHidden: false } }, orderBy: { postedAt: "desc" }, include: { course: { select: { canvasParticipation: true, canvasId: true, code: true, name: true, color: true } } } });
      return NextResponse.json({ announcements: rows
        .filter(row => !dashboard || onDashboard(courseStatus(row.courseId, row.course.canvasId, row.course.canvasParticipation, now, [])))
        .map(({ course, ...row }) => ({ ...row, course: { code: course.code, name: course.name, color: course.color }, user_id: row.userId, course_id: row.courseId, canvas_id: row.canvasId, posted_at: row.postedAt.toISOString(), author_name: row.authorName, is_read: row.isRead, course_code: course.code, course_name: course.name, course_color: course.color })) });
    }
    const db = getDb();
    ensureTenantUser(userId);

    const announcements = db.prepare(`
      SELECT a.*, c.canvas_id AS source_id, c.canvas_participation, c.code as course_code, c.name as course_name, c.color as course_color
      FROM announcements a
      JOIN courses c ON a.course_id = c.id
      WHERE a.user_id = ? AND c.user_id = ? AND c.is_hidden = 0
      ORDER BY a.posted_at DESC
    `).all(userId, userId) as { course_id: string; source_id: number | null; canvas_participation: string | null }[];

    return NextResponse.json({ announcements: announcements
      .flatMap(({ source_id, canvas_participation, ...row }) =>
        !dashboard || onDashboard(courseStatus(row.course_id, source_id, canvas_participation, now, demoCourseIds(userId))) ? [row] : []) });
  } catch (err: any) {
    const authResponse = authErrorResponse(err) || databaseErrorResponse(err);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: "The request could not be completed. Please try again." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const { id, is_read } = await req.json();
    const userId = requireTenantUserId(req);
    if (isMysqlConfigured()) {
      await ensurePrismaTenantUser(userId);
      if (!id) return NextResponse.json({ error: "Announcement ID is required" }, { status: 400 });
      await prisma.announcement.updateMany({ where: { id, userId }, data: { isRead: Boolean(is_read) } });
      return NextResponse.json({ success: true });
    }
    const db = getDb();
    ensureTenantUser(userId);

    if (!id) {
      return NextResponse.json({ error: "Announcement ID is required" }, { status: 400 });
    }

    db.prepare("UPDATE announcements SET is_read = ? WHERE id = ? AND user_id = ?").run(is_read ? 1 : 0, id, userId);
    return NextResponse.json({ success: true });
  } catch (err: any) {
    const authResponse = authErrorResponse(err) || databaseErrorResponse(err);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: "The request could not be completed. Please try again." }, { status: 500 });
  }
}
