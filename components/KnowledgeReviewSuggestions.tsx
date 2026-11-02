"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { knowledgeAssignmentReviews } from "@/lib/knowledge-mirror-recommendations";
type Reviews = NonNullable<Awaited<ReturnType<typeof knowledgeAssignmentReviews>>>;
export function KnowledgeReviewSuggestions({ assignmentId, revision }: { assignmentId: string; revision: string }) {
  const [result, setResult] = useState<Reviews | null>(null), [error, setError] = useState(""), [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/knowledge-mirror/recommendations?${new URLSearchParams({ assignmentId })}`, { signal: controller.signal, cache: "no-store" }).then(async response => {
      const body = await response.json(); if (!response.ok) throw new Error("Review suggestions are unavailable. You can keep working on this assignment.");
      if (!controller.signal.aborted) setResult(body);
    }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [assignmentId, revision, refresh]);
  return <section aria-label="Suggested concept review" className="my-4 rounded border border-violet-400/40 p-3 space-y-2">
    <h3 className="font-semibold">Concepts to review</h3>
    <p className="text-xs text-gray-400">Based on your difficulty reports or verified assessment evidence and this assignment’s instructions or linked sources. Questions alone do not imply difficulty.</p>
    {error ? <p role="status">{error}</p> : !result || result.assignmentId !== assignmentId ? <p role="status">Checking review evidence…</p> : <>
      <p className="text-sm text-gray-400">{result.deadlineReason}{result.dueAt && <> Due: <time dateTime={result.dueAt}>{new Date(result.dueAt).toLocaleString()}</time>.</>}</p>
      {result.truncated && <p className="text-xs text-amber-200">Suggestions use a partial graph or history; other review needs may not be shown.</p>}
      {!result.suggestions.length && <p className="text-sm">No evidence-backed concept review to suggest for this assignment.</p>}
      {result.suggestions.map(item => <article key={item.conceptId} className="rounded border border-border p-3 space-y-2 break-words">
        <h4 className="font-semibold">{item.name}</h4><p className="text-sm">{item.reason}</p><p className="text-xs text-gray-400">{item.association}</p>
        <p className="text-xs text-gray-400">Signal recorded: <time dateTime={item.signalOccurredAt}>{new Date(item.signalOccurredAt).toLocaleString()}</time></p>
        <blockquote className="border-l-2 border-violet-400 pl-2 text-sm">{item.evidence.quote}</blockquote>
        <a className="block text-sm text-blue-300 underline" href={`${item.evidence.sourceUrl}#page=${item.evidence.page}`} target="_blank" rel="noreferrer">{item.evidence.documentName} · PDF page {item.evidence.page}</a>
        <Link className="inline-block text-sm text-violet-200 underline" href={`/study?${new URLSearchParams({ assignment: assignmentId, concept: item.conceptId })}`}>Review {item.name} with this assignment</Link>
      </article>)}
    </>}
    <button type="button" className="text-xs text-violet-200 underline" onClick={() => { setResult(null); setError(""); setRefresh(value => value + 1); }}>Refresh review suggestions</button>
  </section>;
}
