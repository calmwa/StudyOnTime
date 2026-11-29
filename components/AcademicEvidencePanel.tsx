"use client";
import { useRef, useState } from "react";
import type { AcademicEvidenceView } from "@/lib/academic-evidence-contract";

const button = "min-h-11 rounded-lg border border-border px-3 py-2 text-xs text-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400 disabled:opacity-50";
const date = (value: string | null) => value ? new Date(value).toLocaleString() : "Not provided";
export function AcademicEvidencePanel({ assignmentId, disabled = false }: { assignmentId: string; disabled?: boolean }) {
  const [view,setView] = useState<AcademicEvidenceView | null>(null), [busy,setBusy] = useState(false), [error,setError] = useState(""), [confirm,setConfirm] = useState(false);
  const pending = useRef<{ key: string; id: string } | null>(null), inFlight = useRef(false);
  async function load() {
    if (inFlight.current || disabled) return;
    inFlight.current = true; setBusy(true); setError("");
    try {
      const reply = await fetch(`/api/study/academic-evidence?${new URLSearchParams({assignmentId})}`,{cache:"no-store"});
      const body = await reply.json(); if (!reply.ok) throw Error(body.error || "Could not load academic evidence"); setView(body);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load academic evidence"); }
    finally { inFlight.current = false; setBusy(false); }
  }
  async function change(action: "refresh" | "remove") {
    if (!view || inFlight.current || disabled) return;
    const key = JSON.stringify([assignmentId,view.revision,action]);
    if (pending.current?.key !== key) pending.current = {key,id:crypto.randomUUID()};
    inFlight.current = true; setBusy(true); setError("");
    try {
      const reply = await fetch("/api/study/academic-evidence",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,assignmentId,revision:view.revision,requestId:pending.current.id})});
      const body = await reply.json(); if (!reply.ok) throw Error(body.error || "Could not update academic evidence");
      setView(body); pending.current = null; setConfirm(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update academic evidence"); }
    finally { inFlight.current = false; setBusy(false); }
  }
  return <details className="my-3 min-w-0 rounded-lg border border-border" onToggle={event => { if (event.currentTarget.open && !view && !busy) void load(); }}>
    <summary className="min-h-11 cursor-pointer p-3 text-xs text-gray-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400">Canvas grade and feedback</summary>
    <div className="min-w-0 space-y-3 border-t border-border p-3 text-xs leading-relaxed text-gray-400">
      <p>Your own assignment record, retrieved only when you choose Refresh from Canvas. It does not edit Canvas, read quiz answers or verify mastery. Tutoring use is separately off by default in What Study Buddy remembers.</p>
      {busy && <p role="status">Loading academic evidence…</p>}{error && <p role="alert" className="break-words text-amber-200">{error} Reload the saved observation before retrying if another tab changed it.</p>}
      <div className="flex flex-wrap gap-2"><button type="button" className={button} disabled={busy || disabled} onClick={() => void load()}>Reload saved observation</button><button type="button" className={button} disabled={busy || disabled || view?.availability !== "ready"} onClick={() => void change("refresh")}>Refresh from Canvas</button></div>
      {view && <>
        {view.availability === "not_canvas" && <p>This assignment is not imported from Canvas. Its study workspace and other tracking remain available.</p>}
        {view.availability === "sync_required" && <p>Sync this course with your current Canvas connection before refreshing feedback.</p>}
        {view.status !== "ready" && <p>{view.status === "not_refreshed" ? "No feedback has been retrieved for this assignment." : view.status === "removed" ? "The cached observation was removed. Canvas originals are unchanged." : "The saved observation is unavailable or stale and will not be used for tutoring. Sync this course and refresh; missing or hidden feedback stays unknown."}</p>}
        {view.snapshot && <>
          <p>Captured {date(view.observedAt)}. This is a saved observation, not a live gradebook.</p>
          <p className="text-gray-200">{view.snapshot.grade.state === "posted_current" ? `Canvas posted score: ${view.snapshot.grade.score}${view.snapshot.grade.possible !== null ? ` / ${view.snapshot.grade.possible}` : " (possible points not provided)"}` : view.snapshot.grade.state === "excused" ? "Canvas reports this assignment as excused." : "A posted grade for the current submission is not available."}</p>
          <a className="inline-block min-h-11 py-3 text-violet-200 underline" href={view.snapshot.sourceUrl} target="_blank" rel="noopener noreferrer">Open original assignment in Canvas</a>
          {!view.snapshot.commentsReturned && <p>Canvas did not return comments. This does not establish that none exist.</p>}
          {view.snapshot.commentsReturned && !view.snapshot.comments.length && <p>No visible comments were returned.</p>}
          {view.snapshot.comments.map(comment => <details key={comment.id} className="min-w-0 rounded-lg border border-border p-2">
            <summary className="min-h-11 cursor-pointer break-words py-2 text-gray-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400">{comment.authorName} · {comment.authorRelation === "grader" ? "Grader" : comment.authorRelation === "self" ? "Your comment" : "Role unconfirmed"}</summary>
            <p>{date(comment.createdAt)}{comment.editedAt ? ` · Edited ${date(comment.editedAt)}` : ""}</p><p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-gray-200">{comment.text}</p>{comment.truncated && <p>Excerpt only; open Canvas for the full comment.</p>}
          </details>)}
          {!!view.snapshot.rubric.length && <details className="min-w-0"><summary className="min-h-11 cursor-pointer py-3 text-gray-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400">Returned rubric feedback</summary><ul className="space-y-3">{view.snapshot.rubric.map(criterion => <li key={criterion.id} className="min-w-0 [overflow-wrap:anywhere]"><p className="text-gray-200">{criterion.label}</p><p>{criterion.points ?? "Unknown"} / {criterion.possible ?? "Unknown"} rubric points</p><p className="whitespace-pre-wrap">{criterion.comment}</p>{criterion.truncated && <p>Excerpt only.</p>}</li>)}</ul></details>}
          {view.snapshot.truncated && <p>This preview is bounded. Open Canvas for the complete record.</p>}
        </>}
        {view.revision > 0 && (confirm ? <div className="space-y-2"><p>Remove this cached observation? This keeps Canvas grades and original comments.</p><button type="button" className={button} disabled={busy || disabled} onClick={() => void change("remove")}>Confirm removal of cached feedback</button><button type="button" className={button} disabled={busy} onClick={() => setConfirm(false)}>Cancel removal</button></div> : <button type="button" className={button} disabled={busy || disabled} onClick={() => setConfirm(true)}>Remove cached feedback</button>)}
      </>}
    </div>
  </details>;
}
