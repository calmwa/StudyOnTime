"use client";

import { CoursePolicies } from "@/components/CoursePolicies";

import React, { useEffect, useRef, useState } from "react";
import { Clock, X } from "lucide-react";
import { courseCodeLabel, dueDateLabel } from "@/lib/course-display";
import { assignmentOverview, assignmentStatus, assignmentPointsLabel, type OverviewAssignment } from "@/lib/assignment-overview";

interface AssignmentItem extends OverviewAssignment {
  course_id: string;
  course_code: string;
  course_color: string;
  grade_share: string;
}

export const UpcomingTimeline = ({ assignments, selectedId, onSelect }: { assignments: AssignmentItem[]; selectedId: string | null; onSelect: (id: string | null) => void }) => {
  const selected = assignments.find(a => a.id === selectedId) || null;
  const [now, setNow] = useState(() => Date.now());
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (selected) dialog.current?.showModal();
    else dialog.current?.close();
  }, [selected]);
  const sorted = assignments.filter(a => {
    if (a.is_graded || a.is_submitted || a.is_excused) return false;
    const due = new Date(a.due_at || "").getTime();
    return !Number.isFinite(due) || due <= now + 14 * 86_400_000;
  }).sort((a, b) => (Date.parse(a.due_at || "") || Infinity) - (Date.parse(b.due_at || "") || Infinity));
  const overview = selected ? assignmentOverview(selected) : null;
  const fullDate = (value?: string | null) => value && Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" }) : "No due date";

  return (
    <div className="glass-panel rounded-xl p-5 border border-border flex flex-col h-full">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2"><Clock className="w-5 h-5 text-blue-400" />Upcoming Timeline</h2>
        <span className="text-xs text-gray-400">Overdue · Next 14 days · Undated</span>
      </div>
      <div className="space-y-3 overflow-y-auto max-h-[480px] pr-1">
        {!sorted.length && <p className="py-8 text-center text-xs text-gray-400">No outstanding assignments due in the next 14 days.</p>}
        {sorted.map(item => {
          const overdue = assignmentStatus(item, new Date(now)) === "Overdue";
          return <button key={item.id} type="button" onClick={() => onSelect(item.id)} aria-label={`View assignment: ${item.name}`} className="w-full text-left p-3 bg-surface-raised hover:bg-surface-hover rounded-lg border border-border focus-visible:outline focus-visible:outline-emerald-400">
            <div className="flex justify-between gap-3 items-start">
              <div className="min-w-0">
                <span className="text-xs font-bold" style={{ color: item.course_color }}>{courseCodeLabel(item.course_code)}</span>
                <p className="text-sm font-semibold text-gray-100 mt-1 break-words">{item.name}</p>
                <p className="text-xs text-gray-400 mt-1">{fullDate(item.due_at)}</p>
              </div>
              <div className="shrink-0 text-right">
                <span className={`text-xs ${overdue ? "text-rose-400 font-bold" : "text-gray-300"}`}>{dueDateLabel(item.due_at || "", new Date(now))}</span>
                <p className="text-xs text-gray-300 mt-1">{assignmentPointsLabel(item)}</p>
              </div>
            </div>
          </button>;
        })}
      </div>
      <dialog ref={dialog} onCancel={() => onSelect(null)} onClose={() => onSelect(null)} aria-labelledby="assignment-overview-title" className="w-[min(640px,calc(100%-2rem))] max-h-[85vh] overflow-y-auto rounded-xl border border-border bg-surface p-6 text-gray-100 backdrop:bg-black/70">
        {selected && overview && <>
          <div className="flex justify-between items-start gap-4">
            <div><p className="text-xs text-gray-400">{courseCodeLabel(selected.course_code)}</p><h2 id="assignment-overview-title" className="text-xl font-bold mt-1">{selected.name}</h2></div>
            <button type="button" autoFocus onClick={() => onSelect(null)} aria-label="Close assignment overview" className="p-2 rounded hover:bg-surface-hover"><X /></button>
          </div>
          <p className={`mt-3 font-semibold ${assignmentStatus(selected, new Date(now)) === "Overdue" ? "text-rose-400" : "text-gray-300"}`}>{assignmentStatus(selected, new Date(now))}</p>
          {selected.canvas_url && <a href={selected.canvas_url} target="_blank" rel="noreferrer" className="inline-block mt-3 text-sm text-blue-300 underline">Open assignment in Canvas</a>}
          <h3 className="font-semibold mt-5">Assignment overview</h3>
          <p className="text-sm mt-2 leading-relaxed whitespace-pre-line">{overview.summary}</p>
          <p className="text-xs text-gray-400 mt-2">Overview extracted from the synced Canvas instructions.</p>
          <dl className="grid sm:grid-cols-2 gap-4 mt-5 text-sm">
            <div><dt className="text-gray-400">Due date (your local time)</dt><dd>{fullDate(selected.due_at)}</dd></div>
            <div><dt className="text-gray-400">Points possible</dt><dd>{selected.points_possible_known === false || selected.points_possible_known === 0 ? "Points not specified" : `${selected.points_possible} points`}</dd></div>
            <div><dt className="text-gray-400">Percentage of your grade</dt><dd>{selected.grade_share}</dd></div>
            <div><dt className="text-gray-400">Time estimate</dt><dd>{overview.estimate}</dd></div>
          </dl>
          <p className="text-xs text-gray-400 mt-4">Time is a rough planning estimate based on assignment type, including preparation. Grade weight uses currently synced assignments and group weights; drop rules, extra credit, and future assignments can change it.</p>
          <CoursePolicies courseId={selected.course_id} />
          {overview.text && <details className="mt-5"><summary className="cursor-pointer font-semibold">Full assignment instructions</summary><p className="whitespace-pre-wrap text-sm leading-relaxed mt-3">{overview.text}</p></details>}
        </>}
      </dialog>
    </div>
  );
};
