import { exportAcademicEvidence } from "@/lib/academic-evidence";
import { readStudyPreferences } from "@/lib/study-preferences";
import { exportStudyMemory } from "@/lib/study-memory";
import { exportKnowledgeMirror } from "@/lib/knowledge-mirror-store";
import { exportStudyUsage } from "@/lib/study-usage";
import { publicStudyMessages } from "@/lib/study-workspace";
import { studyDocumentScope, STUDY_DOCUMENT_SQL } from "@/lib/study-document-access";
import { NextResponse } from "next/server";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensureTenantUser, getDb } from "@/lib/db";
import { ensurePrismaTenantUser, isMysqlConfigured, prisma } from "@/lib/prisma";

const exportedCourse = (course: object) => Object.fromEntries(Object.entries(course).filter(([key]) => !["studyMemoryJson", "studyMemoryRevision", "study_memory_json", "study_memory_revision", "canvasSnapshotConnection", "canvas_snapshot_connection"].includes(key)));

/** Export only the authenticated tenant's non-secret academic data. */
export async function GET(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    if (isMysqlConfigured()) {
      await ensurePrismaTenantUser(userId);
      const [settings, user, courses, categories, assignments, tasks, announcements, documents, documentChunks, studyConversations, studyImports, studyMaterials, aiSummaries, studyUsage, assignmentFileLinks, knowledgeMirror] = await Promise.all([
        prisma.userSettings.findUnique({ where: { userId }, select: { userId: true, appMode: true, canvasDomain: true, aiCreditsUsed: true, schedulerPrefsJson: true, lastSyncedAt: true, updatedAt: true } }),
        prisma.user.findUnique({ where: { id: userId }, select: { tier: true } }),
        prisma.course.findMany({ where: { userId } }), prisma.assignmentCategory.findMany({ where: { userId } }), prisma.assignment.findMany({ where: { userId } }), prisma.studyTask.findMany({ where: { userId } }), prisma.announcement.findMany({ where: { userId } }), prisma.document.findMany({ where: await studyDocumentScope(userId) }), prisma.documentChunk.findMany({ where: { userId, document: await studyDocumentScope(userId) } }), prisma.studyConversation.findMany({ where: { userId } }), prisma.studyImport.findMany({ where: { userId } }), prisma.studyMaterial.findMany({ where: { userId } }), prisma.aiSummary.findMany({ where: { userId }, select: { id: true, courseId: true, payload: true, provider: true, model: true, inputTokens: true, outputTokens: true, createdAt: true } }),
        exportStudyUsage(userId),
        prisma.assignmentFileLink.findMany({ where: { userId } }),
        exportKnowledgeMirror(userId),
      ]);
      const available = documents.map(d => ({id:d.id,hash:d.fileHash}));
      const courseStudySessions = (await prisma.courseStudySession.findMany({ where: { userId } })).map(c => ({ ...c, messagesJson: JSON.stringify(publicStudyMessages(JSON.parse(c.messagesJson), available)) }));
      const safeConversations = studyConversations.map(c => ({...c,messagesJson:JSON.stringify(publicStudyMessages(JSON.parse(c.messagesJson),available))}));
      return NextResponse.json({ exported_at: new Date().toISOString(), user_id: userId, studyPreferences: await readStudyPreferences(userId), studyMemory: await exportStudyMemory(userId), academicEvidence: await exportAcademicEvidence(userId), tier: user?.tier || "free", settings, courses: courses.map(exportedCourse), categories, assignments, tasks, announcements, documents, documentChunks, aiSummaries, studyConversations: safeConversations, courseStudySessions, studyChecklists: await prisma.studyChecklist.findMany({where:{userId}}), studyImports, studyMaterials, studyUsage, assignmentFileLinks, knowledgeMirror }, { headers: { "Cache-Control": "no-store", "Content-Disposition": `attachment; filename=academic-copilot-${userId}.json` } });
    }
    ensureTenantUser(userId);
    const db = getDb();
    const rows = (table: string) => db.prepare(`SELECT * FROM ${table} WHERE user_id = ?`).all(userId);
    const available = db.prepare(`SELECT d.id,d.file_hash AS hash FROM documents d WHERE d.user_id=? AND ${STUDY_DOCUMENT_SQL}`).all(userId) as {id:string;hash:string}[];
    const conversations = (rows("study_conversations") as {messages_json:string}[]).map(c => ({...c,messages_json:JSON.stringify(publicStudyMessages(JSON.parse(c.messages_json),available))}));
    const settings = db.prepare("SELECT user_id, app_mode, canvas_domain, ai_credits_used, scheduler_prefs_json, last_synced_at, updated_at FROM user_settings WHERE user_id = ?").get(userId);
    return NextResponse.json({ exported_at: new Date().toISOString(), user_id: userId, studyPreferences: await readStudyPreferences(userId), studyMemory: await exportStudyMemory(userId), academicEvidence: await exportAcademicEvidence(userId), settings, courses: (rows("courses") as object[]).map(exportedCourse), categories: rows("assignment_categories"), assignments: rows("assignments"), tasks: rows("study_tasks"), announcements: rows("announcements"), documents: db.prepare(`SELECT d.* FROM documents d WHERE d.user_id=? AND ${STUDY_DOCUMENT_SQL}`).all(userId), documentChunks: db.prepare(`SELECT c.* FROM document_chunks c JOIN documents d ON d.id=c.document_id WHERE c.user_id=? AND d.user_id=? AND ${STUDY_DOCUMENT_SQL}`).all(userId,userId), studyConversations: conversations, studyChecklists: rows("study_checklists"), courseStudySessions: (rows("course_study_sessions") as {messages_json:string}[]).map(c => ({...c,messages_json:JSON.stringify(publicStudyMessages(JSON.parse(c.messages_json),available))})), studyImports: rows("study_imports"), studyMaterials: rows("study_materials"), assignmentFileLinks: rows("assignment_file_links"), knowledgeMirror: await exportKnowledgeMirror(userId), studyUsage: await exportStudyUsage(userId), aiSummaries: db.prepare("SELECT id,course_id,payload,provider,model,input_tokens,output_tokens,created_at FROM ai_summaries WHERE user_id=?").all(userId) }, { headers: { "Cache-Control": "no-store", "Content-Disposition": `attachment; filename=academic-copilot-${userId}.json` } });
  } catch (error) {
    const authResponse = authErrorResponse(error);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: "Export failed" }, { status: 500 });
  }
}
