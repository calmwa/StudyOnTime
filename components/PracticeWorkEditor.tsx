"use client";
import { useRef, useState } from "react";
import { PRACTICE_WORK_LIMITS, type PracticeAssistance, type PracticeHelpKind, type PracticeWorkInput, type PracticeWorkView } from "@/lib/knowledge-practice-work-contract";
const control = "mt-1 block w-full rounded-lg border border-border bg-background p-2 text-sm text-gray-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400";
const button = "rounded-lg border border-border px-3 py-2 text-xs transition-colors hover:border-violet-400/60 hover:text-violet-200 disabled:opacity-50";
const empty: PracticeWorkInput = { steps: [], assistance: "unknown", helpKinds: [], previousAttemptId: null };
export function PracticeWorkEditor({ attemptId, criteria, priorAttempts }: {
  attemptId: string; criteria: { id: string; label: string }[]; priorAttempts: { id: string; label: string }[];
}) {
  const [work, setWork] = useState<PracticeWorkInput>(empty), [view, setView] = useState<PracticeWorkView | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState(""), [confirmRemove, setConfirmRemove] = useState(false);
  const generation = useRef(0), pending = useRef<{ fingerprint: string; id: string } | null>(null);
  async function load() {
    const current = ++generation.current; setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/knowledge-mirror/practice/work?${new URLSearchParams({ attemptId })}`, { cache: "no-store" });
      const body = await response.json(); if (current !== generation.current) return;
      if (!response.ok) throw new Error(body.error || "Work unavailable");
      const next = body.work as PracticeWorkView; setView(next); setConfirmRemove(false);
      setWork(next.current ? { steps: next.current.steps, assistance: next.current.assistance, helpKinds: next.current.helpKinds, previousAttemptId: next.current.previousAttemptId } : empty);
      pending.current = null; return next;
    } catch (cause) { if (current === generation.current) setError(cause instanceof Error ? cause.message : "Work unavailable"); }
    finally { if (current === generation.current) setBusy(false); }
  }
  async function save(action: "save" | "delete") {
    if (busy || !view) return;
    const payload = { attemptId, revision: view.revision, action, ...(action === "save" ? { work } : {}) }, fingerprint = JSON.stringify(payload);
    if (pending.current?.fingerprint !== fingerprint) pending.current = { fingerprint, id: crypto.randomUUID() };
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/knowledge-mirror/practice/work", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, requestId: pending.current.id }) });
      const body = await response.json(); if (!response.ok) throw new Error(body.error || "Could not save work");
      const latest = await load();
      setNotice(!latest ? "Your request was recorded. Reload to check the latest saved work." : action === "delete"
        ? latest.current ? "Newer work is saved. Review it before removing again." : "Saved work removed. Your score is unchanged."
        : "Work saved. Your score is unchanged.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save work"); }
    finally { setBusy(false); }
  }
  return <details className="mt-3 rounded-lg border border-border" onToggle={event => { if (event.currentTarget.open && !view && !busy) void load(); }}>
    <summary className="cursor-pointer p-3 text-xs text-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400">My reasoning and help</summary>
    <div className="space-y-3 px-3 pb-3">
      <p className="text-xs text-gray-400">Optional notes recorded after submission. Report help honestly; this is your account of the work, not verified independence. Notes do not change scores or establish mastery.</p>
      <p className="text-xs text-gray-400">Using saved notes in tutoring is off by default. Preview or enable it in “What Study Buddy remembers” in your study workspace. When enabled, relevant excerpts and help reports may be sent to the AI with your question.</p>
      {busy && <p role="status" className="text-xs">Saving or loading work…</p>}
      {view && <form className="space-y-3" onSubmit={event => { event.preventDefault(); void save("save"); }}>
        <fieldset disabled={busy} className="space-y-3">
          <label className="block text-xs">Help used on this attempt<select className={control} value={work.assistance} onChange={event => { const assistance = event.target.value as PracticeAssistance; setWork({ ...work, assistance, helpKinds: [] }); }}>
            <option value="unknown">Not reported / unsure</option><option value="independent">I worked independently</option><option value="assisted">I used help</option>
          </select></label>
          {work.assistance === "assisted" && <fieldset className="space-y-2"><legend className="mb-2 text-xs text-gray-400">What help did you use?</legend>{([["ai", "AI explanation or hint"], ["person", "Another person"], ["materials", "Notes, source material or a worked example"]] as [PracticeHelpKind, string][]).map(([kind, label]) => <label key={kind} className="flex items-start gap-2 text-xs"><input type="checkbox" className="mt-0.5 accent-violet-500" checked={work.helpKinds.includes(kind)} onChange={event => setWork({ ...work, helpKinds: event.target.checked ? [...work.helpKinds, kind] : work.helpKinds.filter(value => value !== kind) })} />{label}</label>)}</fieldset>}
          {work.steps.map((step, index) => <div key={index} className="space-y-2 rounded-lg border border-border p-2">
            <label className="block text-xs">Question for step {index + 1}<select className={control} value={step.criterionId} onChange={event => setWork({ ...work, steps: work.steps.map((value, i) => i === index ? { ...value, criterionId: event.target.value } : value) })}>{criteria.map(criterion => <option key={criterion.id} value={criterion.id}>{criterion.label}</option>)}</select></label>
            <label className="block text-xs">Reasoning step {index + 1}<textarea required rows={3} className={control + " resize-y"} maxLength={PRACTICE_WORK_LIMITS.stepCharacters} value={step.text} onChange={event => setWork({ ...work, steps: work.steps.map((value, i) => i === index ? { ...value, text: event.target.value } : value) })} /></label>
            <button type="button" className={button} onClick={() => setWork({ ...work, steps: work.steps.filter((_, i) => i !== index) })}>Remove step {index + 1}</button>
          </div>)}
          {!!criteria.length && <button type="button" className={button} disabled={work.steps.length >= PRACTICE_WORK_LIMITS.steps} onClick={() => setWork({ ...work, steps: [...work.steps, { criterionId: criteria[0].id, text: "" }] })}>Add reasoning step</button>}
          <label className="block text-xs">Follow-up to an earlier practice attempt<select className={control} value={work.previousAttemptId || ""} onChange={event => setWork({ ...work, previousAttemptId: event.target.value || null })}>
            <option value="">No link</option>{work.previousAttemptId && !priorAttempts.some(attempt => attempt.id === work.previousAttemptId) && <option value={work.previousAttemptId}>Previously linked attempt</option>}{priorAttempts.map(attempt => <option key={attempt.id} value={attempt.id}>{attempt.label}</option>)}
          </select></label>
          <p className="text-xs text-gray-400">A link records your chosen sequence. It does not prove a different question, delayed learning or independence.</p>
          {view.current?.previousAttemptUnavailable && <p className="text-xs text-amber-200">The previously linked attempt is no longer available. Saving will clear that link.</p>}
          <button type="submit" className={button}>Save my work</button>
        </fieldset>
        {view.revision > 0 && <p className="text-xs text-gray-400">Revision {view.revision} · Earlier text remains in your account export until you remove saved work.</p>}
        {view.revisions.length > 1 && <details className="text-xs text-gray-400"><summary className="cursor-pointer">Revision dates · {view.revisions.length}</summary><ul className="mt-2 space-y-1">{view.revisions.map(revision => <li key={revision.revision}>Revision {revision.revision} · <time dateTime={revision.recordedAt}>{new Date(revision.recordedAt).toLocaleString()}</time></li>)}</ul></details>}
        {view.current && (!confirmRemove ? <button type="button" disabled={busy} className={button} onClick={() => setConfirmRemove(true)}>Remove saved work</button> : <div className="space-y-2 rounded-lg border border-border p-2"><p className="text-xs">Remove all saved steps, help reports and links for this attempt, including earlier revisions? Your scored attempt stays.</p><div className="flex flex-wrap gap-2"><button type="button" disabled={busy} className={button} onClick={() => void save("delete")}>Confirm removal</button><button type="button" disabled={busy} className={button} onClick={() => setConfirmRemove(false)}>Keep work</button></div></div>)}
      </form>}
      <button type="button" disabled={busy} className={button} onClick={() => void load()}>Reload saved work</button>
      {error && <p role="alert" className="text-xs text-amber-200">{error}</p>}{notice && <p role="status" className="text-xs text-violet-200">{notice}</p>}
    </div>
  </details>;
}
