import { assignmentStatus } from "./assignment-status.ts";

export interface RecommendationAssignment {
  id: string;
  name: string;
  due_at: string | null;
  is_submitted?: boolean | number;
  is_graded?: boolean | number;
  is_completed_locally?: boolean | number;
  is_excused?: boolean | number;
}

export interface RecommendationCourse {
  id: string;
  code: string;
  is_hidden?: boolean | number;
  assignments?: RecommendationAssignment[];
}

export interface RecommendationTask {
  course_id: string;
  assignment_id?: string | null;
  scheduled_date: string;
  is_completed: boolean | number;
  actual_minutes: number;
}

export interface StudyRecommendation {
  assignmentId: string;
  name: string;
  courseCode: string;
  dueAt: string | null;
  reason: string;
  progress: string;
  action: "Start studying" | "Continue studying";
}

/** Rank already-authorized dashboard data. No generation, writes or inference
 * of mastery. Urgent deadlines precede scheduled work and recent progress. */
export function recommendStudyAssignments(
  courses: RecommendationCourse[], tasks: RecommendationTask[], now: Date,
): StudyRecommendation[] {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const day = 86_400_000;
  const seen = new Set<string>();
  const candidates = courses.flatMap(course => (course.is_hidden ? [] : course.assignments || []).flatMap(assignment => {
    if (seen.has(assignment.id) || !assignmentStatus(assignment).eligibleForStudyRecommendation) return [];
    seen.add(assignment.id);
    const deadline = assignment.due_at ? new Date(assignment.due_at).getTime() : null;
    if (deadline !== null && !Number.isFinite(deadline)) return [];
    const remaining = deadline === null ? null : deadline - now.getTime();
    const linked = tasks.filter(task => task.course_id === course.id && task.assignment_id === assignment.id);
    const scheduledToday = linked.some(task => !task.is_completed && task.scheduled_date.slice(0, 10) === today);
    // Old overdue work stays available elsewhere; it should not crowd out a
    // current study session. Today's explicit plan can still surface it.
    if (remaining !== null && (remaining < -14 * day || remaining > 14 * day) && !scheduledToday) return [];
    const completed = linked.filter(task => task.is_completed).length;
    const minutes = linked.reduce((sum, task) => sum + (Number.isFinite(task.actual_minutes) ? Math.max(0, task.actual_minutes) : 0), 0);
    const started = completed > 0 || minutes > 0;
    const urgency = remaining !== null && remaining < 0 ? 0 : remaining !== null && remaining <= 2 * day ? 1 : scheduledToday ? 2 : remaining !== null ? 3 : 4;
    const reason = remaining !== null && remaining < 0 ? "Past due and still marked unfinished" : remaining !== null && remaining <= 2 * day ? "Due within 48 hours" : scheduledToday ? "On your study plan today" : remaining !== null ? "Upcoming deadline within two weeks" : "No due date provided — choose when to work on it";
    const progress = [completed ? `${completed} study ${completed === 1 ? "task" : "tasks"} completed` : "", minutes ? `${Math.round(minutes)} study minutes logged` : ""].filter(Boolean).join(" · ") || "No study activity recorded for this assignment";
    return [{ recommendation: { assignmentId: assignment.id, name: assignment.name, courseCode: course.code, dueAt: assignment.due_at, reason, progress, action: started ? "Continue studying" as const : "Start studying" as const }, urgency, scheduledToday, deadline, started }];
  }));
  return candidates.sort((a, b) => a.urgency - b.urgency || Number(b.scheduledToday) - Number(a.scheduledToday) || (a.deadline ?? Infinity) - (b.deadline ?? Infinity) || Number(b.started) - Number(a.started) || a.recommendation.assignmentId.localeCompare(b.recommendation.assignmentId))
    .slice(0, 3).map(candidate => candidate.recommendation);
}
