import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { studyBuddyUnavailable } from "@/lib/study-buddy-release";
import { requestBudgetResponse } from "@/lib/request-budget";
import { mutateAcademicEvidence, readAcademicEvidence, validAcademicEvidenceAction } from "@/lib/academic-evidence";

const json = (value: unknown, status = 200) => Response.json(value,{status,headers:{"Cache-Control":"no-store"}});
export async function GET(request: Request) {
  const paused = studyBuddyUnavailable(); if (paused) return paused;
  try {
    const userId = requireTenantUserId(request), params = new URL(request.url).searchParams, assignmentId = params.get("assignmentId");
    if ([...params.keys()].join() !== "assignmentId" || !assignmentId || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,190}$/.test(assignmentId)) return json({error:"Choose one assignment"},400);
    const view = await readAcademicEvidence(userId,assignmentId);
    return view ? json(view) : json({error:"Assignment unavailable"},404);
  } catch (error) { return authErrorResponse(error) || json({error:"Academic evidence is temporarily unavailable"},503); }
}
export async function POST(request: Request) {
  const paused = studyBuddyUnavailable(); if (paused) return paused;
  try {
    const userId = requireTenantUserId(request), text = await request.text();
    if (text.length > 2000) return json({error:"Evidence request is too large"},413);
    const body: unknown = JSON.parse(text); if (!validAcademicEvidenceAction(body)) return json({error:"Choose refresh or removal and the current saved revision"},400);
    const limited = await requestBudgetResponse(userId,"canvas"); if (limited) return limited;
    const result = await mutateAcademicEvidence(userId,body);
    if (result.status === "conflict") return json({error:"Academic evidence changed. Reload before trying again."},409);
    if (result.status === "sync_required") return json({error:"Sync this course with the current Canvas connection before refreshing feedback."},409);
    if (result.status === "unavailable" || result.status === "invalid") return json({error:"Assignment evidence unavailable"},result.status === "invalid" ? 400 : 404);
    return json(await readAcademicEvidence(userId,body.assignmentId));
  } catch (error) { return authErrorResponse(error) || json({error:error instanceof SyntaxError ? "Invalid JSON" : "Could not update academic evidence"},error instanceof SyntaxError ? 400 : 503); }
}
