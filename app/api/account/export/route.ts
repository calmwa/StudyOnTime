import { NextResponse } from "next/server";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensureTenantUser, getDb } from "@/lib/db";
import { ensurePrismaTenantUser, isMysqlConfigured, prisma } from "@/lib/prisma";

/** Export only the authenticated tenant's non-secret academic data. */
export async function GET(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    if (isMysqlConfigured()) {
      await ensurePrismaTenantUser(userId);
      const [settings, user, courses, categories, assignments, tasks, announcements, documents, documentChunks, studyConversations, studyImports, studyMaterials, aiSummaries] = await Promise.all([
        prisma.userSettings.findUnique({ where: { userId }, select: { userId: true, appMode: true, canvasDomain: true, aiCreditsUsed: true, schedulerPrefsJson: true, lastSyncedAt: true, updatedAt: true } }),
        prisma.user.findUnique({ where: { id: userId }, select: { tier: true } }),
        prisma.course.findMany({ where: { userId } }), prisma.assignmentCategory.findMany({ where: { userId } }), prisma.assignment.findMany({ where: { userId } }), prisma.studyTask.findMany({ where: { userId } }), prisma.announcement.findMany({ where: { userId } }), prisma.document.findMany({ where: { userId } }), prisma.documentChunk.findMany({ where: { userId } }), prisma.studyConversation.findMany({ where: { userId } }), prisma.studyImport.findMany({ where: { userId } }), prisma.studyMaterial.findMany({ where: { userId } }), prisma.aiSummary.findMany({ where: { userId }, select: { id: true, courseId: true, payload: true, provider: true, model: true, inputTokens: true, outputTokens: true, createdAt: true } }),
      ]);
      return NextResponse.json({ exported_at: new Date().toISOString(), user_id: userId, tier: user?.tier || "free", settings, courses, categories, assignments, tasks, announcements, documents, documentChunks, aiSummaries, studyConversations, studyImports, studyMaterials }, { headers: { "Cache-Control": "no-store", "Content-Disposition": `attachment; filename=academic-copilot-${userId}.json` } });
    }
    ensureTenantUser(userId);
    const db = getDb();
    const rows = (table: string) => db.prepare(`SELECT * FROM ${table} WHERE user_id = ?`).all(userId);
    const settings = db.prepare("SELECT user_id, app_mode, canvas_domain, ai_credits_used, scheduler_prefs_json, last_synced_at, updated_at FROM user_settings WHERE user_id = ?").get(userId);
    return NextResponse.json({ exported_at: new Date().toISOString(), user_id: userId, settings, courses: rows("courses"), categories: rows("assignment_categories"), assignments: rows("assignments"), tasks: rows("study_tasks"), announcements: rows("announcements"), documents: rows("documents"), documentChunks: rows("document_chunks"), studyConversations: rows("study_conversations"), studyImports: rows("study_imports"), studyMaterials: rows("study_materials"), aiSummaries: db.prepare("SELECT id,course_id,payload,provider,model,input_tokens,output_tokens,created_at FROM ai_summaries WHERE user_id=?").all(userId) }, { headers: { "Cache-Control": "no-store", "Content-Disposition": `attachment; filename=academic-copilot-${userId}.json` } });
  } catch (error) {
    const authResponse = authErrorResponse(error);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: "Export failed" }, { status: 500 });
  }
}
