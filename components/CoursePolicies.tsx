"use client";
import { useContext, useEffect, useState } from "react";
import { PreviewContext } from "./PreviewContext";
import { AISummary } from "./AISummary";
import { requestJSON } from "@/lib/client-api";
interface Policies { sources: { title: string; url: string | null; excerpts: string[] }[]; note: string; }
export function CoursePolicies({ courseId, assignmentId, revision = "" }: { courseId: string; assignmentId?: string; revision?: string }) {
  const preview = useContext(PreviewContext);
  const [data, setData] = useState<Policies | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (preview) return;
    const controller = new AbortController();
    setData(null); setError("");
    requestJSON<Policies>(`/api/courses/${encodeURIComponent(courseId)}/policies`, { signal: controller.signal }).then(setData).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [courseId, assignmentId, revision, attempt, preview]);
  if (preview) return <section aria-label="Late work policy" className="rounded-xl border border-border bg-surface-raised p-4 mt-4"><h3 className="font-semibold text-sm">Late work policy</h3><p className="mt-2 text-sm text-gray-300">Sample policy: weekly reflections may be submitted up to seven days late with a 10% deduction per day. Exams require prior instructor approval for a make-up.</p><p className="mt-2 text-xs text-gray-400">Fictional syllabus example. Real policies come from your own course materials.</p></section>;
  const original = data && <>
    {!data.sources.some(source => source.excerpts.length) && <p className="text-sm text-amber-300 mt-2">Not confirmed in the available course materials. Check the syllabus or ask your instructor before assuming late work earns credit.</p>}
    {data.sources.map((source,index) => <div key={index} className="mt-3">
      {source.excerpts.map((excerpt,i) => <blockquote key={i} className="text-sm whitespace-pre-line leading-relaxed border-l-2 border-emerald-500 pl-3 my-2">{excerpt}</blockquote>)}
      {source.url && /^https:\/\//i.test(source.url) ? <a href={source.url} target="_blank" rel="noreferrer" className="text-xs text-blue-300 underline">Source: {source.title}</a> : <p className="text-xs text-gray-400">Source: {source.title}</p>}
    </div>)}
    <p className="text-xs text-gray-400 mt-3">{data.note}</p>
  </>;
  return <section className="rounded-xl border border-border bg-surface-raised p-4 mt-4" aria-label="Late work policy">
    <h3 className="font-semibold text-sm">Late work policy</h3>
    {error ? <p role="alert" className="text-sm mt-2">{error} <button type="button" onClick={() => setAttempt(v => v + 1)} className="underline">Retry</button></p> : !data ? <p className="text-xs text-gray-400 mt-2">Checking available syllabus information…</p> : assignmentId ?
      <div className="mt-2"><AISummary kind="policy" id={assignmentId} revision={revision + JSON.stringify(data.sources)} fallback={original} details={<details className="mt-3 text-xs text-gray-400"><summary className="cursor-pointer">Full policy excerpts</summary>{original}</details>} /></div> : original}
  </section>;
}
