import { inngest, dispatchStudyImport, inngestConfigured } from "./client";
import { discoverStudyMaterials, prepareStudyMaterial, canvasImportContext } from "../study-imports";
import { dueStudyImports, queueStudyImport, finishStudyImport } from "../study-import-store";

export const importCourseMaterials = inngest.createFunction({
  id: "study-course-materials", triggers: { event: "study/course.import.requested" },
  retries: 3, concurrency: [{ limit: 1, key: "event.data.courseId" }, { limit: 4 }],
  idempotency: "event.data.runId",
  onFailure: async ({ event }) => {
    const data = event.data.event.data;
    if (typeof data.courseId === "string" && typeof data.runId === "string") await finishStudyImport(data.courseId,data.runId,true);
  },
}, async ({ event, step }) => {
  if (!inngestConfigured()) return { paused: true };
  const { courseId,runId } = event.data;
  if (typeof courseId !== "string" || typeof runId !== "string") return { invalid: true };
  const ids = await step.run("discover-materials", () => discoverStudyMaterials(courseId,runId));
  for (const id of ids) await step.run(`prepare-${id}`, async () => { await prepareStudyMaterial(courseId,runId,id); return { id }; });
  await step.run("complete-import", () => finishStudyImport(courseId,runId));
  return { processed: ids.length };
});

export async function reconcileStudyImports() {
  if (!inngestConfigured()) return 0;
  const pending = await dueStudyImports();
  let sent = 0;
  for (const record of pending) {
    try {
      const context = await canvasImportContext(record.userId,record.courseId);
      if (!context?.token || context.domain !== record.domain) {
        await queueStudyImport(record.userId,record.courseId,record.domain,false); continue;
      }
      const queued = record.status === "queued" ? record : await queueStudyImport(record.userId,record.courseId,record.domain,true);
      await dispatchStudyImport(queued.courseId,queued.runId); sent++;
    } catch { /* A failed delivery stays queued. One bad connection must not starve others. */ }
  }
  return sent;
}
export const reconcileImports = inngest.createFunction({
  id: "study-import-reconciliation", triggers: { cron: "*/5 * * * *" }, concurrency: 1, retries: 2,
}, async ({ step }) => ({ dispatched: await step.run("dispatch-pending",reconcileStudyImports) }));
