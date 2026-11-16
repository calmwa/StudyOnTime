import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { studyBuddyUnavailable } from "@/lib/study-buddy-release";
import { studyResearchCapabilities, studyResearchEnabled, generateStudyResearchAnswer, StudyResearchVerificationError } from "@/lib/study-research";
import { studyCourseResearchContext, studyChunks, publicStudyMessages } from "@/lib/study-workspace";
import { retrieveHybridStudyPassages } from "@/lib/study-semantic";
import { requestBudgetResponse } from "@/lib/request-budget";
import { ensureTenantUser } from "@/lib/db";
import { ensurePrismaTenantUser, isMysqlConfigured } from "@/lib/prisma";
import { trySettleStudyUsage, StudyUsageLimitError, type StudyUsageOutcome } from "@/lib/study-usage";
import { StudyCostConfigurationError, StudyCostLimitError } from "@/lib/study-cost";

export const maxDuration = 120;
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(request: Request) {
  const paused = studyBuddyUnavailable(); if (paused) return paused;
  try { requireTenantUserId(request); return json(studyResearchCapabilities()); }
  catch (error) { return authErrorResponse(error) || json({ error: "Research availability is unknown" }, 503); }
}
/** Ephemeral research for the existing dashboard panel. Assignment study uses
 * the persistent workspace endpoint; this route never fabricates that binding. */
export async function POST(request: Request) {
  const paused = studyBuddyUnavailable(); if (paused) return paused;
  let usageId: string | undefined, userId = "", outcome: StudyUsageOutcome = "failed";
  try {
    userId = requireTenantUserId(request);
    if (!studyResearchEnabled()) return json({ error: "Research tutoring is unavailable" }, 503);
    const body = await request.json().catch(() => null);
    if (!body || Array.isArray(body) || Object.keys(body).some(key => !["query", "courseId", "depth", "research"].includes(key)) || typeof body.query !== "string" || body.query.trim().length < 3 || body.query.length > 2000 || body.courseId !== undefined && (typeof body.courseId !== "string" || !body.courseId || body.courseId.length > 191) || body.depth !== undefined && !["quick", "lesson"].includes(body.depth) || body.research !== undefined && !["web", "class"].includes(body.research)) return json({ error: "Choose a course, answer depth and a question between 3 and 2,000 characters" }, 400);
    if (isMysqlConfigured()) await ensurePrismaTenantUser(userId); else ensureTenantUser(userId);
    const context = await studyCourseResearchContext(userId, body.courseId);
    if (!context) return json({ error: "Course not available" }, 404);
    const limited = await requestBudgetResponse(userId, "ai"); if (limited) return limited;
    const sourceIds = context.sources.slice(0, 10).map(source => source.id);
    const chunks = body.courseId ? await studyChunks(userId, body.courseId, sourceIds) : [];
    const retrieval = await retrieveHybridStudyPassages(userId, body.courseId || "", chunks, body.query.trim());
    const result = await generateStudyResearchAnswer({ userId, context, passages: retrieval.passages, sourceIds, question: body.query.trim(), depth: body.depth === "lesson" ? "lesson" : "quick", useWeb: body.research !== "class" });
    usageId = result.usageId;
    const current = await studyCourseResearchContext(userId, body.courseId);
    if (!current || sourceIds.some(id => !current.sources.some(source => source.id === id && source.hash === context.sources.find(old => old.id === id)?.hash))) { outcome = "conflict"; return json({ error: "Course sources changed while answering. Refresh before continuing." }, 409); }
    outcome = "succeeded";
    return json({ message: publicStudyMessages([result.message], current.sources)[0], research: studyResearchCapabilities() });
  } catch (error) {
    if (error instanceof StudyUsageLimitError || error instanceof StudyCostLimitError) return Response.json({ error: error.message }, { status: 429, headers: { "Retry-After": String(error.retryAfter), "Cache-Control": "no-store" } });
    if (error instanceof StudyResearchVerificationError) return json({ error: "The research answer couldn't be verified. Please narrow the topic or retry." }, 502);
    if (error instanceof StudyCostConfigurationError) return json({ error: error.message }, 503);
    return authErrorResponse(error) || json({ error: "Research tutoring is temporarily unavailable" }, 503);
  } finally { if (usageId) await trySettleStudyUsage(userId, usageId, outcome); }
}
