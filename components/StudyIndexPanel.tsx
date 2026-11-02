"use client";
import { useEffect, useState } from "react";
import type { StudyIndexStatus, StudyIndexState } from "@/lib/study-index-status";

interface IndexResponse { configured: boolean; documents: StudyIndexStatus[]; }
const labels: Record<StudyIndexState, string> = {
  waiting: "Waiting for preparation",
  preparing: "Preparation requested or running",
  prepared: "Prepared for meaning-based search",
  failed: "Preparation failed · Keyword search available",
  unsupported: "Keyword search only · PDF exceeds preparation limits",
};
export function StudyIndexPanel({ courseId }: { courseId: string }) {
  const [state, setState] = useState<IndexResponse | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const response = await fetch(`/api/study/indexing?course=${encodeURIComponent(courseId)}`, { signal: controller.signal });
        if (!response.ok) throw new Error("unavailable");
        const body = await response.json() as IndexResponse;
        if (!controller.signal.aborted) {
          setState(body);
          if (body.configured && body.documents.some(document => ["waiting", "preparing"].includes(document.status))) timer = setTimeout(poll, 10000);
        }
      } catch { if (!controller.signal.aborted) setNotice("Preparation status is unavailable. You can still use keyword search."); }
    };
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [courseId, refresh]);
  async function retry(documentId: string) {
    if (busy) return;
    setBusy(documentId); setNotice("");
    try {
      const response = await fetch("/api/study/indexing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ courseId, documentId, action: "retry" }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Retry unavailable");
      setNotice(body.message);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Retry unavailable"); }
    finally { setBusy(null); setRefresh(value => value + 1); }
  }
  const failures = state?.documents.filter(document => document.status === "failed").length || 0;
  return <details className="my-3 rounded border border-border p-3">
    <summary className="cursor-pointer text-sm">PDF search preparation{failures ? ` · ${failures} failed` : ""}</summary>
    <p className="mt-2 text-xs text-gray-400">Preparation helps match questions to passages with different wording. Keyword search remains available while you wait.</p>
    {state && !state.configured && <p className="mt-2 text-xs text-amber-200">Background preparation is currently unavailable. Study Buddy is using keyword search.</p>}
    {!state && !notice && <p className="mt-2 text-xs">Loading status…</p>}
    <ul className="mt-3 space-y-3">{state?.documents.map(document => <li key={document.id} className="text-xs">
      <p className="break-words font-medium">{document.name}</p>
      <p className="mt-1 text-gray-400">{labels[document.status]}</p>
      {state.configured && document.status === "failed" && <button type="button" disabled={!!busy} onClick={() => void retry(document.id)} aria-label={`Retry preparation for ${document.name}`} className="mt-1 text-violet-300 underline disabled:opacity-50">{busy === document.id ? "Requesting…" : "Retry preparation"}</button>}
    </li>)}</ul>
    {state && !state.documents.length && <p className="mt-2 text-xs text-gray-400">Upload or import a text PDF to get started.</p>}
    <button type="button" disabled={!!busy} onClick={() => { setNotice(""); setRefresh(value => value + 1); }} className="mt-3 text-xs text-violet-300 underline">Refresh preparation status</button>
    {notice && <p role="status" className="mt-2 text-xs text-amber-200">{notice}</p>}
  </details>;
}
