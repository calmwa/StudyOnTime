import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { knowledgeMirrorUnavailable } from "@/lib/knowledge-mirror-release";
import { practiceAttemptId, parsePracticeWorkMutation } from "@/lib/knowledge-practice-work-contract";
import { mutatePracticeWork, readPracticeWork } from "@/lib/knowledge-practice-work";
import { requestBudgetResponse } from "@/lib/request-budget";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(request: Request) {
  const paused = knowledgeMirrorUnavailable(); if (paused) return paused;
  try {
    const user = requireTenantUserId(request), params = new URL(request.url).searchParams, id = params.get("attemptId");
    if ([...params.keys()].join() !== "attemptId" || !practiceAttemptId(id)) return json({ error: "Choose one practice attempt" }, 400);
    const work = await readPracticeWork(user, id);
    return work ? json({ work }) : json({ error: "Practice or its source is unavailable" }, 404);
  } catch (error) { return authErrorResponse(error) || json({ error: "Practice work is unavailable" }, 503); }
}
export async function POST(request: Request) {
  const paused = knowledgeMirrorUnavailable(); if (paused) return paused;
  try {
    const user = requireTenantUserId(request), text = await request.text();
    if (text.length > 12000) return json({ error: "Practice work is too large" }, 413);
    const input = parsePracticeWorkMutation(JSON.parse(text));
    if (!input) return json({ error: "Reload saved work and check your steps and help selections" }, 400);
    const limited = await requestBudgetResponse(user, "knowledge"); if (limited) return limited;
    const result = await mutatePracticeWork(user, input);
    if (result.status === "unavailable") return json({ error: "Practice or its source is unavailable" }, 404);
    if (result.status === "conflict") return json({ error: "This work changed. Reload it before saving again." }, 409);
    if (result.status === "revision_limit") return json({ error: "Twenty revisions are retained. Remove saved work before starting a new record." }, 409);
    if (result.status === "invalid" || result.status === "invalid_link") return json({ error: "Choose a question from this item and an earlier available attempt in this course" }, 400);
    return json(result, result.status === "recorded" ? 201 : 200);
  } catch (error) { return authErrorResponse(error) || (error instanceof SyntaxError ? json({ error: "Invalid JSON" }, 400) : json({ error: "Could not save practice work" }, 503)); }
}
