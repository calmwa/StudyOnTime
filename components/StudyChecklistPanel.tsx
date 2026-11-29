"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { ChecklistItem } from "@/lib/study-checklist";

type Item = ChecklistItem & { stale: boolean };
type State = { revision: number; items: Item[]; tasks: { id: string; title: string; scheduledDate: string; plannedMinutes: number; isCompleted: boolean }[]; preview?: { token: string; blocks: { title: string; date: string; minutes: number }[]; days: { date: string; existingMinutes: number; proposedMinutes: number; maximumMinutes: number }[]; warnings: string[] } };
export function StudyChecklistPanel({ assignmentId, draftTitle = "" }: { assignmentId: string; draftTitle?: string }) {
  const [state, setState] = useState<State | null>(null), [title, setTitle] = useState(draftTitle), [origin, setOrigin] = useState("student"), [quote, setQuote] = useState("");
  const [selected, setSelected] = useState<string[]>([]), [date, setDate] = useState(new Date().toISOString().slice(0, 10)), [minutes, setMinutes] = useState(30);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [requestId, setRequestId] = useState("");
  const draftInput = useRef<HTMLInputElement>(null), draftFocused = useRef(false);
  useEffect(() => {
    if (draftTitle && state && !draftFocused.current && draftInput.current) { draftFocused.current = true; draftInput.current.focus(); }
  }, [draftTitle, state]);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/study/checklist?assignment=${encodeURIComponent(assignmentId)}`, { signal: controller.signal }).then(async response => { const body = await response.json(); if (!response.ok) throw Error(body.error || "Checklist unavailable"); if (!controller.signal.aborted) setState(body); }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [assignmentId]);
  function clearPreview() { setState(current => current ? { ...current, preview: undefined } : current); setRequestId(""); }
  async function change(action: string, fields: Record<string, unknown> = {}) {
    if (!state || busy) return;
    setBusy(true); setError("");
    try {
      const blocks = selected.map(itemId => ({ itemId, date, minutes }));
      const response = await fetch("/api/study/checklist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ assignment: assignmentId, revision: state.revision, action, ...(["preview", "confirm"].includes(action) ? { blocks } : {}), ...(action === "confirm" ? { requestId, previewToken: state.preview?.token } : {}), ...fields }) });
      const body = await response.json(); if (!response.ok) throw Error(body.error || "Unable to save checklist");
      if (action === "preview") { setState(body); setRequestId(crypto.randomUUID()); }
      else {
        const reload = await fetch(`/api/study/checklist?assignment=${encodeURIComponent(assignmentId)}`);
        if (!reload.ok) throw Error("Saved. Reload the workspace to see current checklist state.");
        setState(await reload.json()); setRequestId(""); if (action === "add") { setTitle(""); setQuote(""); } if (action === "confirm") setSelected([]);
      }
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to save checklist"); }
    finally { setBusy(false); }
  }
  return <details id="study-checklist" open={Boolean(draftTitle)} className="mt-4 rounded-lg border border-border p-3">
    <summary className="cursor-pointer text-sm">Study checklist{state ? ` · ${state.items.filter(item => item.done).length}/${state.items.length} complete` : ""}</summary>
    <p className="my-3 text-xs text-gray-400">Checklist completion tracks your work. It does not mark Canvas submission or demonstrate mastery. Planner tasks are added only after you preview and confirm.</p>
    {error && <p role="alert" className="my-3 text-xs text-amber-200">{error} <button className="underline" onClick={() => location.reload()}>Reload workspace</button></p>}
    {state && <>
      <ul className="space-y-3">{state.items.map(item => <li key={item.id} className="rounded border border-border bg-background p-3"><div className="flex items-start gap-2"><input type="checkbox" aria-label={`Complete ${item.title}`} checked={item.done} disabled={busy} onChange={event => change("update", { itemId: item.id, done: event.target.checked })} /><p className="min-w-0 break-words text-sm">{item.title}</p></div><p className="mt-2 text-xs text-gray-400">{item.origin === "assignment" ? "Based on an assignment excerpt" : "Suggested review · student editable"}{item.stale ? " · Instructions changed; review the excerpt" : ""}</p>
        <details className="mt-2 text-xs"><summary className="cursor-pointer text-violet-200">Edit step and view progress</summary><form className="mt-2 space-y-2" onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); void change("update", { itemId: item.id, title: form.get("title"), ...(item.origin === "assignment" ? { quote: form.get("quote") } : {}) }); }}><input name="title" aria-label={`Edit ${item.title}`} defaultValue={item.title} maxLength={300} required className="w-full rounded border border-border bg-surface p-2" />{item.origin === "assignment" && <textarea name="quote" aria-label="Assignment excerpt" defaultValue={item.quote} maxLength={1000} required className="w-full rounded border border-border bg-surface p-2" />}<button disabled={busy} className="text-violet-200 underline">Save step</button></form>
          <div className="mt-2 space-y-2">{item.taskIds.map(id => { const task = state.tasks.find(task => task.id === id); return <p key={id} className="text-gray-400">{task ? `${task.scheduledDate} · ${task.plannedMinutes} min · ${task.isCompleted ? "Task complete" : "Scheduled"}` : "Previously linked task is no longer available"}</p>; })}</div><button disabled={busy} onClick={() => change("remove", { itemId: item.id })} className="mt-2 text-gray-400 underline">Remove checklist step</button><p className="mt-1 text-gray-500">Removing a step keeps its existing planner tasks.</p>
        </details>
        {!item.done && !item.stale && <label className="mt-3 flex items-center gap-2 text-xs text-violet-200"><input type="checkbox" aria-label={`Schedule ${item.title}`} disabled={busy || selected.length >= 10 && !selected.includes(item.id)} checked={selected.includes(item.id)} onChange={event => { clearPreview(); setSelected(ids => event.target.checked ? [...ids, item.id] : ids.filter(id => id !== item.id)); }} />Include in plan</label>}
      </li>)}</ul>
      <form className="mt-4 space-y-2" onSubmit={event => { event.preventDefault(); void change("add", { title, origin, ...(origin === "assignment" ? { quote } : {}) }); }}><label className="block text-xs text-gray-400">New study step<input ref={draftInput} aria-label="New study step" value={title} onChange={event => setTitle(event.target.value)} required maxLength={300} className="mt-1 w-full rounded border border-border bg-background p-2 text-gray-200" /></label><select aria-label="Step provenance" value={origin} disabled={busy} onChange={event => setOrigin(event.target.value)}><option value="student">Suggested review</option><option value="assignment">From assignment excerpt</option></select>{origin === "assignment" && <textarea aria-label="Exact assignment excerpt" value={quote} onChange={event => setQuote(event.target.value)} maxLength={1000} required placeholder="Paste an exact excerpt from the current assignment instructions" className="w-full rounded border border-border bg-background p-2 text-xs" />}<button disabled={busy || !title.trim()} className="block text-xs text-violet-200 underline">Add step</button></form>
      {!!selected.length && <div className="mt-4 space-y-3 border-t border-border pt-3"><p className="text-xs text-gray-400">Choose a date and minutes per selected step. Dates use UTC. Capacity follows your scheduler settings.</p><label className="block text-xs">Study date<input aria-label="Study date" type="date" value={date} disabled={busy} onChange={event => { clearPreview(); setDate(event.target.value); }} className="ml-2 max-w-full" /></label><label className="block text-xs">Minutes per step<input aria-label="Minutes per step" type="number" min={5} max={240} value={minutes} disabled={busy} onChange={event => { clearPreview(); setMinutes(Number(event.target.value)); }} className="ml-2 w-20" /></label><button disabled={busy} onClick={() => change("preview")} className="text-xs text-violet-200 underline">Preview study plan</button>
      {state.preview && <section aria-label="Study plan preview" className="space-y-2 rounded border border-border p-3 text-xs">{state.preview.blocks.map((block, index) => <p key={index}>{block.date} · {block.minutes} min · {block.title}</p>)}{state.preview.days.map(day => <p key={day.date} className="text-gray-400">{day.existingMinutes + day.proposedMinutes} / {day.maximumMinutes} minutes on {day.date}</p>)}{state.preview.warnings.map(warning => <p key={warning} className="text-amber-200">{warning}</p>)}<button disabled={busy} onClick={() => change("confirm")} className="study-button-primary rounded px-3 py-2">Confirm and add to planner</button></section>}</div>}
      {state.items.some(item => item.taskIds.length) && <Link href="/" className="mt-4 inline-block text-xs text-violet-200 underline">Open Keep Up to view tasks and start a focus session</Link>}
    </>}
  </details>;
}
