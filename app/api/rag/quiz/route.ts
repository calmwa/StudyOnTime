import { NextResponse } from "next/server";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensurePrismaTenantUser, isMysqlConfigured, prisma } from "@/lib/prisma";
import { generateAIResponse } from "@/lib/ai";
import { rankChunks } from "@/lib/rag";

export async function POST(request: Request) {
  try {
    if (!isMysqlConfigured()) return NextResponse.json({ error: "Quiz generation requires the MySQL adapter" }, { status: 503 });
    const userId = requireTenantUserId(request); await ensurePrismaTenantUser(userId);
    const body = await request.json(); const courseId = typeof body.course_id === "string" ? body.course_id : ""; const topic = typeof body.topic === "string" ? body.topic.trim() : "";
    if (!courseId) return NextResponse.json({ error: "course_id is required" }, { status: 400 });
    const course = await prisma.course.findFirst({ where: { id: courseId, userId }, select: { code: true, name: true } }); if (!course) return NextResponse.json({ error: "Course not found" }, { status: 404 });
    const chunks = await prisma.documentChunk.findMany({ where: { userId, courseId }, include: { document: { select: { fileName: true } } }, take: 10000 });
    const ranked = rankChunks(chunks.map((c) => ({ id: c.id, document_id: c.documentId, file_name: c.document.fileName, course_id: c.courseId, chunk_index: c.chunkIndex, content: c.content, score: 0 })), topic || course.name, 8);
    const context = ranked.map((c, i) => `[Source ${i + 1}] ${c.content}`).join("\n\n");
    try {
      const result = await generateAIResponse([{ role: "system", content: "Create a short active-recall quiz from the supplied course material. Return strict JSON only: {questions:[{question:string,answer:string,explanation:string,source:number}]}. Create 3-5 questions, cite a source number, and never invent facts." }, { role: "user", content: `Course: ${course.code} — ${course.name}\nTopic: ${topic || "core concepts"}\n\n${context}` }], body.provider);
      const quiz = JSON.parse(result.text.replace(/^```json\s*|\s*```$/g, ""));
      return NextResponse.json({ success: true, provider: result.provider, grounding: "indexed", quiz });
    } catch {
      return NextResponse.json({ success: true, provider: "fallback", grounding: ranked.length ? "indexed" : "course-fallback", quiz: { questions: ranked.slice(0, 3).map((c) => ({ question: `Explain the main idea in this passage: ${c.content.slice(0, 180)}`, answer: c.content, explanation: "Review the cited course passage and explain it in your own words.", source: 1 })) } });
    }
  } catch (error) {
    const authResponse = authErrorResponse(error); if (authResponse) return authResponse;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Quiz generation failed" }, { status: 500 });
  }
}
