"use client";

import Link from "next/link";
import React, { useEffect, useMemo, useState } from "react";
import { BrainCircuit, FileText, Loader2, Send, Upload, X } from "lucide-react";
import type { GroundedQuiz } from "@/lib/quiz";
import { CourseData } from "./CourseCard";
import { StudyThinking } from "./StudyThinking";
import { StudyMessageBody } from "./StudyMessageBody";
import type { StudyMessage } from "@/lib/study-workspace";

interface Props { courses: CourseData[]; activeCourseId?: string; open?: boolean; onOpenChange?: (open: boolean) => void; }

export function StudyBuddyPanel({ courses, activeCourseId, open: controlledOpen, onOpenChange }: Props) {
  const [localOpen, setLocalOpen] = useState(false);
  const open = controlledOpen ?? localOpen;
  const setOpen = onOpenChange ?? setLocalOpen;
  const [courseId, setCourseId] = useState(activeCourseId || courses[0]?.id || "");
  const [file, setFile] = useState<File | null>(null);
  const [query, setQuery] = useState("");
  const [quiz, setQuiz] = useState<GroundedQuiz | null>(null);
  const [answer, setAnswer] = useState("");
  const [grounding, setGrounding] = useState<"indexed" | "course-fallback" | "course-fallback-unavailable" | "">("");
  const [sources, setSources] = useState<{ file_name: string; chunk_index: number; source_url?: string | null }[]>([]);
  const [busy, setBusy] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [status, setStatus] = useState("");
  const [research, setResearch] = useState<{ enabled: boolean; webAvailable: boolean } | null>(null);
  const [depth, setDepth] = useState("quick");
  const [sourceMode, setSourceMode] = useState("web");
  const [researchMessage, setResearchMessage] = useState<StudyMessage | null>(null);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetch("/api/study/research", { signal: controller.signal }).then(async response => {
      if (response.ok) setResearch(await response.json());
      else setResearch({ enabled: false, webAvailable: false });
    }).catch(() => { if (!controller.signal.aborted) setResearch({ enabled: false, webAvailable: false }); });
    return () => controller.abort();
  }, [open]);

  useEffect(() => {
    if (activeCourseId && courses.some((course) => course.id === activeCourseId)) setCourseId(activeCourseId);
    else setCourseId((current) => current && !courses.some((course) => course.id === current) ? courses[0]?.id || "" : current);
  }, [activeCourseId, courses]);

  const selectedCourse = useMemo(() => courses.find((course) => course.id === courseId), [courses, courseId]);
  const contextLabel = selectedCourse ? `${selectedCourse.code} · ${selectedCourse.name}` : research?.enabled ? "General study" : "All indexed courses";
  const inferCourse = (text: string) => {
    const normalized = text.toLowerCase();
    return courses.map((course) => {
      const terms = `${course.code} ${course.name}`.toLowerCase().split(/[^a-z0-9]+/).filter((term) => term.length > 2);
      return { course, score: terms.filter((term) => normalized.includes(term)).length };
    }).sort((a, b) => b.score - a.score)[0]?.score ? courses.find((course) => `${course.code} ${course.name}`.toLowerCase().split(/[^a-z0-9]+/).some((term) => term.length > 2 && normalized.includes(term))) : undefined;
  };

  const syncCanvas = async () => {
    if (!courseId) { setStatus("Select a course first."); return; }
    setBusy(true); setStatus("Discovering Canvas files...");
    try { const response = await fetch("/api/rag/sync-canvas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ course_id: courseId }) }); const data = await response.json(); setStatus(response.ok ? `Indexed ${data.indexed} of ${data.discovered} Canvas files.` : data.error || "Canvas sync failed"); }
    catch { setStatus("Canvas sync failed. Check the server logs."); } setBusy(false);
  };

  const ingest = async () => {
    if (!file || !courseId) return;
    setBusy(true); setStatus("Extracting and indexing document..."); const form = new FormData(); form.set("course_id", courseId); form.set("file", file);
    try { const response = await fetch("/api/rag/ingest-file", { method: "POST", body: form }); const data = await response.json(); setStatus(response.ok ? `Indexed ${data.chunks} chunks.` : data.error || "Indexing failed"); if (response.ok) setFile(null); }
    catch { setStatus("Indexing failed. Check the server logs."); } setBusy(false);
  };

  const ask = async () => {
    if (busy || query.trim().length < 3) return;
    setQuiz(null); setResearchMessage(null); setAnswer(""); setSources([]);
    if (research?.enabled) {
      setBusy(true); setThinking(true); setStatus("");
      try {
        const response = await fetch("/api/study/research", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, ...(courseId ? { courseId } : {}), depth, research: sourceMode }) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Research is temporarily unavailable");
        setResearchMessage(data.message);
      } catch (error) { setStatus(error instanceof Error ? error.message : "Research is temporarily unavailable"); }
      finally { setThinking(false); setBusy(false); }
      return;
    }
    const inferred = !courseId ? inferCourse(query) : undefined; const targetCourseId = courseId || inferred?.id;
    if (inferred) { setCourseId(inferred.id); setStatus(`Using ${inferred.code} context...`); }
    setBusy(true); setThinking(true);
    try { const response = await fetch("/api/rag/query", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ course_id: targetCourseId, query }) }); const data = await response.json(); setAnswer(response.ok ? data.answer : data.error || "Query failed"); setSources(response.ok ? data.sources || [] : []); setGrounding(response.ok ? data.grounding || "" : ""); setStatus(""); }
    catch { setAnswer("Query failed. Check the server logs."); } setThinking(false); setBusy(false);
  };

  const generateQuiz = async () => {
    if (busy || !courseId) return;
    setResearchMessage(null); setBusy(true); setThinking(true); setQuiz(null); setAnswer(""); setSources([]); setStatus("Creating a quiz from your course material…");
    try {
      const response = await fetch("/api/rag/quiz", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ course_id: courseId, topic: query }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Quiz generation failed");
      setQuiz(data.quiz); setSources(data.sources || []);
      setStatus(data.provider === "fallback" ? "AI is unavailable. Practice with these source passages." : "Quiz ready. Try answering before revealing each answer.");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Quiz generation failed"); }
    finally { setBusy(false); setThinking(false); }
  };

  return <>
    <button onClick={() => setOpen(true)} className="fixed bottom-5 right-5 z-30 flex items-center gap-2 rounded-full border border-violet-400/30 bg-surface-raised px-4 py-3 text-xs font-bold text-violet-200 shadow-xl shadow-black/30 hover:border-violet-300/60 hover:bg-violet-500/10"><BrainCircuit className="h-4 w-4 text-violet-300" /> Study Buddy</button>
    {open && <div className="study-workspace fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"><div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
      <div className="flex items-center justify-between border-b border-border bg-surface-raised p-5"><div className="flex items-center gap-3"><div className="rounded-xl bg-violet-500/10 p-2"><BrainCircuit className="h-5 w-5 text-violet-300" /></div><div><h2 className="text-sm font-bold text-white">Study Buddy</h2><p className="mt-0.5 text-[11px] text-gray-400">{research?.enabled ? "Explore a topic, then go deeper" : "Ask questions using your course materials"}</p></div></div><button aria-label="Close Study Buddy" onClick={() => setOpen(false)} className="rounded-lg border border-border p-1.5 text-gray-400 hover:text-white"><X className="h-4 w-4" /></button></div>
      <div className="space-y-4 overflow-y-auto p-5"><div className="rounded-xl border border-violet-500/20 bg-violet-500/5 px-4 py-3"><p className="text-[10px] font-bold uppercase tracking-wider text-violet-300">Current class context</p><p className="mt-1 truncate text-xs font-semibold text-white">{contextLabel}</p><p className="mt-1 text-[11px] text-gray-400">Automatically synced from your selected dashboard class. You can override it below.</p></div>
        <select aria-label="Study course" disabled={busy} value={courseId} onChange={(e) => { setCourseId(e.target.value); setResearchMessage(null); setQuiz(null); setAnswer(""); setSources([]); setStatus(""); }} className="w-full rounded-lg border border-border bg-surface-raised px-3 py-2 text-xs text-white"><option value="">{research?.enabled ? "General study (no class context)" : "All courses (infer from question)"}</option>{courses.map((course) => <option key={course.id} value={course.id}>{course.code} — {course.name}</option>)}</select>
        <details className="rounded-xl border border-dashed border-border bg-surface-raised/50 p-4"><summary className="mb-3 cursor-pointer text-xs text-gray-300">Manage course material</summary><div className="flex items-center gap-3"><FileText className="h-5 w-5 text-violet-300" /><div className="min-w-0 flex-1"><p className="text-xs font-semibold text-white">Index course material</p><p className="text-[11px] text-gray-400">PDF, DOCX, TXT, Markdown, or CSV (4 MB max)</p></div><button onClick={syncCanvas} disabled={busy} className="rounded-lg border border-violet-500/30 bg-violet-500/10 px-3 py-2 text-xs font-bold text-violet-300 hover:bg-violet-500/20 disabled:opacity-50">Sync Canvas</button><label className="cursor-pointer rounded-lg bg-violet-600 px-3 py-2 text-xs font-bold text-white hover:bg-violet-500"><Upload className="mr-1 inline h-3.5 w-3.5" />Upload<input type="file" accept=".pdf,.docx,.txt,.md,.csv" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} /></label></div>{file && <div className="mt-3 flex items-center justify-between text-xs text-gray-300"><span className="truncate">{file.name}</span><button onClick={ingest} disabled={busy} className="rounded bg-violet-600 px-3 py-1.5 font-bold text-white disabled:opacity-50">{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Index"}</button></div>}</details>
        <div className="flex gap-2"><input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") ask(); }} aria-label="Study question" placeholder={research?.enabled ? "What would you like to understand?" : "Ask about your indexed material..."} className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 text-xs text-white placeholder-gray-500" /><button aria-label="Ask Study Buddy" onClick={ask} disabled={busy || query.trim().length < 3} className="study-button-primary rounded-lg px-3 text-white disabled:opacity-50"><Send className="h-4 w-4" /></button></div>
        {research?.enabled && <div className="flex flex-wrap gap-3">
          <label className="text-xs text-gray-400">Answer depth<select aria-label="Answer depth" disabled={busy} value={depth} onChange={event => setDepth(event.target.value)} className="ml-2 rounded-lg border border-border bg-surface-raised p-2 text-gray-200"><option value="quick">Quick answer</option><option value="lesson">Detailed lesson</option></select></label>
          <label className="text-xs text-gray-400">Sources<select aria-label="Research sources" disabled={busy} value={sourceMode} onChange={event => setSourceMode(event.target.value)} className="ml-2 rounded-lg border border-border bg-surface-raised p-2 text-gray-200"><option value="web">Web + class context</option><option value="class">Class context only</option></select></label>
          <details className="w-full text-xs text-gray-400"><summary className="cursor-pointer">How sources are used</summary><p className="mt-2">Web research supports general explanations. Available class PDFs add course context. Instructor requirements come from your assignment workspace. If web research is unavailable, the response will say so.</p></details>
        </div>}
        {courseId && <Link href={`/study?course=${encodeURIComponent(courseId)}`} className="inline-block text-xs text-violet-300 underline">Open saved course workspace</Link>}
        <button onClick={generateQuiz} disabled={busy || !courseId} className="rounded-lg border border-violet-400/30 px-3 py-2 text-xs text-violet-200 disabled:opacity-50">Generate practice quiz</button>
        {quiz && <div className="space-y-3">{quiz.questions.map((question, index) => <div key={index} className="rounded-xl border border-border bg-surface-raised p-4 text-xs text-gray-200"><p>{index + 1}. {question.question}</p><details className="mt-3"><summary className="cursor-pointer text-violet-300">Reveal answer</summary><p className="mt-2 whitespace-pre-wrap">{question.answer}</p><p className="mt-2">{question.explanation}</p><a href={sources[question.source - 1]?.source_url || undefined} target="_blank" rel="noreferrer" className="mt-2 inline-block text-violet-300 underline">Source {question.source}: {sources[question.source - 1]?.file_name}</a></details></div>)}</div>}
        {status && <p className="text-xs text-violet-300">{status}</p>}{thinking && <StudyThinking />}{researchMessage && <div className="rounded-xl border border-border bg-surface-raised p-4"><StudyMessageBody message={researchMessage} onAssignment={() => {}} />{!!researchMessage.citations?.length && <details className="mt-3 text-xs"><summary className="cursor-pointer text-violet-300">Class references · {researchMessage.citations?.length}</summary>{researchMessage.citations?.map((citation, index) => <p key={index} className="mt-2"><a className="text-violet-300 underline" href={`/api/study/source?${new URLSearchParams({ id: citation.documentId, hash: citation.hash, page: String(citation.page) })}#page=${citation.page}`} target="_blank" rel="noopener noreferrer">Source {index + 1} · {citation.name} · p. {citation.page}</a></p>)}</details>}</div>}{answer && <div className="rounded-xl border border-border bg-surface-raised p-4">{grounding && <p className={`mb-3 text-[10px] font-bold uppercase tracking-wider ${grounding === "indexed" ? "text-emerald-300" : "text-amber-300"}`}>{grounding === "indexed" ? "Based on indexed material" : "Course-aware fallback · verify in Canvas"}</p>}<p className="whitespace-pre-wrap text-xs leading-relaxed text-gray-200">{answer}</p>{sources.length > 0 && <div className="mt-4 border-t border-border pt-3"><p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-gray-500">Sources</p>{sources.map((source, index) => { const safeUrl = source.source_url && (/^https?:\/\//i.test(source.source_url) || /^\/api\/documents\/[A-Za-z0-9%._-]+$/.test(source.source_url)) ? source.source_url : null; return safeUrl ? <a key={`${source.file_name}-${index}`} href={safeUrl} target="_blank" rel="noreferrer" className="mr-2 inline-block rounded border border-violet-500/30 bg-violet-500/10 px-2 py-1 text-[10px] text-violet-300 underline decoration-violet-400/50 underline-offset-2 hover:bg-violet-500/20">[{index + 1}] {source.file_name} · chunk {source.chunk_index + 1} ↗</a> : <span key={`${source.file_name}-${index}`} className="mr-2 inline-block rounded border border-violet-500/30 bg-violet-500/10 px-2 py-1 text-[10px] text-violet-300">[{index + 1}] {source.file_name} · chunk {source.chunk_index + 1}</span>; })}</div>}</div>}
      </div></div></div>}
  </>;
}
