import { NextResponse } from "next/server";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensureTenantUser } from "@/lib/db";
import { generateAIResponse } from "@/lib/ai";

/** Extract a conservative structured syllabus draft from text supplied by the client. */
export async function POST(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    ensureTenantUser(userId);
    const body = await request.json();
    if (typeof body.text !== "string" || body.text.trim().length < 20 || body.text.length > 100_000) {
      return NextResponse.json({ error: "text must be between 20 and 100,000 characters" }, { status: 400 });
    }
    const result = await generateAIResponse([
      { role: "system", content: "Extract syllabus facts. Return strict JSON only with keys courseName, instructor, term, gradingScale, categories, assignments. Do not invent missing values; use null or empty arrays." },
      { role: "user", content: body.text.trim() },
    ]);
    let parsed: unknown;
    try { parsed = JSON.parse(result.text.replace(/^```json\s*|\s*```$/g, "")); }
    catch { return NextResponse.json({ error: "AI returned invalid syllabus JSON", raw: result.text }, { status: 502 }); }
    return NextResponse.json({ success: true, provider: result.provider, syllabus: parsed }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const authResponse = authErrorResponse(error);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Syllabus extraction failed" }, { status: 500 });
  }
}
