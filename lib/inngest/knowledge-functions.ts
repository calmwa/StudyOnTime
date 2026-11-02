import { inngest, dispatchKnowledgeExtraction, inngestConfigured } from "./client";
import { knowledgeMirrorEnabled } from "../knowledge-mirror-release";
import { processKnowledgeExtraction, pendingKnowledgeExtractions } from "../knowledge-mirror";
export const extractKnowledge = inngest.createFunction({
  id: "knowledge-document-extraction", triggers: { event: "knowledge/extraction.requested" }, retries: 2,
  concurrency: [{ limit: 1, key: "event.data.runId" }, { limit: 2 }],
}, async ({ event, step }) => {
  if (!knowledgeMirrorEnabled() || !inngestConfigured()) return { status: "paused" };
  if (typeof event.data.runId !== "string" || !/^[a-f0-9]{64}$/.test(event.data.runId)) return { status: "invalid" };
  return step.run("extract-and-publish", () => processKnowledgeExtraction(event.data.runId));
});
export const reconcileKnowledge = inngest.createFunction({ id: "knowledge-extraction-reconcile", triggers: { cron: "*/5 * * * *" } }, async ({ step }) => {
  if (!knowledgeMirrorEnabled() || !inngestConfigured()) return { sent: 0 };
  await step.run("scan-opted-in-materials", async () => {
    try { return await (await import("../knowledge-mirror-automation")).scanKnowledgeAutomation(); } catch { return { failed: true }; }
  });
  await step.run("track-saved-study-interactions", async () => {
    try { return await (await import("../knowledge-mirror-tracking")).reconcileStudyInteractions(); } catch { return { failed: true }; }
  });
  const pending = await step.run("pending", pendingKnowledgeExtractions);
  let sent = 0;
  for (const run of pending) await step.run(`dispatch-${run.id}`, async () => {
    try { await dispatchKnowledgeExtraction(run.id); sent++; } catch { /* Pending run remains durable for the next bounded sweep. */ }
  });
  return { sent };
});
