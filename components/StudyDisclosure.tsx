import type { ReactNode } from "react";
import { safeStudyWebUrl, type StudyWebCitation } from "@/lib/study-research-contract";

export function StudyDisclosure({ title, children, id, initiallyOpen = false }: { title: string; children: ReactNode; id?: string; initiallyOpen?: boolean }) {
  return <details id={id} open={initiallyOpen} className="my-3 min-w-0 rounded-lg border border-border bg-background/40 text-sm">
    <summary className="cursor-pointer rounded-lg px-3 py-2.5 text-gray-300 transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400">{title}</summary>
    <div className="min-w-0 break-words border-t border-border px-3 py-3 leading-relaxed">{children}</div>
  </details>;
}

export function StudyInlineText({ text, webCitations = [] }: { text: string; webCitations?: StudyWebCitation[] }) {
  return <>{text.split(/(\[Web \d+\])/g).map((part, index) => {
    const match = /^\[Web (\d+)\]$/.exec(part), source = match ? webCitations[Number(match[1]) - 1] : undefined;
    const url = source && safeStudyWebUrl(source.url);
    return url ? <a key={index} href={url} target="_blank" rel="noopener noreferrer" aria-label={`Web source ${match![1]}: ${source!.title}`} title={source!.title} className="text-violet-300 underline decoration-violet-400/50 underline-offset-2">{part}</a> : part;
  })}</>;
}

export function StudyLongText({ text, title = "Read full text", webCitations }: { text: string; title?: string; webCitations?: StudyWebCitation[] }) {
  if (text.length <= 360 && text.split("\n").length <= 8) return <p className="whitespace-pre-wrap break-words text-sm leading-relaxed"><StudyInlineText text={text} webCitations={webCitations} /></p>;
  return <><p className="break-words text-sm leading-relaxed"><StudyInlineText text={text.replace(/\s+/g, " ").slice(0, 180).trimEnd()+"…"} webCitations={webCitations} /></p><StudyDisclosure title={title}><p className="whitespace-pre-wrap break-words text-sm"><StudyInlineText text={text} webCitations={webCitations} /></p></StudyDisclosure></>;
}
