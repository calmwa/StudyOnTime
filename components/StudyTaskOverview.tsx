"use client";

import { useEffect, useRef } from "react";
import { X, ExternalLink } from "lucide-react";
import type { StudyTask } from "./TodayTasks";
import type { CourseData } from "./CourseCard";
import { AssignmentDetails } from "./AssignmentDetails";
import { assignmentGradeShare } from "@/lib/assignment-overview";
import { studyAssignment, courseModulesUrl } from "@/lib/study-navigation";
import { courseCodeLabel, courseTitleLabel } from "@/lib/course-display";

export function StudyTaskOverview({ task, course, now, onClose, onStartFocus }: {
  task: StudyTask | null; course?: CourseData; now: number; onClose: () => void; onStartFocus: (task: StudyTask) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (task) dialog.current?.showModal(); else dialog.current?.close(); }, [task]);
  const assignment = task ? studyAssignment(task, course?.assignments || []) : undefined;
  const modulesUrl = courseModulesUrl(course?.canvas_url);
  const minutes = Math.max(1, task?.planned_minutes || 25);
  return <dialog ref={dialog} onCancel={onClose} onClose={onClose} aria-labelledby="study-task-title" className="w-[min(640px,calc(100%-2rem))] max-h-[85dvh] overflow-y-auto rounded-xl border border-border bg-surface p-6 text-gray-100 backdrop:bg-black/70">
    {task && <>
      <header className="flex items-start justify-between gap-4"><div><p className="text-xs text-gray-400">{course ? `${courseCodeLabel(course.code)} · ${courseTitleLabel(course.name, course.code)}` : "Study session"}</p><h2 id="study-task-title" className="mt-1 text-xl font-bold break-words">{task.title}</h2></div><button autoFocus type="button" onClick={onClose} aria-label="Close study overview" className="rounded p-2 hover:bg-surface-hover"><X /></button></header>
      <div className="mt-4 flex flex-wrap items-center gap-3"><p className="text-sm font-semibold text-emerald-300">Planned session: {minutes} minutes{task.is_completed ? " · Completed" : ""}</p>{!task.is_completed && <button type="button" onClick={() => { onClose(); onStartFocus(task); }} className="rounded-lg bg-blue-500/15 px-3 py-2 text-sm text-blue-300">Start focus session</button>}</div>
      {assignment && course ? <>
        <p className="mt-4 text-sm text-gray-400">This session is for <strong className="text-gray-200">{assignment.name}</strong>. Use the planned time for one manageable part of the work; the full assignment may take longer.</p>
        <AssignmentDetails now={now} assignment={{ ...assignment, course_id: course.id, course_code: course.code, course_color: course.color, grade_share: assignmentGradeShare(assignment, course.categories, course.apply_assignment_group_weights) }} />
      </> : <>
        <h3 className="mt-5 font-semibold">Study overview</h3><p className="mt-2 text-sm leading-relaxed">Focus on: {task.title}. Review the relevant notes and examples{course ? ` from ${courseTitleLabel(course.name, course.code)}` : ""}, then practice recalling and applying the material without looking at your notes.</p>
        <p className="mt-2 text-xs text-gray-400">{task.assignment_id ? "The linked assignment is not available in your current course data. Sync Canvas to check its requirements." : "This task is not linked to a specific assignment. The outline below is suggested study guidance."}</p>
        <h3 className="mt-5 font-semibold">Suggested session outline</h3><ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-relaxed"><li>Identify the topic and review key notes or module objectives.</li><li>Work through practice questions or examples. Mark anything you cannot explain independently.</li><li>Summarize what you learned and note what to revisit next time.</li></ol>
        <p className="mt-4 text-sm text-gray-400">Assignment due date and grade percentage are unavailable until this task is linked to an assignment.</p>
      </>}
      {modulesUrl && <a href={modulesUrl} target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center gap-2 text-sm text-blue-300 underline">Browse course modules in Canvas<ExternalLink aria-hidden="true" className="h-4 w-4" /></a>}
    </>}
  </dialog>;
}
