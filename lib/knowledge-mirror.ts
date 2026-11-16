import { randomUUID } from "node:crypto";
import { AIProviderError, AIResponseError, configuredAIProvider, configuredAIModel, generateAIResponse } from "./ai";
import { beginStudyUsage, recordStudyUsage, recordFailedStudyUsage, trySettleStudyUsage, type StudyUsageOutcome } from "./study-usage";
import { knowledgeMirrorEnabled } from "./knowledge-mirror-release";
import { knowledgeQuery, knowledgeWrite, knowledgeRun, knowledgeSource, publishKnowledgeExtraction, finishKnowledgeRun } from "./knowledge-mirror-store";
import { KM_PIPELINE, KM_MAX_OUTPUT_TOKENS, KNOWLEDGE_EXTRACTION_PROMPT, KNOWLEDGE_EXTRACTION_SCHEMA, parseCompactKnowledgeExtraction } from "./knowledge-mirror-types";

export function knowledgeProvider() {
  try {
    const provider = configuredAIProvider(), model = configuredAIModel(provider);
    if (model.length > 191 || (provider === "openai" && !process.env.OPENAI_API_KEY?.trim()) || (provider === "gemini" && !process.env.GEMINI_API_KEY?.trim()) || (provider === "ollama" && !process.env.OLLAMA_BASE_URL?.trim())) return null;
    return { provider, model };
  } catch { return null; }
}

/** Inngest calls this with an opaque durable run ID; tenant identity comes from
 * storage, not event fields. No direct client API accepts extraction output. */
export async function processKnowledgeExtraction(id: string) {
  if (!knowledgeMirrorEnabled()) return { status: "paused" };
  const token = randomUUID(), now = new Date(), until = new Date(now.getTime() + 10 * 60_000);
  const claimed = await knowledgeWrite("UPDATE knowledge_extraction_runs SET status='running',attempts=attempts+1,lease_token=?,lease_until=?,finished_at=NULL WHERE id=? AND attempts<3 AND (error_code IS NULL OR error_code!='provider_authentication_failed') AND (status IN ('queued','failed') OR (status='running' AND lease_until<=?))", [token, until, id, now]);
  if (!claimed) return { status: (await knowledgeRun(id))?.status || "missing" };
  const run = (await knowledgeRun(id))!;
  let usageId: string | undefined, outcome: StudyUsageOutcome = "failed";
  let failureCode = "extraction_failed";
  try {
    const { automationAllowed } = await import("./knowledge-mirror-automation");
    if (!await automationAllowed(run)) {
      await knowledgeWrite("UPDATE knowledge_extraction_runs SET status='cancelled',error_code='automation_stopped',lease_token=NULL,lease_until=NULL WHERE id=? AND lease_token=?", [id, token]);
      return { status: "cancelled" };
    }
    const source = await knowledgeSource(run.user_id, run.document_id, run.window_index);
    if (!source || source.courseId !== run.course_id || source.hash !== run.source_hash || source.inputHash !== run.input_hash || run.pipeline !== (source.pipeline || KM_PIPELINE)) {
      await finishKnowledgeRun(id, token, "source_unavailable_or_changed", true); return { status: "unavailable" };
    }
    const provider = knowledgeProvider();
    if (!provider || provider.provider !== run.provider || provider.model !== run.model) {
      await finishKnowledgeRun(id, token, "provider_unavailable", true); return { status: "unavailable" };
    }
    const messages = [{ role: "system" as const, content: KNOWLEDGE_EXTRACTION_PROMPT }, { role: "user" as const, content: source.passages.map((passage, i) => `[Passage ${i + 1}; PDF page ${passage.page}]\n${passage.content}`).join("\n\n") }];
    usageId = await beginStudyUsage(run.user_id, "concept_extraction", provider.provider, provider.model, { texts: messages.map(message => message.content), maxOutputTokens: KM_MAX_OUTPUT_TOKENS });
    let result;
    try { result = await generateAIResponse(messages, undefined, { maxOutputTokens: KM_MAX_OUTPUT_TOKENS, reasoningEffort: "low", timeoutMs: 90_000, jsonSchema: KNOWLEDGE_EXTRACTION_SCHEMA }); }
    catch (error) {
      if (error instanceof AIResponseError && error.reason) failureCode = `provider_${error.reason}`;
      else if (error instanceof AIProviderError) failureCode = error.status === 401 ? "provider_authentication_failed" : "provider_request_failed";
      else if (error instanceof Error && error.name === "TimeoutError") failureCode = "provider_timeout";
      await recordFailedStudyUsage(run.user_id, usageId, error); throw error;
    }
    await recordStudyUsage(run.user_id, usageId, result.usage, result.model);
    let extraction;
    try { extraction = parseCompactKnowledgeExtraction(result.text, source.passages); }
    catch (error) {
      const reasons = new Set(["Invalid compact extraction bounds", "Unsupported concept quotation", "Invalid concept evidence", "Concept is not attributed to quotation", "Alias lacks quotation support", "Relation endpoints lack quotation support", "Conflicting alias", "Invalid concept relation", "Invalid concept aliases", "Invalid extraction bounds"]);
      console.warn("Knowledge extraction rejected", { reason: error instanceof Error && reasons.has(error.message) ? error.message : "Invalid extraction structure" });
      outcome = "rejected"; failureCode = "invalid_model_output"; throw new Error("Invalid concept extraction");
    }
    if (!knowledgeMirrorEnabled() || !await automationAllowed(run) || !await publishKnowledgeExtraction(run, token, source, extraction)) {
      outcome = "conflict"; await finishKnowledgeRun(id, token, "source_or_alias_conflict", true); return { status: "conflict" };
    }
    outcome = "succeeded";
    return { status: "succeeded", concepts: extraction.concepts.length, relations: extraction.relations.length, truncated: source.truncated };
  } catch {
    await finishKnowledgeRun(id, token, failureCode);
    if (failureCode === "provider_authentication_failed") return { status: "failed", errorCode: failureCode };
    throw new Error("Knowledge extraction failed; retry is bounded by the stored attempt limit");
  } finally { if (usageId) await trySettleStudyUsage(run.user_id, usageId, outcome); }
}

export async function pendingKnowledgeExtractions() {
  if (!knowledgeMirrorEnabled()) return [];
  const now = new Date();
  await knowledgeWrite("UPDATE knowledge_extraction_runs SET status='failed',error_code='attempts_exhausted',lease_token=NULL,lease_until=NULL WHERE status='running' AND lease_until<=? AND attempts>=3", [now]);
  return knowledgeQuery<{ id: string }>("SELECT id FROM knowledge_extraction_runs WHERE attempts<3 AND (status='queued' OR (status='running' AND lease_until<=?)) ORDER BY created_at,id LIMIT 20", [now]);
}
