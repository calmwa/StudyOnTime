import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { knowledgeMirrorUnavailable } from "@/lib/knowledge-mirror-release";
import { knowledgeSource, knowledgeRun, queueKnowledgeRun } from "@/lib/knowledge-mirror-store";
import { knowledgeExtractionConfigured } from "@/lib/knowledge-mirror-status";
import { knowledgeProvider } from "@/lib/knowledge-mirror";
import { dispatchKnowledgeExtraction } from "@/lib/inngest/client";
import { requestBudgetResponse } from "@/lib/request-budget";
import { knowledgeAuthenticationBlocked, knowledgeFailureCode } from "@/lib/knowledge-mirror-failures";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(request: Request) {
  const paused = knowledgeMirrorUnavailable(); if (paused) return paused;
  try {
    const userId = requireTenantUserId(request), url = new URL(request.url), id = url.searchParams.get("runId") || "";
    if (!/^[a-f0-9]{64}$/.test(id) || url.searchParams.getAll("runId").length !== 1 || [...url.searchParams.keys()].some(key => key !== "runId")) return json({ error: "Choose one extraction run" }, 400);
    const run = await knowledgeRun(id);
    if (!run || run.user_id !== userId) return json({ error: "Extraction not available" }, 404);
    const source = await knowledgeSource(userId, run.document_id, run.window_index);
    if (!source) return json({ error: "Extraction not available" }, 404);
    return json({ runId: run.id, status: run.status, attempts: run.attempts, errorCode: knowledgeFailureCode(run.error_code), currentVersion: source.hash === run.source_hash && source.inputHash === run.input_hash });
  } catch (error) { return authErrorResponse(error) || json({ error: "Extraction status unavailable" }, 503); }
}
export async function POST(request: Request) {
  const paused = knowledgeMirrorUnavailable(); if (paused) return paused;
  try {
    const userId = requireTenantUserId(request), body = await request.json().catch(() => null);
    if (!body || Array.isArray(body) || Object.keys(body).join() !== "documentId" || typeof body.documentId !== "string" || !body.documentId || body.documentId.length > 191) return json({ error: "Choose one document; no other fields are accepted" }, 400);
    const source = await knowledgeSource(userId, body.documentId);
    if (!source) return json({ error: "Document not available" }, 404);
    const provider = knowledgeProvider();
    if (!provider || !knowledgeExtractionConfigured(provider)) return json({ error: "Concept extraction is not configured. Existing study features remain available." }, 503);
    const limited = await requestBudgetResponse(userId, "ai"); if (limited) return limited;
    const run = await queueKnowledgeRun(source, provider.provider, provider.model);
    if (run.status === "succeeded") return json({ runId: run.id, status: run.status });
    if (knowledgeAuthenticationBlocked(run.error_code)) return json({ runId: run.id, status: run.status, error: "Extraction is paused until the provider connection is repaired and the owner authorizes recovery" }, 409);
    if (run.attempts >= 3) return json({ runId: run.id, status: "failed", error: "Extraction attempt limit reached for this source and pipeline version" }, 409);
    try { await dispatchKnowledgeExtraction(run.id); } catch { /* Durable queued run is reconciled; never claim delivery. */ }
    return json({ runId: run.id, status: run.status, message: "Extraction saved for background processing", coverage: "Up to eight text chunks, 1,200 characters each; no student understanding is inferred" }, 202);
  } catch (error) { return authErrorResponse(error) || json({ error: "Could not queue concept extraction" }, 503); }
}
