import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { knowledgeMirrorUnavailable } from "@/lib/knowledge-mirror-release";
import { knowledgeCourseOwned, knowledgeGraph } from "@/lib/knowledge-mirror-store";
import { appendKnowledgeSignal } from "@/lib/knowledge-mirror-signals";
import { requestBudgetResponse } from "@/lib/request-budget";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export async function POST(request: Request) {
  const paused = knowledgeMirrorUnavailable(); if (paused) return paused;
  try {
    const userId = requireTenantUserId(request), body = await request.json().catch(() => null);
    if (!body || Object.keys(body).sort().join() !== "action,conceptId,courseId,requestId" || typeof body.courseId !== "string" || !body.courseId || body.courseId.length > 191 || typeof body.conceptId !== "string" || !/^[a-f0-9]{64}$/.test(body.conceptId) || !["struggling", "clear"].includes(body.action) || typeof body.requestId !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.requestId)) return json({ error: "Choose a course, concept, difficulty action and request identity" }, 400);
    if (!await knowledgeCourseOwned(userId, body.courseId)) return json({ error: "Course unavailable" }, 404);
    const graph = await knowledgeGraph(userId, body.courseId), evidence = graph.evidence.find(item => item.conceptId === body.conceptId);
    if (!evidence) return json({ error: "Concept is no longer available" }, 404);
    const limited = await requestBudgetResponse(userId, "knowledge"); if (limited) return limited;
    const result = await appendKnowledgeSignal({ userId, courseId: body.courseId, conceptId: body.conceptId, evidenceId: evidence.id, hash: evidence.hash, requestId: body.requestId, action: body.action });
    return result === "unavailable" ? json({ error: "Source changed. Refresh before reporting." }, 409) : result === "conflict" ? json({ error: "Request identity was already used for another report" }, 409) : json({ status: result });
  } catch (error) { return authErrorResponse(error) || json({ error: "Could not save difficulty report" }, 503); }
}
