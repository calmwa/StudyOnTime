"use client";
import { StudyPreferencesPanel } from "./StudyPreferencesPanel";
import { StudentMemoryPanel } from "./StudentMemoryPanel";
import { AcademicEvidencePanel } from "./AcademicEvidencePanel";
import { StudyChecklistPanel } from "./StudyChecklistPanel";
import { KnowledgePracticePanel } from "./KnowledgePracticePanel";
import { StudyThinking } from "./StudyThinking";
import { StudyDisclosure } from "./StudyDisclosure";
import { StudyMessageBody } from "./StudyMessageBody";
import { KnowledgeExtractionPanel } from "./KnowledgeExtractionPanel";
import { KnowledgeReviewSuggestions } from "./KnowledgeReviewSuggestions";
import { KnowledgeStudyHandoff } from "./KnowledgeStudyHandoff";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { StudyIndexPanel } from "./StudyIndexPanel";
import { KnowledgeAutomationPanel } from "./KnowledgeAutomationPanel";
import { StudyImportPanel } from "./StudyImportPanel";
import { StudyPdfViewer } from "./StudyPdfViewer";
import type { StudyContext, StudyCitation, StudySource } from "@/lib/study-workspace";
import { assignmentOverview } from "@/lib/assignment-overview";
import { prepareStudyAssignment, startingStudySources } from "@/lib/study-preparation";

export function StudyWorkspace({ assignmentId, knowledgeEnabled = false, conceptId }: { assignmentId: string; knowledgeEnabled?: boolean; conceptId?: string }) {
  const [context, setContext] = useState<StudyContext | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [draftStep, setDraftStep] = useState<{id:string;title:string} | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [answerDepth, setAnswerDepth] = useState<"quick" | "lesson">("quick");
  const depthChosen = useRef(false);
  const applyDefaultDepth = useCallback((depth: "quick" | "lesson") => { if (!depthChosen.current) setAnswerDepth(depth); }, []);
  const [researchMode, setResearchMode] = useState<"web" | "class">("web");
  const [error, setError] = useState("");
  const [citation, setCitation] = useState<StudyCitation | null>(null);
  const [previewFocus, setPreviewFocus] = useState(0);
  function openCitation(source: StudyCitation) { setCitation(source); setTab("Sources"); setPreviewFocus(value => value + 1); }
  const [tab, setTab] = useState("Chat");
  async function load(preserveSelection = false) {
    const response = await fetch(`/api/study/workspace?assignment=${encodeURIComponent(assignmentId)}`);
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "Workspace unavailable");
    setContext(body); setSelected(ids => preserveSelection ? ids.filter(id => body.sources.some((source: StudySource) => source.id === id)) : startingStudySources(body));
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
  async function save(ask: boolean, action?: "explain" | "example" | "lesson" | "save_note", messageIndex?: number, starterQuery?: string) {
    if (!context || busy) return;
    if (ask) depthChosen.current = true;
    setBusy(true); setThinking(ask); setError("");
    try {
      const response = await fetch("/api/study/workspace", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ assignment: assignmentId, revision: context.state.revision, sourceIds: selected, ...(ask ? { depth: answerDepth, research: context.research?.webAvailable ? researchMode : "class" } : {}), ...(action ? { action, messageIndex } : ask ? { query: starterQuery || query } : {}) }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to save");
      const updated = { ...body, suggestions: context.assignment.revision === body.assignment.revision ? context.suggestions?.filter(suggestion => body.sources.some((source: StudySource) => source.id === suggestion.documentId && source.hash === suggestion.hash && (suggestion.origin === "assignment_link" ? source.assignmentLink && source.assignmentLink.origin !== "module_context" : suggestion.origin === "module_context" ? source.assignmentLink?.origin === "module_context" : true))) : [] };
      setContext({ ...updated, preparation: prepareStudyAssignment(updated) }); if (ask && !action && !starterQuery) setQuery("");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to save"); }
    finally { setBusy(false); setThinking(false); }
  }
  async function upload(file: File) {
    if (!context || busy) return;
    setBusy(true); setError("");
    try {
      const form = new FormData(); form.set("course_id", context.assignment.courseId); form.set("file", file);
      const response = await fetch("/api/rag/ingest-file", { method: "POST", body: form });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Upload failed");
      await load(true);
      setSelected(ids => [...new Set([...ids, body.document_id])].slice(0, 10));
    } catch (e) { setError(e instanceof Error ? e.message : "Upload failed"); }
    finally { setBusy(false); }
  }
  const instructions = context ? assignmentOverview({ id: assignmentId, name: context.assignment.name, description: context.assignment.description, points_possible: 0 }).text : "";
  const canAskWithoutPdf = Boolean(context?.research?.enabled && (context.research.webAvailable && researchMode === "web" || instructions.trim().length));
  function openAssignment() {
    setTab("Assignment");
    const details = document.getElementById("study-assignment-instructions") as HTMLDetailsElement | null;
    if (details) { details.open = true; requestAnimationFrame(() => { details.scrollIntoView({ block: "nearest" }); details.querySelector("summary")?.focus(); }); }
  }
  function openSources() { setTab("Sources"); requestAnimationFrame(() => document.getElementById("study-sources")?.focus()); }
  const panel = (name: string) => `${tab === name ? "block" : "hidden"} lg:block min-w-0 rounded-xl border border-border bg-surface p-4`;
  return <main className="study-workspace mx-auto min-h-screen max-w-[1600px] p-4 text-gray-100 md:p-8">
    <Link href="/" className="text-sm text-blue-300 underline">Back to dashboard</Link>
    <h1 className="mt-4 text-2xl font-semibold">Study Buddy</h1>
    <p className="mt-1 text-gray-400">{context?.assignment.name || "Assignment workspace"}</p>
    {context && <details className="mt-2 max-w-xl text-sm text-gray-400"><summary className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400"><span className="inline-block max-w-[85%] truncate align-bottom">{context.assignment.courseName}</span></summary><p className="mt-2 break-words text-xs leading-relaxed">{context.assignment.courseName}</p></details>}
    {knowledgeEnabled && context && !context.assignment.courseHidden && <Link className="mt-2 inline-block text-sm text-violet-300 underline" href={`/knowledge-mirror?${new URLSearchParams({ courseId: context.assignment.courseId, assignment: assignmentId })}`}>Explore course concepts</Link>}
    <details className="mt-2 text-xs text-gray-400"><summary className="w-fit cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400">Workspace details</summary><p className="mt-2">Text PDFs up to 4 MB · Select up to 10 sources · 20 questions per assignment</p></details>
    {error && <div role="alert" className="my-4 rounded border border-amber-500 p-3">{error} <button disabled={busy} onClick={() => { setError(""); load().catch(e => setError(e.message)); }} className="underline">Reload workspace</button></div>}
    {!context && !error && <p role="status">Loading workspace…</p>}
    {context && <>
      <nav aria-label="Study workspace panels" className="my-4 flex gap-3 lg:hidden">{["Assignment", "Chat", "Sources"].map(name => <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)} className={`rounded px-3 py-2 ${tab === name ? "bg-violet-600" : "bg-gray-800"}`}>{name}</button>)}</nav>
      <div className="mt-5 grid items-start gap-4 lg:grid-cols-[0.85fr_1.5fr_1fr]">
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
          <StudyDisclosure id="study-assignment-instructions" title="Full assignment instructions"><p className="whitespace-pre-wrap text-sm leading-relaxed">{instructions || "No synced instructions are available. Check the original assignment."}</p></StudyDisclosure>
          <StudyChecklistPanel key={draftStep?.id || assignmentId} assignmentId={assignmentId} draftTitle={draftStep?.title} />
        </section>
        <section aria-label="Study conversation" className={panel("Chat")}>
          <h2 className="font-semibold">Conversation</h2>
          <StudyPreferencesPanel onDefaultDepth={applyDefaultDepth} />
          {!context.assignment.courseHidden && <AcademicEvidencePanel key={`academic-evidence:${assignmentId}`} assignmentId={assignmentId} disabled={busy} />}
          {!context.assignment.courseHidden && <StudentMemoryPanel key={`${assignmentId}:${context.assignment.courseId}`} courseId={context.assignment.courseId} assignmentId={assignmentId} selectedSources={selected.flatMap(id => { const source = context.sources.find(row => row.id === id); return source ? [{ id, hash: source.hash }] : []; })} query={query} onSource={openCitation} disabled={busy} />}
          {knowledgeEnabled && conceptId && <KnowledgeStudyHandoff key={`${assignmentId}:${conceptId}`} assignmentId={assignmentId} conceptId={conceptId} sources={context.sources} selected={selected} busy={busy} onQuestion={setQuery} onSource={id => setSelected(ids => [...new Set([...ids, id])].slice(0, 10))} />}
          {context.state.messages.some(message => message.saved) && <details className="my-3 rounded border border-border p-3"><summary className="cursor-pointer text-sm">Saved notes</summary>{context.state.messages.filter(message => message.saved).map((message,index) => <p key={index} className="mt-3 whitespace-pre-wrap text-sm">{message.content}</p>)}</details>}
          <p className="mt-2 text-xs text-gray-400">Class context: {selected.length} selected PDFs. Change sources in the Sources panel.</p>
          {!context.state.messages.length && <section aria-label="Your study starting point" className="my-4">
            <h3 className="text-sm font-medium">Your study starting point</h3>
            {context.preparation && <StudyDisclosure title="From your assignment instructions"><p className="whitespace-pre-wrap text-sm">{context.preparation.instructions}</p></StudyDisclosure>}
            <p className="mt-3 text-sm text-gray-400">{context.research?.webAvailable && researchMode === "web" ? "Ask a question to research the topic. Selected class materials add course-specific context." : selected.length ? "Your sources are selected below. Start with a question, or change the selection in Sources." : context.sources.length ? "Choose a lecture in Sources to get a cited explanation. No relevant source was selected automatically." : "Your course materials are not ready yet. Open Sources to enable course imports or add a lecture PDF."}</p>
            {(!!selected.length || canAskWithoutPdf) && !!context.preparation && <div className="mt-3 flex flex-wrap gap-2">{context.preparation.questions.map(question => <button key={question.label} type="button" disabled={busy} onClick={() => void save(true, undefined, undefined, question.query)} className="rounded border border-violet-400 px-3 py-2 text-sm disabled:opacity-50">{question.label}</button>)}</div>}
            <button type="button" onClick={openSources} className="mt-3 text-sm underline">{selected.length ? "Review selected sources" : "Open Sources"}</button>
          </section>}
          <div className="my-4 space-y-4" aria-live="polite">{context.state.messages.map((message, i) => <article key={i} className="rounded-lg bg-background p-3"><p className="mb-2 text-xs font-semibold text-violet-300">{message.role === "user" ? "You" : "Study Buddy"}</p>{message.status === "insufficient" && <p className="mb-2 text-xs text-amber-300">{message.researchMode === "calculation" ? "Arithmetic could not be evaluated" : "More source material needed"}</p>}{message.status === "conflicting" && <p className="mb-2 text-xs text-amber-300">Check conflicting instructions</p>}<StudyMessageBody message={message} onAssignment={openAssignment} /><div className="mt-3 flex flex-wrap gap-2">{message.citations?.map((source, n) => (message.content + Object.values(message.lesson || {}).join("\n")).includes(`[Source ${n + 1}]`) && <button key={n} onClick={() => openCitation(source)} className="rounded border border-violet-400 px-2 py-1 text-xs text-violet-200">Source {n + 1} · Open page {source.page}</button>)}</div>{message.role === "assistant" && !message.unavailable && Boolean(message.citations?.length || message.webCitations?.length || message.assignmentEvidence?.length || message.calculations?.length) && <div className="mt-3 flex flex-wrap gap-3 text-xs text-violet-200"><button disabled={busy} onClick={() => void save(true,"explain",i)} className="underline disabled:opacity-50">Explain more</button>{message.answerDepth !== "lesson" && <button disabled={busy} onClick={() => void save(true,"lesson",i)} className="underline disabled:opacity-50">Detailed lesson</button>}<button disabled={busy} onClick={() => void save(true,"example",i)} className="underline disabled:opacity-50">Give an example</button><button disabled={busy} onClick={() => { setDraftStep({id:crypto.randomUUID(),title:`Review: ${context.state.messages.slice(0,i).reverse().find(item => item.role === "user")?.topic || context.state.messages.slice(0,i).reverse().find(item => item.role === "user")?.content || context.assignment.name}`.slice(0,250)}); setTab("Assignment"); requestAnimationFrame(() => document.getElementById("study-checklist")?.scrollIntoView({block:"nearest"})); }} className="underline disabled:opacity-50">Add review step</button><button disabled={busy || message.saved} onClick={() => void save(false,"save_note",i)} className="underline disabled:opacity-50">{message.saved ? "Saved to notes" : "Save note"}</button></div>}</article>)}</div>
          {thinking && <StudyThinking />}
          <form aria-busy={busy} onSubmit={e => { e.preventDefault(); void save(true); }}><div className="mb-3 grid gap-3 sm:grid-cols-2"><label className="text-xs text-gray-400">Answer depth<select aria-label="Answer depth" disabled={busy} value={answerDepth} onChange={event => { depthChosen.current = true; setAnswerDepth(event.target.value as "quick" | "lesson"); }} className="mt-1 block w-full"><option value="quick">Quick answer</option><option value="lesson">Detailed lesson</option></select></label>{context.research?.enabled && <label className="text-xs text-gray-400">Sources<select aria-label="Research sources" disabled={busy} value={context.research.webAvailable ? researchMode : "class"} onChange={event => setResearchMode(event.target.value as "web" | "class")} className="mt-1 block w-full"><option value="web" disabled={!context.research.webAvailable}>Web + class context</option><option value="class">Class materials only</option></select></label>}</div>{context.research?.enabled && <StudyDisclosure title="How sources are used"><p className="text-xs text-gray-400">Web searches use a generalized academic topic. Class files and your full conversation are not sent to web search. Your instructor’s instructions determine course requirements. Detailed lessons use more of your shared AI allowance.</p></StudyDisclosure>}<label htmlFor="study-question" className="text-sm">Ask about this assignment</label><textarea id="study-question" value={query} onChange={e => setQuery(e.target.value)} maxLength={2000} rows={3} className="mt-2 w-full rounded border border-border bg-background p-3" /><button disabled={busy || query.trim().length < 3 || (!selected.length && !canAskWithoutPdf)} className="study-button-primary mt-2 rounded bg-violet-600 px-4 py-2 disabled:opacity-50">{thinking ? "Thinking…" : busy ? "Saving…" : "Ask Study Buddy"}</button></form>
          {knowledgeEnabled && !context.assignment.courseHidden && <KnowledgePracticePanel key={assignmentId} assignmentId={assignmentId} />}
          {knowledgeEnabled && <StudyDisclosure title="Concepts to review"><KnowledgeReviewSuggestions key={context.assignment.revision} assignmentId={assignmentId} revision={context.assignment.revision} /></StudyDisclosure>}
        </section>
        <section id="study-sources" tabIndex={-1} aria-label="Study sources" className={`${panel("Sources")} focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300`}>
          <h2 className="font-semibold">Sources</h2>
          {!!context.suggestions?.length && <section className="my-3 rounded border border-violet-400/40 p-3" aria-label="Suggested assignment sources">
            <h3 className="text-sm font-semibold">Suggested for this assignment</h3>
            <p className="mt-1 text-xs text-gray-400">Assignment links appear before text matches. Review the instructions to check what reading is required.</p>
            {context.suggestions.map(suggestion => <article key={suggestion.documentId} className="mt-3 text-sm">
              <p className="break-words font-medium">{suggestion.name}</p>
              <p className="mt-1 text-xs text-violet-300">{suggestion.origin === "assignment_link" ? "Linked from assignment instructions" : suggestion.origin === "module_context" ? "Shares a Canvas module · relevance unconfirmed" : "Suggested by text match"}</p>
              <p className="mt-1 break-words text-xs text-gray-400">{suggestion.excerpt}</p>
              <div className="mt-2 flex flex-wrap gap-3 text-xs text-violet-200">
                <button type="button" onClick={() => openCitation(suggestion)} className="underline">Preview page {suggestion.page}</button>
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
          {citation ? <StudyPdfViewer key={`${citation.documentId}:${citation.hash}:${citation.page}`} citation={citation} focusRequest={previewFocus} /> : <p className="text-sm text-gray-400">Open a citation to view its page here.</p>}
        </section>
      </div>
    </>}
  </main>;
}
