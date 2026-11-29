"use client";
import { useState } from "react";
import type { KnowledgeProfile, KnowledgeProfileCategory } from "@/lib/knowledge-mirror-profile";

const groups: { category: KnowledgeProfileCategory; title: string; empty: string }[] = [
  { category: "practice_strength", title: "Strengths in practice", empty: "No provisional strengths yet. Three distinct, fully answered items with full marks are needed." },
  { category: "review", title: "Areas to review", empty: "No recent practice mistakes or active difficulty reports in this snapshot." },
  { category: "building_evidence", title: "Building evidence", empty: "No concepts with limited or incomplete practice evidence." },
  { category: "not_assessed", title: "Not yet assessed", empty: "Every displayed concept has some practice evidence or a difficulty report." },
];
type Source = { id: string; conceptId: string | null; sourceUrl: string; page: number; documentName: string };
export function KnowledgeProfilePanel({ profile, evidence, onInspect }: {
  profile: KnowledgeProfile; evidence: Source[]; onInspect: (conceptId: string) => void;
}) {
  const [expanded, setExpanded] = useState<KnowledgeProfileCategory[]>([]);
  return <section aria-label="Strengths and areas to review" className="my-6 space-y-4">
    <h2 className="text-xl font-semibold">Your strengths and areas to review</h2>
    <p className="text-sm text-gray-300">Provisional signals from reviewed practice and your difficulty reports. They describe recorded practice, not a mastery score or course grade.</p>
    <details className="text-sm text-gray-300"><summary className="cursor-pointer">How these signals are calculated</summary>
      <p className="mt-2">For each concept, we use the latest attempt on each distinct item, then the three most recent fully answered items. Full marks on all three highlight a practice strength. Losing points on the latest item suggests review. Skipped parts and repeated attempts on the same item do not add evidence of a strength. Questions, source views and study time do not establish understanding.</p>
    </details>
    {profile.truncated && <p role="status" className="text-sm text-amber-200">Partial profile: based on the currently displayed concepts and at most 100 recent course practice attempts. This does not cover the whole course.</p>}
    <div className="grid gap-4 md:grid-cols-2">{groups.map(group => {
      const items = profile.concepts.filter(row => row.category === group.category);
      const isExpanded = expanded.includes(group.category);
      return <section key={group.category} aria-label={group.title} className="min-w-0 rounded-xl border border-border p-4">
        <h3 className="font-semibold">{group.title} · {items.length}</h3>
        {!items.length ? <p className="mt-2 text-sm text-gray-400">{group.empty}</p> : <ul className="mt-3 space-y-4">{(isExpanded ? items : items.slice(0, 6)).map(item => {
          const source = evidence.find(row => row.conceptId === item.conceptId && item.practiceEvidence[0]?.evidenceIds.includes(row.id))
            || evidence.find(row => row.conceptId === item.conceptId);
          return <li key={item.conceptId} className="space-y-1 break-words">
            <button className="text-left text-blue-300 underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300" onClick={() => onInspect(item.conceptId)} aria-label={`Inspect practice evidence for ${item.name}`}>{item.name}</button>
            {item.reportedDifficulty && <p className="text-sm text-amber-200">You reported difficulty. This is your self-report, separate from practice results.{item.selfReportOccurredAt && <> <time dateTime={item.selfReportOccurredAt}>{new Date(item.selfReportOccurredAt).toLocaleString()}</time></>}</p>}
            <p className="text-sm">{item.reason}</p>
            {item.recentItems > 0 && <p className="text-xs text-gray-400">Full marks on {item.recentCorrectItems} of {item.recentItems} most recent distinct, fully answered items.</p>}
            {item.incompleteItems > 0 && <p className="text-xs text-gray-400">{item.incompleteItems} incomplete {item.incompleteItems === 1 ? "item" : "items"}; skipped parts are not counted as mistakes.</p>}
            {item.latestPracticeAt && <p className="text-xs text-gray-400">Latest included practice: <time dateTime={item.latestPracticeAt}>{new Date(item.latestPracticeAt).toLocaleString()}</time></p>}
            {source && <a className="inline-block text-sm text-blue-300 underline" href={`${source.sourceUrl}#page=${source.page}`} target="_blank" rel="noreferrer">{source.documentName} · PDF page {source.page}</a>}
          </li>;
        })}</ul>}
        {items.length > 6 && <button className="mt-3 text-sm text-blue-300 underline" aria-expanded={isExpanded} onClick={() => setExpanded(value => isExpanded ? value.filter(category => category !== group.category) : [...value, group.category])}>{isExpanded ? "Show fewer" : `Show all ${items.length}`} · {group.title}</button>}
      </section>;
    })}</div>
  </section>;
}
