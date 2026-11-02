import { knowledgeQuery, knowledgeWrite, knowledgeSource, queueKnowledgeRun, type KnowledgeRun } from "./knowledge-mirror-store";
import { studyImportsEnabled } from "./study-imports";
import { knowledgeMirrorEnabled } from "./knowledge-mirror-release";
import { knowledgeProvider } from "./knowledge-mirror";
import { quoteStudyCost, studyCostEnabled } from "./study-cost";
import { dispatchKnowledgeExtraction, inngestConfigured } from "./inngest/client";

export interface KnowledgeAutomation { course_id: string; user_id: string; domain: string; enabled: number | boolean; revision: number; scan_cursor: string; }
export const AUTOMATION_SCOPE = `EXISTS (SELECT 1 FROM study_imports i JOIN user_settings s ON s.user_id=i.user_id JOIN courses c ON c.id=i.course_id WHERE i.course_id=a.course_id AND i.user_id=a.user_id AND c.user_id=a.user_id AND c.is_hidden=0 AND i.enabled=1 AND i.domain=a.domain AND s.canvas_domain=a.domain AND s.encrypted_canvas_token IS NOT NULL AND s.encrypted_canvas_token!='')`;
export function automationConfigured() {
  const provider = knowledgeProvider();
  if (!knowledgeMirrorEnabled() || !studyImportsEnabled() || !inngestConfigured() || !provider || !studyCostEnabled()) return false;
  try { return Boolean(quoteStudyCost(provider.provider, provider.model, { texts: ["configuration check"], maxOutputTokens: 1800 })); } catch { return false; }
}
export async function automationAllowed(run: KnowledgeRun) {
  if (run.automatic_revision == null) return true;
  return automationConfigured() && Boolean((await knowledgeQuery(`SELECT a.course_id FROM knowledge_automation a WHERE a.course_id=? AND a.user_id=? AND a.enabled=1 AND a.revision=? AND a.domain=? AND ${AUTOMATION_SCOPE}`, [run.course_id, run.user_id, run.automatic_revision, run.automatic_domain])).length);
}
export async function scanKnowledgeAutomation(courseId?: string) {
  if (!automationConfigured()) return { scanned: 0, queued: 0 };
  const provider = knowledgeProvider()!;
  const courses = await knowledgeQuery<KnowledgeAutomation>(`SELECT a.* FROM knowledge_automation a WHERE a.enabled=1 AND ${AUTOMATION_SCOPE}${courseId ? " AND a.course_id=?" : ""} ORDER BY a.scanned_at,a.course_id LIMIT 5`, courseId ? [courseId] : []);
  let queued = 0, scanned = 0;
  for (const course of courses) {
    const documents = await knowledgeQuery<{id: string}>(`SELECT d.id FROM documents d JOIN study_materials m ON m.document_id=d.id AND m.id=d.material_id WHERE d.user_id=? AND d.course_id=? AND m.status='ready' AND d.id>? ORDER BY d.id LIMIT 4`, [course.user_id, course.course_id, course.scan_cursor]);
    for (const document of documents.slice(0, 3)) {
      scanned++;
      const source = await knowledgeSource(course.user_id, document.id); if (!source) continue;
      const run = await queueKnowledgeRun(source, provider.provider, provider.model, { revision: course.revision, domain: course.domain });
      if (run.status !== "queued" || run.attempts >= 3) continue;
      try { await dispatchKnowledgeExtraction(run.id); queued++; } catch { /* Durable queue is reconciled separately. */ }
    }
    await knowledgeWrite("UPDATE knowledge_automation SET scan_cursor=?,scanned_at=? WHERE course_id=? AND revision=?", [documents.length > 3 ? documents[2].id : "", new Date(), course.course_id, course.revision]);
  }
  return { scanned, queued };
}
