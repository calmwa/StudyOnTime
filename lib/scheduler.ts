/**
 * Adaptive Study Scheduler
 *
 * Generates a day-by-day study task plan for the next N days.
 * Distributes study hours across available days before each assignment's
 * due date, respects a per-day hour cap, and can redistribute missed sessions.
 *
 * Priority score formula (from IMPLEMENTATION_PLAN.md):
 *   score = (categoryWeight * urgencyMultiplier) / daysRemaining
 */

export interface SchedulableAssignment {
  id: string;
  course_id: string;
  course_code: string;
  course_color: string;
  name: string;
  due_at: string | null;
  points_possible: number;
  category_weight: number; // e.g. 30 for a 30% category
  assignment_type: string;
  is_graded: boolean;
  is_submitted: boolean;
}

export interface SchedulerOptions {
  maxMinutesPerDay: number; // e.g. 240 for 4 hours
  planDays: number; // how many days ahead to schedule (default: 14)
  today?: Date;
  /** Existing non-missed workload by YYYY-MM-DD, used during redistribution. */
  existingMinutesByDate?: Record<string, number>;
}

export interface ScheduledBlock {
  assignment_id: string;
  course_id: string;
  title: string; // "Study: {assignment name}"
  scheduled_date: string; // "YYYY-MM-DD"
  planned_minutes: number;
  task_type: string; // "ai_scheduled"
}

export interface MissedTask {
  id: string;
  course_id: string;
  title: string;
  planned_minutes: number;
  scheduled_date: string;
}

const DEFAULT_STUDY_MINUTES = 60; // 1 hour per assignment session

/**
 * Compute urgency multiplier based on days until due
 */
function getUrgencyMultiplier(daysRemaining: number): number {
  if (daysRemaining <= 2) return 4;
  if (daysRemaining <= 7) return 2;
  return 1;
}

/**
 * Compute priority score for an assignment
 */
function priorityScore(assignment: SchedulableAssignment, daysRemaining: number): number {
  if (daysRemaining <= 0) return Infinity; // overdue → highest priority
  const urgency = getUrgencyMultiplier(daysRemaining);
  const weight = assignment.category_weight > 0 ? assignment.category_weight : 10;
  return (weight * urgency) / daysRemaining;
}

/**
 * Format a Date to "YYYY-MM-DD"
 */
function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Add days to a date (returns new Date, does not mutate)
 */
function addDays(d: Date, n: number): Date {
  const result = new Date(d);
  result.setDate(result.getDate() + n);
  return result;
}

/**
 * Days remaining until due date from today (fractional days, floored)
 */
function daysUntil(due: string, today: Date): number {
  const dueDate = new Date(due);
  const msRemaining = dueDate.getTime() - today.getTime();
  return Math.max(0, Math.ceil(msRemaining / (1000 * 60 * 60 * 24)));
}

/**
 * Main scheduler: generates ScheduledBlocks for ungraded, upcoming assignments.
 *
 * Algorithm:
 * 1. Filter to assignments that are not yet graded/submitted and have a due date
 * 2. Sort by priority score (descending)
 * 3. For each assignment, spread study sessions across available days before the due date
 *    - Default: 1–2 sessions, each up to 60 minutes, starting from today
 *    - Respect daily minute cap (bucket-fill approach)
 * 4. Emit ScheduledBlock records for upsert into study_tasks
 */
export function generateStudyPlan(
  assignments: SchedulableAssignment[],
  options: SchedulerOptions
): ScheduledBlock[] {
  const today = options.today || new Date();
  today.setHours(0, 0, 0, 0);

  const planDays = options.planDays || 14;
  const maxMinutesPerDay = options.maxMinutesPerDay || 240;

  // Build day-bucket map: date key → minutes already scheduled
  const dayBuckets: Record<string, number> = {};
  for (let i = 0; i < planDays; i++) {
    dayBuckets[toDateKey(addDays(today, i))] = 0;
  }

  // Filter to actionable assignments
  const actionable = assignments.filter(
    (a) => !a.is_graded && !a.is_submitted && a.due_at
  );

  // Sort by priority score (highest first)
  const sorted = [...actionable].sort((a, b) => {
    const dA = daysUntil(a.due_at!, today);
    const dB = daysUntil(b.due_at!, today);
    return priorityScore(b, dB) - priorityScore(a, dA);
  });

  const blocks: ScheduledBlock[] = [];

  for (const assignment of sorted) {
    const dueDate = new Date(assignment.due_at!);
    dueDate.setHours(23, 59, 59, 0);

    const daysRemaining = daysUntil(assignment.due_at!, today);

    // How much total study time to allocate?
    // High-weight (exam/project) → 2 sessions; everything else → 1 session
    const isHighStakes =
      assignment.assignment_type === "online_quiz" ||
      assignment.assignment_type === "discussion_topic" ||
      assignment.category_weight >= 25;

    const totalMinutes = isHighStakes ? 90 : DEFAULT_STUDY_MINUTES;
    let remainingMinutes = totalMinutes;

    // Walk through days from today until the day before due, filling buckets
    for (let i = 0; i < planDays && remainingMinutes > 0; i++) {
      const candidate = addDays(today, i);
      // Don't schedule on or after the due date
      if (candidate >= dueDate) break;

      const dateKey = toDateKey(candidate);
      const alreadyScheduled = dayBuckets[dateKey] ?? 0;
      const availableMinutes = maxMinutesPerDay - alreadyScheduled;

      if (availableMinutes <= 0) continue;

      const sessionMinutes = Math.min(remainingMinutes, availableMinutes, 60);
      if (sessionMinutes < 15) continue; // Don't create micro-sessions

      blocks.push({
        assignment_id: assignment.id,
        course_id: assignment.course_id,
        title: `Study: ${assignment.name}`,
        scheduled_date: dateKey,
        planned_minutes: sessionMinutes,
        task_type: "ai_scheduled",
      });

      dayBuckets[dateKey] = alreadyScheduled + sessionMinutes;
      remainingMinutes -= sessionMinutes;
    }
  }

  return blocks;
}

/**
 * Redistribution: find all incomplete tasks scheduled before today and
 * reschedule them to the earliest available days within the plan window.
 */
export function redistributeMissedSessions(
  missedTasks: MissedTask[],
  options: SchedulerOptions
): { id: string; new_scheduled_date: string }[] {
  const today = options.today || new Date();
  today.setHours(0, 0, 0, 0);

  const planDays = options.planDays || 14;
  const maxMinutesPerDay = options.maxMinutesPerDay || 240;

  // Build day-bucket map
  const dayBuckets: Record<string, number> = {};
  for (let i = 0; i < planDays; i++) {
    const key = toDateKey(addDays(today, i));
    dayBuckets[key] = options.existingMinutesByDate?.[key] ?? 0;
  }

  const updates: { id: string; new_scheduled_date: string }[] = [];

  // Sort missed tasks by planned_minutes desc (most important first)
  const sorted = [...missedTasks].sort((a, b) => b.planned_minutes - a.planned_minutes);

  for (const task of sorted) {
    // Find earliest available slot
    for (let i = 0; i < planDays; i++) {
      const candidate = addDays(today, i);
      const dateKey = toDateKey(candidate);
      const alreadyScheduled = dayBuckets[dateKey] ?? 0;

      if (alreadyScheduled + task.planned_minutes <= maxMinutesPerDay) {
        dayBuckets[dateKey] = alreadyScheduled + task.planned_minutes;
        updates.push({ id: task.id, new_scheduled_date: dateKey });
        break;
      }
    }
  }

  return updates;
}
