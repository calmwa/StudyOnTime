import { knowledgeCourseOwned, knowledgeQuery, knowledgeSource, knowledgeSourceRunId, knowledgeRecoveryId, type KnowledgeRun } from "./knowledge-mirror-store";
import { knowledgeAuthenticationBlocked, knowledgeFailureCode } from "./knowledge-mirror-failures";
import { knowledgeProvider } from "./knowledge-mirror";
import { KM_PIPELINE } from "./knowledge-mirror-types";
import { quoteStudyCost } from "./study-cost";
import { inngestConfigured } from "./inngest/client";
export interface KnowledgeDocumentStatus { documentId: string; runId: string | null; status: string; attempts: number; remainingAttempts: number; canRequest: boolean; hasPreviousRun: boolean; errorCode: string | null; }
export function knowledgeExtractionConfigured(provider = knowledgeProvider()) {
  if (!provider || !inngestConfigured()) return false;
  try { quoteStudyCost(provider.provider,provider.model,{texts:["extraction configuration check"],maxOutputTokens:1800}); return true; } catch { return false; }
}
/** Read-only status over server-owned current source manifests. No queue writes,
 * lease recovery or provider calls on load, refresh or polling. */
export async function knowledgeDocumentStatuses(userId: string, courseId: string, documentIds: string[]) {
  if (!await knowledgeCourseOwned(userId, courseId)) return null;
  const provider = knowledgeProvider(), configured = knowledgeExtractionConfigured(provider);
  const documents: KnowledgeDocumentStatus[] = [];
  for (const documentId of documentIds) {
    const source = await knowledgeSource(userId, documentId);
    if (!source || source.courseId !== courseId) return null;
    const values = [userId, courseId, documentId, source.hash, source.inputHash, KM_PIPELINE, ...(provider ? [provider.provider, provider.model] : [])];
    const recoveryId = provider ? knowledgeRecoveryId(knowledgeSourceRunId(source, provider.provider, provider.model)) : "";
    const [run] = await knowledgeQuery<KnowledgeRun & {result_count: number | null}>(`SELECT * FROM knowledge_extraction_runs WHERE user_id=? AND course_id=? AND document_id=? AND source_hash=? AND input_hash=? AND pipeline=?${provider ? " AND provider=? AND model=?" : ""} ORDER BY CASE WHEN id=? THEN 0 ELSE 1 END,created_at DESC,id DESC LIMIT 1`, [...values, recoveryId]);
    const [previous] = await knowledgeQuery<{n: number}>("SELECT COUNT(*) AS n FROM knowledge_extraction_runs WHERE user_id=? AND course_id=? AND document_id=?", [userId,courseId,documentId]);
    let status = run?.status || "not_requested";
    if (run?.status === "succeeded") {
      const [evidence] = await knowledgeQuery<{n: number}>("SELECT COUNT(*) AS n FROM knowledge_evidence WHERE run_id=?", [run.id]);
      if (Number(evidence.n) < (run.result_count || 0)) status = "artifacts_withdrawn";
    }
    if (run?.status === "running" && run.lease_until && new Date(run.lease_until).getTime() <= Date.now()) status = "waiting_recovery";
    const attempts = run?.attempts || 0, remainingAttempts = Math.max(0, 3 - attempts);
    const errorCode = knowledgeFailureCode(run?.error_code || null);
    documents.push({ documentId, runId: run?.id || null, status, attempts, remainingAttempts, canRequest: configured && !knowledgeAuthenticationBlocked(errorCode) && remainingAttempts > 0 && ["not_requested", "failed", "cancelled", "artifacts_withdrawn", "waiting_recovery"].includes(status), hasPreviousRun: Number(previous.n) > 0, errorCode });
  }
  return {courseId, configured, documents, coverage:"Up to eight text chunks, 1,200 characters each. Extraction uses the shared AI allowance and does not assess understanding."};
}
