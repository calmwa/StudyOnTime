"use client";
import { useState } from "react";
import type { planKnowledgeCoverage } from "@/lib/knowledge-mirror-coverage";
type Coverage=NonNullable<Awaited<ReturnType<typeof planKnowledgeCoverage>>>["state"];
export function KnowledgeCoverageControl({documentId,name}:{documentId:string;name:string}) {
  const [coverage,setCoverage]=useState<Coverage|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  async function load() {
    setBusy(true);setCoverage(null);setError("");
    try{const response=await fetch(`/api/knowledge-mirror/coverage?${new URLSearchParams({documentId})}`,{cache:"no-store"});const body=await response.json();if(!response.ok)throw new Error(body.error||"Coverage unavailable");setCoverage(body);}
    catch(error){setError(error instanceof Error?error.message:"Coverage unavailable");}finally{setBusy(false);}
  }
  async function next() {
    if(busy||!coverage?.nextWindow?.token)return;setBusy(true);setError("");setMessage("");
    try{const response=await fetch("/api/knowledge-mirror/coverage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({documentId,windowToken:coverage.nextWindow.token})});const body=await response.json();if(!response.ok)throw new Error(body.error||"Could not request window");setMessage("One window request saved. Refresh coverage to check its outcome; no later window starts automatically.");await load();}
    catch(error){setCoverage(null);setError(error instanceof Error?error.message:"Could not request window");}finally{setBusy(false);}
  }
  return <details className="mt-2 rounded border border-border p-2" onToggle={event=>{if(event.currentTarget.open&&!coverage&&!busy)void load();}}>
    <summary className="cursor-pointer text-xs text-violet-200">Inspect text coverage for {name}</summary>
    <p className="mt-2 text-xs text-gray-400">Extended extraction processes one window per request, including a new first window. Each request uses your shared AI allowance. Up to 32 windows of eight stored text chunks, 1,800 characters per chunk; images and diagrams are not assessed.</p>
    <button type="button" disabled={busy} onClick={()=>void load()} className="mt-2 text-xs underline disabled:opacity-50">Refresh text coverage for {name}</button>
    {busy&&<p role="status" className="text-xs">Checking coverage…</p>}{error&&<p role="alert" className="text-xs text-amber-200">{error}</p>}{message&&<p role="status" className="text-xs">{message}</p>}
    {coverage&&<div className="mt-2 space-y-2 text-xs">
      <p>{coverage.completedWindows} of {coverage.windowCount} bounded windows complete · {coverage.processedChunks} of {coverage.totalChunks} stored text chunks processed.</p>
      {coverage.limited&&<p className="text-amber-200">Some stored text or history exceeds the current limits. This does not represent full text coverage.</p>}
      {coverage.storedTextCovered&&<p>All eligible stored text chunks have been processed. This does not establish that every concept was extracted or that the student understands it.</p>}
      {!coverage.configured&&<p>Extraction is not configured. Original PDFs remain available.</p>}
      {coverage.nextWindow&&<>
        <p>Next window: {coverage.nextWindow.index+1} · {coverage.nextWindow.status.replaceAll("_"," ")} · {coverage.nextWindow.remainingAttempts} attempts remain.</p>
        {coverage.nextWindow.remainingAttempts===0&&<p className="text-amber-200">This window reached its attempt limit. Refresh cannot reset it.</p>}
        {coverage.nextWindow.canRequest&&<button type="button" disabled={busy} className="text-violet-200 underline disabled:opacity-50" onClick={()=>void next()}>Extract next text window for {name}</button>}
      </>}
    </div>}
  </details>;
}
