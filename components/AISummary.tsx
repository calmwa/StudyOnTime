"use client";

import { useContext, useEffect, useState, type ReactNode } from "react";
import { PreviewContext } from "./PreviewContext";
import { requestJSON } from "@/lib/client-api";
import type { Brief, SummaryKind } from "@/lib/summary-content";

interface SummaryResponse { brief: Brief; sources: { title: string; url: string | null }[]; }
// Share only in-flight requests; persisted results remain tenant-scoped on the server.
const pending = new Map<string, Promise<SummaryResponse>>();
function loadBrief(kind: SummaryKind, id: string, revision: string) {
  const key = JSON.stringify([kind,id,revision]);
  let promise = pending.get(key);
  if (!promise) {
    promise = requestJSON<SummaryResponse>("/api/ai/summary", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind,id }) });
    pending.set(key,promise);
    void promise.finally(() => { pending.delete(key); }).catch(() => {});
  }
  return promise;
}

export function AISummary({ kind, id, revision = "", fallback, details }: { kind: SummaryKind; id: string; revision?: string; fallback: ReactNode; details?: ReactNode }) {
  const preview = useContext(PreviewContext);
  const key = JSON.stringify([kind,id,revision]);
  const [state, setState] = useState<{ key: string; data?: SummaryResponse; error?: string }>({ key: "" });
  useEffect(() => {
    if (preview) return;
    let active = true;
    loadBrief(kind,id,revision).then(data => { if (active) setState({ key,data }); }).catch(error => { if (active) setState({ key,error: error instanceof Error ? error.message : "Brief unavailable." }); });
    return () => { active = false; };
  }, [kind,id,revision,key,preview]);
  if (preview) return <>{fallback}</>;
  const data = state.key === key ? state.data : undefined;
  return <div className="space-y-2" aria-label={kind === "policy" ? "Late policy brief" : "AI brief"}>
    {data ? <>
      <p className="text-sm leading-relaxed text-gray-200">{data.brief.summary}</p>
      {data.brief.checklist.length > 0 && <ul aria-label="Submission checklist" className="space-y-1 pl-4 text-sm text-gray-300 list-disc">{data.brief.checklist.map((item,index) => <li key={index}>{item}</li>)}</ul>}
      <details className="text-xs text-gray-400">
        <summary className="cursor-pointer">AI summary · View supporting source</summary>
        <div className="mt-2 space-y-3">{data.brief.evidence.map((e,index) => {
          const source = data.sources[e.source - 1];
          const url = source?.url && /^\/api\/documents\/[A-Za-z0-9%._-]+$/.test(source.url) ? source.url : null;
          return <div key={index}><blockquote className="border-l-2 border-emerald-500/40 pl-3 whitespace-pre-wrap">{e.quote}</blockquote>{url ? <a href={url} target="_blank" rel="noreferrer" className="mt-1 inline-block underline text-blue-300">{source.title}</a> : <p className="mt-1">Source: {source?.title}</p>}</div>;
        })}</div>
      </details>
      {details}
    </> : fallback}
  </div>;
}
