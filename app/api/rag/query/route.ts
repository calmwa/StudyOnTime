import { NextResponse } from "next/server";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensureTenantUser, getDb } from "@/lib/db";
import { generateAIResponse } from "@/lib/ai";
import { rankChunks, RetrievedChunk } from "@/lib/rag";

export async function POST(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    ensureTenantUser(userId);
    const body = await request.json();
    const query = typeof body.query === "string" ? body.query.trim() : "";
    if (query.length < 3 || query.length > 4_000) return NextResponse.json({ error: "query must be between 3 and 4,000 characters" }, { status: 400 });
    const courseId = typeof body.course_id === "string" && body.course_id ? body.course_id : null;
    const rows = getDb().prepare(`SELECT dc.id, dc.document_id, d.file_name, dc.course_id, c.code AS course_code, dc.chunk_index, dc.content FROM document_chunks dc JOIN documents d ON d.id=dc.document_id JOIN courses c ON c.id=dc.course_id WHERE dc.user_id = ? ${courseId ? "AND dc.course_id = ?" : ""} LIMIT 10000`).all(...(courseId ? [userId, courseId] : [userId])) as RetrievedChunk[];
    const sources = rankChunks(rows, query, Math.min(Number(body.top_k) || 6, 8));
    if (!sources.length) return NextResponse.json({ success: true, answer: "I couldn't find relevant material in your indexed documents.", sources: [] });
    const context = sources.map((source, index) => `[Source ${index + 1}: ${source.file_name}, chunk ${source.chunk_index + 1}]\n${source.content}`).join("\n\n");
    let answer: string;
    try {
      const result = await generateAIResponse([{ role: "system", content: "Answer only from the supplied course material. Cite claims inline using [Source N]. If the material is insufficient, say so explicitly." }, { role: "user", content: `Question: ${query}\n\nCourse material:\n${context}` }], body.provider);
      answer = result.text;
    } catch (error) {
      answer = `Relevant indexed passages:\n\n${sources.map((source, index) => `[Source ${index + 1}] ${source.content}`).join("\n\n")}`;
    }
    return NextResponse.json({ success: true, answer, sources: sources.map(({ id, document_id, file_name, course_id, course_code, chunk_index, score }) => ({ id, document_id, file_name, course_id, course_code, chunk_index, score })) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const authResponse = authErrorResponse(error);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: error instanceof Error ? error.message : "RAG query failed" }, { status: 500 });
  }
}
