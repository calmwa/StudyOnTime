import { Inngest } from "inngest";
import { studyImportsEnabled } from "../study-imports";

export function inngestConfigured() {
  return studyImportsEnabled() && (process.env.NODE_ENV !== "production" && process.env.INNGEST_DEV === "1"
    || Boolean(process.env.INNGEST_EVENT_KEY && process.env.INNGEST_SIGNING_KEY));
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
