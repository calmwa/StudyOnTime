"use client";

import { AssignmentDetails, fullDate, type AssignmentItem } from "./AssignmentDetails";

import React, { useEffect, useRef, useState } from "react";
import { Clock, X } from "lucide-react";
import { courseCodeLabel, dueDateLabel } from "@/lib/course-display";
import { assignmentStatus, assignmentPointsLabel } from "@/lib/assignment-overview";

export const UpcomingTimeline = ({ assignments, selectedId, onSelect }: { assignments: AssignmentItem[]; selectedId: string | null; onSelect: (id: string | null) => void }) => {
  const [filter, setFilter] = useState<"all" | "upcoming" | "overdue" | "undated">("all");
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
  const bucket = (item: AssignmentItem): "upcoming" | "overdue" | "undated" => {
    const due = Date.parse(item.due_at || "");
    return !Number.isFinite(due) ? "undated" : due < now ? "overdue" : "upcoming";
  };
  const counts = { all: sorted.length, upcoming: 0, overdue: 0, undated: 0 };
  sorted.forEach(item => counts[bucket(item)]++);
  const order = { upcoming: 0, overdue: 1, undated: 2 };
  const visible = sorted.filter(item => filter === "all" || bucket(item) === filter)
    .sort((a,b) => order[bucket(a)] - order[bucket(b)]);
  const labels = { all: "All", upcoming: "Next 14 days", overdue: "Overdue", undated: "Undated" };


  return (
    <div className="glass-panel rounded-xl p-5 border border-border flex flex-col h-full">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2"><Clock className="w-5 h-5 text-blue-400" />Upcoming Timeline</h2>

      </div>
      <div role="group" aria-label="Filter assignments by deadline" className="flex flex-wrap gap-2 mb-3">
        {(Object.keys(labels) as (keyof typeof labels)[]).map(key => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className={`rounded-md border px-2 py-1 text-xs ${filter === key ? "border-emerald-500 text-emerald-300 bg-emerald-500/10" : "border-border text-gray-400"}`}>{labels[key]} ({counts[key]})</button>)}
      </div>
      <div className="space-y-3 overflow-y-auto max-h-[480px] pr-1">
        {!visible.length && <p className="py-8 text-center text-xs text-gray-400">No outstanding assignments in this view.</p>}
        {visible.map((item, index) => {
          const overdue = assignmentStatus(item, new Date(now)) === "Overdue";
          return <React.Fragment key={item.id}>
            {(index === 0 || bucket(visible[index - 1]) !== bucket(item)) && <h3 className="text-xs uppercase tracking-wide font-semibold text-gray-400 pt-2">{labels[bucket(item)]}</h3>}
            <button type="button" onClick={() => onSelect(item.id)} aria-label={`View assignment: ${item.name}`} className="w-full text-left p-3 bg-surface-raised hover:bg-surface-hover rounded-lg border border-border focus-visible:outline focus-visible:outline-emerald-400">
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
          </button></React.Fragment>;
        })}
      </div>
      <dialog ref={dialog} onCancel={() => onSelect(null)} onClose={() => onSelect(null)} aria-labelledby="assignment-overview-title" className="w-[min(640px,calc(100%-2rem))] max-h-[85vh] overflow-y-auto rounded-xl border border-border bg-surface p-6 text-gray-100 backdrop:bg-black/70">
        {selected && <>
          <div className="flex justify-between items-start gap-4">
            <div><p className="text-xs text-gray-400">{courseCodeLabel(selected.course_code)}</p><h2 id="assignment-overview-title" className="text-xl font-bold mt-1">{selected.name}</h2></div>
            <button type="button" autoFocus onClick={() => onSelect(null)} aria-label="Close assignment overview" className="p-2 rounded hover:bg-surface-hover"><X /></button>
          </div>
          <AssignmentDetails assignment={selected} now={now} />
        </>}
      </dialog>
    </div>
  );
};
