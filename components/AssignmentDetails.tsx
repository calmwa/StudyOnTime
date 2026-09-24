"use client";

import { studyBuddyEnabled } from "@/lib/study-buddy-release";
import { useContext } from "react";
import { PreviewContext } from "./PreviewContext";
import { AISummary } from "./AISummary";
import { CoursePolicies } from "./CoursePolicies";
import { assignmentOverview, assignmentStatus, type OverviewAssignment } from "@/lib/assignment-overview";
import { assignmentResources, safeCanvasUrl } from "@/lib/study-navigation";

export interface AssignmentItem extends OverviewAssignment {
  course_id: string;
  course_code: string;
  course_color: string;
  grade_share: string;
}
export const fullDate = (value?: string | null) => value && Number.isFinite(Date.parse(value))
  ? new Date(value).toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" }) : "No due date";

export function AssignmentDetails({ assignment, now }: { assignment: AssignmentItem; now: number }) {
  const preview = useContext(PreviewContext);
  const overview = assignmentOverview(assignment);
  const resources = assignmentResources(assignment.description, assignment.canvas_url);
  return <>
          {!preview && studyBuddyEnabled() && <a href={`/study?assignment=${encodeURIComponent(assignment.id)}`} className="mt-3 inline-block rounded-lg bg-violet-600 px-4 py-2 text-sm text-white">Study this assignment</a>}
          <p className={`mt-3 font-semibold ${assignmentStatus(assignment, new Date(now)) === "Overdue" ? "text-rose-400" : "text-gray-300"}`}>{assignmentStatus(assignment, new Date(now))}</p>
          {safeCanvasUrl(assignment.canvas_url) && <a href={safeCanvasUrl(assignment.canvas_url)!} target="_blank" rel="noreferrer" className="inline-block mt-3 text-sm text-blue-300 underline">Open assignment in Canvas</a>}
          {resources.length > 0 && <nav aria-label="Assignment study resources" className="mt-4 rounded-lg border border-border p-3"><h3 className="text-sm font-semibold">Study modules and resources</h3><ul className="mt-2 space-y-2">{resources.map(resource => <li key={resource.url}><a href={resource.url} target="_blank" rel="noreferrer" className="text-sm text-blue-300 underline break-words">{resource.title} ↗</a></li>)}</ul></nav>}
          <h3 className="font-semibold mt-5">Assignment overview</h3>
          <div className="mt-2"><AISummary kind="assignment" id={assignment.id} revision={assignment.name + (assignment.description || "")} fallback={<><p className="text-sm leading-relaxed whitespace-pre-line">{overview.summary}</p><p className="text-xs text-gray-400 mt-2">{preview ? "Overview extracted from fictional sample instructions." : "Excerpt from synced instructions; full requirements below."}</p></>} /></div>
          <dl className="grid sm:grid-cols-2 gap-4 mt-5 text-sm">
            <div><dt className="text-gray-400">Due date (your local time)</dt><dd>{fullDate(assignment.due_at)}</dd></div>
            <div><dt className="text-gray-400">Points possible</dt><dd>{assignment.points_possible_known === false || assignment.points_possible_known === 0 ? "Points not specified" : `${assignment.points_possible} points`}</dd></div>
            <div><dt className="text-gray-400">Percentage of your grade</dt><dd>{assignment.grade_share}</dd></div>
            <div><dt className="text-gray-400">Time estimate</dt><dd>{overview.estimate}</dd></div>
          </dl>
          <p className="text-xs text-gray-400 mt-4">Time is a rough planning estimate based on assignment type, including preparation. Grade weight uses currently synced assignments and group weights; drop rules, extra credit, and future assignments can change it.</p>
          <CoursePolicies courseId={assignment.course_id} assignmentId={assignment.id} revision={assignment.name + (assignment.description || "")} />
          {overview.text && <details className="mt-5"><summary className="cursor-pointer font-semibold">Full assignment instructions</summary><p className="whitespace-pre-wrap text-sm leading-relaxed mt-3">{overview.text}</p></details>}
  </>;
}
