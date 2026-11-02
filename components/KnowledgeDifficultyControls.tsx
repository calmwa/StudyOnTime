"use client";
import { useRef, useState } from "react";
export function KnowledgeDifficultyControls({ courseId, conceptId, onSaved }: { courseId: string; conceptId: string; onSaved: () => void }) {
  const pending = useRef<{ action: string; id: string } | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function report(action: "struggling" | "clear") {
    if (busy) return;
    if (pending.current?.action !== action) pending.current = { action, id: crypto.randomUUID() };
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/knowledge-mirror/review-signals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ courseId, conceptId, action, requestId: pending.current!.id }) });
      const body = await response.json(); if (!response.ok) throw new Error(body.error || "Could not save report");
      pending.current = null; onSaved();
    } catch (error) { setError(error instanceof Error ? error.message : "Could not save report"); }
    finally { setBusy(false); }
  }
  return <section aria-label="Your difficulty report" className="rounded border border-border p-3 space-y-2">
    <h3 className="font-semibold">Would you like more support here?</h3>
    <p className="text-sm text-gray-400">Your report can suggest review for relevant assignments. It does not assess understanding. Clearing a report keeps its history and does not change assessment results.</p>
    <div className="flex flex-wrap gap-3"><button type="button" disabled={busy} onClick={() => void report("struggling")} className="rounded border border-violet-400 px-3 py-2 text-sm disabled:opacity-50">I’m finding this difficult</button><button type="button" disabled={busy} onClick={() => void report("clear")} className="rounded border border-violet-400 px-3 py-2 text-sm disabled:opacity-50">Clear my difficulty report</button></div>
    {busy && <p role="status">Saving report…</p>}{error && <p role="alert">{error} Retry the same action to save it.</p>}
  </section>;
}
