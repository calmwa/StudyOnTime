"use client";
import { useState } from "react";
import Link from "next/link";
interface Preview {previewToken:string;rubricId:string;assignmentId:string;courseId:string;criteriaCount:number;source:{documentName:string;page:number;quote:string}}
export function KnowledgePracticeReview() {
 const [packet,setPacket]=useState<unknown>(null),[preview,setPreview]=useState<Preview|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[status,setStatus]=useState(""),[withdrawId,setWithdrawId]=useState("");
 async function read(file?:File) {
  setPacket(null);setPreview(null);setError("");setStatus("");
  if(!file)return;
  try{if(file.size>64000)throw new Error("Choose a JSON package of at most 64 KB.");setPacket(JSON.parse(await file.text()));}catch{setError("Could not read the practice JSON package.");}
 }
 async function act(action:"preview"|"approve"|"withdraw") {
  if(busy)return;setBusy(true);setError("");setStatus("");
  try {
   const body=action==="withdraw"?{action,rubricId:withdrawId}:action==="approve"?{action,packet,previewToken:preview?.previewToken}:{action,packet};
   const response=await fetch("/api/knowledge-mirror/practice/review",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
   const result=await response.json();if(!response.ok)throw new Error(result.error||`Review not applied: ${result.status}`);
   if(action==="preview"){setPreview(result);setWithdrawId(result.rubricId);setStatus("Preview only. Nothing has been approved.");}
   else {setPreview(null);setStatus(action==="withdraw"?"Review withdrawn. Practice is no longer available.":result.status==="replayed"?"This package was already approved; no duplicate was created.":"Package approved. Practice scores remain provisional.");}
  }catch(error){setError(error instanceof Error?error.message:"Review failed");}finally{setBusy(false);}
 }
 return <main className="min-h-screen max-w-4xl mx-auto p-4 space-y-4 text-gray-100">
  <Link href="/" className="underline">Back to dashboard</Link><h1 className="text-2xl font-semibold">Owner practice review</h1>
  <p>Inspect the question, answer key, rubric, assignment and source before approving. Approval makes this practice available to the named account; it does not verify mastery.</p>
  <label className="block">Private practice package<input type="file" accept="application/json,.json" disabled={busy} onChange={event=>void read(event.target.files?.[0])} className="block my-2" /></label>
  {packet!==null&&<details><summary>Inspect private rubric and answer key</summary><pre className="whitespace-pre-wrap break-all text-xs rounded border border-border p-3">{JSON.stringify(packet,null,2)}</pre></details>}
  <button type="button" disabled={busy||packet===null} onClick={()=>void act("preview")} className="rounded border border-violet-400 px-3 py-2">Preview approval</button>
  {preview&&<section aria-label="Approval preview" className="border border-border rounded p-3 space-y-2"><h2 className="font-semibold">Check the target and evidence</h2><p>Course: {preview.courseId} · Assignment: {preview.assignmentId}</p><p>{preview.criteriaCount} criteria · Rubric: {preview.rubricId}</p><blockquote>{preview.source.quote}<p>{preview.source.documentName} · PDF page {preview.source.page}</p></blockquote><button type="button" disabled={busy} onClick={()=>void act("approve")} className="rounded border border-violet-400 px-3 py-2">Approve this exact package</button></section>}
  <section aria-label="Withdraw practice review" className="border border-border rounded p-3 space-y-2"><h2 className="font-semibold">Withdraw an existing review</h2><label className="block">Rubric ID<input className="block w-full bg-surface p-2" value={withdrawId} maxLength={64} disabled={busy} onChange={event=>setWithdrawId(event.target.value)} /></label><button type="button" disabled={busy||!/^[a-f0-9]{64}$/.test(withdrawId)} onClick={()=>void act("withdraw")} className="underline">Withdraw review</button><p className="text-sm">Withdrawal preserves the review record and hides dependent practice and attempts. Reapproval requires a new rubric ID.</p></section>
  {busy&&<p role="status">Processing review…</p>}{status&&<p role="status">{status}</p>}{error&&<p role="alert">{error} Preview again if the package or source changed.</p>}
 </main>;
}
