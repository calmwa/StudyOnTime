"use client";
import { useEffect, useState } from "react";

interface ImportStatus {
  moduleDiscovery?: boolean; configured: boolean; connected: boolean; enabled: boolean; status: string;
  lastSyncedAt: number | null; error: string | null;
  materials: { id: string; name: string; status: string; message: string | null; pageCount: number; textPages: number }[];
}
export function StudyImportPanel({ courseId, onSourcesChanged }: { courseId: string; onSourcesChanged: () => void }) {
  const [state, setState] = useState<ImportStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const response = await fetch(`/api/study/imports?course=${encodeURIComponent(courseId)}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Import status unavailable");
        const body = await response.json() as ImportStatus;
        if (!controller.signal.aborted) setState(body);
      } catch { if (!controller.signal.aborted) setNotice("Import status is temporarily unavailable. Your uploaded PDFs still work."); }
      if (!controller.signal.aborted) timer = setTimeout(refresh, 5000);
    };
    void refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [courseId]);
  async function action(action: "enable" | "sync" | "disable") {
    setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/study/imports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ courseId, action }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Import could not start");
      setState(current => current ? { ...current, enabled: action !== "disable", status: body.status } : current);
      setNotice(body.message || (action === "disable" ? "Automatic imports stopped. Canvas sources have been removed from Study Buddy access." : "Import requested. You can continue studying while it runs."));
      onSourcesChanged();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Import unavailable"); }
    finally { setBusy(false); }
  }
  async function refreshModules() {
    setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/study/module-links", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ courseId }) });
      const result = await response.json(); if (!response.ok) throw Error(result.error || "Module discovery unavailable");
      setNotice(`Checked ${result.modules} modules and ${result.pages} pages. Shared-module suggestions are not required reading.`); onSourcesChanged();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Module discovery unavailable"); }
    finally { setBusy(false); }
  }
  return <div className="my-4 rounded border border-border p-3" aria-label="Canvas material imports">
    <h3 className="text-sm font-semibold">Course materials from Canvas</h3>
    {state && <>
      <p className="mt-2 text-xs text-gray-400">{!state.connected ? "Connect this course to Canvas to import its materials." : !state.configured ? "Background imports are not configured yet. You can upload PDFs below." : "Enable imports to prepare accessible course PDFs in the background and check for changes every six hours."}</p>
      <p className="mt-2 text-xs">Status: {state.status}{state.lastSyncedAt ? ` · Last checked ${new Date(state.lastSyncedAt).toLocaleString()}` : ""}</p>
      <div className="mt-2 flex flex-wrap gap-3 text-xs">
        {state.configured && state.connected && <button disabled={busy} onClick={() => void action(state.enabled ? "sync" : "enable")} className="text-violet-300 underline">{state.enabled ? "Check for changes / Retry" : "Enable course imports"}</button>}
        {state.enabled && <button disabled={busy} onClick={() => void action("disable")} className="text-gray-300 underline">Disable imports and Canvas sources</button>}
        {state.moduleDiscovery && state.connected && state.enabled && <button disabled={busy} onClick={refreshModules} className="text-violet-300 underline">Refresh module/page links</button>}
        <button onClick={onSourcesChanged} className="text-violet-300 underline">Refresh available sources</button>
      </div>
      {state.error && <p className="mt-2 text-xs text-amber-300">{state.error}</p>}
      <ul className="mt-3 space-y-2">{state.materials.map(material => <li key={material.id} className="text-xs"><p className="break-words">{material.name} · <strong>{material.status}</strong></p>{material.pageCount > 0 && <p>Readable text: {material.textPages}/{material.pageCount} pages</p>}{material.message && <p className="text-gray-400">{material.message}</p>}</li>)}</ul>
    </>}
    {notice && <p role="status" className="mt-2 text-xs text-amber-200">{notice}</p>}
  </div>;
}
