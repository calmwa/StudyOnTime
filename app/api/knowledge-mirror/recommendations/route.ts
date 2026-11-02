import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { knowledgeMirrorUnavailable } from "@/lib/knowledge-mirror-release";
import { knowledgeAssignmentReviews } from "@/lib/knowledge-mirror-recommendations";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(request: Request) {
  const paused = knowledgeMirrorUnavailable(); if (paused) return paused;
  try {
    const userId = requireTenantUserId(request), params = new URL(request.url).searchParams, assignmentId = params.get("assignmentId");
    if (!assignmentId || assignmentId.length > 191 || params.getAll("assignmentId").length !== 1 || [...params.keys()].some(key => key !== "assignmentId")) return json({ error: "Choose one assignment" }, 400);
    const result = await knowledgeAssignmentReviews(userId, assignmentId);
    return result ? json(result) : json({ error: "Assignment unavailable" }, 404);
  } catch (error) { return authErrorResponse(error) || json({ error: "Review suggestions unavailable. Your assignment remains available." }, 503); }
}
