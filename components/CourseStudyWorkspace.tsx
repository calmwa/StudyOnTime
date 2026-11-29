"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { StudySource, StudyState, StudyCitation } from "@/lib/study-workspace";
import { StudyPreferencesPanel } from "./StudyPreferencesPanel";
import { StudentMemoryPanel } from "./StudentMemoryPanel";
import { StudyMessageBody } from "./StudyMessageBody";
import { StudyDisclosure } from "./StudyDisclosure";
import { StudyThinking } from "./StudyThinking";
import { StudyPdfViewer } from "./StudyPdfViewer";

type Context = { courseId: string; courseName: string; sources: StudySource[]; state: StudyState; research: { enabled: boolean; webAvailable: boolean } };
export function CourseStudyWorkspace({ courseId }: { courseId: string }) {
  const [context, setContext] = useState<Context | null>(null), [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState(""), [depth, setDepth] = useState("quick"), [research, setResearch] = useState("web");
  const [busy, setBusy] = useState(false), [thinking, setThinking] = useState(false), [error, setError] = useState("");
  const [citation, setCitation] = useState<StudyCitation | null>(null);
  const [previewFocus, setPreviewFocus] = useState(0);
  const depthChosen = useRef(false);
  const applyDefaultDepth = useCallback((value: "quick" | "lesson") => { if (!depthChosen.current) setDepth(value); }, []);
  function openCitation(source: StudyCitation) { setCitation(source); setPreviewFocus(value => value + 1); }
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/study/course?course=${encodeURIComponent(courseId)}`, { signal: controller.signal }).then(async response => {
      const body = await response.json(); if (!response.ok) throw Error(body.error || "Course unavailable");
      if (!controller.signal.aborted) { setContext(body); setSelected(body.state.sourceIds.filter((id: string) => body.sources.some((source: StudySource) => source.id === id))); }
    }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [courseId]);
  async function send(action?: string, messageId?: string) {
    if (!context || busy) return;
    const generating = action !== "sources" && action !== "save_note";
    if (generating) depthChosen.current = true;
    setBusy(true); setThinking(generating); setError("");
    try {
      const response = await fetch("/api/study/course", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ courseId, revision: context.state.revision, sourceIds: selected, ...(action === "sources" ? {} : action ? { action, messageId } : { query }), depth, research: context.research.webAvailable ? research : "class" }) });
      const body = await response.json(); if (!response.ok) throw Error(body.error || "Unable to save");
      setContext(body); if (!action) setQuery("");
    } catch (error) { setError(error instanceof Error ? error.message : "Unable to save"); }
    finally { setBusy(false); setThinking(false); }
  }
  return <main className="study-workspace mx-auto min-h-screen max-w-5xl p-4 text-gray-100 md:p-8">
    <Link href="/" className="text-sm text-violet-300 underline">Back to dashboard</Link>
    <h1 className="mt-4 text-2xl font-semibold">Course study</h1><p className="mt-2 text-sm text-gray-400">{context?.courseName || "Loading course…"}</p>
    <p className="mt-2 text-xs text-gray-400">Your conversation, notes and source choices are saved for this course. For instructor requirements, open the assignment workspace.</p>
    {error && <p role="alert" className="my-4 text-sm text-amber-200">{error} <button onClick={() => location.reload()} className="underline">Reload workspace</button></p>}
    {context && <div className="mt-5 grid items-start gap-4 lg:grid-cols-[1.5fr_1fr]">
      <section aria-label="Course conversation" className="min-w-0 rounded-xl border border-border bg-surface p-4">
        <h2 className="font-medium">Conversation</h2>
        <StudyPreferencesPanel onDefaultDepth={applyDefaultDepth} />
        <StudentMemoryPanel key={courseId} courseId={courseId} selectedSources={selected.flatMap(id => { const source = context.sources.find(row => row.id === id); return source ? [{ id, hash: source.hash }] : []; })} query={query} onSource={openCitation} disabled={busy} />
        {!context.state.messages.length && <p className="my-3 text-sm text-gray-400">Ask about a course topic. Web research supports general explanations; selected class PDFs add course context.</p>}
        <div className="space-y-4" aria-live="polite">{context.state.messages.map((message, index) => <article key={message.id || index} className="mt-4 rounded-lg bg-background p-3"><p className="mb-2 text-xs text-violet-300">{message.role === "user" ? "You" : "Study Buddy"}{message.saved ? " · Saved note" : ""}</p><StudyMessageBody message={message} onAssignment={() => {}} />
          <div className="mt-3 flex flex-wrap gap-3 text-xs text-violet-200">{message.citations?.map((source, n) => <button key={n} onClick={() => openCitation(source)} className="underline">Source {n + 1} · Open page {source.page}</button>)}</div>
          {message.role === "assistant" && !message.unavailable && ["supported", "conflicting"].includes(message.status || "") && <div className="mt-3 flex flex-wrap gap-3 text-xs text-violet-200"><button disabled={busy} onClick={() => send("explain", message.id)}>Explain more</button>{message.answerDepth !== "lesson" && <button disabled={busy} onClick={() => send("lesson", message.id)}>Detailed lesson</button>}<button disabled={busy} onClick={() => send("example", message.id)}>Give an example</button><button disabled={busy || message.saved} onClick={() => send("save_note", message.id)}>{message.saved ? "Saved to notes" : "Save note"}</button></div>}
        </article>)}</div>
        {thinking && <StudyThinking />}
        <form className="mt-5" onSubmit={event => { event.preventDefault(); void send(); }}>
          <div className="mb-3 flex flex-wrap gap-3"><label className="text-xs text-gray-400">Answer depth<select aria-label="Answer depth" disabled={busy} value={depth} onChange={event => { depthChosen.current = true; setDepth(event.target.value); }} className="mt-1 block"><option value="quick">Quick answer</option><option value="lesson">Detailed lesson</option></select></label><label className="text-xs text-gray-400">Sources<select aria-label="Research sources" disabled={busy} value={context.research.webAvailable ? research : "class"} onChange={event => setResearch(event.target.value)} className="mt-1 block"><option value="web" disabled={!context.research.webAvailable}>Web + class context</option><option value="class">Class materials only</option></select></label></div>
          <label htmlFor="course-study-question" className="text-sm">Ask about this course</label><textarea id="course-study-question" value={query} onChange={event => setQuery(event.target.value)} maxLength={2000} rows={3} className="mt-2 w-full rounded border border-border bg-background p-3" /><button disabled={busy || !context.research.enabled || query.trim().length < 3} className="study-button-primary mt-2 rounded px-4 py-2 disabled:opacity-50">{thinking ? "Thinking…" : "Ask Study Buddy"}</button>
        </form>
      </section>
      <section aria-label="Course sources" className="min-w-0 rounded-xl border border-border bg-surface p-4"><h2 className="font-medium">Sources</h2><StudyDisclosure title={`Class PDFs · ${selected.length} selected`}><div className="space-y-3">{context.sources.map(source => <label key={source.id} className="flex items-start gap-2 text-sm"><input type="checkbox" disabled={busy || !selected.includes(source.id) && selected.length >= 10} checked={selected.includes(source.id)} onChange={event => setSelected(ids => event.target.checked ? [...ids, source.id] : ids.filter(id => id !== source.id))} />{source.name}</label>)}{!context.sources.length && <p className="text-xs text-gray-400">No prepared text PDFs are available. You can still research a general topic.</p>}<button disabled={busy} onClick={() => send("sources")} className="text-xs text-violet-200 underline">Save source selection</button></div></StudyDisclosure>{citation ? <StudyPdfViewer key={`${citation.documentId}:${citation.hash}:${citation.page}`} citation={citation} focusRequest={previewFocus} /> : <p className="text-xs text-gray-400">Open a class citation to view its original page here.</p>}<p className="mt-4 text-xs text-gray-400">Preview limit: 20 questions per course. Questions and study activity do not establish mastery.</p></section>
    </div>}
  </main>;
}
