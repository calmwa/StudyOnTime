export interface NotificationPreferences {
  assignmentsEnabled: boolean;
  leadMinutes: number;
  repeatMinutes: number;
  announcementsEnabled: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  assignmentsEnabled: false, leadMinutes: 120, repeatMinutes: 0, announcementsEnabled: false,
};
export const REPEAT_MINUTES = [0, 15, 30, 60, 180, 360, 1440];

export function parseNotificationPreferences(input: unknown): NotificationPreferences {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Enter valid notification preferences.");
  const p = input as Record<string, unknown>;
  if (Object.keys(p).some(key => !(key in DEFAULT_NOTIFICATION_PREFERENCES)) ||
      typeof p.assignmentsEnabled !== "boolean" || typeof p.announcementsEnabled !== "boolean" ||
      !Number.isInteger(p.leadMinutes) || Number(p.leadMinutes) < 5 || Number(p.leadMinutes) > 10080 ||
      !REPEAT_MINUTES.includes(p.repeatMinutes as number)) {
    throw new Error("Choose a reminder between 5 minutes and 7 days before due, and a supported repeat interval.");
  }
  return { assignmentsEnabled: p.assignmentsEnabled, leadMinutes: p.leadMinutes as number,
    repeatMinutes: p.repeatMinutes as number, announcementsEnabled: p.announcementsEnabled };
}

export interface ReminderAssignment {
  id: string; name: string; courseCode: string; dueAt: string | null;
  completedLocally?: boolean; isSubmitted: boolean; isGraded: boolean; isExcused: boolean; omitFromFinalGrade: boolean;
}

/** UTC instants preserve each student's Canvas override, including DST changes. */
export function reminderSlot(assignment: ReminderAssignment, preferences: NotificationPreferences, now: number): number | null {
  if (!preferences.assignmentsEnabled || assignment.completedLocally || assignment.isSubmitted || assignment.isGraded || assignment.isExcused || assignment.omitFromFinalGrade || !assignment.dueAt) return null;
  const due = Date.parse(assignment.dueAt);
  const start = due - preferences.leadMinutes * 60_000;
  if (!Number.isFinite(due) || now < start || now >= due) return null;
  // After downtime, emit only the current reminder, never a backlog of repeats.
  return preferences.repeatMinutes === 0 ? start : start + Math.floor((now - start) / (preferences.repeatMinutes * 60_000)) * preferences.repeatMinutes * 60_000;
}

/** Missing submission details must never be interpreted as unsubmitted work. */
export function verifiedCanvasReminder(assignment: {
  id: number; name: string; due_at?: string | null; published?: boolean; submission_types?: string[];
  omit_from_final_grade?: boolean; grading_type?: string;
  submission?: { workflow_state?: string; submitted_at?: string | null; graded_at?: string | null; score?: number | null; excused?: boolean };
}, id: string, courseCode: string): ReminderAssignment | null {
  const s = assignment.submission;
  if (!s || s.workflow_state !== "unsubmitted" || assignment.published === false ||
      assignment.submission_types?.every(type => type === "none" || type === "on_paper")) return null;
  return { id, name: assignment.name, courseCode, dueAt: assignment.due_at || null,
    isSubmitted: Boolean(s.submitted_at), isGraded: s.score != null || Boolean(s.graded_at),
    isExcused: s.excused === true, omitFromFinalGrade: assignment.omit_from_final_grade === true || assignment.grading_type === "not_graded" };
}
