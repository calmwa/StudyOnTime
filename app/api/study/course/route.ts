import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { studyBuddyUnavailable } from "@/lib/study-buddy-release";
import { courseStudyContext, publicCourseStudy, saveCourseStudy } from "@/lib/course-study";
import { studyChunks } from "@/lib/study-workspace";
import { newStudyMessage } from "@/lib/study-message-identity";
import { retrieveHybridStudyPassages } from "@/lib/study-semantic";
import { generateStudyResearchAnswer, studyResearchCapabilities, studyResearchEnabled, StudyResearchVerificationError, StudyLearningContextChangedError } from "@/lib/study-research";
import { revalidateStudentLearningPrompt, type StudentLearningPromptSnapshot } from "@/lib/student-learning-prompt";
import { requestBudgetResponse } from "@/lib/request-budget";
import { trySettleStudyUsage, StudyUsageLimitError, type StudyUsageOutcome } from "@/lib/study-usage";
import { StudyCostConfigurationError, StudyCostLimitError } from "@/lib/study-cost";

export const maxDuration = 120;
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(request: Request) {
  const paused = studyBuddyUnavailable(); if (paused) return paused;
  try {
    const user = requireTenantUserId(request), id = new URL(request.url).searchParams.get("course");
    if (!id || id.length > 191) return json({ error: "Choose a course" }, 400);
    const context = await courseStudyContext(user, id);
    return context ? json({ ...publicCourseStudy(context), research: studyResearchCapabilities() }) : json({ error: "Course unavailable" }, 404);
  } catch (error) { return authErrorResponse(error) || json({ error: "Course study unavailable" }, 503); }
}
export async function POST(request: Request) {
  const paused = studyBuddyUnavailable(); if (paused) return paused;
  let user = "", usageId: string | undefined, outcome: StudyUsageOutcome = "failed";
  let learningSnapshot: StudentLearningPromptSnapshot | undefined;
  try {
    user = requireTenantUserId(request);
    const body = await request.json().catch(() => null);
    if (!body || Array.isArray(body) || Object.keys(body).some(key => !["courseId", "revision", "sourceIds", "query", "action", "messageId", "depth", "research"].includes(key)) || typeof body.courseId !== "string" || !body.courseId || body.courseId.length > 191 || !Number.isInteger(body.revision) || body.revision < 0 || !Array.isArray(body.sourceIds) || body.sourceIds.length > 10 || body.sourceIds.some((id: unknown) => typeof id !== "string" || !id || id.length > 191) || body.query !== undefined && (typeof body.query !== "string" || body.query.trim().length < 3 || body.query.length > 2000) || body.depth !== undefined && !["quick", "lesson"].includes(body.depth) || body.research !== undefined && !["web", "class"].includes(body.research) || body.action !== undefined && (!["save_note", "lesson", "explain", "example"].includes(body.action) || typeof body.messageId !== "string" || body.query !== undefined)) return json({ error: "Choose a valid question, source selection or follow-up" }, 400);
    const context = await courseStudyContext(user, body.courseId);
    if (!context) return json({ error: "Course unavailable" }, 404);
    if (context.state.revision !== body.revision) return json({ error: "This course conversation changed. Reload before continuing." }, 409);
    const sourceIds = [...new Set<string>(body.sourceIds)];
    if (sourceIds.some(id => !context.sources.some(source => source.id === id))) return json({ error: "A selected source is unavailable" }, 400);
    const next = { ...context.state, sourceIds, revision: context.state.revision + 1 };
    const previous = body.action ? context.state.messages.find(message => message.id === body.messageId) : undefined;
    const visible = body.action ? publicCourseStudy(context).state.messages.find(message => message.id === body.messageId) : undefined;
    if (body.action && (!previous || previous.role !== "assistant" || visible?.unavailable || previous.status !== "supported" && previous.status !== "conflicting")) return json({ error: "Choose an available answer" }, 400);
    if (body.action === "save_note") next.messages = context.state.messages.map(message => message.id === body.messageId ? { ...message, saved: true } : message);
    else if (body.query !== undefined || body.action) {
      if (!studyResearchEnabled()) return json({ error: "Research tutoring is unavailable" }, 503);
      if (next.messages.length >= 40) return json({ error: "This preview supports 20 questions per course" }, 400);
      if (previous && ((previous.sourceIds || []).length !== sourceIds.length || previous.sourceIds?.some(id => !sourceIds.includes(id)))) return json({ error: "Restore this answer's sources before following up" }, 400);
      const index = previous ? context.state.messages.indexOf(previous) : -1;
      const topic = previous ? context.state.messages.slice(0, index).reverse().find(message => message.role === "user")?.topic || context.state.messages.slice(0, index).reverse().find(message => message.role === "user")?.content : undefined;
      if (previous && !topic) return json({ error: "Original question unavailable" }, 400);
      const question = body.action ? `${body.action === "lesson" ? "Teach a detailed lesson" : body.action === "example" ? "Give a worked hypothetical example" : "Explain further with practical steps"}. Topic: ${topic!.slice(0, 1700)}` : body.query.trim();
      const limited = await requestBudgetResponse(user, "ai"); if (limited) return limited;
      const chunks = await studyChunks(user, body.courseId, sourceIds);
      const retrieval = await retrieveHybridStudyPassages(user, body.courseId, chunks, question);
      const result = await generateStudyResearchAnswer({ userId: user, context, passages: retrieval.passages, sourceIds, question, depth: body.action === "lesson" || body.depth === "lesson" ? "lesson" : "quick", useWeb: body.research !== "class", previous, topic, learningScope: { courseId: context.courseId } });
      usageId = result.usageId; learningSnapshot = result.learningSnapshot;
      next.messages = [...next.messages, newStudyMessage({ role: "user", content: question, topic: topic || question, ...(previous ? { replyToId: previous.id } : {}) }), newStudyMessage(result.message)];
    }
    const current = await courseStudyContext(user, body.courseId);
    if (!current || sourceIds.some(id => !current.sources.some(source => source.id === id && source.hash === context.sources.find(old => old.id === id)?.hash))) { outcome = "conflict"; return json({ error: "Course sources changed. Reload before continuing." }, 409); }
    if (learningSnapshot && !await revalidateStudentLearningPrompt(learningSnapshot)) { outcome = "conflict"; return json({ error: "Learning context changed while answering. Reload before continuing." }, 409); }
    if (!await saveCourseStudy(user, context, next)) { outcome = "conflict"; return json({ error: "This course conversation changed. Reload before continuing." }, 409); }
    outcome = "succeeded";
    return json({ ...publicCourseStudy({ ...current, state: next }), research: studyResearchCapabilities() });
  } catch (error) {
    if (error instanceof StudyLearningContextChangedError) { outcome = "conflict"; return json({ error: "Learning context is no longer current. Reload before continuing." }, 409); }
    if (error instanceof StudyUsageLimitError || error instanceof StudyCostLimitError) return Response.json({ error: error.message }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(error.retryAfter) } });
    if (error instanceof StudyResearchVerificationError) return json({ error: "The answer couldn't be verified. Narrow the topic or retry." }, 502);
    if (error instanceof StudyCostConfigurationError) return json({ error: error.message }, 503);
    return authErrorResponse(error) || json({ error: "Course study unavailable" }, 503);
  } finally { if (usageId) await trySettleStudyUsage(user, usageId, outcome); }
}
