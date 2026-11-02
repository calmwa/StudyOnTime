import { requireTenantUserId, authErrorResponse } from "@/lib/auth";
import { knowledgeMirrorUnavailable } from "@/lib/knowledge-mirror-release";
import { knowledgeCourseOwned, knowledgeGraph } from "@/lib/knowledge-mirror-store";
import { studyContext } from "@/lib/study-workspace";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(request: Request) {
  const paused = knowledgeMirrorUnavailable(); if (paused) return paused;
  try {
    const userId = requireTenantUserId(request), params = new URL(request.url).searchParams;
    const assignmentId = params.get("assignmentId"), conceptId = params.get("conceptId");
    if (!assignmentId || assignmentId.length > 191 || !conceptId || !/^[a-f0-9]{64}$/.test(conceptId) || params.getAll("assignmentId").length !== 1 || params.getAll("conceptId").length !== 1 || [...params.keys()].some(key => !["assignmentId", "conceptId"].includes(key))) return json({ error: "Choose one assignment and concept" }, 400);
    const context = await studyContext(userId, assignmentId);
    if (!context || !await knowledgeCourseOwned(userId, context.assignment.courseId)) return json({ error: "Assignment unavailable" }, 404);
    const graph = await knowledgeGraph(userId, context.assignment.courseId), concept = graph.nodes.find(node => node.id === conceptId);
    if (!concept) return json({ error: "Concept is no longer available for this course" }, 404);
    const sourceIds = new Set(graph.evidence.filter(item => item.conceptId === conceptId && context.sources.some(source => source.id === item.documentId && source.hash === item.hash)).map(item => item.documentId));
    return json({ assignmentId, conceptId, name: concept.name, question: `Explain ${concept.name} using the selected course material and how it relates to this assignment.`, sources: context.sources.filter(source => sourceIds.has(source.id)).map(({ id, hash, name }) => ({ id, hash, name })) });
  } catch (error) { return authErrorResponse(error) || json({ error: "Concept handoff unavailable" }, 503); }
}
