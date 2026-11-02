import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { knowledgeMirrorUnavailable } from "@/lib/knowledge-mirror-release";
import { knowledgeQuery, knowledgeWrite } from "@/lib/knowledge-mirror-store";
import { automationConfigured, scanKnowledgeAutomation, type KnowledgeAutomation } from "@/lib/knowledge-mirror-automation";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
async function status(userId: string, courseId: string) {
  const [preference] = await knowledgeQuery<KnowledgeAutomation>("SELECT * FROM knowledge_automation WHERE user_id=? AND course_id=?", [userId, courseId]);
  return { courseId, enabled: Boolean(preference?.enabled), configured: automationConfigured(), coverage: "Up to eight text chunks of 1,200 characters per document; three documents per scan. Uses your shared AI allowance. Imported material does not establish understanding." };
}
export async function GET(request: Request) {
  const paused = knowledgeMirrorUnavailable(); if (paused) return paused;
  try {
    const userId = requireTenantUserId(request), url = new URL(request.url), courseId = url.searchParams.get("courseId");
    if (!courseId || courseId.length > 191 || [...url.searchParams.keys()].some(key => key !== "courseId") || url.searchParams.getAll("courseId").length !== 1) return json({ error: "Choose one course" }, 400);
    if (!(await knowledgeQuery("SELECT id FROM courses WHERE id=? AND user_id=?", [courseId, userId])).length) return json({ error: "Course unavailable" }, 404);
    return json(await status(userId, courseId));
  } catch (error) { return authErrorResponse(error) || json({ error: "Automation unavailable" }, 503); }
}
export async function POST(request: Request) {
  const paused = knowledgeMirrorUnavailable(); if (paused) return paused;
  try {
    const userId = requireTenantUserId(request), body = await request.json().catch(() => null);
    if (!body || Object.keys(body).sort().join() !== "courseId,enabled" || typeof body.courseId !== "string" || !body.courseId || body.courseId.length > 191 || typeof body.enabled !== "boolean") return json({ error: "Choose a course and whether to enable automation" }, 400);
    if (!(await knowledgeQuery("SELECT id FROM courses WHERE id=? AND user_id=?", [body.courseId, userId])).length) return json({ error: "Course unavailable" }, 404);
    if (!body.enabled) {
      await knowledgeWrite("UPDATE knowledge_automation SET enabled=0,revision=revision+1,scan_cursor='' WHERE user_id=? AND course_id=? AND enabled=1", [userId, body.courseId]);
      return json(await status(userId, body.courseId));
    }
    if (!automationConfigured()) return json({ error: "Automatic extraction requires configured background processing and AI operating budgets" }, 503);
    // Single guarded insert/update keeps consent tied to the current connected school.
    const { isMysqlConfigured } = await import("@/lib/prisma");
    const suffix = isMysqlConfigured()
      ? "ON DUPLICATE KEY UPDATE revision=knowledge_automation.revision+IF(knowledge_automation.enabled=0 OR knowledge_automation.domain!=VALUES(domain),1,0),scan_cursor=IF(knowledge_automation.enabled=0 OR knowledge_automation.domain!=VALUES(domain),'',knowledge_automation.scan_cursor),domain=VALUES(domain),enabled=1"
      : "ON CONFLICT(course_id) DO UPDATE SET revision=knowledge_automation.revision+CASE WHEN knowledge_automation.enabled=0 OR knowledge_automation.domain!=excluded.domain THEN 1 ELSE 0 END,scan_cursor=CASE WHEN knowledge_automation.enabled=0 OR knowledge_automation.domain!=excluded.domain THEN '' ELSE knowledge_automation.scan_cursor END,domain=excluded.domain,enabled=1";
    const changed = await knowledgeWrite(`INSERT INTO knowledge_automation(course_id,user_id,domain,enabled,revision,scan_cursor,scanned_at) SELECT c.id,c.user_id,i.domain,1,1,'',? FROM courses c JOIN study_imports i ON i.course_id=c.id AND i.user_id=c.user_id JOIN user_settings s ON s.user_id=c.user_id WHERE c.id=? AND c.user_id=? AND c.is_hidden=0 AND i.enabled=1 AND i.domain=s.canvas_domain AND s.encrypted_canvas_token IS NOT NULL AND s.encrypted_canvas_token!='' ${suffix}`, [new Date(), body.courseId, userId]);
    if (!changed && !(await status(userId, body.courseId)).enabled) return json({ error: "Enable course imports for the connected school first" }, 409);
    try { await scanKnowledgeAutomation(body.courseId); } catch { /* Reconciliation retries without delaying consent persistence. */ }
    return json(await status(userId, body.courseId));
  } catch (error) { return authErrorResponse(error) || json({ error: "Could not update automation" }, 503); }
}
