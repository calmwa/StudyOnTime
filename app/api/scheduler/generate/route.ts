import { NextResponse } from "next/server";
import { getDb, ensureTenantUser } from "@/lib/db";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { generateStudyPlan, SchedulableAssignment } from "@/lib/scheduler";

/**
 * POST /api/scheduler/generate
 *
 * Reads all active, ungraded assignments from the DB, runs the adaptive
 * scheduler algorithm, and upserts the resulting study_tasks for the next
 * 14 days. Replaces any existing ai_scheduled tasks that haven't been
 * started yet (actual_minutes = 0 and is_completed = 0).
 */
export async function POST(req: Request) {
  try {
    const db = getDb();
    const userId = requireTenantUserId(req);
    ensureTenantUser(userId);

    const body = await req.json().catch(() => ({}));
    const maxHoursPerDay = Number(body.max_hours_per_day) || 4;
    const planDays = Number(body.plan_days) || 14;

    // Load all ungraded, unsubmitted assignments with their category weights
    const assignments = db.prepare(`
      SELECT
        a.id,
        a.course_id,
        c.code AS course_code,
        c.color AS course_color,
        a.name,
        a.due_at,
        a.points_possible,
        a.assignment_type,
        a.is_graded,
        a.is_submitted,
        COALESCE(ac.weight, 10) AS category_weight
      FROM assignments a
      JOIN courses c ON a.course_id = c.id
      LEFT JOIN assignment_categories ac ON a.category_id = ac.id
      WHERE a.user_id = ?
        AND (a.is_graded = 0 OR a.is_graded IS NULL)
        AND (a.is_submitted = 0 OR a.is_submitted IS NULL)
        AND a.due_at IS NOT NULL
        AND a.due_at > datetime('now')
      ORDER BY a.due_at ASC
    `).all(userId) as SchedulableAssignment[];

    // Delete existing ai_scheduled tasks that haven't been touched yet
    db.prepare(`
      DELETE FROM study_tasks
      WHERE user_id = ?
        AND task_type = 'ai_scheduled'
        AND is_completed = 0
        AND actual_minutes = 0
    `).run(userId);

    // Run the scheduler
    const blocks = generateStudyPlan(assignments, {
      maxMinutesPerDay: maxHoursPerDay * 60,
      planDays,
    });

    // Batch insert new tasks
    const insertTask = db.prepare(`
      INSERT OR IGNORE INTO study_tasks
        (id, user_id, course_id, assignment_id, title, scheduled_date, planned_minutes, actual_minutes, is_completed, task_type)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?)
    `);

    const insertMany = db.transaction((tasks: typeof blocks) => {
      for (const block of tasks) {
        const id = `sched-${block.assignment_id.slice(0, 8)}-${block.scheduled_date}-${userId.slice(0, 6)}`;
        insertTask.run(
          id,
          userId,
          block.course_id,
          block.assignment_id,
          block.title,
          block.scheduled_date,
          block.planned_minutes,
          block.task_type
        );
      }
    });

    insertMany(blocks);

    // Return the generated plan with course metadata
    const generatedTasks = db.prepare(`
      SELECT t.*, c.code as course_code, c.color as course_color
      FROM study_tasks t
      LEFT JOIN courses c ON t.course_id = c.id
      WHERE t.user_id = ? AND t.task_type = 'ai_scheduled'
      ORDER BY t.scheduled_date ASC
    `).all(userId);

    return NextResponse.json({
      success: true,
      generated: blocks.length,
      tasks: generatedTasks,
    });
  } catch (err: any) {
    const authResponse = authErrorResponse(err);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
