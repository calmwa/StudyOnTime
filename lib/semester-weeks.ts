/** Calendar weeks keep their local midnight boundaries across daylight-saving changes. */
export function semesterWeekDates(semesterStart: Date, weekIndex: number): { start: Date; end: Date } {
  const start = new Date(semesterStart);
  start.setDate(start.getDate() + weekIndex * 7);
  const end = new Date(semesterStart);
  end.setDate(end.getDate() + (weekIndex + 1) * 7);
  return { start, end };
}

export function nextLocalMidnight(now: Date): Date {
  const midnight = new Date(now);
  midnight.setDate(midnight.getDate() + 1);
  midnight.setHours(0, 0, 0, 0);
  return midnight;
}
