import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { knowledgeMirrorUnavailable } from "@/lib/knowledge-mirror-release";
import { knowledgeCourseOwned, knowledgeGraph } from "@/lib/knowledge-mirror-store";
import { appendRelationshipFeedback } from "@/lib/knowledge-mirror-feedback";
import { requestBudgetResponse } from "@/lib/request-budget";
import { correctionActions, feedbackActions, previewRelationshipCorrection } from "@/lib/knowledge-mirror-corrections";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export async function POST(request: Request) {
  const paused = knowledgeMirrorUnavailable(); if (paused) return paused;
  try {
    const userId = requireTenantUserId(request), body = await request.json().catch(() => null);
    if (!body || Object.keys(body).sort().join() !== "action,courseId,evidenceId,relationId,requestId" || typeof body.courseId !== "string" || !body.courseId || body.courseId.length > 191 || typeof body.evidenceId !== "string" || !/^[a-f0-9]{64}$/.test(body.evidenceId) || typeof body.relationId !== "string" || !/^[a-f0-9]{64}$/.test(body.relationId) || !feedbackActions.includes(body.action) || typeof body.requestId !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.requestId)) return json({ error: "Choose a course, relationship, feedback action and request identity" }, 400);
    if (!await knowledgeCourseOwned(userId, body.courseId)) return json({ error: "Course unavailable" }, 404);
    const graph = await knowledgeGraph(userId, body.courseId), evidence = graph.evidence.find(item => item.relationId === body.relationId && item.id === body.evidenceId);
    if (!evidence) return json({ error: "Relationship evidence is no longer available" }, 404);
    if (correctionActions.includes(body.action)) {
      const edge = graph.edges.find(item => item.id === body.relationId);
      if (!edge) return json({ error: "Relationship is no longer available" }, 404);
      const preview = previewRelationshipCorrection(edge, body.action, graph.edges, graph.truncated);
      if (preview.error) return json({ error: preview.error }, 409);
    }
    const limited = await requestBudgetResponse(userId, "knowledge"); if (limited) return limited;
    const result = await appendRelationshipFeedback({ userId, courseId: body.courseId, relationId: body.relationId, evidenceId: evidence.id, hash: evidence.hash, requestId: body.requestId, action: body.action });
    return result === "unavailable" ? json({ error: "Source changed. Refresh before reporting." }, 409) : result === "conflict" ? json({ error: "Request identity was already used for another report" }, 409) : json({ status: result });
  } catch (error) { return authErrorResponse(error) || json({ error: "Could not save relationship feedback" }, 503); }
}
