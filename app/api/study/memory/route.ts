import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { studyBuddyUnavailable } from "@/lib/study-buddy-release";
import { requestBudgetResponse } from "@/lib/request-budget";
import { inspectStudentMemory } from "@/lib/student-memory";
import { changeStudyMemory } from "@/lib/study-memory";
import { memoryIdentifier, memoryRevision, parseStudyMemoryChange } from "@/lib/study-memory-contract";
import { validStudentLearningInput } from "@/lib/student-learning-context";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export async function POST(request: Request) {
  const paused = studyBuddyUnavailable(); if (paused) return paused;
  try {
    const userId = requireTenantUserId(request), text = await request.text();
    if (text.length > 8000) return json({ error: "Memory request is too large" }, 413);
    const body = JSON.parse(text);
    if (!body || typeof body !== "object" || Array.isArray(body) || !memoryIdentifier(body.courseId)) return json({ error: "Open memory from your course workspace" }, 400);
    if (body.action === "inspect") {
      const { action: _action, ...scope } = body;
      const input = { ...scope, userId };
      if (Object.hasOwn(scope, "userId") || !validStudentLearningInput(input)) return json({ error: "Use the current question and selected sources" }, 400);
      const limited = await requestBudgetResponse(userId, "knowledge"); if (limited) return limited;
      const view = await inspectStudentMemory(input);
      return view ? json(view) : json({ error: "Memory preview changed or is unavailable. Reload the workspace and try again." }, 409);
    }
    const { courseId, revision, ...fields } = body, change = parseStudyMemoryChange(fields);
    if (!memoryRevision(revision) || !change) return json({ error: "Choose an available memory control and reload its saved version" }, 400);
    const limited = await requestBudgetResponse(userId, "knowledge"); if (limited) return limited;
    const result = await changeStudyMemory(userId, courseId, revision, change);
    if (result.status === "saved") return json(result.view);
    if (result.status === "conflict") return json({ error: "Memory changed in another tab. Reload the preview before saving again." }, 409);
    if (result.status === "reset_required") return json({ error: "Saved memory controls need a reset before editing." }, 409);
    if (result.status === "limit") return json({ error: "The memory exclusion limit is reached. Restore a concept or reset these choices." }, 409);
    return json({ error: "Memory controls unavailable for this course" }, result.status === "invalid" ? 400 : 404);
  } catch (error) {
    return authErrorResponse(error) || json({ error: error instanceof SyntaxError ? "Invalid JSON" : "Memory is temporarily unavailable" }, error instanceof SyntaxError ? 400 : 503);
  }
}
