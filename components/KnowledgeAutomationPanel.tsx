"use client";
import { useEffect, useState } from "react";
type Status = { courseId: string; enabled: boolean; configured: boolean; coverage: string };
export function KnowledgeAutomationPanel({ courseId }: { courseId: string }) {
  const [status, setStatus] = useState<Status | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/knowledge-mirror/automation?${new URLSearchParams({ courseId })}`, { signal: controller.signal }).then(async response => {
      if (response.ok) setStatus(await response.json());
    }).catch(() => {});
    return () => controller.abort();
  }, [courseId]);
  if (status?.courseId !== courseId) return null;
  async function toggle() {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/knowledge-mirror/automation", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ courseId, enabled: !status!.enabled }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not update automation");
      setStatus(body);
    } catch (error) { setError(error instanceof Error ? error.message : "Could not update automation"); }
    finally { setBusy(false); }
  }
  return <section className="rounded-lg border p-3 space-y-2" aria-label="Knowledge Mirror automation">
    <p className="font-medium">Automatic concept extraction</p>
    <p className="text-sm">{status.coverage}</p>
    <p className="text-sm">Stopping keeps saved concepts and stops future extraction.</p>
    <button type="button" disabled={busy || (!status.enabled && !status.configured)} onClick={toggle}>{busy ? "Saving…" : status.enabled ? "Stop automatic extraction" : "Enable automatic extraction"}</button>
    {error && <p role="alert">{error}</p>}
  </section>;
}
