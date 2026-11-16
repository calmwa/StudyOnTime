import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { knowledgeMirrorUnavailable } from "@/lib/knowledge-mirror-release";
import { knowledgeRun, knowledgeSource, recoverKnowledgeRun } from "@/lib/knowledge-mirror-store";
import { knowledgeProvider } from "@/lib/knowledge-mirror";
import { knowledgeExtractionConfigured } from "@/lib/knowledge-mirror-status";
import { dispatchKnowledgeExtraction } from "@/lib/inngest/client";
import { requestBudgetResponse } from "@/lib/request-budget";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
/** Explicit operator action after repairing configuration; no automatic recovery. */
export async function POST(request: Request) {
  const paused = knowledgeMirrorUnavailable(); if (paused) return paused;
  try {
    const userId = requireTenantUserId(request);
    const owner = process.env.KNOWLEDGE_EXTRACTION_RECOVERY_OWNER_ID?.trim();
    if (!owner || userId !== owner) return json({ error: "Extraction recovery is not available for this account" }, 403);
    const text = await request.text();
    if (text.length > 256) return json({ error: "Choose one original extraction run" }, 400);
    const body = JSON.parse(text);
    if (!body || Array.isArray(body) || Object.keys(body).join() !== "runId" || typeof body.runId !== "string" || !/^[a-f0-9]{64}$/.test(body.runId)) return json({ error: "Choose one original extraction run" }, 400);
    const original = await knowledgeRun(body.runId);
    if (!original || original.user_id !== userId) return json({ error: "Extraction not available" }, 404);
    const source = await knowledgeSource(userId, original.document_id);
    if (!source || source.courseId !== original.course_id || source.hash !== original.source_hash || source.inputHash !== original.input_hash) return json({ error: "Original extraction no longer matches an accessible source" }, 409);
    const provider = knowledgeProvider();
    if (!provider || !knowledgeExtractionConfigured(provider) || provider.provider !== original.provider || provider.model !== original.model) return json({ error: "Repair the original provider configuration before recovery" }, 503);
    const limited = await requestBudgetResponse(userId, "ai"); if (limited) return limited;
    const run = await recoverKnowledgeRun(original, source);
    if (!run) return json({ error: "Only an original failed manual extraction can receive one recovery" }, 409);
    if (run.status === "queued") {
      try { await dispatchKnowledgeExtraction(run.id); } catch { /* Reconciliation delivers the saved queue. */ }
    }
    return json({ originalRunId: original.id, runId: run.id, status: run.status, attempts: run.attempts, message: "One recovery run per original extraction; original attempts and usage are retained" }, run.status === "queued" ? 202 : 200);
  } catch (error) {
    return authErrorResponse(error) || (error instanceof SyntaxError ? json({ error: "Invalid JSON" }, 400) : json({ error: "Could not recover extraction" }, 503));
  }
}
