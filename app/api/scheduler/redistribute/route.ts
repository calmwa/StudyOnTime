import { NextResponse } from "next/server";
import { getDb, ensureTenantUser } from "@/lib/db";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { redistributeMissedSessions, MissedTask } from "@/lib/scheduler";

/**
 * POST /api/scheduler/redistribute
 *
 * Finds all incomplete study tasks scheduled before today, then
 * redistributes them to the earliest available slots in the coming days.
 * Returns the count of rescheduled tasks.
 */
export async function POST(req: Request) {
  try {
    const db = getDb();
    const userId = requireTenantUserId(req);
    ensureTenantUser(userId);

    const body = await req.json().catch(() => ({}));
    const maxHoursPerDay = Number(body.max_hours_per_day) || 4;
    const planDays = Number(body.plan_days) || 14;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

    // Find missed tasks: incomplete, scheduled before today
    const missedTasks = db.prepare(`
      SELECT id, course_id, title, planned_minutes, scheduled_date
      FROM study_tasks
      WHERE user_id = ?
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
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
