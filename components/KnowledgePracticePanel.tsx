"use client";
import { useRef, useState } from "react";
import { PracticeWorkEditor } from "./PracticeWorkEditor";
import { StudyDisclosure } from "./StudyDisclosure";
interface Item {rubricId:string;rubricVersion:string;itemVersion:string;title:string;questions:{criterionId:string;prompt:string;kind:"choice"|"numeric";options?:{id:string;label:string}[]}[];source:{documentName:string;page:number;quote:string;url:string}}
interface Attempt {id:string;rubricId:string;correctionOf?:string|null;response?:{answers:{criterionId:string;value:string|number;unit?:string}[]};result:{score:number;earnedPoints:number;possiblePoints:number;criteria?:{criterionId:string}[]};createdAt:string}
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
     <PracticeWorkEditor attemptId={attempt.id} criteria={(attempt.result.criteria||[]).map(criterion=>({id:criterion.criterionId,label:items.find(item=>item.rubricId===attempt.rubricId)?.questions.find(question=>question.criterionId===criterion.criterionId)?.prompt||criterion.criterionId}))} priorAttempts={attempts.filter(prior=>prior.id!==attempt.id&&Date.parse(prior.createdAt)<Date.parse(attempt.createdAt)).map(prior=>({id:prior.id,label:`${items.find(item=>item.rubricId===prior.rubricId)?.title||"Previous practice"} · ${new Date(prior.createdAt).toLocaleString()} · ${prior.id.slice(0,8)}`}))} />
     {attempt.correctionOf&&<p className="mt-1 text-xs text-gray-400">Corrected student entry · not a new verified independent attempt.</p>}
     <PracticeAttemptActions attempt={attempt} item={items.find(item=>item.rubricId===attempt.rubricId)} onSaved={()=>{setHistoryOpen(true);void load();}} />
    </li>)}</ul>}
    <PracticeArchive assignmentId={assignmentId} onSaved={()=>{setHistoryOpen(true);void load();}} />
   </details>}
  </>}
 </section>;
}
function PracticeForm({item,onSaved,correcting,initialAnswers=[]}:{item:Item;onSaved:()=>void;correcting?:{attemptId:string;revision:number};initialAnswers?:{criterionId:string;value:string|number;unit?:string}[]}) {
 const [values,setValues]=useState<Record<string,string>>(()=>Object.fromEntries(initialAnswers.map(answer=>[answer.criterionId,String(answer.value)]))),[units,setUnits]=useState<Record<string,string>>(()=>Object.fromEntries(initialAnswers.map(answer=>[answer.criterionId,answer.unit||""]))),[busy,setBusy]=useState(false),[error,setError]=useState("");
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
   const payload={rubricId:item.rubricId,response:{...response,requestId:pending.current!.id},...(correcting?{action:"correct",attemptId:correcting.attemptId,revision:correcting.revision}:{})};
   const reply=await fetch(correcting?"/api/knowledge-mirror/practice/attempt":"/api/knowledge-mirror/practice",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
   const body=await reply.json();if(!reply.ok)throw new Error(body.error||(body.reason?`Practice deferred: ${body.reason}`:"Could not save practice"));
   pending.current=null;onSaved();
  }catch(error){setError(error instanceof Error?error.message:"Could not save practice");}finally{setBusy(false);}
 }
 return <form aria-label={correcting?"Correct saved practice response":undefined} className="rounded-lg border border-border bg-background/40 p-3 space-y-3" onSubmit={event=>{event.preventDefault();void submit();}}>
  {(item.questions.length>1||item.questions[0]?.prompt!==item.title)&&<h4 className="text-sm font-medium">{item.title}</h4>}
  <fieldset disabled={busy}>{item.questions.map(question=><div key={question.criterionId} className="my-3">
   <label className="block">{question.prompt}{question.kind==="choice"?<select aria-label={question.prompt} className="block w-full rounded bg-surface p-2" value={values[question.criterionId]||""} onChange={event=>setValues({...values,[question.criterionId]:event.target.value})}><option value="">Choose an answer</option>{question.options?.map(option=><option key={option.id} value={option.id}>{option.label}</option>)}</select>:<input className="block w-full rounded bg-surface p-2" inputMode="decimal" value={values[question.criterionId]||""} onChange={event=>setValues({...values,[question.criterionId]:event.target.value})} />}</label>
   {question.kind==="numeric"&&<label className="block">Units for {question.prompt}<input className="block w-full rounded bg-surface p-2" maxLength={40} value={units[question.criterionId]||""} onChange={event=>setUnits({...units,[question.criterionId]:event.target.value})} /></label>}
  </div>)}</fieldset>
  <StudyDisclosure title={`Source · ${item.source.documentName} · Page ${item.source.page}`}><blockquote className="text-sm text-gray-300">{item.source.quote}</blockquote><a className="mt-2 inline-block text-xs text-violet-300 underline" href={`${item.source.url}#page=${item.source.page}`} target="_blank" rel="noreferrer">{item.source.documentName} · PDF page {item.source.page}</a></StudyDisclosure>
  <p className="text-xs text-gray-400">Unanswered questions earn zero points. You can edit your answers before submitting.</p>
  <button type="submit" disabled={busy} className="rounded-lg border border-border px-3 py-2 text-sm transition-colors hover:border-violet-400/60 hover:text-violet-200 disabled:opacity-50">{busy?"Saving practice…":correcting?"Save corrected response":"Submit practice"}</button>
  {error&&<p role="alert">{error} Refresh practice if its source or version changed.</p>}
 </form>;
}

function PracticeAttemptActions({attempt,item,onSaved}:{attempt:Pick<Attempt,"id"|"response">;item:Item|undefined;onSaved:()=>void}) {
 const [control,setControl]=useState<{revision:number;state:string}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[editing,setEditing]=useState(false),[confirm,setConfirm]=useState(false);
 const pending=useRef<{key:string;id:string}|null>(null),inFlight=useRef(false);
 const button="min-h-11 rounded-lg border border-border px-3 py-2 text-xs text-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400 disabled:opacity-50";
 async function load(){
  if(inFlight.current)return;inFlight.current=true;setBusy(true);setError("");
  try{const reply=await fetch(`/api/knowledge-mirror/practice/attempt?${new URLSearchParams({attemptId:attempt.id})}`,{cache:"no-store"});const body=await reply.json();if(!reply.ok)throw Error(body.error||"Attempt controls unavailable");setControl(body);}
  catch(cause){setError(cause instanceof Error?cause.message:"Attempt controls unavailable");}finally{inFlight.current=false;setBusy(false);}
 }
 async function remove(){
  if(!control||inFlight.current)return;const key=JSON.stringify([attempt.id,control.revision]);if(pending.current?.key!==key)pending.current={key,id:crypto.randomUUID()};
  inFlight.current=true;setBusy(true);setError("");
  try{const reply=await fetch("/api/knowledge-mirror/practice/attempt",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"remove",attemptId:attempt.id,revision:control.revision,requestId:pending.current.id})});const body=await reply.json();if(!reply.ok)throw Error(body.error||"Could not remove attempt");pending.current=null;onSaved();}
  catch(cause){setError(cause instanceof Error?cause.message:"Could not remove attempt");}finally{inFlight.current=false;setBusy(false);}
 }
 return <details className="mt-3 min-w-0 rounded-lg border border-border" onToggle={event=>{if(event.currentTarget.open&&!control&&!busy)void load();}}>
  <summary className="min-h-11 cursor-pointer p-3 text-xs text-gray-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400">Correct or remove this attempt</summary>
  <div className="min-w-0 space-y-3 p-3 text-xs text-gray-400"><p>Correct a recording mistake by saving a replacement response. The original stays immutable and is excluded from current learning evidence. Removing an attempt purges its answers and work. Canvas grades are unchanged.</p>
   {busy&&<p role="status">Updating attempt…</p>}{error&&<p role="alert">{error}</p>}
   <button type="button" className={button} disabled={busy} onClick={()=>void load()}>Reload attempt controls</button>
   {control?.state==="active"&&<>
    <button type="button" className={button} disabled={busy||!item} onClick={()=>setEditing(value=>!value)}>Correct recorded response</button>
    {!item&&<p>A current reviewed question is required to enter a correction.</p>}
    {editing&&item&&<><p>Enter the response you meant to record. This is a correction after submission, not new verified independent practice. Work/help starts unknown on the replacement.</p><PracticeForm item={item} initialAnswers={attempt.response?.answers} correcting={{attemptId:attempt.id,revision:control.revision}} onSaved={onSaved}/></>}
   </>}
   {control&&control.state!=="removed"&&<button type="button" className={button} disabled={busy} onClick={()=>setConfirm(true)}>Remove this attempt</button>}
   {control?.state==="superseded"&&<p>This original entry was corrected and is excluded from current learning evidence.</p>}
   {control?.state==="removed"&&<p>This attempt was removed. Refresh practice to see current evidence.</p>}
   {confirm&&control&&<div className="space-y-2"><p>Remove the recorded response and its saved work? It will no longer inform practice history or tutoring.</p><button type="button" className={button} disabled={busy} onClick={()=>void remove()}>Confirm removal of attempt</button><button type="button" className={button} disabled={busy} onClick={()=>setConfirm(false)}>Cancel attempt removal</button></div>}
  </div>
 </details>;
}

function PracticeArchive({assignmentId,onSaved}:{assignmentId:string;onSaved:()=>void}) {
 const [view,setView]=useState<{changes:{id:string;revision:number;state:string}[];originals:Attempt[];truncated:boolean}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const inFlight=useRef(false);
 async function load(){
  if(inFlight.current)return;inFlight.current=true;setBusy(true);setError("");
  try{const reply=await fetch(`/api/knowledge-mirror/practice/attempt?${new URLSearchParams({assignmentId})}`,{cache:"no-store"});const body=await reply.json();if(!reply.ok)throw Error(body.error||"Changed entries unavailable");setView(body);}
  catch(cause){setError(cause instanceof Error?cause.message:"Changed entries unavailable");}finally{inFlight.current=false;setBusy(false);}
 }
 return <details className="m-3 min-w-0 rounded-lg border border-border" onToggle={event=>{if(event.currentTarget.open&&!view&&!busy)void load();}}>
  <summary className="min-h-11 cursor-pointer p-3 text-xs text-gray-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400">Earlier corrected or removed entries</summary>
  <div className="min-w-0 space-y-3 p-3 text-xs text-gray-400"><p>These entries do not inform current practice progress or tutoring. Removed responses/work are purged; only a content-free retry marker remains. Retained originals can be removed here.</p>
   <button type="button" className="min-h-11 rounded-lg border border-border px-3 py-2 text-violet-200 disabled:opacity-50" disabled={busy} onClick={()=>void load()}>Reload changed entries</button>
   {busy&&<p role="status">Loading changed entries…</p>}{error&&<p role="alert">{error}</p>}
   {view&&!view.changes.length&&<p>No corrected or removed entries.</p>}{view?.truncated&&<p>This is a bounded change-history window.</p>}
   {view?.changes.map(change=>{const original=view.originals.find(attempt=>attempt.id===change.id);return <div key={change.id} className="min-w-0 rounded-lg border border-border p-3">
    <p>{change.state==="removed"?"Removed response and work":"Corrected original entry"} · revision {change.revision}</p>
    {original?<><p>{original.result.earnedPoints}/{original.result.possiblePoints} original provisional points · {new Date(original.createdAt).toLocaleString()}</p><PracticeAttemptActions attempt={original} item={undefined} onSaved={onSaved}/></>:change.state!=="removed"&&<><p>Original content is not currently available under its source permissions.</p><PracticeAttemptActions attempt={{id:change.id}} item={undefined} onSaved={onSaved}/></>}
   </div>;})}
  </div>
 </details>;
}
