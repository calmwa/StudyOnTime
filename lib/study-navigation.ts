import { assignmentText, type OverviewAssignment } from "./assignment-overview.ts";

/** Match the metric and its list: all unfinished overdue work plus the next 48h. */
export function urgentAssignments<T extends OverviewAssignment>(assignments: T[], now: number): T[] {
  return assignments.filter(a => {
    const due = Date.parse(a.due_at || "");
    return !a.is_graded && !a.is_submitted && !a.is_excused && Number.isFinite(due) && due <= now + 48 * 3_600_000;
  }).sort((a, b) => {
    const dueA = Date.parse(a.due_at!), dueB = Date.parse(b.due_at!);
    return Number(dueA < now) - Number(dueB < now) || dueA - dueB || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
  });
}

export function studyAssignment<T extends OverviewAssignment>(task: { assignment_id?: string | null; title: string }, assignments: T[]): T | undefined {
  if (task.assignment_id) return assignments.find(a => a.id === task.assignment_id);
  // Older focus tasks stored only the exact generated title. Never guess a
  // connection from a partial title or choose between duplicate names.
  const title = task.title.replace(/^(?:Study|Work on):\s*/i, "");
  const matches = assignments.filter(a => a.name === title);
  return matches.length === 1 ? matches[0] : undefined;
}

export function safeCanvasUrl(value?: string | null): string | null {
  try {
    const url = new URL(value || "");
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export type StudyResource = { title: string; url: string };
/** Preserve exact course links already present in Canvas instructions. */
export function assignmentResources(description?: string | null, canvasUrl?: string | null): StudyResource[] {
  const base = safeCanvasUrl(canvasUrl);
  if (!base) return [];
  const course = new URL(base).pathname.match(/^\/courses\/\d+(?=\/|$)/)?.[0];
  if (!course) return [];
  const links = new Map<string, StudyResource>();
  for (const match of (description || "").matchAll(/<a\b[^>]*\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = (match[1] ?? match[2] ?? match[3]).replace(/&amp;/gi, "&").replace(/&#(x[\da-f]+|\d+);/gi, (_, code: string) => {
      const n = code[0].toLowerCase() === "x" ? parseInt(code.slice(1), 16) : Number(code);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    });
    try {
      const url: URL = new URL(href, base);
      if (!safeCanvasUrl(url.href) || url.origin !== new URL(base).origin || !url.pathname.startsWith(`${course}/`) || !/^\/(modules|pages|files|assignments|quizzes)(\/|$)/.test(url.pathname.slice(course.length))) continue;
      if (url.href === base) continue;
      if (!links.has(url.href)) links.set(url.href, { url: url.href, title: assignmentText(match[4]) || "Open course resource" });
    } catch { /* Ignore invalid links rather than rendering an unsafe destination. */ }
  }
  return [...links.values()];
}

export function courseModulesUrl(courseUrl?: string | null): string | null {
  const safe = safeCanvasUrl(courseUrl);
  if (!safe) return null;
  const url = new URL(safe);
  return /^\/courses\/\d+\/?$/.test(url.pathname) ? `${url.origin}${url.pathname.replace(/\/$/, "")}/modules` : null;
}
