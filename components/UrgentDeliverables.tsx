"use client";

import { useEffect, useRef } from "react";
import { AlertTriangle, X, ExternalLink } from "lucide-react";
import { type AssignmentItem, fullDate } from "./AssignmentDetails";
import { assignmentPointsLabel } from "@/lib/assignment-overview";
import { courseCodeLabel } from "@/lib/course-display";
import { safeCanvasUrl } from "@/lib/study-navigation";

export function UrgentDeliverables({ open, assignments, now, onClose, onSelect }: {
  open: boolean; assignments: AssignmentItem[]; now: number; onClose: () => void; onSelect: (id: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (open) dialog.current?.showModal(); else dialog.current?.close(); }, [open]);
  return <dialog ref={dialog} onCancel={onClose} onClose={onClose} aria-labelledby="urgent-deliverables-title" className="open:flex open:flex-col w-[min(680px,calc(100%-2rem))] max-h-[85dvh] overflow-hidden rounded-xl border border-border bg-surface p-0 text-gray-100 backdrop:bg-black/70">
    <header className="shrink-0 flex items-start justify-between gap-4 border-b border-border p-5">
      <div><h2 id="urgent-deliverables-title" className="text-xl font-bold">Urgent Deliverables</h2><p className="mt-2 text-sm text-gray-400">{assignments.length} outstanding assignments. Due in the next 48 hours first, then overdue work.</p></div>
      <button autoFocus type="button" onClick={onClose} aria-label="Close urgent deliverables" className="rounded p-2 hover:bg-surface-hover"><X /></button>
    </header>
    <div tabIndex={0} role="region" aria-label="Urgent assignment list" className="min-h-0 max-h-[60dvh] overflow-y-auto overscroll-contain p-5 space-y-3 focus-visible:outline focus-visible:outline-emerald-400">
      {!assignments.length && <p className="py-8 text-center text-sm text-gray-400">No overdue assignments or assignments due in the next 48 hours.</p>}
      {assignments.map((assignment, index) => {
        const overdue = Date.parse(assignment.due_at!) < now;
        const previousOverdue = index > 0 && Date.parse(assignments[index - 1].due_at!) < now;
        const link = safeCanvasUrl(assignment.canvas_url);
        return <div key={assignment.id}>
          {(index === 0 || overdue !== previousOverdue) && <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-gray-400">{overdue ? "Overdue — earliest due date first" : "Due within 48 hours — soonest first"}</h3>}
          <article data-testid="urgent-assignment" className="rounded-lg border border-border bg-surface-raised">
            <button type="button" onClick={() => { onClose(); onSelect(assignment.id); }} aria-label={`View assignment: ${assignment.name}`} className="w-full p-4 text-left rounded-lg hover:bg-surface-hover focus-visible:outline focus-visible:outline-emerald-400">
              <span className="text-xs font-semibold" style={{ color: assignment.course_color }}>{courseCodeLabel(assignment.course_code)}</span>
              <span className="mt-1 block break-words text-sm font-semibold">{assignment.name}</span>
              {overdue && <span className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-rose-300"><AlertTriangle aria-hidden="true" className="h-4 w-4" />Overdue</span>}
              <time dateTime={assignment.due_at!} className="mt-2 block text-xs text-gray-400">Due {fullDate(assignment.due_at)}</time>
              <span className="mt-1 block text-xs text-gray-300">{assignmentPointsLabel(assignment)} · {assignment.grade_share}</span>
            </button>
            {link && <a href={link} target="_blank" rel="noreferrer" className="mx-4 mb-3 inline-flex items-center gap-1 text-xs text-blue-300 underline">Open assignment in Canvas<ExternalLink aria-hidden="true" className="h-3 w-3" /></a>}
          </article>
        </div>;
      })}
    </div>
  </dialog>;
}
