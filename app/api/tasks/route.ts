import { NextResponse } from "next/server";
import { getDb, ensureTenantUser } from "@/lib/db";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensurePrismaTenantUser, isMysqlConfigured, prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    if (isMysqlConfigured()) {
      await ensurePrismaTenantUser(userId);
      const rows = await prisma.studyTask.findMany({ where: { userId }, orderBy: [{ scheduledDate: "asc" }, { isCompleted: "asc" }], include: { course: { select: { code: true, name: true, color: true } } } });
      return NextResponse.json({ tasks: rows.map((row) => ({ ...row, user_id: row.userId, course_id: row.courseId, assignment_id: row.assignmentId, scheduled_date: row.scheduledDate.toISOString().slice(0, 10), planned_minutes: row.plannedMinutes, actual_minutes: row.actualMinutes, is_completed: row.isCompleted, task_type: row.taskType, created_at: row.createdAt.toISOString(), course_code: row.course.code, course_name: row.course.name, course_color: row.course.color })) });
    }
    const db = getDb();
    ensureTenantUser(userId);

    const tasks = db.prepare(`
      SELECT t.*, c.code as course_code, c.name as course_name, c.color as course_color
      FROM study_tasks t
      LEFT JOIN courses c ON t.course_id = c.id
      WHERE t.user_id = ?
      ORDER BY t.scheduled_date ASC, t.is_completed ASC
    `).all(userId);

    return NextResponse.json({ tasks });
  } catch (err: any) {
    const authResponse = authErrorResponse(err);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const { id, is_completed, actual_minutes } = await req.json();
    const userId = requireTenantUserId(req);
    if (isMysqlConfigured()) {
      await ensurePrismaTenantUser(userId);
      if (!id) return NextResponse.json({ error: "Task ID is required" }, { status: 400 });
      const data: { isCompleted?: boolean; actualMinutes?: number } = {};
      if (is_completed !== undefined) data.isCompleted = Boolean(is_completed);
      if (actual_minutes !== undefined) { const minutes = Number(actual_minutes); if (!Number.isFinite(minutes) || minutes < 0 || minutes > 24 * 60) return NextResponse.json({ error: "actual_minutes must be between 0 and 1440" }, { status: 400 }); data.actualMinutes = Math.round(minutes); }
      await prisma.studyTask.updateMany({ where: { id, userId }, data });
      return NextResponse.json({ success: true });
    }
    const db = getDb();
    ensureTenantUser(userId);

    if (!id) {
      return NextResponse.json({ error: "Task ID is required" }, { status: 400 });
    }

    if (is_completed !== undefined) {
      db.prepare("UPDATE study_tasks SET is_completed = ? WHERE id = ? AND user_id = ?").run(is_completed ? 1 : 0, id, userId);
    }

    if (actual_minutes !== undefined) {
      const minutes = Number(actual_minutes);
      if (!Number.isFinite(minutes) || minutes < 0 || minutes > 24 * 60) {
        return NextResponse.json({ error: "actual_minutes must be between 0 and 1440" }, { status: 400 });
      }
      db.prepare("UPDATE study_tasks SET actual_minutes = ? WHERE id = ? AND user_id = ?").run(Math.round(minutes), id, userId);
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    const authResponse = authErrorResponse(err);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { course_id, title, scheduled_date, planned_minutes, task_type } = await req.json();
    const userId = requireTenantUserId(req);
    if (isMysqlConfigured()) {
      await ensurePrismaTenantUser(userId);
      if (!course_id || typeof title !== "string" || !title.trim()) return NextResponse.json({ error: "course_id and title are required" }, { status: 400 });
      const minutes = planned_minutes === undefined ? 45 : Number(planned_minutes);
      if (!Number.isFinite(minutes) || minutes < 1 || minutes > 24 * 60) return NextResponse.json({ error: "planned_minutes must be between 1 and 1440" }, { status: 400 });
      const course = await prisma.course.findFirst({ where: { id: course_id, userId }, select: { id: true } });
      if (!course) return NextResponse.json({ error: "Course not found" }, { status: 404 });
      const task = await prisma.studyTask.create({ data: { id: `task-${Math.random().toString(36).substring(2, 9)}-${userId}`, userId, courseId: course_id, title: title.trim(), scheduledDate: new Date(`${scheduled_date || new Date().toISOString().split("T")[0]}T00:00:00.000Z`), plannedMinutes: Math.round(minutes), taskType: task_type || "study" } });
      return NextResponse.json({ success: true, id: task.id });
    }
    const db = getDb();
    ensureTenantUser(userId);

    if (!course_id || typeof title !== "string" || !title.trim()) {
      return NextResponse.json({ error: "course_id and title are required" }, { status: 400 });
    }

    const minutes = planned_minutes === undefined ? 45 : Number(planned_minutes);
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 24 * 60) {
      return NextResponse.json({ error: "planned_minutes must be between 1 and 1440" }, { status: 400 });
    }

    const ownsCourse = db.prepare("SELECT 1 FROM courses WHERE id = ? AND user_id = ?").get(course_id, userId);
    if (!ownsCourse) {
      return NextResponse.json({ error: "Course not found" }, { status: 404 });
    }

    const id = `task-${Math.random().toString(36).substring(2, 9)}-${userId}`;
    const date = scheduled_date || new Date().toISOString().split("T")[0];

    db.prepare(`
      INSERT INTO study_tasks (id, user_id, course_id, title, scheduled_date, planned_minutes, actual_minutes, is_completed, task_type)
      VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?)
    `).run(id, userId, course_id, title.trim(), date, Math.round(minutes), task_type || "study");

    return NextResponse.json({ success: true, id });
  } catch (err: any) {
    const authResponse = authErrorResponse(err);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
