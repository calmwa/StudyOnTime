"use client";
import { useRef, useState } from "react";
import { StudyDisclosure } from "./StudyDisclosure";
interface Item {rubricId:string;rubricVersion:string;itemVersion:string;title:string;questions:{criterionId:string;prompt:string;kind:"choice"|"numeric";options?:{id:string;label:string}[]}[];source:{documentName:string;page:number;quote:string;url:string}}
interface Attempt {id:string;rubricId:string;result:{score:number;earnedPoints:number;possiblePoints:number};createdAt:string}
export function KnowledgePracticePanel({assignmentId}:{assignmentId:string}) {
 const [open,setOpen]=useState(false),[items,setItems]=useState<Item[]>([]),[attempts,setAttempts]=useState<Attempt[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false),[truncated,setTruncated]=useState(false);
 const generation=useRef(0);
 const [historyOpen,setHistoryOpen]=useState(false);
 async function load() {
  const current=++generation.current;setBusy(true);setError("");setLoaded(false);setItems([]);setAttempts([]);
  try {
   const [catalog,history]=await Promise.all([fetch(`/api/knowledge-mirror/practice/items?${new URLSearchParams({assignmentId})}`,{cache:"no-store"}),fetch(`/api/knowledge-mirror/practice?${new URLSearchParams({assignmentId})}`,{cache:"no-store"})]);
   const [a,b]=await Promise.all([catalog.json(),history.json()]);if(current!==generation.current)return;
   if(!catalog.ok||!history.ok)throw new Error(a.error||b.error||"Practice unavailable");
   setItems(a.items);setAttempts(b.attempts);setTruncated(a.truncated||b.truncated);setLoaded(true);
  }catch(error){if(current===generation.current)setError(error instanceof Error?error.message:"Practice unavailable");}finally{if(current===generation.current)setBusy(false);}
 }
 return <section aria-label="Assignment practice" className="mt-6 border-t border-border pt-4 space-y-3">
  <h3 className="text-sm font-medium">Practice for this assignment</h3><p className="text-xs text-gray-400">Optional practice · Scores are provisional, not mastery.</p>
  {!open?<button type="button" className="underline" onClick={()=>{setOpen(true);void load();}}>Open practice</button>:<>
   <button type="button" className="underline" disabled={busy} onClick={()=>void load()}>Refresh practice</button>
   {busy&&<p role="status">Loading practice…</p>}{error&&<p role="alert">{error}</p>}
   {loaded&&!items.length&&<p>No reviewed practice is available for this assignment yet.</p>}
   {truncated&&<p>Partial list: showing up to 20 practice items and 100 attempts.</p>}
   {items.map(item=><PracticeForm key={item.rubricId+item.rubricVersion+item.itemVersion} item={item} onSaved={()=>{setHistoryOpen(true);void load();}} />)}
   {loaded&&<details open={historyOpen} onToggle={event=>setHistoryOpen(event.currentTarget.open)} className="rounded-lg border border-border">
    <summary className="cursor-pointer rounded-lg p-3 text-sm text-gray-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400">Saved practice attempts · {attempts.length}</summary>
    {!attempts.length?<p className="px-3 pb-3 text-xs text-gray-400">Your submitted practice will appear here.</p>:<ul className="max-h-72 divide-y divide-border overflow-y-auto px-3">{attempts.map(attempt=><li key={attempt.id} className="py-3 text-sm">
     <p className="break-words font-medium">{items.find(item=>item.rubricId===attempt.rubricId)?.title||"Previous practice item"}</p>
     <p className="mt-1 text-xs text-gray-400">{attempt.result.earnedPoints}/{attempt.result.possiblePoints} points · <time dateTime={attempt.createdAt}>{new Date(attempt.createdAt).toLocaleString()}</time> · Provisional</p>
    </li>)}</ul>}
   </details>}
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
 return <form className="rounded-lg border border-border bg-background/40 p-3 space-y-3" onSubmit={event=>{event.preventDefault();void submit();}}>
  {(item.questions.length>1||item.questions[0]?.prompt!==item.title)&&<h4 className="text-sm font-medium">{item.title}</h4>}
  <fieldset disabled={busy}>{item.questions.map(question=><div key={question.criterionId} className="my-3">
   <label className="block">{question.prompt}{question.kind==="choice"?<select aria-label={question.prompt} className="block w-full rounded bg-surface p-2" value={values[question.criterionId]||""} onChange={event=>setValues({...values,[question.criterionId]:event.target.value})}><option value="">Choose an answer</option>{question.options?.map(option=><option key={option.id} value={option.id}>{option.label}</option>)}</select>:<input className="block w-full rounded bg-surface p-2" inputMode="decimal" value={values[question.criterionId]||""} onChange={event=>setValues({...values,[question.criterionId]:event.target.value})} />}</label>
   {question.kind==="numeric"&&<label className="block">Units for {question.prompt}<input className="block w-full rounded bg-surface p-2" maxLength={40} value={units[question.criterionId]||""} onChange={event=>setUnits({...units,[question.criterionId]:event.target.value})} /></label>}
  </div>)}</fieldset>
  <StudyDisclosure title={`Source · ${item.source.documentName} · Page ${item.source.page}`}><blockquote className="text-sm text-gray-300">{item.source.quote}</blockquote><a className="mt-2 inline-block text-xs text-violet-300 underline" href={`${item.source.url}#page=${item.source.page}`} target="_blank" rel="noreferrer">{item.source.documentName} · PDF page {item.source.page}</a></StudyDisclosure>
  <p className="text-xs text-gray-400">Unanswered questions earn zero points. You can edit your answers before submitting.</p>
  <button type="submit" disabled={busy} className="rounded-lg border border-border px-3 py-2 text-sm transition-colors hover:border-violet-400/60 hover:text-violet-200 disabled:opacity-50">{busy?"Saving practice…":"Submit practice"}</button>
  {error&&<p role="alert">{error} Refresh practice if its source or version changed.</p>}
 </form>;
}
