import { studyDocumentScope, STUDY_DOCUMENT_SQL } from "@/lib/study-document-access";
import { studyBuddyUnavailable } from "@/lib/study-buddy-release";
import { requestBudgetResponse } from "@/lib/request-budget";
import { NextResponse } from "next/server";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensurePrismaTenantUser, isMysqlConfigured, prisma } from "@/lib/prisma";
import { generateLegacyStudyResponse } from "@/lib/study-legacy-ai";
import { parseGroundedQuiz } from "@/lib/quiz";
import { ensureTenantUser, getDb } from "@/lib/db";
import { rankChunks, type RetrievedChunk } from "@/lib/rag";

// Allow the bounded provider call plus authentication and course-context queries.
export const maxDuration = 60;

export async function POST(request: Request) {
  const paused = studyBuddyUnavailable();
  if (paused) return paused;
  try {
    const userId = requireTenantUserId(request);
    const body = await request.json(); const courseId = typeof body.course_id === "string" ? body.course_id : ""; const topic = typeof body.topic === "string" ? body.topic.trim() : "";
    if (topic.length > 4000) return NextResponse.json({ error: "Topic must be 4,000 characters or fewer" }, { status: 400 });
    if (body.provider !== undefined && !["openai", "gemini", "ollama"].includes(body.provider)) return NextResponse.json({ error: "Invalid AI provider" }, { status: 400 });
    if (!courseId) return NextResponse.json({ error: "course_id is required" }, { status: 400 });
    let course: { code: string; name: string } | null | undefined;
    let candidates: RetrievedChunk[];
    if (isMysqlConfigured()) {
      await ensurePrismaTenantUser(userId);
      const limited = await requestBudgetResponse(userId, "ai"); if (limited) return limited;
      course = await prisma.course.findFirst({ where: { id: courseId, userId }, select: { code: true, name: true } });
      if (!course) return NextResponse.json({ error: "Course not found" }, { status: 404 });
      const chunks = await prisma.documentChunk.findMany({ where: { userId, courseId, document: await studyDocumentScope(userId, courseId) }, include: { document: { select: { fileName: true } } }, orderBy: [{ documentId: "asc" }, { chunkIndex: "asc" }], take: 10000 });
      candidates = chunks.map((c) => ({ id: c.id, document_id: c.documentId, file_name: c.document.fileName, course_id: c.courseId, chunk_index: c.chunkIndex, content: c.content, score: 0 }));
    } else {
      ensureTenantUser(userId);
    const limited = await requestBudgetResponse(userId, "ai"); if (limited) return limited;
      const db = getDb();
      course = db.prepare("SELECT code, name FROM courses WHERE id = ? AND user_id = ?").get(courseId, userId) as { code: string; name: string } | undefined;
      if (!course) return NextResponse.json({ error: "Course not found" }, { status: 404 });
      candidates = db.prepare(`SELECT c.id, c.document_id, d.file_name, c.course_id, c.chunk_index, c.content, 0 AS score FROM document_chunks c JOIN documents d ON d.id = c.document_id AND d.user_id = c.user_id WHERE c.user_id = ? AND c.course_id = ? AND ${STUDY_DOCUMENT_SQL} ORDER BY c.document_id, c.chunk_index LIMIT 10000`).all(userId, courseId) as RetrievedChunk[];
    }
    const ranked = topic ? rankChunks(candidates, topic, 8) : candidates.slice(0, 8);
    if (!ranked.length) return NextResponse.json({ error: "No matching course material. Upload notes or choose a different topic before generating a quiz." }, { status: 422 });
    const sources = ranked.map((c) => ({ file_name: c.file_name, chunk_index: c.chunk_index, source_url: `/api/documents/${encodeURIComponent(c.document_id)}` }));
    const context = ranked.map((c, i) => `[Source ${i + 1}] ${c.content}`).join("\n\n");
    try {
      const result = await generateLegacyStudyResponse(userId, [{ role: "system", content: "Create a short active-recall quiz from the supplied course material. Return strict JSON only: {questions:[{question:string,answer:string,explanation:string,source:number}]}. Create 3-5 questions, cite a source number, and never invent facts." }, { role: "user", content: `Course: ${course.code} — ${course.name}\nTopic: ${topic || "core concepts"}\n\n${context}` }], body.provider);
      const quiz = parseGroundedQuiz(result.text, ranked.length);
      return NextResponse.json({ success: true, provider: result.provider, grounding: "indexed", quiz, sources });
    } catch {
      return NextResponse.json({ success: true, provider: "fallback", grounding: "indexed", sources, quiz: { questions: ranked.slice(0, 3).map((c, index) => ({ question: `Explain the main idea in this passage: ${c.content.slice(0, 180)}`, answer: c.content, explanation: "Review the cited course passage and explain it in your own words.", source: index + 1 })) } });
    }
  } catch (error) {
    const authResponse = authErrorResponse(error); if (authResponse) return authResponse;
    return NextResponse.json({ error: "Quiz generation failed" }, { status: 500 });
  }
}
