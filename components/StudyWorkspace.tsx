"use client";
import { KnowledgePracticePanel } from "./KnowledgePracticePanel";
import { KnowledgeExtractionPanel } from "./KnowledgeExtractionPanel";
import { KnowledgeReviewSuggestions } from "./KnowledgeReviewSuggestions";
import { KnowledgeStudyHandoff } from "./KnowledgeStudyHandoff";
import Link from "next/link";
import { useEffect, useState } from "react";
import { StudyIndexPanel } from "./StudyIndexPanel";
import { KnowledgeAutomationPanel } from "./KnowledgeAutomationPanel";
import { StudyImportPanel } from "./StudyImportPanel";
import { StudyPdfViewer } from "./StudyPdfViewer";
import type { StudyContext, StudyCitation } from "@/lib/study-workspace";
import { assignmentOverview } from "@/lib/assignment-overview";
import { prepareStudyAssignment, startingStudySources } from "@/lib/study-preparation";

export function StudyWorkspace({ assignmentId, knowledgeEnabled = false, conceptId }: { assignmentId: string; knowledgeEnabled?: boolean; conceptId?: string }) {
  const [context, setContext] = useState<StudyContext | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [citation, setCitation] = useState<StudyCitation | null>(null);
  const [tab, setTab] = useState("Chat");
  async function load() {
    const response = await fetch(`/api/study/workspace?assignment=${encodeURIComponent(assignmentId)}`);
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "Workspace unavailable");
    setContext(body); setSelected(startingStudySources(body));
  }
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/study/workspace?assignment=${encodeURIComponent(assignmentId)}`, { signal: controller.signal })
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Workspace unavailable");
        if (!controller.signal.aborted) {
          setContext(body);
          setSelected(startingStudySources(body));
        }
      }).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [assignmentId]);
  async function save(ask: boolean, action?: "explain" | "example" | "save_note", messageIndex?: number, starterQuery?: string) {
    if (!context || busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/study/workspace", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ assignment: assignmentId, revision: context.state.revision, sourceIds: selected, ...(action ? { action, messageIndex } : ask ? { query: starterQuery || query } : {}) }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to save");
      const updated = { ...body, suggestions: context.assignment.revision === body.assignment.revision ? context.suggestions?.filter(suggestion => body.sources.some((source: { id: string; hash: string; assignmentLink?: unknown }) => source.id === suggestion.documentId && source.hash === suggestion.hash && (suggestion.origin !== "assignment_link" || source.assignmentLink))) : [] };
      setContext({ ...updated, preparation: prepareStudyAssignment(updated) }); if (ask && !action && !starterQuery) setQuery("");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to save"); }
    finally { setBusy(false); }
  }
  async function upload(file: File) {
    if (!context || busy) return;
    setBusy(true); setError("");
    try {
      const form = new FormData(); form.set("course_id", context.assignment.courseId); form.set("file", file);
      const response = await fetch("/api/rag/ingest-file", { method: "POST", body: form });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Upload failed");
      await load();
      setSelected(ids => [...new Set([...ids, body.document_id])].slice(0, 10));
    } catch (e) { setError(e instanceof Error ? e.message : "Upload failed"); }
    finally { setBusy(false); }
  }
  const instructions = context ? assignmentOverview({ id: assignmentId, name: context.assignment.name, description: context.assignment.description, points_possible: 0 }).text : "";
  const panel = (name: string) => `${tab === name ? "block" : "hidden"} lg:block min-w-0 rounded-xl border border-border bg-surface p-4`;
  return <main className="min-h-screen p-4 text-gray-100 md:p-8">
    <Link href="/" className="text-sm text-blue-300 underline">Back to dashboard</Link>
    <h1 className="mt-4 text-2xl font-semibold">Study Buddy</h1>
    <p className="mt-1 text-gray-400">{context?.assignment.name || "Assignment workspace"}</p>
    {context && <p className="mt-1 text-sm text-violet-300">{context.assignment.courseName}</p>}
    {knowledgeEnabled && context && !context.assignment.courseHidden && <Link className="mt-2 inline-block text-sm text-violet-300 underline" href={`/knowledge-mirror?${new URLSearchParams({ courseId: context.assignment.courseId, assignment: assignmentId })}`}>Explore course concepts</Link>}
    <p className="mt-2 text-xs text-gray-400">Local preview · Text PDFs up to 4 MB · Select up to 10 sources · 20 questions per assignment</p>
    {error && <div role="alert" className="my-4 rounded border border-amber-500 p-3">{error} <button disabled={busy} onClick={() => { setError(""); load().catch(e => setError(e.message)); }} className="underline">Reload workspace</button></div>}
    {!context && !error && <p role="status">Loading workspace…</p>}
    {context && <>
      <nav aria-label="Study workspace panels" className="my-4 flex gap-3 lg:hidden">{["Assignment", "Chat", "Sources"].map(name => <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)} className={`rounded px-3 py-2 ${tab === name ? "bg-violet-600" : "bg-gray-800"}`}>{name}</button>)}</nav>
      <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_1.3fr_1.2fr]">
        <section aria-label="Assignment instructions" className={panel("Assignment")}>
          <h2 className="font-semibold">Assignment</h2>
          <dl aria-label="Assignment context" className="mt-3 space-y-2 text-xs text-gray-400">
            <div><dt className="inline">Status: </dt><dd className="inline">{({ excused: "Excused", graded: "Graded", submitted: "Submitted in Canvas", completed_locally: "Completed locally", unfinished: "Unfinished", unknown: "Unknown" })[context.assignment.status.status]}</dd></div>
            <div><dt className="inline">Due: </dt><dd className="inline">{context.assignment.dueAt ? new Date(context.assignment.dueAt).toLocaleString() : "No due date provided"}</dd></div>
            <div><dt className="inline">Last successful sync: </dt><dd className="inline">{context.assignment.lastSyncedAt ? new Date(context.assignment.lastSyncedAt).toLocaleString() : "Unknown"}</dd></div>
            <div><dt className="inline">Study activity: </dt><dd className="inline">{context.assignment.activity.plannedMinutes} minutes planned · {context.assignment.activity.loggedMinutes} minutes logged · {context.assignment.activity.completedTasks} of {context.assignment.activity.totalTasks} tasks completed</dd></div>
          </dl>
          <p className="mt-2 text-xs text-gray-400">Study activity does not mark this assignment submitted in Canvas.</p>
          {context.assignment.courseHidden && <p className="mt-2 text-xs text-amber-200">This course is hidden from recommendations. You can still review its assignments here.</p>}
          <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{instructions || "No synced instructions are available. Check the original assignment."}</p>
        </section>
        <section aria-label="Study conversation" className={panel("Chat")}>
          <h2 className="font-semibold">Conversation</h2>
          {knowledgeEnabled && !context.assignment.courseHidden && <KnowledgePracticePanel key={assignmentId} assignmentId={assignmentId} />}
          {knowledgeEnabled && <KnowledgeReviewSuggestions key={context.assignment.revision} assignmentId={assignmentId} revision={context.assignment.revision} />}
          {knowledgeEnabled && conceptId && <KnowledgeStudyHandoff key={`${assignmentId}:${conceptId}`} assignmentId={assignmentId} conceptId={conceptId} sources={context.sources} selected={selected} busy={busy} onQuestion={setQuery} onSource={id => setSelected(ids => [...new Set([...ids, id])].slice(0, 10))} />}
          {context.state.messages.some(message => message.saved) && <details className="my-3 rounded border border-border p-3"><summary className="cursor-pointer text-sm">Saved notes</summary>{context.state.messages.filter(message => message.saved).map((message,index) => <p key={index} className="mt-3 whitespace-pre-wrap text-sm">{message.content}</p>)}</details>}
          <p className="mt-2 text-xs text-gray-400">Using {selected.length} selected PDFs. Change sources in the Sources panel.</p>
          {!context.state.messages.length && <section aria-label="Your study starting point" className="my-4 rounded-lg border border-violet-400/40 p-3">
            <h3 className="font-semibold">Your study starting point</h3>
            {context.preparation && <><p className="mt-2 text-xs text-gray-400">From your assignment instructions</p><p className="mt-1 whitespace-pre-wrap text-sm">{context.preparation.instructions}</p></>}
            <p className="mt-3 text-sm text-gray-400">{selected.length ? "Your sources are selected below. Start with a question, or change the selection in Sources." : context.sources.length ? "Choose a lecture in Sources to get a cited explanation. No relevant source was selected automatically." : "Your course materials are not ready yet. Open Sources to enable course imports or add a lecture PDF."}</p>
            {!!selected.length && !!context.preparation && <div className="mt-3 flex flex-wrap gap-2">{context.preparation.questions.map(question => <button key={question.label} type="button" disabled={busy} onClick={() => void save(true, undefined, undefined, question.query)} className="rounded border border-violet-400 px-3 py-2 text-sm disabled:opacity-50">{question.label}</button>)}</div>}
            <button type="button" onClick={() => setTab("Sources")} className="mt-3 text-sm underline">{selected.length ? "Review selected sources" : "Open Sources"}</button>
          </section>}
          <div className="my-4 space-y-4" aria-live="polite">{context.state.messages.map((message, i) => <article key={i} className="rounded-lg bg-background p-3"><p className="mb-2 text-xs font-semibold text-violet-300">{message.role === "user" ? "You" : "Study Buddy"}</p>{message.status === "insufficient" && <p className="mb-2 text-xs text-amber-300">More source material needed</p>}{message.status === "conflicting" && <p className="mb-2 text-xs text-amber-300">Check conflicting instructions</p>}<p className="whitespace-pre-wrap break-words text-sm">{message.content}</p><div className="mt-3 flex flex-wrap gap-2">{message.citations?.map((source, n) => message.content.includes(`[Source ${n + 1}]`) && <button key={n} onClick={() => { setCitation(source); setTab("Sources"); }} className="rounded border border-violet-400 px-2 py-1 text-xs text-violet-200">Source {n + 1} · Open page {source.page}</button>)}</div>{message.role === "assistant" && !message.unavailable && Boolean(message.citations?.length) && <div className="mt-3 flex flex-wrap gap-3 text-xs text-violet-200"><button disabled={busy} onClick={() => void save(true,"explain",i)} className="underline disabled:opacity-50">Explain more</button><button disabled={busy} onClick={() => void save(true,"example",i)} className="underline disabled:opacity-50">Give an example</button><button disabled={busy || message.saved} onClick={() => void save(false,"save_note",i)} className="underline disabled:opacity-50">{message.saved ? "Saved to notes" : "Save note"}</button></div>}</article>)}</div>
          <form onSubmit={e => { e.preventDefault(); void save(true); }}><label htmlFor="study-question" className="text-sm">Ask about this assignment</label><textarea id="study-question" value={query} onChange={e => setQuery(e.target.value)} maxLength={2000} rows={3} className="mt-2 w-full rounded border border-border bg-background p-3" /><button disabled={busy || query.trim().length < 3 || !selected.length} className="mt-2 rounded bg-violet-600 px-4 py-2 disabled:opacity-50">{busy ? "Working…" : "Ask Study Buddy"}</button></form>
        </section>
        <section aria-label="Study sources" className={panel("Sources")}>
          <h2 className="font-semibold">Sources</h2>
          {!!context.suggestions?.length && <section className="my-3 rounded border border-violet-400/40 p-3" aria-label="Suggested assignment sources">
            <h3 className="text-sm font-semibold">Suggested for this assignment</h3>
            <p className="mt-1 text-xs text-gray-400">Assignment links appear before text matches. Review the instructions to check what reading is required.</p>
            {context.suggestions.map(suggestion => <article key={suggestion.documentId} className="mt-3 text-sm">
              <p className="break-words font-medium">{suggestion.name}</p>
              <p className="mt-1 text-xs text-violet-300">{suggestion.origin === "assignment_link" ? "Linked from assignment instructions" : "Suggested by text match"}</p>
              <p className="mt-1 break-words text-xs text-gray-400">{suggestion.excerpt}</p>
              <div className="mt-2 flex flex-wrap gap-3 text-xs text-violet-200">
                <button type="button" onClick={() => { setCitation(suggestion); setTab("Sources"); }} className="underline">Preview page {suggestion.page}</button>
                <button type="button" disabled={busy || selected.includes(suggestion.documentId) || selected.length >= 10} onClick={() => setSelected(ids => [...new Set([...ids, suggestion.documentId])].slice(0, 10))} className="underline disabled:opacity-50">{selected.includes(suggestion.documentId) ? "Selected" : "Add to selected sources"}</button>
              </div>
            </article>)}
            <p className="mt-3 text-xs text-gray-400">Save your selection below or ask a question to keep it.</p>
          </section>}
          <p className="mt-2 text-xs text-amber-200">This preview reads extracted text, not diagrams or image-only equations. Open the original page to check figures, symbols and assumptions.</p>
          <KnowledgeAutomationPanel courseId={context.assignment.courseId} />
          {knowledgeEnabled && <KnowledgeExtractionPanel key={`knowledge-extraction:${context.assignment.courseId}:${context.sources.map(source=>source.id).join(",")}`} courseId={context.assignment.courseId} sources={context.sources} />}
          <StudyImportPanel courseId={context.assignment.courseId} onSourcesChanged={() => { load().catch(e => setError(e.message)); }} />
          <StudyIndexPanel key={`${context.assignment.courseId}:${context.sources.map(source => source.id).join(",")}`} courseId={context.assignment.courseId} />
          <label className="my-3 block text-sm">Upload a lecture PDF<input aria-label="Upload a lecture PDF" type="file" accept="application/pdf,.pdf" disabled={busy} className="mt-2 block w-full text-xs" onChange={e => { const file = e.target.files?.[0]; if (file) void upload(file); e.target.value = ""; }} /></label>
          <p className="text-xs text-gray-400">Older uploads without page information need to be uploaded again for this preview.</p>
          <div className="my-3 space-y-2">{context.sources.map(source => <label key={source.id} className="flex items-start gap-2 text-sm"><input type="checkbox" disabled={busy || (!selected.includes(source.id) && selected.length >= 10)} checked={selected.includes(source.id)} onChange={e => setSelected(ids => e.target.checked ? [...ids, source.id] : ids.filter(id => id !== source.id))} /><span className="break-all">{source.name}</span></label>)}</div>
          <button disabled={busy} onClick={() => void save(false)} className="mb-5 text-sm text-violet-300 underline">Save source selection</button>
          {citation ? <StudyPdfViewer key={`${citation.documentId}:${citation.hash}:${citation.page}`} citation={citation} /> : <p className="text-sm text-gray-400">Open a citation to view its page here.</p>}
        </section>
      </div>
    </>}
  </main>;
}
