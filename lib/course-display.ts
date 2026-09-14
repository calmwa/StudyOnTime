/** Shorten recognized SIS cross-list codes; preserve unfamiliar course codes. */
export function courseCodeLabel(code: string): string {
  const matches = [...code.matchAll(/(?:^|[-:\s])([A-Z]{2,8})[- ](\d{3,5}[A-Z]?)(?=[-:\s]|$)/g)];
  const labels = [...new Set(matches.map(match => `${match[1]} ${match[2]}`))];
  return labels.length ? labels.join(" / ") : code;
}

/** Calendar-day labels avoid calling a deadline later today "tomorrow". */
export function dueDateLabel(value: string, now = new Date()): string {
  const due = new Date(value);
  if (!Number.isFinite(due.getTime())) return "No due date";
  if (due.getTime() < now.getTime()) return "Overdue";
  const day = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const days = Math.round((day(due) - day(now)) / 86_400_000);
  return days === 0 ? "Due today" : days === 1 ? "Due tomorrow" : `In ${days} days`;
}

/** SIS-generated names are identifiers; use the readable code without inventing a title. */
export function courseTitleLabel(name: string, code: string): string {
  return /^20\d{4}[-\s:]/.test(name) ? courseCodeLabel(code) : name;
}
