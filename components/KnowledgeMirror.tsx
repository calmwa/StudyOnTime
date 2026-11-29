"use client";
import { KnowledgeRelationshipFeedback } from "./KnowledgeRelationshipFeedback";
import { KnowledgeDifficultyControls } from "./KnowledgeDifficultyControls";
import { KnowledgeProfilePanel } from "./KnowledgeProfilePanel";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { knowledgeGraph } from "@/lib/knowledge-mirror-store";
import type { KnowledgeProfile } from "@/lib/knowledge-mirror-profile";
type Graph = Awaited<ReturnType<typeof knowledgeGraph>> & { profile?: KnowledgeProfile };
type Course = { id: string; code: string; name: string; assignments: { id: string; name: string }[] };
const labels: Record<string, string> = { not_assessed: "Not assessed", introduced: "Interaction recorded", practicing: "Practice recorded", demonstrated: "Verified assessment recorded", developing: "Assessment needs review" };
const eventLabels: Record<string, string> = { material_available: "Course material available", asked: "Question asked", explanation_requested: "Explanation or example requested", encountered: "Explicit view recorded", practice_completed: "Practice completed", assessed_correct: "Correct assessment", assessed_incorrect: "Incorrect assessment", self_report_struggling: "Student reported difficulty", self_report_resolved: "Student cleared difficulty report" };
const button = "rounded border border-violet-400 px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 disabled:opacity-50";
export function KnowledgeMirror({ initialCourseId, initialAssignmentId }: { initialCourseId: string; initialAssignmentId: string }) {
  const [coursesLoaded, setCoursesLoaded] = useState(false);
  const [courses, setCourses] = useState<Course[]>([]), [courseId, setCourseId] = useState(initialCourseId), [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/courses", { signal: controller.signal, cache: "no-store" }).then(async response => {
      if (!response.ok) throw new Error("Courses unavailable. Reload to try again.");
      const body = await response.json(); if (controller.signal.aborted) return;
      setCourses(body.courses); setCoursesLoaded(true); if (!initialCourseId) setCourseId(body.courses[0]?.id || "");
    }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [initialCourseId]);
  const course = courses.find(item => item.id === courseId);
  return <main className="min-h-screen p-4 text-gray-100 md:p-8">
    <Link href="/" className="text-blue-300 underline">Back to dashboard</Link>
    <h1 className="mt-4 text-2xl font-semibold">Knowledge Mirror</h1>
    <p className="my-3 text-sm text-gray-400">Explore concepts from your course material. Connections are unreviewed candidates. Interactions do not establish understanding.</p>
    {error && <p role="alert">{error}</p>}
    <label className="block">Course<select className="mt-2 block w-full max-w-full rounded border border-border bg-surface p-2" disabled={!coursesLoaded} value={courseId} onChange={event => setCourseId(event.target.value)}><option value="">Choose a course</option>{courses.map(course => <option key={course.id} value={course.id}>{course.code} — {course.name}</option>)}</select></label>
    {course ? <CourseGraph key={course.id} course={course} initialAssignmentId={initialAssignmentId} /> : !error && <p role="status" className="mt-4">{!coursesLoaded ? "Loading courses…" : courses.length ? "Choose an available course." : "No visible courses are available. Return to the dashboard to review your courses."}</p>}
  </main>;
}
function CourseGraph({ course, initialAssignmentId }: { course: Course; initialAssignmentId: string }) {
  const [graph, setGraph] = useState<Graph | null>(null), [error, setError] = useState(""), [refresh, setRefresh] = useState(0), [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(""), [search, setSearch] = useState(""), [view, setView] = useState("list"), [page, setPage] = useState(0);
  const [assignmentId, setAssignmentId] = useState(course.assignments.some(assignment => assignment.id === initialAssignmentId) ? initialAssignmentId : "");
  const detailsRef = useRef<HTMLElement>(null);
  useEffect(() => { if (selectedId) detailsRef.current?.focus(); }, [selectedId]);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/knowledge-mirror/graph?${new URLSearchParams({ courseId: course.id })}`, { signal: controller.signal, cache: "no-store" }).then(async response => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Graph unavailable");
      if (controller.signal.aborted) return;
      setGraph(body); setLoading(false);
    }).catch(error => { if (!controller.signal.aborted) { setGraph(null); setError(error.message); setLoading(false); } });
    return () => controller.abort();
  }, [course.id, refresh]);
  function reload(keepSelection = false) { setGraph(null); if (!keepSelection) setSelectedId(""); setPage(0); setLoading(true); setError(""); setRefresh(value => value + 1); }
  const nodes = graph?.nodes.filter(node => node.name.toLocaleLowerCase().includes(search.toLocaleLowerCase())) || [];
  const visible = nodes.slice(page * 40, page * 40 + 40), selected = graph?.nodes.find(node => node.id === selectedId);
  const positions = new Map(visible.map((node, index) => [node.id, { x: 110 + index % 5 * 200, y: 60 + Math.floor(index / 5) * 100 }]));
  return <>
    <div className="my-4 flex flex-wrap items-center gap-3"><button className={button} onClick={() => reload()}>Refresh graph</button><p className="text-xs text-gray-400">Snapshot of currently accessible evidence. Refresh after changing sources.</p></div>
    {loading && <p role="status">Loading concepts…</p>}
    {error && <p role="alert">{error}. Refresh to try again.</p>}
    {graph && <>
      {graph.profile ? <KnowledgeProfilePanel key={refresh} profile={graph.profile} evidence={graph.evidence} onInspect={id => { setSearch(""); setSelectedId(id); }} /> : <p role="status">Practice summary unavailable. Refresh to try again.</p>}
      <p className="my-2 text-sm text-gray-400">{graph.coverage}</p>
      {graph.truncated && <p role="status" className="my-2 text-amber-200">Partial graph: the course exceeds the current display or history limits.</p>}
      {!graph.nodes.length ? <p role="status">No source-backed concepts are available yet. Enable extraction in an assignment’s Sources panel or check material preparation.</p> : <>
        <label className="block my-4">Find a concept<input className="mt-2 block w-full rounded border border-border bg-surface p-2" value={search} onChange={event => { setSearch(event.target.value); setPage(0); setSelectedId(""); }} /></label>
        <div className="flex gap-3" aria-label="Concept display"><button className={button} aria-pressed={view === "list"} onClick={() => setView("list")}>List view</button><button className={button} aria-pressed={view === "graph"} onClick={() => setView("graph")}>Graph view</button></div>
        <p role="status" className="my-3 text-sm">{nodes.length} {nodes.length === 1 ? "concept" : "concepts"} · Showing {visible.length ? page * 40 + 1 : 0}–{page * 40 + visible.length}</p>
        {view === "graph" && <div className="max-w-full overflow-auto rounded-xl border border-border my-4"><svg role="group" aria-label="Concept relationships. Use the concept buttons below to inspect each node." viewBox={`0 0 1100 ${Math.max(180, Math.ceil(visible.length / 5) * 100 + 30)}`} className="min-w-[1100px] w-full">
          <title>Course concept relationships</title>
          <defs><marker id="knowledge-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#a78bfa" /></marker></defs>
          {graph.edges.filter(edge => positions.has(edge.from) && positions.has(edge.to)).map(edge => {
            const from = positions.get(edge.from)!, to = positions.get(edge.to)!, dx = to.x - from.x, dy = to.y - from.y;
            const inset = Math.min(dx ? 94 / Math.abs(dx) : Infinity, dy ? 25 / Math.abs(dy) : Infinity);
            return <line key={edge.id} x1={from.x + dx * inset} y1={from.y + dy * inset} x2={to.x - dx * inset} y2={to.y - dy * inset} stroke="#a78bfa" strokeOpacity="0.7" markerEnd={edge.type === "related_to" ? undefined : "url(#knowledge-arrow)"} />;
          })}
          {visible.map(node => { const position = positions.get(node.id)!; return <g key={node.id} role="button" tabIndex={0} aria-label={`Inspect ${node.name}`} aria-pressed={node.id === selectedId} onClick={() => setSelectedId(node.id)} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedId(node.id); } }} className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"><rect x={position.x - 92} y={position.y - 23} width="184" height="46" rx="10" fill={node.id === selectedId ? "#5b21b6" : "#1f2937"} stroke="#a78bfa" /><text x={position.x} y={position.y + 5} textAnchor="middle" fill="white" fontSize="13">{node.name.length > 22 ? node.name.slice(0, 21) + "…" : node.name}</text></g>; })}
        </svg></div>}
        {view === "graph" && <p className="text-xs text-gray-400">Scroll the diagram horizontally on smaller screens. Connections within this page are shown; inspect a concept for its other relationships.</p>}
        <ul aria-label="Course concepts" className="my-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{visible.map(node => <li key={node.id}><button className={`${button} w-full text-left break-words ${node.id === selectedId ? "bg-violet-900" : "bg-surface"}`} aria-pressed={node.id === selectedId} onClick={() => setSelectedId(node.id)}>{node.name}<span className="block text-xs text-gray-300">{labels[node.progress.status] || "Not assessed"}</span></button></li>)}</ul>
        {!nodes.length && <p role="status">No concepts match your search.</p>}
        <div className="flex gap-3"><button className={button} disabled={page === 0} onClick={() => setPage(value => value - 1)}>Previous concepts</button><button className={button} disabled={(page + 1) * 40 >= nodes.length} onClick={() => setPage(value => value + 1)}>Next concepts</button></div>
      </>}
      {selected && <section ref={detailsRef} tabIndex={-1} aria-label="Concept details" className="my-6 rounded-xl border border-violet-400 p-4 space-y-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300">
        <h2 className="text-xl font-semibold break-words">{selected.name}</h2><p>{selected.progress.reason}</p>
        <h3 className="font-semibold">Source evidence</h3>
        {graph.evidence.filter(item => item.conceptId === selected.id).map(item => <blockquote key={item.id} className="border-l-2 border-violet-400 pl-3 break-words"><p className="text-xs text-gray-400">{item.documentName} · PDF page {item.page}</p><p>{item.quote}</p><a className="text-blue-300 underline" href={`${item.sourceUrl}#page=${item.page}`} target="_blank" rel="noreferrer">Open PDF page {item.page}</a><p className="text-xs text-gray-400">Model confidence: {item.confidence} · Self-reported, uncalibrated</p></blockquote>)}
        <h3 className="font-semibold">Relationships · unreviewed</h3>
        <ul className="space-y-2">{graph.edges.filter(edge => edge.from === selected.id || edge.to === selected.id).map(edge => <li key={edge.id}><span>{graph.nodes.find(node => node.id === edge.from)?.name} → {edge.type.replaceAll("_", " ")} → {graph.nodes.find(node => node.id === edge.to)?.name}</span>{graph.evidence.filter(item => item.relationId === edge.id).map(item => <blockquote key={item.id} className="ml-3 text-sm"><p className="text-xs text-gray-400">{item.documentName} · PDF page {item.page}</p><p>{item.quote}</p><a className="text-blue-300 underline" href={`${item.sourceUrl}#page=${item.page}`} target="_blank" rel="noreferrer">Relationship evidence · PDF page {item.page}</a></blockquote>)}{graph.evidence.filter(item => item.relationId === edge.id).slice(0,1).map(item => <KnowledgeRelationshipFeedback key={item.id} courseId={course.id} relationId={edge.id} evidenceId={item.id} edge={edge} edges={graph.edges} names={Object.fromEntries(graph.nodes.map(node => [node.id,node.name]))} truncated={graph.truncated} history={(graph.relationshipFeedback || []).filter(row => row.relationId === edge.id)} onSaved={() => reload(true)} />)}</li>)}</ul>
        <KnowledgeDifficultyControls key={selected.id} courseId={course.id} conceptId={selected.id} onSaved={() => reload(true)} />
        <h3 className="font-semibold">Recorded history</h3><ul className="space-y-2 text-sm">{graph.events.filter(event => event.conceptId === selected.id).map(event => <li key={event.id}>{eventLabels[event.kind] || "Recorded interaction"} · <time dateTime={event.occurredAt}>{new Date(event.occurredAt).toLocaleString()}</time>{event.verified ? " · Verified assessment evidence" : " · Does not verify understanding"}</li>)}</ul>
        <label className="block">Study with assignment<select className="mt-2 block w-full max-w-full rounded border border-border bg-surface p-2" value={assignmentId} onChange={event => setAssignmentId(event.target.value)}><option value="">Choose an assignment</option>{course.assignments.map(assignment => <option key={assignment.id} value={assignment.id}>{assignment.name}</option>)}</select></label>
        {assignmentId ? <Link className="inline-block text-blue-300 underline" href={`/study?${new URLSearchParams({ assignment: assignmentId, concept: selected.id })}`}>Study this concept</Link> : <p className="text-sm text-gray-400">Choose an assignment to continue in Study Buddy.</p>}
      </section>}
    </>}
  </>;
}
