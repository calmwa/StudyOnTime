import { reconcileStudyUsage } from "../study-usage";
import { indexStudyDocument, pendingStudyIndexes, failStudyIndex } from "../study-semantic";
import { inngest, dispatchStudyImport, dispatchStudyIndex, inngestConfigured } from "./client";
import { discoverStudyMaterials, prepareStudyMaterial, canvasImportContext, studyImportsEnabled } from "../study-imports";
import { dueStudyImports, queueStudyImport, finishStudyImport, getStudyMaterial } from "../study-import-store";

export const importCourseMaterials = inngest.createFunction({
  id: "study-course-materials", triggers: { event: "study/course.import.requested" },
  retries: 3, concurrency: [{ limit: 1, key: "event.data.courseId" }, { limit: 4 }],
  idempotency: "event.data.runId",
  onFailure: async ({ event }) => {
    const data = event.data.event.data;
    if (typeof data.courseId === "string" && typeof data.runId === "string") await finishStudyImport(data.courseId,data.runId,true);
  },
}, async ({ event, step }) => {
  if (!inngestConfigured() || !studyImportsEnabled()) return { paused: true };
  const { courseId,runId } = event.data;
  if (typeof courseId !== "string" || typeof runId !== "string") return { invalid: true };
  const ids = await step.run("discover-materials", () => discoverStudyMaterials(courseId,runId));
  for (const id of ids) await step.run(`prepare-${id}`, async () => { await prepareStudyMaterial(courseId,runId,id); return { id }; });
  await step.run("queue-semantic-indexes",async () => {
    for (const id of ids) {
      const material=await getStudyMaterial(id);
      if (material?.status==="ready" && material.documentId) await dispatchStudyIndex(material.documentId);
    }
  });
  await step.run("prepare-module-associations", async () => {
    const { moduleLinksEnabled, refreshStudyModuleLinks } = await import("../study-module-links");
    if (!moduleLinksEnabled()) return { paused: true };
    const { getStudyImport } = await import("../study-import-store");
    const record = await getStudyImport(courseId);
    if (!record?.enabled || record.runId !== runId) return { canceled: true };
    const { consumeRequestBudget } = await import("../request-budget");
    if (await consumeRequestBudget(record.userId, "canvas")) return { limited: true };
    try { return await refreshStudyModuleLinks(record.userId, courseId); }
    catch { return { failed: true }; } // Optional discovery never blocks usable PDFs.
  });
  await step.run("complete-import", () => finishStudyImport(courseId,runId));
  await step.run("queue-knowledge-extraction", async () => {
    try { return await (await import("../knowledge-mirror-automation")).scanKnowledgeAutomation(courseId); } catch { return { failed: true }; }
  });
  return { processed: ids.length };
});

export async function reconcileStudyImports() {
  if (!inngestConfigured() || !studyImportsEnabled()) return 0;
  const pending = await dueStudyImports();
  let sent = 0;
  for (const record of pending) {
    try {
      const context = await canvasImportContext(record.userId,record.courseId);
      if (!context?.token || context.domain !== record.domain) {
        await queueStudyImport(record.userId,record.courseId,record.domain,false); continue;
      }
      const queued = await queueStudyImport(record.userId,record.courseId,record.domain,true);
      await dispatchStudyImport(queued.courseId,queued.runId); sent++;
    } catch { /* A failed delivery stays queued. One bad connection must not starve others. */ }
  }
  return sent;
}
export const reconcileImports = inngest.createFunction({
  id: "study-import-reconciliation", triggers: { cron: "*/5 * * * *" }, concurrency: 1, retries: 2,
}, async ({ step }) => ({ dispatched: await step.run("dispatch-pending",reconcileStudyImports) }));

export const indexStudyMaterial = inngest.createFunction({
  id:"study-document-index",triggers:{event:"study/document.index.requested"},retries:2,
  concurrency:[{limit:1,key:"event.data.documentId"},{limit:2}],
  onFailure:async ({event})=> {
    const id=event.data.event.data.documentId;
    if (typeof id==="string" && id.length<=200) await failStudyIndex(id);
  },
},async ({event,step}) => {
  if (typeof event.data.documentId!=="string" || event.data.documentId.length>200) return {invalid:true};
  return step.run("embed-and-index",()=>indexStudyDocument(event.data.documentId));
});
export const reconcileStudyIndexes = inngest.createFunction({
  id:"study-index-reconciliation",triggers:{cron:"*/5 * * * *"},concurrency:1,retries:2,
},async ({step})=>step.run("queue-unindexed-documents",async()=>{
  if (!inngestConfigured()) return {queued:0};
  const pending=await pendingStudyIndexes();
  for (const document of pending) await dispatchStudyIndex(document.id);
  return {queued:pending.length};
}));

export const reconcileUsage = inngest.createFunction({
  id: "study-usage-reconciliation", triggers: { cron: "*/5 * * * *" }, concurrency: 1, retries: 2,
}, async ({ step }) => {
  if (!inngestConfigured()) return { interrupted: 0 };
  return { interrupted: await step.run("expire-interrupted-attempts", reconcileStudyUsage) };
});
