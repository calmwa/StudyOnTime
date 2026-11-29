import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { studyBuddyUnavailable } from "@/lib/study-buddy-release";
import { canvasImportContext, studyImportsEnabled } from "@/lib/study-imports";
import { getStudyImport, listStudyMaterials, queueStudyImport } from "@/lib/study-import-store";
import { dispatchStudyImport, inngestConfigured } from "@/lib/inngest/client";
import { requestBudgetResponse } from "@/lib/request-budget";
import { isMysqlConfigured, prisma } from "@/lib/prisma";
import { getDb } from "@/lib/db";
const json = (body: unknown,status = 200) => Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
async function ownedCourse(userId: string,courseId: string) {
  return isMysqlConfigured() ? Boolean(await prisma.course.findFirst({where:{id:courseId,userId},select:{id:true}})) : Boolean(getDb().prepare("SELECT 1 FROM courses WHERE id=? AND user_id=?").get(courseId,userId));
}
export async function GET(request: Request) {
  const paused = studyBuddyUnavailable(); if (paused) return paused;
  try {
    const userId = requireTenantUserId(request), courseId = new URL(request.url).searchParams.get("course") || "";
    if (!await ownedCourse(userId,courseId)) return json({error:"Course not found"},404);
    const canvas = await canvasImportContext(userId,courseId);
    const record = await getStudyImport(courseId);
    return json({ moduleDiscovery:process.env.STUDY_MODULE_LINKS_ENABLED === "true", configured:studyImportsEnabled() && inngestConfigured(), connected:Boolean(canvas?.token), enabled:record?.enabled || false, status:record?.status || "disabled", lastSyncedAt:record?.syncedAt || null, error:record?.lastError || null, materials:await listStudyMaterials(userId,courseId) });
  } catch (error) { return authErrorResponse(error) || json({error:"Import status unavailable"},503); }
}
export async function POST(request: Request) {
  const paused = studyBuddyUnavailable(); if (paused) return paused;
  try {
    const userId = requireTenantUserId(request);
    const body = await request.json().catch(() => null);
    if (!body || typeof body.courseId !== "string" || !["enable","sync","disable"].includes(body.action)) return json({error:"Choose a course and import action"},400);
    if (!await ownedCourse(userId,body.courseId)) return json({error:"Course not found"},404);
    const old = await getStudyImport(body.courseId);
    if (body.action === "disable") {
      if (old) await queueStudyImport(userId,body.courseId,old.domain,false);
      return json({success:true,status:"disabled"});
    }
    if (!studyImportsEnabled() || !inngestConfigured()) return json({error:"Background imports are not configured yet. You can still upload PDFs."},503);
    if (body.action === "sync" && !old?.enabled) return json({error:"Enable course imports first"},400);
    const canvas = await canvasImportContext(userId,body.courseId);
    if (!canvas?.token) return json({error:"Connect this course to Canvas first"},400);
    const limited = await requestBudgetResponse(userId,"documents"); if (limited) return limited;
    const record = await queueStudyImport(userId,body.courseId,canvas.domain,true);
    try { await dispatchStudyImport(record.courseId,record.runId); }
    catch { return json({success:true,status:"queued",message:"Saved. Waiting for the background service; automatic reconciliation will retry delivery."},202); }
    return json({success:true,status:record.status},202);
  } catch (error) { return authErrorResponse(error) || json({error:"Could not update the import. Reload and retry."},503); }
}
