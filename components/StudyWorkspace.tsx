"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { StudyImportPanel } from "./StudyImportPanel";
import { StudyPdfViewer } from "./StudyPdfViewer";
import type { StudyContext, StudyCitation } from "@/lib/study-workspace";
import { assignmentOverview } from "@/lib/assignment-overview";

export function StudyWorkspace({ assignmentId }: { assignmentId: string }) {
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
    setContext(body); setSelected(body.state.sourceIds.filter((id: string) => body.sources.some((source: { id: string }) => source.id === id)));
  }
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/study/workspace?assignment=${encodeURIComponent(assignmentId)}`, { signal: controller.signal })
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Workspace unavailable");
        if (!controller.signal.aborted) {
          setContext(body);
          setSelected(body.state.sourceIds.filter((id: string) => body.sources.some((source: { id: string }) => source.id === id)));
        }
      }).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [assignmentId]);
  async function save(ask: boolean) {
    if (!context || busy) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/study/workspace", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ assignment: assignmentId, revision: context.state.revision, sourceIds: selected, ...(ask ? { query } : {}) }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Unable to save");
      setContext(body); if (ask) setQuery("");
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
    <p className="mt-2 text-xs text-gray-400">Local preview · Text PDFs up to 4 MB · Select up to 10 sources · 20 questions per assignment</p>
    {error && <div role="alert" className="my-4 rounded border border-amber-500 p-3">{error} <button disabled={busy} onClick={() => { setError(""); load().catch(e => setError(e.message)); }} className="underline">Reload workspace</button></div>}
    {!context && !error && <p role="status">Loading workspace…</p>}
    {context && <>
      <nav aria-label="Study workspace panels" className="my-4 flex gap-3 lg:hidden">{["Assignment", "Chat", "Sources"].map(name => <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)} className={`rounded px-3 py-2 ${tab === name ? "bg-violet-600" : "bg-gray-800"}`}>{name}</button>)}</nav>
      <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_1.3fr_1.2fr]">
        <section aria-label="Assignment instructions" className={panel("Assignment")}><h2 className="font-semibold">Assignment</h2><p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed">{instructions || "No synced instructions are available. Check the original assignment."}</p></section>
        <section aria-label="Study conversation" className={panel("Chat")}>
          <h2 className="font-semibold">Conversation</h2>
          <p className="mt-2 text-xs text-gray-400">Using {selected.length} selected PDFs. Change sources in the Sources panel.</p>
          {!context.state.messages.length && <p className="my-5 text-sm text-gray-400">Upload and select your lecture PDFs, then ask how to approach this assignment.</p>}
          <div className="my-4 space-y-4" aria-live="polite">{context.state.messages.map((message, i) => <article key={i} className="rounded-lg bg-background p-3"><p className="mb-2 text-xs font-semibold text-violet-300">{message.role === "user" ? "You" : "Study Buddy"}</p><p className="whitespace-pre-wrap break-words text-sm">{message.content}</p><div className="mt-3 flex flex-wrap gap-2">{message.citations?.map((source, n) => message.content.includes(`[Source ${n + 1}]`) && <button key={n} onClick={() => { setCitation(source); setTab("Sources"); }} className="rounded border border-violet-400 px-2 py-1 text-xs text-violet-200">Source {n + 1} · Open page {source.page}</button>)}</div></article>)}</div>
          <form onSubmit={e => { e.preventDefault(); void save(true); }}><label htmlFor="study-question" className="text-sm">Ask about this assignment</label><textarea id="study-question" value={query} onChange={e => setQuery(e.target.value)} maxLength={2000} rows={3} className="mt-2 w-full rounded border border-border bg-background p-3" /><button disabled={busy || query.trim().length < 3 || !selected.length} className="mt-2 rounded bg-violet-600 px-4 py-2 disabled:opacity-50">{busy ? "Working…" : "Ask Study Buddy"}</button></form>
        </section>
        <section aria-label="Study sources" className={panel("Sources")}>
          <h2 className="font-semibold">Sources</h2>
          <StudyImportPanel courseId={context.assignment.courseId} onSourcesChanged={() => { load().catch(e => setError(e.message)); }} />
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
