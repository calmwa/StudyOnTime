import { createHash } from "node:crypto";
import { assignmentStatus } from "./assignment-status";
import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";

export interface AcademicAssignmentContext {
  id: string;
  name: string;
  description: string;
  courseId: string;
  courseName: string;
  dueAt: string | null;
  courseHidden: boolean;
  status: ReturnType<typeof assignmentStatus>;
  provenance: "canvas" | "local";
  lastSyncedAt: string | null;
  /** Revision of assignment facts, separate from saved conversation revision. */
  revision: string;
  activity: { plannedMinutes: number; loggedMinutes: number; completedTasks: number; totalTasks: number };
}

type ContextFacts = Omit<AcademicAssignmentContext, "revision">;
function isoDate(value: string | Date | null): string | null {
  if (!value) return null;
  // SQLite CURRENT_TIMESTAMP is UTC without a zone; do not use host timezone.
  const date = value instanceof Date ? value : new Date(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(value) ? value.replace(" ", "T") + "Z" : value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}
function compose(facts: ContextFacts): AcademicAssignmentContext {
  // Activity changes should not invalidate answers about unchanged instructions.
  const { activity, ...assignment } = facts;
  return { ...assignment, activity, revision: createHash("sha256").update(JSON.stringify(assignment)).digest("hex") };
}

/** Owned, compact context over canonical records; no providers, writes, or
 * route-to-route requests. Hidden courses allow explicit owner review, while
 * general recommendations exclude them. Tasks are aggregated, never copied. */
export async function academicAssignmentContext(userId: string, assignmentId: string): Promise<AcademicAssignmentContext | null> {
  if (isMysqlConfigured()) {
    const assignment = await prisma.assignment.findFirst({
      where: { id: assignmentId, userId, course: { userId } },
      select: { id: true, name: true, description: true, courseId: true, canvasId: true, dueAt: true,
        isSubmitted: true, isGraded: true, isExcused: true, completedLocally: true,
        course: { select: { code: true, name: true, isHidden: true } } },
    });
    if (!assignment) return null;
    const scope = { userId, courseId: assignment.courseId, assignmentId };
    const [settings, tasks, completedTasks] = await Promise.all([
      prisma.userSettings.findUnique({ where: { userId }, select: { lastSyncedAt: true } }),
      prisma.studyTask.aggregate({ where: scope, _sum: { plannedMinutes: true, actualMinutes: true }, _count: { _all: true } }),
      prisma.studyTask.count({ where: { ...scope, isCompleted: true } }),
    ]);
    return compose({ id: assignment.id, name: assignment.name, description: assignment.description || "",
      courseId: assignment.courseId, courseName: `${assignment.course.code} — ${assignment.course.name}`,
      dueAt: isoDate(assignment.dueAt), courseHidden: assignment.course.isHidden,
      status: assignmentStatus({ is_submitted: assignment.isSubmitted, is_graded: assignment.isGraded,
        is_excused: assignment.isExcused, is_completed_locally: assignment.completedLocally }),
      provenance: assignment.canvasId === null ? "local" : "canvas", lastSyncedAt: isoDate(settings?.lastSyncedAt ?? null),
      activity: { plannedMinutes: tasks._sum.plannedMinutes ?? 0, loggedMinutes: tasks._sum.actualMinutes ?? 0, completedTasks, totalTasks: tasks._count._all },
    });
  }
  const db = getDb();
  const assignment = db.prepare(`SELECT a.id,a.name,COALESCE(a.description,'') AS description,a.course_id AS courseId,
    c.code || ' — ' || c.name AS courseName,c.is_hidden AS courseHidden,a.canvas_id,a.due_at,
    a.is_submitted,a.is_graded,a.is_excused,a.is_completed_locally,s.last_synced_at
    FROM assignments a JOIN courses c ON c.id=a.course_id AND c.user_id=a.user_id
    LEFT JOIN user_settings s ON s.user_id=a.user_id WHERE a.id=? AND a.user_id=?`).get(assignmentId, userId) as
    (Pick<ContextFacts, "id" | "name" | "description" | "courseId" | "courseName"> & {
      courseHidden: number; canvas_id: number | null; due_at: string | null; last_synced_at: string | null;
      is_submitted: number | null; is_graded: number | null; is_excused: number | null; is_completed_locally: number | null;
    }) | undefined;
  if (!assignment) return null;
  const activity = db.prepare(`SELECT COALESCE(SUM(planned_minutes),0) AS plannedMinutes,
    COALESCE(SUM(actual_minutes),0) AS loggedMinutes,COALESCE(SUM(CASE WHEN is_completed=1 THEN 1 ELSE 0 END),0) AS completedTasks,
    COUNT(*) AS totalTasks FROM study_tasks WHERE user_id=? AND course_id=? AND assignment_id=?`)
    .get(userId, assignment.courseId, assignmentId) as ContextFacts["activity"];
  return compose({ id: assignment.id, name: assignment.name, description: assignment.description, courseId: assignment.courseId,
    courseName: assignment.courseName, dueAt: isoDate(assignment.due_at), courseHidden: Boolean(assignment.courseHidden),
    status: assignmentStatus(assignment), provenance: assignment.canvas_id === null ? "local" : "canvas",
    lastSyncedAt: isoDate(assignment.last_synced_at), activity });
}
