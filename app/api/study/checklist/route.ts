import { requireTenantUserId, authErrorResponse } from "@/lib/auth";
import { studyBuddyUnavailable } from "@/lib/study-buddy-release";
import { studyChecklist, ChecklistError } from "@/lib/study-checklist";
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
async function handle(request: Request, get: boolean) {
  const paused = studyBuddyUnavailable(); if (paused) return paused;
  try {
    const user = requireTenantUserId(request);
    const body = get ? { assignment: new URL(request.url).searchParams.get("assignment") } : await request.json().catch(() => null);
    return json(await studyChecklist(user, body));
  } catch (error) {
    if (error instanceof ChecklistError) return json({ error: error.message }, error.status);
    return authErrorResponse(error) || json({ error: "Checklist unavailable. Refresh before retrying." }, 503);
  }
}
export const GET = (request: Request) => handle(request, true);
export const POST = (request: Request) => handle(request, false);
