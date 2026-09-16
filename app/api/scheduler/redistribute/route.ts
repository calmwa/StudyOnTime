import { NextResponse } from "next/server";
import { getDb, ensureTenantUser } from "@/lib/db";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { redistributeMissedSessions, MissedTask } from "@/lib/scheduler";
import { ensurePrismaTenantUser, isMysqlConfigured, prisma } from "@/lib/prisma";

/**
 * POST /api/scheduler/redistribute
 *
 * Finds all incomplete study tasks scheduled before today, then
 * redistributes them to the earliest available slots in the coming days.
 * Returns the count of rescheduled tasks.
 */
export async function POST(req: Request) {
  try {
    const userId = requireTenantUserId(req);
    if (isMysqlConfigured()) await ensurePrismaTenantUser(userId); else ensureTenantUser(userId);

    const body = await req.json().catch(() => ({}));
    const maxHoursPerDay = Number(body.max_hours_per_day) || 4;
    const planDays = Number(body.plan_days) || 14;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    if (isMysqlConfigured()) {
      const missed = await prisma.studyTask.findMany({ where: { userId, course: { isHidden: false }, isCompleted: false, scheduledDate: { lt: today } } });
      if (!missed.length) return NextResponse.json({ success: true, redistributed: 0, message: "No missed tasks to redistribute." });
      const current = await prisma.studyTask.findMany({ where: { userId, course: { isHidden: false }, isCompleted: false, scheduledDate: { gte: today } }, select: { scheduledDate: true, plannedMinutes: true } });
      const existingMinutesByDate: Record<string, number> = {}; for (const t of current) { const key = t.scheduledDate.toISOString().slice(0, 10); existingMinutesByDate[key] = (existingMinutesByDate[key] || 0) + t.plannedMinutes; }
      const changes = redistributeMissedSessions(missed.map((t) => ({ id: t.id, course_id: t.courseId, title: t.title, planned_minutes: t.plannedMinutes, scheduled_date: t.scheduledDate.toISOString().slice(0, 10) })), { maxMinutesPerDay: maxHoursPerDay * 60, planDays, today, existingMinutesByDate });
      for (const change of changes) await prisma.studyTask.updateMany({ where: { id: change.id, userId }, data: { scheduledDate: new Date(`${change.new_scheduled_date}T00:00:00.000Z`) } });
      return NextResponse.json({ success: true, redistributed: changes.length, skipped: missed.length - changes.length, updates: changes });
    }
    const db = getDb();

    // Find missed tasks: incomplete, scheduled before today
    const missedTasks = db.prepare(`
      SELECT id, course_id, title, planned_minutes, scheduled_date
      FROM study_tasks
      WHERE user_id = ?
        AND course_id IN (SELECT id FROM courses WHERE is_hidden = 0)
        AND is_completed = 0
        AND scheduled_date < ?
    `).all(userId, todayKey) as MissedTask[];

    if (missedTasks.length === 0) {
      return NextResponse.json({ success: true, redistributed: 0, message: "No missed tasks to redistribute." });
    }

    // Calculate existing load in the plan window (tasks already scheduled from today forward)
    const existingLoad = db.prepare(`
      SELECT scheduled_date, SUM(planned_minutes) as total_minutes
      FROM study_tasks
      WHERE user_id = ?
        AND course_id IN (SELECT id FROM courses WHERE is_hidden = 0)
        AND is_completed = 0
        AND scheduled_date >= ?
      GROUP BY scheduled_date
    `).all(userId, todayKey) as { scheduled_date: string; total_minutes: number }[];

    const existingMinutesByDate = Object.fromEntries(
      existingLoad.map((row) => [row.scheduled_date, Number(row.total_minutes) || 0])
    );

    const updates = redistributeMissedSessions(missedTasks, {
      maxMinutesPerDay: maxHoursPerDay * 60,
      planDays,
      today,
      existingMinutesByDate,
    });

    // Apply updates in a transaction
    const updateTask = db.prepare(`
      UPDATE study_tasks
      SET scheduled_date = ?
      WHERE id = ? AND user_id = ?
    `);

    const applyUpdates = db.transaction(
      (changes: { id: string; new_scheduled_date: string }[]) => {
        for (const change of changes) {
          updateTask.run(change.new_scheduled_date, change.id, userId);
        }
      }
    );

    applyUpdates(updates);

    return NextResponse.json({
      success: true,
      redistributed: updates.length,
      skipped: missedTasks.length - updates.length,
      updates,
    });
  } catch (err: any) {
    const authResponse = authErrorResponse(err);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: "The request could not be completed. Please try again." }, { status: 500 });
  }
}
