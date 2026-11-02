"use client";
import { useRef, useState } from "react";
import { correctionActions, feedbackLabel, previewRelationshipCorrection } from "@/lib/knowledge-mirror-corrections";
const labels: Record<string,string> = {direction: "Possible wrong direction",type: "Possible wrong relationship type",unsupported: "Source does not support this relationship",clear: "Report cleared"};
export function KnowledgeRelationshipFeedback({courseId,relationId,evidenceId,history,onSaved,edge,edges,names,truncated}: {courseId:string;relationId:string;evidenceId:string;history:{id:string;kind:string;occurredAt:string}[];onSaved:()=>void;edge:{id:string;from:string;to:string;type:string};edges:{id:string;from:string;to:string;type:string}[];names:Record<string,string>;truncated:boolean}) {
  const [action,setAction]=useState("unsupported"), [busy,setBusy]=useState(false), [error,setError]=useState("");
  const [proposal,setProposal]=useState("propose_reverse");
  const preview=previewRelationshipCorrection(edge,proposal,edges,truncated);
  const pending=useRef<{action:string;id:string}|null>(null);
  async function save(kind:string) {
    if(busy) return;
    if(pending.current?.action!==kind) pending.current={action:kind,id:crypto.randomUUID()};
    setBusy(true);setError("");
    try {
      const response=await fetch("/api/knowledge-mirror/relationship-feedback",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({courseId,relationId,evidenceId,action:kind,requestId:pending.current!.id})});
      const body=await response.json();if(!response.ok) throw new Error(body.error||"Could not save feedback");
      pending.current=null;onSaved();
    } catch(error) {setError(error instanceof Error?error.message:"Could not save feedback");} finally {setBusy(false);}
  }
  return <details className="my-2 rounded border border-border p-2"><summary>Report a relationship issue{history[0] && history[0].kind!=="clear" ? " · Reported" : ""}</summary>
    <p className="text-sm">Your feedback keeps its history. Clearing a report leaves this relationship unreviewed and does not assess understanding.</p>
    <label>Issue <select value={action} disabled={busy} onChange={event=>setAction(event.target.value)}>{Object.entries(labels).filter(([key])=>key!=="clear").map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
    <button type="button" disabled={busy} onClick={()=>void save(action)} className="m-2 underline">Save relationship report</button>
    <button type="button" disabled={busy} onClick={()=>void save("clear")} className="m-2 underline">Clear my relationship report</button>
    <fieldset disabled={busy} className="my-3 space-y-2"><legend>Propose a specific correction</legend>
      <label>Correction <select aria-label="Correction" value={proposal} onChange={event=>setProposal(event.target.value)}>{correctionActions.map(kind=><option key={kind} value={kind}>{feedbackLabel(kind)}</option>)}</select></label>
      <p>Current: {names[edge.from]} → {edge.type.replaceAll("_"," ")} → {names[edge.to]}</p>
      {preview.proposed && <p aria-label="Correction preview">Proposed: {names[preview.proposed.from]} → {preview.proposed.type.replaceAll("_"," ")} → {names[preview.proposed.to]}</p>}
      {preview.error && <p role="status">{preview.error}</p>}
      <p className="text-sm">Compare the proposal with the source quotes above. Saving records your proposal for this evidence; the graph stays unchanged and unreviewed.</p>
      <button type="button" disabled={busy || !!preview.error} onClick={()=>void save(proposal)} className="underline">Save correction proposal</button>
    </fieldset>
    {busy && <p role="status">Saving feedback…</p>}{error && <p role="alert">{error} Retry the same action to save it.</p>}
    <ul aria-label="Your relationship feedback history">{history.map(item=><li key={item.id}>{feedbackLabel(item.kind)} · <time dateTime={item.occurredAt}>{new Date(item.occurredAt).toLocaleString()}</time></li>)}</ul>
  </details>;
}
