type Dates = { start_at?: string | null; end_at?: string | null };
type Section = Dates & { id: number; enrollment_role?: string; restrict_enrollments_to_section_dates?: boolean };
export type Enrollment = Dates & { type: string; enrollment_state?: string; course_section_id?: number };
export interface Participation {
  workflow_state?: string;
  start_at?: string | null;
  end_at?: string | null;
  restrict_enrollments_to_course_dates?: boolean;
  term?: Dates & { name?: string; overrides?: { StudentEnrollment?: Dates } };
  sections?: Section[];
  enrollments?: Enrollment[];
}

type Window = [number | null, number | null];
export type Status = "active" | "upcoming" | "concluded" | "unknown" | "local";

function timestamp(value?: string | null) {
  if (value == null) return null;
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT.*(Z|[+-]\d\d:\d\d)$/.test(value)) return NaN;
  return Date.parse(value);
}

function windowFor(d?: Dates): Window | undefined {
  // Explicit null denotes an open boundary. An omitted field can be a
  // truncated response and must not erase a previously verified boundary.
  if (d?.start_at === undefined || d.end_at === undefined) return;
  const start = timestamp(d.start_at), end = timestamp(d.end_at);
  if (start == null && end == null) return;
  if (Number.isNaN(start) || Number.isNaN(end) || (start != null && end != null && start >= end)) return;
  return [start, end];
}

const dated = (dates?: Dates) => dates?.start_at != null || dates?.end_at != null;

// Canvas participation overrides replace a window. Never intersect an extension
// with the shorter parent term. Store only effective times, never roster data.
export function participationEvidence(course: Participation): string | undefined {
  if (course.workflow_state === "completed") return "completed";
  if (course.workflow_state && course.workflow_state !== "available") return;
  if (!Array.isArray(course.enrollments) || !course.enrollments.length) return;
  if (course.sections != null && !Array.isArray(course.sections)) return;
  const students = course.enrollments.filter(e => /^student(enrollment)?$/i.test(e?.type));
  if (!students.length) return;
  const sections = (course.sections ?? []).filter(s => s && (!s.enrollment_role || /^student(enrollment)?$/i.test(s.enrollment_role)));
  const parent = course.restrict_enrollments_to_course_dates === true
    ? course : course.term?.overrides?.StudentEnrollment ?? course.term;
  const windows: Window[] = [];
  for (const student of students) {
    if (student.enrollment_state === "completed") continue;
    if (student.enrollment_state && student.enrollment_state !== "active") return;
    const matches = student.course_section_id == null ? sections : sections.filter(s => s.id === student.course_section_id);
    if (!dated(student) && student.course_section_id != null && !matches.length) return;
    for (const section of matches.length ? matches : [undefined]) {
      // The lightweight sections include may omit the restriction flag.
      // Don't assume conflicting informational dates are participation dates.
      const sectionDates = section && section.restrict_enrollments_to_section_dates !== false && dated(section);
      if (!dated(student) && sectionDates && section.restrict_enrollments_to_section_dates == null &&
          JSON.stringify(windowFor(section)) !== JSON.stringify(windowFor(parent))) return;
      const period = windowFor(dated(student) ? student : sectionDates ? section : parent);
      if (!period) return;
      windows.push(period);
    }
  }
  if (!windows.length) return "completed";
  const value = JSON.stringify(windows);
  return value.length <= 32000 ? value : undefined;
}

export function participationStatus(value: string | null | undefined, now: number): Status {
  if (value === "completed") return "concluded";
  if (!value) return "unknown";
  try {
    const periods = JSON.parse(value);
    if (!Array.isArray(periods) || !periods.length) return "unknown";
    let upcoming = false, active = false;
    for (const period of periods) {
      if (!Array.isArray(period) || period.length !== 2 || !period.some(Number.isFinite) ||
          !period.every(v => v === null || Number.isFinite(v))) return "unknown";
      const [start, end] = period;
      if (start != null && end != null && start >= end) return "unknown";
      if (start != null && now < start) upcoming = true;
      else if (end == null || now < end) active = true;
    }
    return active ? "active" : upcoming ? "upcoming" : "concluded";
  } catch { return "unknown"; }
}

export function courseStatus(id: string, canvasId: number | null, evidence: string | null, now: number, demoIds: string[]): Status {
  return canvasId == null || demoIds.includes(id) ? "local" : participationStatus(evidence, now);
}

export function onDashboard(status: Status) {
  return status === "active" || status === "local";
}
