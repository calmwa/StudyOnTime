"use client";
import { useEffect, useRef, useState } from "react";
import type { StudyCitation } from "@/lib/study-workspace";

export function StudyPdfViewer({ citation, focusRequest = 0 }: { citation: StudyCitation; focusRequest?: number }) {
  const preview = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [pageText, setPageText] = useState("");
  const [status, setStatus] = useState("Loading page…");
  useEffect(() => { preview.current?.focus(); }, [focusRequest]);
  useEffect(() => {
    let cancelled = false;
    let task: { destroy: () => Promise<void> } | undefined;
    const controller = new AbortController();
    (async () => {
      const response = await fetch(`/api/study/source?${new URLSearchParams({ id: citation.documentId, hash: citation.hash, page: String(citation.page) })}`, { signal: controller.signal });
      if (!response.ok) throw new Error("This source is unavailable. Reload the workspace to check its status.");
      const data = new Uint8Array(await response.arrayBuffer());
      const pdf = await import("pdfjs-dist");
      if (cancelled) return;
      pdf.GlobalWorkerOptions.workerSrc = "/api/study/pdf-worker";
      const loading = pdf.getDocument({ data, useWasm: false });
      task = loading;
      const document = await loading.promise;
      const page = await document.getPage(citation.page);
      if (cancelled || !canvas.current) return;
      const natural = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(1.5, 1600 / Math.max(natural.width, natural.height)) });
      canvas.current.width = viewport.width;
      canvas.current.height = viewport.height;
      await page.render({ canvas: canvas.current, viewport }).promise;
      const text = await page.getTextContent();
      if (!cancelled) {
        setPageText(text.items.map(item => "str" in item ? item.str : "").join(" "));
        setStatus("");
      }
    })().catch(error => { if (!cancelled) setStatus(error instanceof Error ? error.message : "Page unavailable"); });
    return () => { cancelled = true; controller.abort(); void task?.destroy(); };
  }, [citation.documentId, citation.hash, citation.page]);
  return <div ref={preview} role="region" aria-label="Source preview" tabIndex={-1} className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"><p className="mb-3 text-sm">{citation.name} · Page {citation.page}</p>{status && <p role="status" className="mb-3 text-sm text-gray-400">{status}</p>}<canvas ref={canvas} role="img" aria-label={`${citation.name}, page ${citation.page}`} className={`w-full rounded bg-white ${status ? "hidden" : ""}`} />{pageText && <details className="mt-3 text-sm"><summary className="cursor-pointer">Page text</summary><p className="mt-2 whitespace-pre-wrap">{pageText}</p></details>}</div>;
}
