import { studySemanticEnabled } from "../study-vector-client";
import { Inngest } from "inngest";
import { knowledgeMirrorEnabled } from "../knowledge-mirror-release";
import { studyImportsEnabled } from "../study-imports";

export function inngestConfigured() {
  return (studyImportsEnabled() || studySemanticEnabled() || knowledgeMirrorEnabled()) && (process.env.NODE_ENV !== "production" && process.env.INNGEST_DEV === "1"
    || Boolean(process.env.INNGEST_EVENT_KEY && process.env.INNGEST_SIGNING_KEY));
}

export async function dispatchKnowledgeExtraction(runId: string) {
  if (!knowledgeMirrorEnabled() || !inngestConfigured()) throw new Error("Knowledge extraction is not configured");
  await inngest.send({ id: `knowledge:${runId}:${Math.floor(Date.now() / 300_000)}`, name: "knowledge/extraction.requested", data: { runId } });
}
export const inngest = new Inngest({
  id: "academic-copilot-study",
  // Never let a production deployment accept unsigned development invocations.
  isDev: process.env.NODE_ENV !== "production" && process.env.INNGEST_DEV === "1",
  checkpointing: false,
});
export async function dispatchStudyImport(courseId: string, runId: string) {
  if (!inngestConfigured()) throw new Error("Background imports are not configured");
  await inngest.send({ id: runId, name: "study/course.import.requested", data: { courseId, runId } });
}

export async function dispatchStudyIndex(documentId: string, retryEventId?: string) {
  if (!studySemanticEnabled() || !inngestConfigured()) return;
  // Time bucket permits later reconciliation after a failed delivery/run. The
  // database content manifest skips repeated successful embeddings.
  await inngest.send({id:retryEventId || `index:${documentId}:${Math.floor(Date.now()/300_000)}`,name:"study/document.index.requested",data:{documentId}});
}
