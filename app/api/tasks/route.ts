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
      const rows = await prisma.studyTask.findMany({ where: { userId, course: { userId, isHidden: false } }, orderBy: [{ scheduledDate: "asc" }, { isCompleted: "asc" }], include: { course: { select: { canvasParticipation: true, canvasId: true, code: true, name: true, color: true } } } });
      return NextResponse.json({ tasks: rows
        .filter(row => !dashboard || onDashboard(courseStatus(row.courseId, row.course.canvasId, row.course.canvasParticipation, now, [])))
        .map(({ course, ...row }) => ({ ...row, course: { code: course.code, name: course.name, color: course.color }, user_id: row.userId, course_id: row.courseId, assignment_id: row.assignmentId, scheduled_date: row.scheduledDate.toISOString().slice(0, 10), planned_minutes: row.plannedMinutes, actual_minutes: row.actualMinutes, is_completed: row.isCompleted, task_type: row.taskType, created_at: row.createdAt.toISOString(), course_code: course.code, course_name: course.name, course_color: course.color })) });
    }
    const db = getDb();
    ensureTenantUser(userId);

    const tasks = db.prepare(`
      SELECT t.*, c.canvas_id AS source_id, c.canvas_participation, c.code as course_code, c.name as course_name, c.color as course_color
      FROM study_tasks t
      LEFT JOIN courses c ON t.course_id = c.id
      WHERE t.user_id = ? AND c.user_id = ? AND c.is_hidden = 0
      ORDER BY t.scheduled_date ASC, t.is_completed ASC
    `).all(userId, userId) as { course_id: string; source_id: number | null; canvas_participation: string | null }[];

    return NextResponse.json({ tasks: tasks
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
    const userId = requireTenantUserId(req);
    const { id, is_completed, actual_minutes } = await req.json();
    if (typeof id !== "string" || !id) return NextResponse.json({ error: "Task ID is required" }, { status: 400 });
    if (is_completed === undefined && actual_minutes === undefined) return NextResponse.json({ error: "Provide completion status or logged minutes" }, { status: 400 });
    if (is_completed !== undefined && typeof is_completed !== "boolean") return NextResponse.json({ error: "is_completed must be a boolean" }, { status: 400 });
    const minutes = actual_minutes === undefined ? undefined : Number(actual_minutes);
    if (minutes !== undefined && (!Number.isFinite(minutes) || minutes < 0 || minutes > 1440)) return NextResponse.json({ error: "actual_minutes must be between 0 and 1440" }, { status: 400 });
    if (isMysqlConfigured()) {
      await ensurePrismaTenantUser(userId);
      const result = await prisma.studyTask.updateMany({ where: { id, userId }, data: {
        ...(is_completed === undefined ? {} : { isCompleted: is_completed }),
        ...(minutes === undefined ? {} : { actualMinutes: Math.round(minutes) }),
      } });
      if (!result.count) return NextResponse.json({ error: "Task not found" }, { status: 404 });
    } else {
      ensureTenantUser(userId);
      const db = getDb();
      const result = db.prepare("UPDATE study_tasks SET is_completed = COALESCE(?, is_completed), actual_minutes = COALESCE(?, actual_minutes) WHERE id = ? AND user_id = ?").run(is_completed === undefined ? null : Number(is_completed), minutes === undefined ? null : Math.round(minutes), id, userId);
      if (!result.changes) return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return authErrorResponse(error) || databaseErrorResponse(error) || NextResponse.json({ error: "Unable to update task" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { course_id, assignment_id, title, scheduled_date, planned_minutes, task_type } = await req.json();
    const userId = requireTenantUserId(req);
    if (assignment_id != null && (typeof assignment_id !== "string" || !assignment_id.trim())) return NextResponse.json({ error: "A valid assignment ID is required" }, { status: 400 });
    const assignmentId = assignment_id || null;
    if (isMysqlConfigured()) {
      await ensurePrismaTenantUser(userId);
      if (!course_id || typeof title !== "string" || !title.trim()) return NextResponse.json({ error: "course_id and title are required" }, { status: 400 });
      const minutes = planned_minutes === undefined ? 45 : Number(planned_minutes);
      if (!Number.isFinite(minutes) || minutes < 1 || minutes > 24 * 60) return NextResponse.json({ error: "planned_minutes must be between 1 and 1440" }, { status: 400 });
      const course = await prisma.course.findFirst({ where: { id: course_id, userId }, select: { id: true } });
      if (!course) return NextResponse.json({ error: "Course not found" }, { status: 404 });
      if (assignmentId && !await prisma.assignment.findFirst({ where: { id: assignmentId, courseId: course_id, userId }, select: { id: true } })) return NextResponse.json({ error: "Assignment not found in this course" }, { status: 404 });
      const task = await prisma.studyTask.create({ data: { id: `task-${Math.random().toString(36).substring(2, 9)}-${userId}`, userId, courseId: course_id, assignmentId, title: title.trim(), scheduledDate: new Date(`${scheduled_date || new Date().toISOString().split("T")[0]}T00:00:00.000Z`), plannedMinutes: Math.round(minutes), taskType: task_type || "study" } });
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

    if (assignmentId && !db.prepare("SELECT 1 FROM assignments WHERE id = ? AND course_id = ? AND user_id = ?").get(assignmentId, course_id, userId)) return NextResponse.json({ error: "Assignment not found in this course" }, { status: 404 });

    const id = `task-${Math.random().toString(36).substring(2, 9)}-${userId}`;
    const date = scheduled_date || new Date().toISOString().split("T")[0];

    db.prepare(`
      INSERT INTO study_tasks (id, user_id, course_id, assignment_id, title, scheduled_date, planned_minutes, actual_minutes, is_completed, task_type)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?)
    `).run(id, userId, course_id, assignmentId, title.trim(), date, Math.round(minutes), task_type || "study");

    return NextResponse.json({ success: true, id });
  } catch (err: any) {
    const authResponse = authErrorResponse(err) || databaseErrorResponse(err);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: "The request could not be completed. Please try again." }, { status: 500 });
  }
}
