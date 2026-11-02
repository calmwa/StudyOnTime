"use client";
import { useRef, useState } from "react";
interface Item {rubricId:string;rubricVersion:string;itemVersion:string;title:string;questions:{criterionId:string;prompt:string;kind:"choice"|"numeric";options?:{id:string;label:string}[]}[];source:{documentName:string;page:number;quote:string;url:string}}
interface Attempt {id:string;result:{score:number;earnedPoints:number;possiblePoints:number};createdAt:string}
export function KnowledgePracticePanel({assignmentId}:{assignmentId:string}) {
 const [open,setOpen]=useState(false),[items,setItems]=useState<Item[]>([]),[attempts,setAttempts]=useState<Attempt[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false),[truncated,setTruncated]=useState(false);
 const generation=useRef(0);
 async function load() {
  const current=++generation.current;setBusy(true);setError("");setLoaded(false);setItems([]);setAttempts([]);
  try {
   const [catalog,history]=await Promise.all([fetch(`/api/knowledge-mirror/practice/items?${new URLSearchParams({assignmentId})}`,{cache:"no-store"}),fetch(`/api/knowledge-mirror/practice?${new URLSearchParams({assignmentId})}`,{cache:"no-store"})]);
   const [a,b]=await Promise.all([catalog.json(),history.json()]);if(current!==generation.current)return;
   if(!catalog.ok||!history.ok)throw new Error(a.error||b.error||"Practice unavailable");
   setItems(a.items);setAttempts(b.attempts);setTruncated(a.truncated||b.truncated);setLoaded(true);
  }catch(error){if(current===generation.current)setError(error instanceof Error?error.message:"Practice unavailable");}finally{if(current===generation.current)setBusy(false);}
 }
 return <section aria-label="Assignment practice" className="my-4 rounded border border-border p-3 space-y-3">
  <h3 className="font-semibold">Practice for this assignment</h3><p className="text-sm text-gray-400">Optional reviewed practice. Scores describe this attempt and do not establish mastery.</p>
  {!open?<button type="button" className="underline" onClick={()=>{setOpen(true);void load();}}>Open practice</button>:<>
   <button type="button" className="underline" disabled={busy} onClick={()=>void load()}>Refresh practice</button>
   {busy&&<p role="status">Loading practice…</p>}{error&&<p role="alert">{error}</p>}
   {loaded&&!items.length&&<p>No reviewed practice is available for this assignment yet.</p>}
   {truncated&&<p>Partial list: showing up to 20 practice items and 100 attempts.</p>}
   {items.map(item=><PracticeForm key={item.rubricId+item.rubricVersion+item.itemVersion} item={item} onSaved={()=>void load()} />)}
   {loaded&&<div><h4 className="font-semibold">Saved practice attempts</h4><ul>{attempts.map(attempt=><li key={attempt.id}>{attempt.result.earnedPoints}/{attempt.result.possiblePoints} points · {new Date(attempt.createdAt).toLocaleString()} · Provisional</li>)}</ul></div>}
  </>}
 </section>;
}
function PracticeForm({item,onSaved}:{item:Item;onSaved:()=>void}) {
 const [values,setValues]=useState<Record<string,string>>({}),[units,setUnits]=useState<Record<string,string>>({}),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const pending=useRef<{fingerprint:string;id:string}|null>(null);
 async function submit() {
  if(busy)return;
  const answers=[];
  for(const question of item.questions) {
   const value=values[question.criterionId];if(!value?.trim())continue;
   if(question.kind==="numeric") {
    if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value.trim())||!Number.isFinite(Number(value))){setError("Enter a finite number without expressions.");return;}
    answers.push({criterionId:question.criterionId,value:Number(value),unit:units[question.criterionId]||""});
   }else answers.push({criterionId:question.criterionId,value});
  }
  if(!answers.length){setError("Answer at least one question before submitting.");return;}
  const response={rubricVersion:item.rubricVersion,itemVersion:item.itemVersion,answers},fingerprint=JSON.stringify(response);
  if(pending.current?.fingerprint!==fingerprint)pending.current={fingerprint,id:crypto.randomUUID()};
  setBusy(true);setError("");
  try {
   const reply=await fetch("/api/knowledge-mirror/practice",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({rubricId:item.rubricId,response:{...response,requestId:pending.current!.id}})});
   const body=await reply.json();if(!reply.ok)throw new Error(body.error||(body.reason?`Practice deferred: ${body.reason}`:"Could not save practice"));
   pending.current=null;onSaved();
  }catch(error){setError(error instanceof Error?error.message:"Could not save practice");}finally{setBusy(false);}
 }
 return <form className="rounded border border-border p-3 space-y-3" onSubmit={event=>{event.preventDefault();void submit();}}>
  <h4 className="font-semibold">{item.title}</h4>
  <blockquote className="text-sm">{item.source.quote}<p><a className="underline text-blue-300" href={`${item.source.url}#page=${item.source.page}`} target="_blank" rel="noreferrer">{item.source.documentName} · PDF page {item.source.page}</a></p></blockquote>
  <fieldset disabled={busy}>{item.questions.map(question=><div key={question.criterionId} className="my-3">
   <label className="block">{question.prompt}{question.kind==="choice"?<select aria-label={question.prompt} className="block w-full rounded bg-surface p-2" value={values[question.criterionId]||""} onChange={event=>setValues({...values,[question.criterionId]:event.target.value})}><option value="">Choose an answer</option>{question.options?.map(option=><option key={option.id} value={option.id}>{option.label}</option>)}</select>:<input className="block w-full rounded bg-surface p-2" inputMode="decimal" value={values[question.criterionId]||""} onChange={event=>setValues({...values,[question.criterionId]:event.target.value})} />}</label>
   {question.kind==="numeric"&&<label className="block">Units for {question.prompt}<input className="block w-full rounded bg-surface p-2" maxLength={40} value={units[question.criterionId]||""} onChange={event=>setUnits({...units,[question.criterionId]:event.target.value})} /></label>}
  </div>)}</fieldset>
  <p className="text-xs text-gray-400">Unanswered questions earn zero points. You can edit your answers before submitting.</p>
  <button type="submit" disabled={busy} className="rounded border border-violet-400 px-3 py-2">{busy?"Saving practice…":"Submit practice"}</button>
  {error&&<p role="alert">{error} Refresh practice if its source or version changed.</p>}
 </form>;
}
