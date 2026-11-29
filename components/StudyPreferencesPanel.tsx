"use client";
import { useEffect, useRef, useState } from "react";
import { DEFAULT_STUDY_PREFERENCES, type StudyAnswerDepth, type StudyPreferences, type StudyPreferencesView } from "@/lib/study-preferences-contract";
const control = "mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-border bg-background p-2 text-base text-gray-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400";
const button = "min-h-11 rounded-lg border border-border px-3 py-2 text-xs text-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400 disabled:opacity-50";
export function StudyPreferencesPanel({ onDefaultDepth }: { onDefaultDepth: (depth: StudyAnswerDepth) => void }) {
  const [view,setView]=useState<StudyPreferencesView|null>(null),[values,setValues]=useState<StudyPreferences>(DEFAULT_STUDY_PREFERENCES);
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const generation=useRef(0);
  function accept(next:StudyPreferencesView) { setView(next);setValues(next.preferences||DEFAULT_STUDY_PREFERENCES);onDefaultDepth((next.preferences||DEFAULT_STUDY_PREFERENCES).defaultDepth); }
  useEffect(()=>{
    const controller=new AbortController(),current=++generation.current;
    fetch('/api/study/preferences',{cache:'no-store',signal:controller.signal}).then(async response=>{const body=await response.json();if(!response.ok)throw Error(body.error||'Preferences unavailable');if(!controller.signal.aborted&&current===generation.current){setView(body);setValues(body.preferences||DEFAULT_STUDY_PREFERENCES);onDefaultDepth((body.preferences||DEFAULT_STUDY_PREFERENCES).defaultDepth);}}).catch(cause=>{if(!controller.signal.aborted&&current===generation.current)setError(cause.message);});
    return ()=>controller.abort();
  },[onDefaultDepth]);
  async function reload() {
    const current=++generation.current;setBusy(true);setError("");setNotice("");
    try {const response=await fetch('/api/study/preferences',{cache:'no-store'}),body=await response.json();if(current!==generation.current)return;if(!response.ok)throw Error(body.error||'Preferences unavailable');accept(body);}
    catch(cause){if(current===generation.current)setError(cause instanceof Error?cause.message:'Preferences unavailable');}
    finally{if(current===generation.current)setBusy(false);}
  }
  async function save(action:'save'|'reset') {
    if(busy||!view)return;setBusy(true);setError("");setNotice("");
    try {const response=await fetch('/api/study/preferences',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,revision:view.revision,...(action==='save'?{preferences:values}:{})})});const body=await response.json();if(!response.ok)throw Error(body.error||'Could not save preferences');accept(body);setNotice(action==='reset'?'Saved defaults reset.':'Study defaults saved.');}
    catch(cause){setError(cause instanceof Error?cause.message:'Could not save preferences');}finally{setBusy(false);}
  }
  return <details className="my-3 min-w-0 rounded-lg border border-border bg-background/40">
    <summary className="min-h-11 cursor-pointer rounded-lg px-3 py-3 text-xs text-gray-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400">Study preferences</summary>
    <div className="space-y-3 border-t border-border p-3 text-xs text-gray-400">
      <p>Defaults for your saved assignment and course study. You can override answer depth for each question. These are your choices about how to receive help.</p>
      <p>Detailed lessons use more of your shared AI allowance.</p>
      {!view&&!error&&<p role="status">Loading study defaults…</p>}
      {view&&<form className="space-y-3" onSubmit={event=>{event.preventDefault();void save('save');}}><fieldset disabled={busy} className="min-w-0 space-y-3">
        <label className="block">Default answer depth<select aria-label="Default answer depth" className={control} value={values.defaultDepth} onChange={event=>setValues({...values,defaultDepth:event.target.value as StudyAnswerDepth})}><option value="quick">Quick answer</option><option value="lesson">Detailed lesson</option></select></label>
        <label className="block">How explanations start<select aria-label="How explanations start" className={control} value={values.explanationStyle} onChange={event=>setValues({...values,explanationStyle:event.target.value as StudyPreferences['explanationStyle']})}><option value="direct">Start with the answer</option><option value="step_by_step">Start with steps</option></select></label>
        <label className="block">Example preference<select aria-label="Example preference" className={control} value={values.examples} onChange={event=>setValues({...values,examples:event.target.value as StudyPreferences['examples']})}><option value="when_useful">Examples when useful</option><option value="prefer_examples">Prefer worked examples</option></select></label>
        <div className="flex flex-wrap gap-2"><button className={button} type="submit">Save study defaults</button><button className={button} type="button" onClick={()=>void save('reset')}>Reset saved defaults</button></div>
      </fieldset></form>}
      <button className={button} type="button" disabled={busy} onClick={()=>void reload()}>Reload saved defaults</button>
      {busy&&<p role="status">Saving or loading defaults…</p>}{error&&<p role="alert" className="text-amber-200">{error}</p>}{notice&&<p role="status" className="text-violet-200">{notice}</p>}
    </div>
  </details>;
}
