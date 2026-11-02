import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { studyBuddyUnavailable } from "@/lib/study-buddy-release";
import { studySemanticEnabled } from "@/lib/study-vector-client";
import { dispatchStudyIndex, inngestConfigured } from "@/lib/inngest/client";
import { ownsStudyCourse, queueFailedStudyIndex, studyIndexStatuses } from "@/lib/study-index-status";
import { requestBudgetResponse } from "@/lib/request-budget";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const configured = () => studySemanticEnabled() && inngestConfigured();

export async function GET(request: Request) {
  const paused = studyBuddyUnavailable(); if (paused) return paused;
  try {
    const userId = requireTenantUserId(request), courseId = new URL(request.url).searchParams.get("course") || "";
    if (!await ownsStudyCourse(userId, courseId)) return json({ error: "Course not found" }, 404);
    return json({ configured: configured(), documents: await studyIndexStatuses(userId, courseId) });
  } catch (error) { return authErrorResponse(error) || json({ error: "Search preparation status unavailable" }, 503); }
}
export async function POST(request: Request) {
  const paused = studyBuddyUnavailable(); if (paused) return paused;
  try {
    const userId = requireTenantUserId(request);
    const body = await request.json().catch(() => null);
    if (!body || typeof body.courseId !== "string" || body.courseId.length > 200 || typeof body.documentId !== "string" || body.documentId.length > 200 || body.action !== "retry") return json({ error: "Choose a PDF to retry" }, 400);
    if (!await ownsStudyCourse(userId, body.courseId)) return json({ error: "Course not found" }, 404);
    const source = (await studyIndexStatuses(userId, body.courseId)).find(document => document.id === body.documentId);
    if (!source) return json({ error: "PDF not available" }, 404);
    if (!configured()) return json({ error: "Background search preparation is unavailable. Keyword search still works." }, 503);
    if (source.status !== "failed") return json({ error: "This PDF does not need a retry. Refresh its status." }, 409);
    const limited = await requestBudgetResponse(userId, "documents"); if (limited) return limited;
    const eventId = await queueFailedStudyIndex(userId, body.courseId, body.documentId);
    if (!eventId) return json({ error: "Preparation status changed. Refresh before retrying." }, 409);
    try { await dispatchStudyIndex(body.documentId, eventId); }
    catch { return json({ status: "preparing", message: "Retry saved. Waiting for the background service; keyword search still works." }, 202); }
    return json({ status: "preparing", message: "Retry requested. You can keep studying while preparation runs." }, 202);
  } catch (error) { return authErrorResponse(error) || json({ error: "Could not request preparation. Refresh its status and try again." }, 503); }
}
