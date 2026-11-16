import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { studyBuddyUnavailable } from "@/lib/study-buddy-release";
import { moduleLinksEnabled, refreshStudyModuleLinks } from "@/lib/study-module-links";
import { requestBudgetResponse } from "@/lib/request-budget";
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export const maxDuration = 120;
export async function POST(request: Request) {
  const paused = studyBuddyUnavailable(); if (paused) return paused;
  try {
    const user = requireTenantUserId(request), body = await request.json().catch(() => null);
    if (!moduleLinksEnabled()) return json({ error: "Module discovery is unavailable" }, 503);
    if (!body || Object.keys(body).join() !== "courseId" || typeof body.courseId !== "string" || !body.courseId || body.courseId.length > 191) return json({ error: "Choose a course" }, 400);
    const limited = await requestBudgetResponse(user, "canvas"); if (limited) return limited;
    return json(await refreshStudyModuleLinks(user, body.courseId));
  } catch (error) { return authErrorResponse(error) || json({ error: "Module discovery did not complete. Existing associations are preserved unless Canvas explicitly denied access." }, 503); }
}
