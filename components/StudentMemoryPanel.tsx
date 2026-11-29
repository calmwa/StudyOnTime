"use client";

import { useEffect, useRef, useState } from "react";
import { STUDY_GOALS, type StudentMemoryView, type StudyGoal, type StudyMemoryChange, type StudyMemoryControls } from "@/lib/study-memory-contract";
import type { StudyCitation } from "@/lib/study-workspace";

const button = "min-h-11 rounded-lg border border-border px-3 py-2 text-xs text-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400 disabled:opacity-50";
const date = (value: string) => new Date(value).toLocaleDateString();
const category = { practice_strength: "Strength in recent practice", review: "Area to review", building_evidence: "Limited practice evidence", not_assessed: "Not assessed" };

export function StudentMemoryPanel({ courseId, assignmentId, selectedSources, query, onSource, disabled = false }: {
  courseId: string; assignmentId?: string; selectedSources: { id: string; hash: string }[]; query: string;
  onSource: (source: StudyCitation) => void; disabled?: boolean;
}) {
  const [view, setView] = useState<StudentMemoryView | null>(null), [previewScope, setPreviewScope] = useState("");
  const [goal, setGoal] = useState<StudyGoal | "">(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [pendingWorkChoice, setPendingWorkChoice] = useState<boolean | null>(null);
  const [pendingAcademicChoice, setPendingAcademicChoice] = useState<boolean | null>(null);
  const inFlight = useRef(false), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const scope = JSON.stringify({ courseId, assignmentId, selectedSources, query });
  const current = useRef(scope); current.current = scope;
  const stale = !!view && previewScope !== scope;
  async function request(body: object) {
    const response = await fetch("/api/study/memory", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) throw Error(result.error || "Memory unavailable. Try again.");
    return result;
  }
  async function inspect() {
    if (inFlight.current || disabled) return;
    inFlight.current = true; setBusy(true); setError(""); setNotice("");
    const requestedScope = scope;
    try {
      const next: StudentMemoryView = await request({ action: "inspect", courseId, ...(assignmentId ? { assignmentId } : {}), selectedSources, query });
      if (mounted.current && current.current === requestedScope) { setView(next); setGoal(next.controls.goal || ""); setPreviewScope(requestedScope); }
    } catch (cause) { if (mounted.current && current.current === requestedScope) setError(cause instanceof Error ? cause.message : "Memory unavailable"); }
    finally { inFlight.current = false; if (mounted.current) setBusy(false); }
  }
  async function change(change: StudyMemoryChange) {
    if (!view || inFlight.current || disabled) return;
    inFlight.current = true; setBusy(true); setError(""); setNotice("");
    if (change.action === "practice_work") setPendingWorkChoice(change.enabled);
    if (change.action === "academic_evidence") setPendingAcademicChoice(change.enabled);
    try {
      const controls: StudyMemoryControls = await request({ courseId, revision: view.controls.revision, ...change });
      if (!mounted.current) return;
      setView(previous => previous ? { ...previous, controls, concepts: previous.concepts.map(concept => ({ ...concept, usedForTeaching: !controls.excludedConceptIds.includes(concept.id) && Boolean(concept.distinctItems || concept.difficulty) })) } : previous);
      if (change.action === "goal" || change.action === "reset") setGoal(controls.goal || "");
      setNotice(change.action === "reset" ? "Course memory choices reset. Practice and saved conversations are kept." : change.action === "goal" ? "Study goal saved for this course." : change.action === "academic_evidence" ? change.enabled ? "Canvas grade and feedback enabled for opened-assignment tutoring." : "Canvas grade and feedback excluded from future tutoring." : change.action === "practice_work" ? change.enabled ? "Saved practice notes enabled for tutoring in this course." : "Saved practice notes excluded from future tutoring." : change.action === "exclude" ? "Concept excluded from future teaching context." : "Concept restored for future teaching context.");
    } catch (cause) { if (mounted.current) setError(cause instanceof Error ? cause.message : "Could not update memory"); }
    finally { inFlight.current = false; if (mounted.current) { setBusy(false); setPendingWorkChoice(null); setPendingAcademicChoice(null); } }
  }
  return <details className="my-3 min-w-0 rounded-lg border border-border bg-background/40" onToggle={event => { if (event.currentTarget.open && !view) void inspect(); }}>
    <summary className="min-h-11 cursor-pointer rounded-lg px-3 py-3 text-xs text-gray-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400">What Study Buddy remembers</summary>
    <div className="min-w-0 space-y-3 border-t border-border p-3 text-xs leading-relaxed text-gray-400">
      <p>Preview what may inform your next answer using the question box and selected class PDFs. Refresh after changing either. This view does not rewrite past conversations.</p>
      <button type="button" className={button} disabled={busy || disabled} onClick={() => void inspect()}>Refresh memory preview</button>
      {busy && <p role="status">Updating memory preview…</p>}
      {error && <p role="alert" className="break-words text-amber-200">{error} Your unsaved goal is kept.</p>}
      {notice && <p role="status" className="text-violet-200">{notice}</p>}
      {view && <>
        <form onSubmit={event => { event.preventDefault(); void change({ action: "goal", goal: goal || null }); }}>
          <fieldset disabled={busy || disabled || view.controls.integrity !== "ready"} className="min-w-0 space-y-2">
            <label className="block">Study goal for this course<select aria-label="Study goal for this course" className="mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-border bg-background p-2 text-base text-gray-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400" value={goal} onChange={event => setGoal(event.target.value as StudyGoal | "")}><option value="">No saved goal</option>{Object.entries(STUDY_GOALS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <p>Your choice guides explanations. Your current request takes precedence.</p>
            <button type="submit" className={button}>Save study goal</button>
          </fieldset>
        </form>
        <div className="min-w-0 space-y-2">
          <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-gray-200">
            <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-violet-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400" checked={pendingWorkChoice ?? view.controls.usePracticeWork} disabled={busy || disabled || view.controls.integrity !== "ready"} onChange={event => void change({ action: "practice_work", enabled: event.currentTarget.checked })} />
            <span>Use saved practice notes for tutoring in this course</span>
          </label>
          <p>Off by default. When enabled, relevant excerpts and your help reports may be sent to the AI with your next question. Exclusions still apply. Turning this off keeps your notes and scores.</p>
        </div>
        {assignmentId && <div className="min-w-0 space-y-2">
          <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-gray-200">
            <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-violet-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400" checked={pendingAcademicChoice ?? Boolean(view.controls.useAcademicEvidence)} disabled={busy || disabled || view.controls.integrity !== "ready"} onChange={event => void change({ action: "academic_evidence", enabled: event.currentTarget.checked })} />
            <span>Use Canvas grade and feedback for opened-assignment tutoring</span>
          </label>
          <p>Off by default. Preview and deliberately refresh the original record in Canvas grade and feedback. When enabled for this course, the opened assignment’s current observation may be sent privately to the AI. It does not establish mastery or a reason for a mistake.</p>
        </div>}
        {view.controls.integrity !== "ready" && <p role="alert" className="text-amber-200">Saved memory choices need a reset. They will not be used for tutoring until repaired.</p>}
        <details className="min-w-0"><summary className="min-h-11 cursor-pointer py-3 text-gray-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400">Choices and their sources</summary><div className="space-y-2 pb-2">
          <p>Goal: {view.controls.goal ? `${STUDY_GOALS[view.controls.goal]} · explicitly selected by you.` : "Not set. You have not selected a course goal."}</p>
          <p>{view.preferences.preferences ? `Saved explanation: ${view.preferences.preferences.explanationStyle === "direct" ? "start with the answer" : "start with steps"}. Examples: ${view.preferences.preferences.examples === "prefer_examples" ? "prefer worked examples" : "when useful"}.` : "No saved explanation preferences."} Edit those in Study preferences above.</p>
          <p>{view.controls.excludedConceptIds.length} concept exclusions saved for this course. Exclusions also apply in its other assignment and course study sessions.</p>
          <button type="button" className={button} disabled={busy || disabled} onClick={() => void change({ action: "reset" })}>Reset course memory choices</button>
        </div></details>
        {stale ? <p role="status" className="text-amber-200">Question or sources changed. Refresh the memory preview to see current supporting evidence.</p> : <>
          <p>Observed {date(view.observedAt)}. {view.truncated ? "This is a limited evidence window." : "This is a task-relevant preview."}</p>
          {view.learningStatus === "disabled" && <p>Knowledge Mirror is off. Only your saved choices may guide this answer.</p>}
          {view.learningStatus === "ready" && !view.concepts.length && <p>No relevant concept or practice evidence in this preview. Type a question and select its class PDFs to inspect it. Canvas grade and feedback is shown in its separate assignment panel.</p>}
          {view.concepts.map(concept => {
            const excluded = view.controls.excludedConceptIds.includes(concept.id);
            return <details key={concept.id} className="min-w-0 rounded-lg border border-border p-3">
              <summary className="min-h-11 cursor-pointer break-words py-2 text-gray-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400">{concept.name}<span className="mt-1 block text-xs text-gray-400">{excluded ? "Excluded from teaching" : concept.usedForTeaching ? "May guide teaching" : "No learning signal yet"}</span></summary>
              <div className="min-w-0 space-y-3 border-t border-border pt-3">
                <p>Selected because it is relevant to this preview question within your chosen class PDFs.</p>
                <p>{category[concept.category]} · provisional. {concept.basis === "self_report" ? "Based on your difficulty report, separate from practice." : concept.basis === "practice" ? "Based on current reviewed practice." : "No assessment evidence."}</p>
                <p className="break-words">{concept.reason}</p><p>{concept.distinctItems} distinct practice items · {concept.incompleteItems} incomplete. Practice is not verified mastery.</p>
                {concept.difficulty && <p>Your difficulty report: {concept.difficulty.active ? "difficulty reported" : "difficulty cleared"} · {date(concept.difficulty.occurredAt)}. Correct this in Knowledge Mirror; excluding it here only changes teaching context.</p>}
                {!!concept.practice.length && <ul className="space-y-2">{concept.practice.map((attempt, index) => <li key={index} className="min-w-0">
                  <p>{date(attempt.occurredAt)} · {attempt.earnedPoints}/{attempt.possiblePoints} provisional concept points{attempt.assignmentRelation === "other_assignment_same_course" ? " · other assignment in this course" : ""}</p>
                  {attempt.work && <details className="min-w-0">
                    <summary className="min-h-11 cursor-pointer py-3 text-gray-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400">Saved practice notes</summary>
                    <div className="min-w-0 space-y-2 pb-2">
                      <p>Reported by you after submission · revision {attempt.work.revision} · {date(attempt.work.recordedAt)}.</p>
                      {!view.controls.usePracticeWork && <p>Saved notes are off for tutoring. You can preview them here before choosing to use them.</p>}
                      <p>{attempt.work.assistance === "independent" ? "You reported working independently; this has not been verified." : attempt.work.assistance === "assisted" ? `You reported help from: ${attempt.work.helpKinds.map(kind => kind === "ai" ? "AI" : kind === "person" ? "another person" : "study materials").join(", ")}.` : "Help or independence was not reported."}</p>
                      {!!attempt.work.steps.length && <ol className="list-decimal space-y-2 pl-5">{attempt.work.steps.map((step, stepIndex) => <li key={stepIndex} className="[overflow-wrap:anywhere]">{step.text}{step.truncated ? "…" : ""}</li>)}</ol>}
                      {attempt.work.followUp !== "not_reported" && <p>{attempt.work.followUp === "unavailable" ? "The linked earlier practice is no longer available." : "You linked an earlier practice attempt in this course. This does not verify independent or delayed learning."}</p>}
                      {attempt.work.truncated && <p>Only a bounded excerpt of these notes is available to tutoring.</p>}
                      <p>Correct or remove notes in the work editor on your saved practice attempt. Scores remain separate.</p>
                    </div>
                  </details>}
                </li>)}</ul>}
                <div className="flex flex-wrap gap-2">{concept.sources.map((source, index) => <button key={index} type="button" className={`${button} min-w-0 max-w-full break-words text-left`} disabled={busy || disabled} onClick={() => onSource({ documentId: source.documentId, hash: source.hash, page: source.page, name: source.name })}>{source.name} · Open page {source.page}</button>)}</div>
                <button type="button" className={button} disabled={busy || disabled || view.controls.integrity !== "ready"} onClick={() => void change({ action: excluded ? "include" : "exclude", conceptId: concept.id })}>{excluded ? "Restore for teaching" : "Exclude from teaching"}</button>
              </div>
            </details>;
          })}
        </>}
        <details><summary className="min-h-11 cursor-pointer py-3 text-gray-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400">What this does and does not show</summary><div className="space-y-2 pb-2"><p>Only relevant current evidence from your selected sources is shown. Empty source choices stay empty. Exclusions do not remove a PDF from the selected sources, change scores, or change instructor requirements.</p><p>Saved practice notes and help labels are your reports, separate from scoring. They do not verify authorship, independent or delayed learning. Original Canvas grade and feedback has a separate assignment panel and opt-in. Course-only conversations do not discover assignment grades. Misconception diagnoses and mastery remain unavailable.</p><p>Reset removes the goal and exclusions and turns both optional evidence choices off for this course. Use account export or account deletion for the broader record. Past saved answers and data already sent to an AI provider are not recalled by a memory edit.</p></div></details>
      </>}
    </div>
  </details>;
}
