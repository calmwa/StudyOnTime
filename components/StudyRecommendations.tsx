"use client";

import Link from "next/link";
import { courseCodeLabel, dueDateLabel } from "@/lib/course-display";
import { recommendStudyAssignments, type RecommendationCourse, type RecommendationTask } from "@/lib/study-recommendations";

export function StudyRecommendations({ courses, tasks, now }: { courses: RecommendationCourse[]; tasks: RecommendationTask[]; now: number }) {
  const recommendations = recommendStudyAssignments(courses, tasks, new Date(now));
  return <section aria-label="Suggested study sessions" className="rounded-xl border border-violet-400/30 bg-surface p-5">
    <h2 className="text-lg font-semibold">What to study next</h2>
    <p className="mt-1 text-sm text-gray-400">Based on your deadlines and recorded study activity. Open an assignment with its instructions and source suggestions.</p>
    {!recommendations.length ? <p className="mt-4 text-sm text-gray-400">No study sessions to suggest right now. You can still open an assignment from your courses.</p> : <div className="mt-4 grid gap-3 md:grid-cols-3">{recommendations.map(item => <article key={item.assignmentId} className="min-w-0 rounded-lg border border-border bg-background p-4">
      <p className="break-words text-xs text-violet-300">{courseCodeLabel(item.courseCode)}</p>
      <h3 className="mt-1 break-words font-semibold">{item.name}</h3>
      <p className="mt-2 text-sm">{item.reason}</p>
      {item.dueAt && <p className="mt-1 text-xs text-gray-400">{dueDateLabel(item.dueAt, new Date(now))}</p>}
      <p className="mt-2 text-xs text-gray-400">{item.progress}</p>
      <Link href={`/study?assignment=${encodeURIComponent(item.assignmentId)}`} aria-label={`${item.action}: ${item.name}`} className="mt-4 inline-block rounded bg-violet-600 px-3 py-2 text-sm font-semibold">{item.action}</Link>
    </article>)}</div>}
  </section>;
}
