export interface OverviewAssignment {
  id: string;
  name: string;
  description?: string | null;
  canvas_url?: string | null;
  due_at?: string | null;
  points_possible: number;
  points_possible_known?: boolean | number;
  assignment_type?: string;
  is_graded?: boolean | number;
  is_submitted?: boolean | number;
  is_completed_locally?: boolean | number;
  is_excused?: boolean | number;
  omit_from_final_grade?: boolean | number;
}

export function assignmentStatus(a: OverviewAssignment, now = new Date()): string {
  if (a.is_excused) return "Excused";
  if (a.is_graded) return "Graded";
  if (a.is_submitted) return "Submitted — awaiting grade";
  if (a.is_completed_locally) return "Marked done";
  if (a.due_at && new Date(a.due_at).getTime() < now.getTime()) return "Overdue";
  return "Not submitted";
}

export function assignmentGradeShare(a: OverviewAssignment, categories: { weight: number; assignments?: OverviewAssignment[] }[], weighted?: boolean | null): string {
  if (a.is_excused || a.omit_from_final_grade) return "Not counted toward grade";
  if (a.points_possible_known === false || a.points_possible_known === 0) return "Unavailable — Canvas has not specified points";
  if (a.points_possible === 0) return "0 base points; extra credit may still affect your grade";
  const included = (item: OverviewAssignment) => !item.is_excused && !item.omit_from_final_grade;
  const points = (items: OverviewAssignment[]) => items.filter(included).reduce((sum, item) => sum + Math.max(0, item.points_possible || 0), 0);
  const category = categories.find(c => c.assignments?.some(item => item.id === a.id));
  const useWeights = weighted ?? categories.some(c => c.weight > 0);
  if (!category) return "Unavailable — assignment group is missing";
  const denominator = useWeights ? points(category.assignments || []) : points(categories.flatMap(c => c.assignments || []));
  if (!denominator) return "Unavailable — no point total";
  const percent = a.points_possible / denominator * (useWeights ? category.weight : 100);
  return `${Number(percent.toFixed(2))}% estimated course weight`;
}

/** Extract source text only; never render Canvas HTML as executable markup. */
export function assignmentText(html?: string | null): string {
  return (html || "").replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6])>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/[ \t]+/g, " ").replace(/\n\s*\n/g, "\n").trim();
}

export function assignmentOverview(a: OverviewAssignment) {
  const text = assignmentText(a.description);
  const sentences = text.split(/(?<=[.!?])\s+|\n/).map(s => s.trim()).filter(Boolean);
  const requirements = sentences.filter(s => /\b(submit|write|complete|answer|read|create|include|upload|solve|review|implement|prepare)\b/i.test(s));
  const summary = (requirements.length ? requirements : sentences).slice(0, 4).join(" ");
  const hours: Record<string, string> = { exam: "2–4 hours", project: "4–8 hours", reading: "30–60 minutes", quiz: "30–60 minutes" };
  return { text, summary: summary || "No assignment instructions were provided by Canvas. Check the course materials or ask your instructor for the requirements.", estimate: hours[a.assignment_type || ""] || "1–2 hours" };
}

export function assignmentPointsLabel(a: { points_possible: number; points_possible_known?: boolean | number }) {
  return a.points_possible_known === false || a.points_possible_known === 0 ? "Points not specified" : `${a.points_possible} pts`;
}
