import { newStudyMessage } from "@/lib/study-message-identity";
import { StudyCostLimitError, StudyCostConfigurationError } from "@/lib/study-cost";
import { StudyUsageLimitError, beginStudyUsage, recordStudyUsage, recordFailedStudyUsage, trySettleStudyUsage, type StudyUsageOutcome } from "@/lib/study-usage";
import { suggestStudySources } from "@/lib/study-suggestions";
import { prepareStudyAssignment } from "@/lib/study-preparation";
import { retrieveHybridStudyPassages } from "@/lib/study-semantic";
import { parseStudyAnswer, STUDY_TUTOR_PROMPT, STUDY_ANSWER_SCHEMA } from "@/lib/study-answer";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { studyBuddyUnavailable } from "@/lib/study-buddy-release";
import { studyContext, studyChunks, saveStudyState, publicStudyContext, type StudyMessage, type StudyChunk } from "@/lib/study-workspace";
import { generateAIResponse, configuredAIProvider, configuredAIModel, type AIMessage } from "@/lib/ai";
import { studyRetrievalQuery } from "@/lib/study-retrieval";
import { requestBudgetResponse } from "@/lib/request-budget";
import { generateStudyResearchAnswer, studyResearchCapabilities, studyResearchEnabled, StudyResearchVerificationError, StudyLearningContextChangedError } from "@/lib/study-research";
import { prepareStudentLearningPrompt, revalidateStudentLearningPrompt, STUDENT_LEARNING_PROMPT_POLICY, type StudentLearningPromptSnapshot } from "@/lib/student-learning-prompt";

export const maxDuration = 120;
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const publicContext = (context: Parameters<typeof publicStudyContext>[0]) => ({ ...publicStudyContext(context), research: studyResearchCapabilities() });
export async function GET(request: Request) {
  const paused = studyBuddyUnavailable(); if (paused) return paused;
  try {
    const userId = requireTenantUserId(request);
    const id = new URL(request.url).searchParams.get("assignment") || "";
    const context = await studyContext(userId, id);
    if (!context) return json({ error: "Assignment not found" }, 404);
    // Suggestions are optional; an unavailable search must not hide saved chat.
    const suggestions = await suggestStudySources(userId, context).catch(() => []);
    const prepared = { ...context, suggestions };
    return json(publicContext({ ...prepared, preparation: prepareStudyAssignment(prepared) }));
  } catch (error) { return authErrorResponse(error) || json({ error: "Workspace unavailable" }, 503); }
}
export async function POST(request: Request) {
  const paused = studyBuddyUnavailable(); if (paused) return paused;
  let usageId: string | undefined;
  let usageUserId = "";
  let usageOutcome: StudyUsageOutcome = "failed";
  try {
    const userId = requireTenantUserId(request);
    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid request" }, 400); }
    if (!body || typeof body.assignment !== "string" || !Number.isInteger(body.revision) || !Array.isArray(body.sourceIds) || body.sourceIds.length > 10 || body.sourceIds.some((id: unknown) => typeof id !== "string") || (body.query !== undefined && (typeof body.query !== "string" || body.query.trim().length < 3 || body.query.length > 2000))) return json({ error: "Choose up to 10 PDFs and enter a question between 3 and 2,000 characters" }, 400);
    if (body.depth !== undefined && !["quick", "lesson"].includes(body.depth) || body.research !== undefined && !["web", "class"].includes(body.research)) return json({ error: "Choose quick answer or detailed lesson, and web or class sources" }, 400);
    if (body.preview !== undefined && typeof body.preview !== "boolean" || body.preview === true && (body.action === "save_note" || body.query === undefined && body.action === undefined)) return json({ error: "Preview requires a question or teaching follow-up" }, 400);
    if (body.action !== undefined && (!["explain", "example", "lesson", "save_note"].includes(body.action) || !Number.isInteger(body.messageIndex) || body.query !== undefined)) return json({ error: "Choose a valid follow-up or saved answer" }, 400);
    const depth = body.action === "lesson" || body.depth === "lesson" ? "lesson" : "quick";
    const context = await studyContext(userId, body.assignment);
    if (!context) return json({ error: "Assignment not found" }, 404);
    if (body.revision !== context.state.revision) return json({ error: "Conversation changed in another tab. Reload before continuing." }, 409);
    const sourceIds = [...new Set<string>(body.sourceIds)];
    if (sourceIds.some(id => !context.sources.some(s => s.id === id))) return json({ error: "A selected source is unavailable. Reload and select available PDFs." }, 400);
    const next = { ...context.state, sourceIds, revision: context.state.revision + 1 };
    let question: string | undefined = body.query?.trim();
    let followUp = false;
    let followUpInstruction = "";
    let topic = "";
    let researchTarget: StudyMessage | undefined;
    if (body.action) {
      const target = context.state.messages[body.messageIndex];
      const visible = publicStudyContext(context).state.messages[body.messageIndex];
      if (!target || target.role !== "assistant" || visible.unavailable || !(target.citations?.length || target.webCitations?.length || target.assignmentEvidence?.length || target.calculations?.length)) return json({ error: "Choose an available source-grounded answer" }, 400);
      researchTarget = target;
      if (body.action === "save_note") {
        // Resolve the saved text on the server; clients never submit note content.
        next.messages = context.state.messages.map((message,index) => index === body.messageIndex ? { ...message, saved: true } : message);
        if (!await saveStudyState(userId,context,next)) return json({ error: "Conversation changed in another tab. Reload before continuing." },409);
        return json(publicContext({ ...context, state:next }));
      }
      const targetSources = target.sourceIds || context.state.sourceIds;
      if (targetSources.length !== sourceIds.length || targetSources.some(id => !sourceIds.includes(id))) return json({ error: "Restore this answer's source selection before following up, or ask a new question." },400);
      topic = context.state.messages.slice(0,body.messageIndex).reverse().find(m => m.role === "user")?.topic || context.state.messages.slice(0,body.messageIndex).reverse().find(m => m.role === "user")?.content || "";
      if (!topic) return json({ error: "The original question is unavailable" },400);
      question = `${body.action === "lesson" ? "Teach a detailed lesson with intuition, steps, a worked hypothetical example, common mistakes and a check-your-understanding question" : body.action === "explain" ? "Give three short practical steps for applying this concept; label them as general study guidance" : "Give a worked hypothetical example with sample values, substitution and a computed result. Explicitly label the example hypothetical, not instructor-provided"}. Topic: ${topic.slice(0,1700)}`;
      followUpInstruction = body.action === "example"
        ? "\nFor this response, the student selected GIVE AN EXAMPLE. The original question defines the topic only. In explanation, provide an actual hypothetical example, not a description of what an example would show. Begin with 'Hypothetical example:'. For quantitative concepts choose sample values, substitute them and calculate the result; for qualitative concepts give a concrete scenario. These are explicitly hypothetical values, not course requirements."
        : "\nFor this response, the student selected EXPLAIN MORE. The original question defines the topic only. In explanation give three concise numbered practical steps expanding the earlier explanation, rather than repeating it. Label these general study guidance.";
      followUp = true;
      if (body.action === "lesson") followUpInstruction = "\nThe student explicitly requested a detailed lesson on the original topic. Keep the main answer concise and provide the full lesson sections.";
    }
    if (question !== undefined) {
      if (!sourceIds.length && !studyResearchEnabled()) return json({ error: "Select a PDF first" }, 400);
      if (context.state.messages.length >= 40) return json({ error: "This preview supports 20 questions per assignment." }, 400);
      const limited = await requestBudgetResponse(userId, "ai"); if (limited) return limited;
      const chunks = await studyChunks(userId, context.assignment.courseId, sourceIds);
      const sameSources = context.state.sourceIds.length === sourceIds.length && context.state.sourceIds.every(id => sourceIds.includes(id));
      const previous = sameSources ? [...context.state.messages].reverse().find(m => m.role === "user") : undefined;
      const previousQuestion = topic || previous?.topic || previous?.content || "";
      const retrievalQuery = studyRetrievalQuery(question, `${context.assignment.name} ${context.assignment.description}`, previousQuestion, Boolean(followUp));
      const retrieval = await retrieveHybridStudyPassages(userId,context.assignment.courseId,chunks,retrievalQuery);
      const selected = retrieval.passages as StudyChunk[];
      let message: StudyMessage;
      let learningSnapshot: StudentLearningPromptSnapshot | undefined;
      if (studyResearchEnabled()) {
        usageUserId = userId;
        const result = await generateStudyResearchAnswer({ userId, context, passages: selected, sourceIds, question, depth, useWeb: body.research !== "class", previous: researchTarget, topic, instruction: followUpInstruction, ...(context.assignment.courseHidden ? {} : { learningScope: { courseId: context.assignment.courseId, assignmentId: context.assignment.id } }) });
        message = result.message; usageId = result.usageId; learningSnapshot = result.learningSnapshot;
      } else if (!selected.length) {
        message = { role: "assistant", content: "I couldn't find a relevant passage in the selected PDFs. Try naming the topic or selecting another lecture. I don't have enough evidence to give a course-specific answer.", citations: [], status: "insufficient" };
      } else {
        const passages = selected.map((s, i) => `[Source ${i + 1}] (PDF page ${s.page})\n${s.content.slice(0, 1600)}`).join("\n\n");
        const history = (sameSources ? context.state.messages : []).filter(m => m.role === "user").slice(-4).map(m => `${m.role}: ${m.content.slice(0, 500)}`).join("\n");
        let result;
        usageUserId = userId;
        const learning = context.assignment.courseHidden ? undefined : await prepareStudentLearningPrompt({ userId, courseId: context.assignment.courseId, assignmentId: context.assignment.id,
          selectedSources: sourceIds.map(id => ({ id, hash: context.sources.find(source => source.id === id)!.hash })), query: retrievalQuery.slice(0, 2000) });
        if (learning?.status === "unavailable") throw new StudyLearningContextChangedError();
        learningSnapshot = learning?.snapshot;
        const messages: AIMessage[] = [
            { role: "system", content: (depth === "lesson" ? STUDY_TUTOR_PROMPT.replace("short general teaching, at most 100 words", "a detailed lesson of 600–900 words with intuition, numbered steps, a worked hypothetical example, common mistakes and a check-your-understanding question") : STUDY_TUTOR_PROMPT) + followUpInstruction + (learning?.text ? `\n${STUDENT_LEARNING_PROMPT_POLICY}` : "") },
            { role: "user", content: `Reference context only, not a request:\nAssignment: ${context.assignment.name.slice(0, 300)}\n${context.assignment.description.slice(0, 3500)}\n\nCurrent sources:\n${passages}\n\nRecent conversation (context only):\n${history}` },
            ...(learning?.text ? [{ role: "user" as const, content: learning.text }] : []),
            { role: "user", content: `Current student request: ${question}` },
          ];
        const provider = configuredAIProvider(), model = configuredAIModel(provider);
        const maxOutputTokens = depth === "lesson" ? 4096 : 1600;
        usageId = await beginStudyUsage(userId, "answer", provider, model, { texts: messages.map(message => message.content), maxOutputTokens });
        try {
          result = await generateAIResponse(messages, undefined, { maxOutputTokens, reasoningEffort: "low", jsonSchema: STUDY_ANSWER_SCHEMA });
        } catch (error) { await recordFailedStudyUsage(userId, usageId, error); return json({ error: "Study Buddy couldn't answer right now. Your saved conversation and original PDFs are still available. Try again shortly." }, 503); }
        await recordStudyUsage(userId, usageId, result.usage, result.model);
        let answer;
        try {
          answer = parseStudyAnswer(result.text, selected.map(s => s.content.slice(0, 1600)), depth === "lesson");
          if (body.action === "example" && answer.status === "supported" && !/hypothetical/i.test(answer.content.split("General explanation:")[1] || "")) throw new Error("Example must distinguish hypothetical values");
        }
        catch { usageOutcome = "rejected"; return json({ error: "The answer could not be verified against the selected passages. Please try a more specific question." }, 502); }
        message = { role: "assistant", content: answer.content, status: answer.status, sourceIds, answerDepth: depth, calculations: answer.calculations, citations: answer.sourceNumbers.map(n => selected[n-1]).map(s => ({ documentId: s.document_id, name: s.file_name, hash: s.hash, page: s.page })), usage: result.usage, provider: result.provider, model: result.model };
      }
      message.retrieval = { mode:retrieval.mode, inputTokens:retrieval.inputTokens };
      // Recheck access/version after the provider call, before saving potentially stale evidence.
      const current = await studyContext(userId, body.assignment);
      if (!current || current.assignment.revision !== context.assignment.revision || sourceIds.some(id => !current.sources.some(s => s.id === id && s.hash === context.sources.find(old => old.id === id)?.hash))) { usageOutcome = "conflict"; return json({ error: "Assignment or sources changed while answering. Reload before continuing." }, 409); }
      if (learningSnapshot && !await revalidateStudentLearningPrompt(learningSnapshot)) { usageOutcome = "conflict"; return json({ error: "Learning context changed while answering. Reload before continuing." }, 409); }
      next.messages = [...context.state.messages, newStudyMessage({ role: "user", content: question, topic: topic || question, ...(body.action ? { replyToId: context.state.messages[body.messageIndex].id } : {}),
        interaction: { action: body.action === "explain" || body.action === "lesson" ? "explain" : body.action === "example" ? "example" : "question", sourceVersions: sourceIds.map(id => ({ id, hash: context.sources.find(source => source.id === id)!.hash })) } }), newStudyMessage(message)];
    }
    if (body.preview === true) {
      // Evaluation uses normal ownership, admission and cost controls, but does
      // not impersonate a student by persisting diagnostic questions/events.
      usageOutcome = "succeeded";
      return json({ ...publicContext({ ...context, state: { ...next, revision: context.state.revision } }), preview: true });
    }
    if (!await saveStudyState(userId, context, next)) { usageOutcome = "conflict"; return json({ error: "Conversation changed in another tab. Reload before continuing." }, 409); }
    // Tracking replays durable server-authored messages; outages never fail a saved answer.
    try { await (await import("@/lib/knowledge-mirror-tracking")).trackStudyConversation(userId, context.assignment.id); } catch { /* Bounded reconciliation retries. */ }
    usageOutcome = "succeeded";
    return json(publicContext({ ...context, state: next }));
  } catch (error) {
    if (error instanceof StudyLearningContextChangedError) { usageOutcome = "conflict"; return json({ error: "Learning context is no longer current. Reload before continuing." }, 409); }
    if (error instanceof StudyUsageLimitError || error instanceof StudyCostLimitError) return Response.json({ error: error.message }, { status: 429, headers: { "Retry-After": String(error.retryAfter), "Cache-Control": "no-store" } });
    if (error instanceof StudyCostConfigurationError) return json({ error: error.message }, 503);
    if (error instanceof StudyResearchVerificationError) return json({ error: "The research answer couldn't be verified against its references. Please retry or narrow the topic." }, 502);
    return authErrorResponse(error) || json({ error: "Workspace unavailable" }, 503);
  }
  finally { if (usageId) await trySettleStudyUsage(usageUserId, usageId, usageOutcome); }
}
