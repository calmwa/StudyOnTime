import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { knowledgeMirrorUnavailable } from "@/lib/knowledge-mirror-release";
import { knowledgeCourseOwned, knowledgeGraph } from "@/lib/knowledge-mirror-store";
import { knowledgePracticeHistory } from "@/lib/knowledge-mirror-practice";
import { deriveKnowledgeProfile } from "@/lib/knowledge-mirror-profile";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(request: Request) {
  const paused = knowledgeMirrorUnavailable(); if (paused) return paused;
  try {
    const userId = requireTenantUserId(request), url = new URL(request.url), courseId = url.searchParams.get("courseId");
    if (!courseId || courseId.length > 191 || url.searchParams.getAll("courseId").length !== 1 || [...url.searchParams.keys()].some(key => key !== "courseId")) return json({ error: "Choose one course" }, 400);
    if (!await knowledgeCourseOwned(userId, courseId)) return json({ error: "Course not found" }, 404);
    const [graph, history] = await Promise.all([knowledgeGraph(userId, courseId), knowledgePracticeHistory(userId, undefined, courseId)]);
    return json({ courseId, ...graph, profile: deriveKnowledgeProfile(graph, history) });
  } catch (error) { return authErrorResponse(error) || json({ error: "Knowledge Mirror unavailable" }, 503); }
}
