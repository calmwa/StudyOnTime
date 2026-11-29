"use client";
import { KnowledgeCoverageControl } from "./KnowledgeCoverageControl";
import { useEffect, useState } from "react";
import type { StudySource } from "@/lib/study-workspace";
import type { knowledgeDocumentStatuses } from "@/lib/knowledge-mirror-status";
type Status = NonNullable<Awaited<ReturnType<typeof knowledgeDocumentStatuses>>>;
const labels: Record<string,string> = {not_requested:"Not extracted for the current source and settings",queued:"Queued for background processing",running:"Extraction in progress",succeeded:"Extracted within the stated coverage",failed:"Extraction failed",cancelled:"Automatic extraction stopped",artifacts_withdrawn:"Saved evidence needs rebuilding",waiting_recovery:"Worker lease expired; waiting for bounded recovery"};
export function KnowledgeExtractionPanel({courseId,sources}:{courseId:string;sources:StudySource[]}) {
  const [page,setPage]=useState(0);
  const visible=sources.slice(page*10,page*10+10);
  return <section aria-label="Concept extraction status" className="my-3 rounded border border-border p-3 space-y-2">
    <h3 className="font-semibold">Concept extraction</h3><p className="text-xs text-gray-400">Request one source at a time. This uses your shared AI allowance, samples up to eight text chunks of 1,200 characters, and does not assess understanding.</p>
    {!sources.length ? <p className="text-sm">Add or prepare a source to extract its concepts.</p> : <ExtractionPage key={`${courseId}:${visible.map(source=>`${source.id}:${source.hash}`).join(",")}`} courseId={courseId} sources={visible}/>}
    {sources.length>10 && <div className="flex gap-3 text-sm"><button disabled={page===0} onClick={()=>setPage(value=>value-1)} className="underline disabled:opacity-50">Previous extraction sources</button><button disabled={(page+1)*10>=sources.length} onClick={()=>setPage(value=>value+1)} className="underline disabled:opacity-50">Next extraction sources</button></div>}
  </section>;
}
function ExtractionPage({courseId,sources}:{courseId:string;sources:StudySource[]}) {
  const [status,setStatus]=useState<Status|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(""),[message,setMessage]=useState(""),[refresh,setRefresh]=useState(0);
  const ids=JSON.stringify(sources.map(source=>source.id));
  const active=Boolean(status?.configured && status.documents.some(document=>["queued","running","waiting_recovery"].includes(document.status)));
  useEffect(()=>{
    const controller=new AbortController();
    const params=new URLSearchParams({courseId}); for(const id of JSON.parse(ids) as string[]) params.append("documentId",id);
    fetch(`/api/knowledge-mirror/status?${params}`,{signal:controller.signal,cache:"no-store"}).then(async response=>{
      const body=await response.json(); if(!response.ok) throw new Error(body.error||"Status unavailable");
      if(!controller.signal.aborted) {setStatus(body);setError("");}
    }).catch(error=>{if(!controller.signal.aborted){setStatus(null);setError(error.message);}});
    return ()=>controller.abort();
  },[courseId,ids,refresh]);
  useEffect(()=>{if(!active) return;const timer=setInterval(()=>setRefresh(value=>value+1),5000);return ()=>clearInterval(timer);},[active]);
  async function request(documentId:string) {
    if(busy) return;setBusy(documentId);setError("");setMessage("");
    try {
      const response=await fetch("/api/knowledge-mirror/extractions",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({documentId})});
      const body=await response.json();if(!response.ok) throw new Error(body.error||"Could not request extraction");
      setMessage(body.status==="succeeded"?"Existing extraction reused.":"Request saved for background processing. Delivery and completion are not yet confirmed.");
      setRefresh(value=>value+1);
    } catch(error){setError(error instanceof Error?error.message:"Could not request extraction");}
    finally{setBusy("");}
  }
  return <>
    <button type="button" onClick={()=>{setStatus(null);setError("");setRefresh(value=>value+1);}} className="text-xs text-violet-200 underline">Refresh extraction status</button>
    {error&&<p role="alert" className="text-sm text-amber-200">{error}</p>}{message&&<p role="status" className="text-sm">{message}</p>}
    {!status&&!error&&<p role="status">Loading extraction status…</p>}
    {status&&!status.configured&&<p className="text-xs text-gray-400">Extraction is not configured. Existing PDFs and study conversations remain available.</p>}
    {status&&<ul className="space-y-3">{status.documents.map(document=><li key={document.documentId} className="text-sm break-words">
      <p className="font-medium">{sources.find(source=>source.id===document.documentId)?.name}</p><p>{labels[document.status]||"Status unavailable"}</p>
      {document.status==="not_requested"&&document.hasPreviousRun&&<p className="text-xs text-gray-400">A previous extraction exists, but it does not match the current source and settings.</p>}
      <p className="text-xs text-gray-400">{document.remainingAttempts} attempts remain (maximum 3 for this extraction run).</p>
      {document.errorCode==="provider_authentication_failed"&&<p className="text-xs text-amber-200">The AI provider connection needs repair. Extraction is paused; your original PDFs remain available.</p>}
      {document.status!=="succeeded"&&document.remainingAttempts===0&&<p className="text-xs text-amber-200">Attempt limit reached. Refreshing or retrying cannot reset it. Original PDFs remain available.</p>}
      {document.canRequest&&<button type="button" disabled={Boolean(busy)} onClick={()=>void request(document.documentId)} className="mt-1 text-violet-200 underline disabled:opacity-50">{busy===document.documentId?"Saving request…":document.status==="not_requested"?`Extract concepts from ${sources.find(source=>source.id===document.documentId)?.name}`:`Retry extraction for ${sources.find(source=>source.id===document.documentId)?.name}`}</button>}
      <KnowledgeCoverageControl key={`${document.documentId}:${sources.find(source=>source.id===document.documentId)?.hash}`} documentId={document.documentId} name={sources.find(source=>source.id===document.documentId)?.name||"Source"}/>
    </li>)}</ul>}
  </>;
}
