"use client";
import { useEffect, useState } from "react";
import { requestJSON } from "@/lib/client-api";
interface Policies { sources: { title: string; url: string | null; excerpts: string[] }[]; note: string; }
export function CoursePolicies({ courseId }: { courseId: string }) {
  const [data, setData] = useState<Policies | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setData(null); setError("");
    requestJSON<Policies>(`/api/courses/${encodeURIComponent(courseId)}/policies`, { signal: controller.signal }).then(setData).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [courseId, attempt]);
  return <section className="rounded-xl border border-border bg-surface-raised p-4 mt-4" aria-label="Late work policy">
    <h3 className="font-semibold text-sm">Late work policy</h3>
    {error ? <p role="alert" className="text-sm mt-2">{error} <button type="button" onClick={() => setAttempt(v => v + 1)} className="underline">Retry</button></p> : !data ? <p className="text-xs text-gray-400 mt-2">Checking available syllabus information…</p> : <>
      {!data.sources.some(s => s.excerpts.length) && <p className="text-sm text-amber-300 mt-2">Not confirmed in the available course materials. Check the syllabus or ask your instructor before assuming late work earns credit.</p>}
      {data.sources.map((source, index) => <div key={index} className="mt-3">
        {source.excerpts.map((excerpt, i) => <blockquote key={i} className="text-sm whitespace-pre-line leading-relaxed border-l-2 border-emerald-500 pl-3 my-2">{excerpt}</blockquote>)}
        {source.url && /^https:\/\//i.test(source.url) ? <a href={source.url} target="_blank" rel="noreferrer" className="text-xs text-blue-300 underline">Source: {source.title}</a> : <p className="text-xs text-gray-400">Source: {source.title}</p>}
      </div>)}
      <p className="text-xs text-gray-400 mt-3">{data.note}</p>
    </>}
  </section>;
}
