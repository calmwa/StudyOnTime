type DatedAssignment = { id: string; name: string; due_at?: string | null };

/** Upcoming: soonest first. Past due: newest first. Undated: last.
 * This changes display order only, not submission status or late-work eligibility.
 */
export function compareAssignmentDeadlines(a: DatedAssignment, b: DatedAssignment, now: number): number {
  const dueA = Date.parse(a.due_at || "");
  const dueB = Date.parse(b.due_at || "");
  const group = (due: number) => !Number.isFinite(due) ? 2 : due < now ? 1 : 0;
  const groupA = group(dueA), groupB = group(dueB);
  if (groupA !== groupB) return groupA - groupB;
  const dateOrder = groupA === 2 ? 0 : groupA === 1 ? dueB - dueA : dueA - dueB;
  return dateOrder || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}
