"use client";
import { useEffect, useState } from "react";
import type { StudySource } from "@/lib/study-workspace";
type Handoff = { assignmentId: string; conceptId: string; name: string; question: string; sources: { id: string; hash: string; name: string }[] };
export function KnowledgeStudyHandoff({ assignmentId, conceptId, sources, selected, busy, onQuestion, onSource }: { assignmentId: string; conceptId: string; sources: StudySource[]; selected: string[]; busy: boolean; onQuestion: (question: string) => void; onSource: (id: string) => void }) {
  const [handoff, setHandoff] = useState<Handoff | null>(null), [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/knowledge-mirror/handoff?${new URLSearchParams({ assignmentId, conceptId })}`, { signal: controller.signal, cache: "no-store" }).then(async response => {
      const body = await response.json(); if (!response.ok) throw new Error(body.error || "Concept unavailable");
      if (!controller.signal.aborted) setHandoff(body);
    }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [assignmentId, conceptId]);
  if (error) return <p role="alert" className="my-3 text-sm text-amber-200">{error}. Your assignment and saved sources remain available.</p>;
  if (!handoff || handoff.assignmentId !== assignmentId || handoff.conceptId !== conceptId) return <p role="status">Loading concept…</p>;
  const available = handoff.sources.filter(source => sources.some(current => current.id === source.id && current.hash === source.hash));
  return <section aria-label="Study this concept" className="my-4 rounded border border-violet-400 p-3 space-y-2">
    <h3 className="font-semibold">Study: {handoff.name}</h3><p className="text-sm">Review the question and sources before sending. Your saved selection is preserved.</p>
    <button type="button" disabled={busy} onClick={() => onQuestion(handoff.question)} className="text-violet-200 underline">Use concept question</button>
    {available.map(source => <div key={source.id}><button type="button" disabled={busy || selected.includes(source.id) || selected.length >= 10} onClick={() => onSource(source.id)} className="text-sm text-violet-200 underline disabled:opacity-50">{selected.includes(source.id) ? "Selected" : "Add concept source"}: {source.name}</button></div>)}
    {!available.length && <p className="text-sm text-amber-200">The concept’s sources are no longer available in this workspace. Review current material before asking.</p>}
  </section>;
}
