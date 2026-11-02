import { studyDocumentScope, STUDY_DOCUMENT_SQL } from "@/lib/study-document-access";
import { studyBuddyUnavailable } from "@/lib/study-buddy-release";
import { requestBudgetResponse } from "@/lib/request-budget";
import { NextResponse } from "next/server";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensureTenantUser, getDb } from "@/lib/db";
import { ensurePrismaTenantUser, isMysqlConfigured, prisma } from "@/lib/prisma";
import { generateLegacyStudyResponse } from "@/lib/study-legacy-ai";
import { rankChunks, RetrievedChunk } from "@/lib/rag";

// Allow the bounded provider call plus authentication and course-context queries.
export const maxDuration = 60;

export async function POST(request: Request) {
  const paused = studyBuddyUnavailable();
  if (paused) return paused;
  try {
    const userId = requireTenantUserId(request);
    const body = await request.json();
    const query = typeof body.query === "string" ? body.query.trim() : "";
    if (query.length < 3 || query.length > 4_000) return NextResponse.json({ error: "query must be between 3 and 4,000 characters" }, { status: 400 });
    const courseId = typeof body.course_id === "string" && body.course_id ? body.course_id : null;
    if (isMysqlConfigured()) {
      await ensurePrismaTenantUser(userId);
      const limited = await requestBudgetResponse(userId, "ai"); if (limited) return limited;
      const chunkRows = await prisma.documentChunk.findMany({ where: { userId, ...(courseId ? { courseId } : {}), document: await studyDocumentScope(userId, courseId || undefined) }, include: { document: { select: { fileName: true, canvasUrl: true } }, course: { select: { code: true } } }, take: 10000 });
      const rows = chunkRows.map((row) => ({ id: row.id, document_id: row.documentId, file_name: row.document.fileName, canvas_url: row.document.canvasUrl || undefined, course_id: row.courseId, course_code: row.course.code, chunk_index: row.chunkIndex, content: row.content, score: 0 } satisfies RetrievedChunk));
      const sources = rankChunks(rows, query, Math.min(Number(body.top_k) || 6, 8));
      const selectedCourse = courseId ? await prisma.course.findFirst({ where: { id: courseId, userId }, select: { id: true, code: true, name: true, instructor: true, term: true, targetGrade: true, currentGrade: true } }) : undefined;
      const courseRows = selectedCourse ? [selectedCourse] : await prisma.course.findMany({ where: { userId, isHidden: false }, orderBy: { code: "asc" }, select: { id: true, code: true, name: true, instructor: true, term: true, targetGrade: true, currentGrade: true } });
      const assignments = selectedCourse ? await prisma.assignment.findMany({ where: { userId, courseId: selectedCourse.id }, orderBy: { dueAt: "asc" }, take: 20, select: { name: true, description: true, dueAt: true, pointsPossible: true, isSubmitted: true, isGraded: true } }) : [];
      const announcements = selectedCourse ? await prisma.announcement.findMany({ where: { userId, courseId: selectedCourse.id }, orderBy: { postedAt: "desc" }, take: 10, select: { title: true, message: true, postedAt: true, authorName: true } }) : [];
      const courseContext = JSON.stringify({ courses: courseRows, assignments, announcements });
      const hasWeakRetrieval = !sources.length || sources[0].score < 1.5;
      if (hasWeakRetrieval) {
        try {
          const result = await generateLegacyStudyResponse(userId, [{ role: "system", content: "You are Study Buddy for a university course dashboard. Provide a useful answer even when indexed course documents are missing or incomplete. Use only supplied course facts, distinguish general guidance, and recommend checking Canvas for policy accuracy." }, { role: "user", content: `Question: ${query}\n\nCourse dashboard context (may be incomplete):\n${courseContext}` }], body.provider);
          return NextResponse.json({ success: true, answer: result.text, sources: [], grounding: "course-fallback", provider: result.provider, context_course: selectedCourse?.code || null }, { headers: { "Cache-Control": "no-store" } });
        } catch {
          const label = selectedCourse ? `${selectedCourse.code} — ${selectedCourse.name}` : "your enrolled courses";
          return NextResponse.json({ success: true, answer: `I do not have enough indexed material to answer this reliably for ${label}. I can still help with general study guidance, but verify course-specific requirements in Canvas.`, sources: [], grounding: "course-fallback-unavailable", context_course: selectedCourse?.code || null }, { headers: { "Cache-Control": "no-store" } });
        }
      }
      const context = sources.map((source, index) => `[Source ${index + 1}: ${source.file_name}, chunk ${source.chunk_index + 1}]\n${source.content}`).join("\n\n");
      let answer: string;
      try {
        const result = await generateLegacyStudyResponse(userId, [{ role: "system", content: "Answer from supplied course material. Cite claims inline using [Source N], do not invent facts, and label general guidance." }, { role: "user", content: `Question: ${query}\n\nCourse dashboard context (may be incomplete):\n${courseContext}\n\nIndexed course material:\n${context}` }], body.provider);
        answer = result.text;
      } catch {
        answer = `Relevant indexed passages:\n\n${sources.map((source, index) => `[Source ${index + 1}] ${source.content}`).join("\n\n")}`;
      }
      return NextResponse.json({ success: true, answer, sources: sources.map(({ id, document_id, file_name, canvas_url, course_id, course_code, chunk_index, score }) => ({ id, document_id, file_name, source_url: canvas_url || `/api/documents/${encodeURIComponent(document_id)}`, course_id, course_code, chunk_index, score })), grounding: "indexed" }, { headers: { "Cache-Control": "no-store" } });
    }
    ensureTenantUser(userId);
    const limited = await requestBudgetResponse(userId, "ai"); if (limited) return limited;
    const db = getDb();
    const rows = db.prepare(`SELECT dc.id, dc.document_id, d.file_name, d.canvas_url, dc.course_id, c.code AS course_code, dc.chunk_index, dc.content FROM document_chunks dc JOIN documents d ON d.id=dc.document_id JOIN courses c ON c.id=dc.course_id WHERE dc.user_id = ? AND ${STUDY_DOCUMENT_SQL} ${courseId ? "AND dc.course_id = ?" : ""} LIMIT 10000`).all(...(courseId ? [userId, courseId] : [userId])) as RetrievedChunk[];
    const sources = rankChunks(rows, query, Math.min(Number(body.top_k) || 6, 8));
    const selectedCourse = courseId ? db.prepare("SELECT id, code, name, instructor, term, target_grade, current_grade FROM courses WHERE id = ? AND user_id = ?").get(courseId, userId) as { id: string; code: string; name: string; instructor?: string; term?: string; target_grade?: number; current_grade?: number } | undefined : undefined;
    const courseRows = selectedCourse ? [selectedCourse] : db.prepare("SELECT id, code, name, instructor, term, target_grade, current_grade FROM courses WHERE user_id = ? AND is_hidden = 0 ORDER BY code ASC").all(userId) as typeof selectedCourse[];
    const assignments = selectedCourse ? db.prepare("SELECT name, description, due_at, points_possible, is_submitted, is_graded FROM assignments WHERE user_id = ? AND course_id = ? ORDER BY due_at ASC LIMIT 20").all(userId, selectedCourse.id) : [];
    const announcements = selectedCourse ? db.prepare("SELECT title, message, posted_at, author_name FROM announcements WHERE user_id = ? AND course_id = ? ORDER BY posted_at DESC LIMIT 10").all(userId, selectedCourse.id) : [];
    const courseContext = JSON.stringify({ courses: courseRows, assignments, announcements });
    const hasWeakRetrieval = !sources.length || sources[0].score < 1.5;
    if (hasWeakRetrieval) {
      try {
        const result = await generateLegacyStudyResponse(userId, [
          { role: "system", content: "You are Study Buddy for a university course dashboard. Provide a useful answer even when indexed course documents are missing or incomplete. Follow these rules: use the course metadata, assignment list, and announcements supplied below as the only course-specific facts; do not invent syllabus rules, due dates, policies, readings, or instructor preferences; distinguish clearly between known course facts and general academic guidance; if the question cannot be answered from the supplied facts, say what is unknown and give a practical general answer; recommend checking the official Canvas course when policy-level accuracy matters. Keep the response concise and actionable." },
          { role: "user", content: `Question: ${query}\n\nCourse dashboard context (may be incomplete):\n${courseContext}` },
        ], body.provider);
        return NextResponse.json({ success: true, answer: result.text, sources: [], grounding: "course-fallback", provider: result.provider, context_course: selectedCourse?.code || null }, { headers: { "Cache-Control": "no-store" } });
      } catch {
        const label = selectedCourse ? `${selectedCourse.code} — ${selectedCourse.name}` : "your enrolled courses";
        return NextResponse.json({ success: true, answer: `I do not have enough indexed material to answer this reliably for ${label}. I can still help with general study guidance, but verify course-specific requirements in Canvas.`, sources: [], grounding: "course-fallback-unavailable", context_course: selectedCourse?.code || null }, { headers: { "Cache-Control": "no-store" } });
      }
    }
    const context = sources.map((source, index) => `[Source ${index + 1}: ${source.file_name}, chunk ${source.chunk_index + 1}]\n${source.content}`).join("\n\n");
    let answer: string;
    try {
      const result = await generateLegacyStudyResponse(userId, [{ role: "system", content: "Answer from the supplied course material and follow these rules: cite claims inline using [Source N]; do not invent course-specific policies or facts; if the indexed material is incomplete, use the course context supplied by the dashboard and clearly label general guidance versus known facts; recommend checking Canvas when required information is missing." }, { role: "user", content: `Question: ${query}\n\nCourse dashboard context (may be incomplete):\n${courseContext}\n\nIndexed course material:\n${context}` }], body.provider);
      answer = result.text;
    } catch (error) {
      answer = `Relevant indexed passages:\n\n${sources.map((source, index) => `[Source ${index + 1}] ${source.content}`).join("\n\n")}`;
    }
    return NextResponse.json({ success: true, answer, sources: sources.map(({ id, document_id, file_name, canvas_url, course_id, course_code, chunk_index, score }) => ({ id, document_id, file_name, source_url: canvas_url || `/api/documents/${encodeURIComponent(document_id)}`, course_id, course_code, chunk_index, score })), grounding: "indexed" }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const authResponse = authErrorResponse(error);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: "RAG query failed" }, { status: 500 });
  }
}
