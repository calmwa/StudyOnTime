import { requestBudgetResponse } from "@/lib/request-budget";
import { NextResponse } from "next/server";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensureTenantUser } from "@/lib/db";
import { ensurePrismaTenantUser, isMysqlConfigured } from "@/lib/prisma";
import { generateAIResponse } from "@/lib/ai";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";

/** Extract a conservative structured syllabus draft from text supplied by the client. */
// Allow the bounded provider call plus authentication and course-context queries.
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    if (isMysqlConfigured()) await ensurePrismaTenantUser(userId); else ensureTenantUser(userId);
    const limited = await requestBudgetResponse(userId, "ai"); if (limited) return limited;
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
    let persisted = false;
    if (isMysqlConfigured() && typeof body.course_id === "string" && body.course_id) {
      const draft = parsed && typeof parsed === "object" ? parsed as Record<string, unknown> : {};
      const course = await prisma.course.findFirst({ where: { id: body.course_id, userId } });
      if (!course) return NextResponse.json({ error: "Course not found" }, { status: 404 });
      const categories = Array.isArray(draft.categories) ? draft.categories : [];
      const assignments = Array.isArray(draft.assignments) ? draft.assignments : [];
      const categoryIds = new Map<string, string>();
      for (const item of categories) {
        if (!item || typeof item !== "object") continue;
        const row = item as Record<string, unknown>; const name = typeof row.name === "string" ? row.name.trim().slice(0, 255) : ""; if (!name) continue;
        const id = `cat-syllabus-${createHash("sha1").update(`${course.id}:${name.toLowerCase()}`).digest("hex").slice(0, 20)}`; categoryIds.set(name.toLowerCase(), id);
        await prisma.assignmentCategory.upsert({ where: { id }, update: { name, weight: Number.isFinite(Number(row.weight)) ? Number(row.weight) : 0 }, create: { id, userId, courseId: course.id, name, weight: Number.isFinite(Number(row.weight)) ? Number(row.weight) : 0 } });
      }
      await prisma.course.update({ where: { id: course.id }, data: { instructor: typeof draft.instructor === "string" ? draft.instructor.slice(0, 255) : course.instructor, term: typeof draft.term === "string" ? draft.term.slice(0, 255) : course.term, gradingScaleJson: draft.gradingScale ? JSON.stringify(draft.gradingScale).slice(0, 10000) : course.gradingScaleJson } });
      for (const item of assignments) {
        if (!item || typeof item !== "object") continue;
        const row = item as Record<string, unknown>; const name = typeof row.name === "string" ? row.name.trim().slice(0, 255) : ""; if (!name) continue;
        const id = `asg-syllabus-${createHash("sha1").update(`${course.id}:${name.toLowerCase()}`).digest("hex").slice(0, 20)}`; const categoryName = typeof row.category === "string" ? row.category.toLowerCase() : ""; const due = typeof row.dueAt === "string" && !Number.isNaN(Date.parse(row.dueAt)) ? new Date(row.dueAt) : null;
        await prisma.assignment.upsert({ where: { id }, update: { name, description: typeof row.description === "string" ? row.description.slice(0, 10000) : null, dueAt: due, pointsPossible: Number.isFinite(Number(row.pointsPossible)) ? Number(row.pointsPossible) : 100, categoryId: categoryIds.get(categoryName) || null }, create: { id, userId, courseId: course.id, name, description: typeof row.description === "string" ? row.description.slice(0, 10000) : null, dueAt: due, pointsPossible: Number.isFinite(Number(row.pointsPossible)) ? Number(row.pointsPossible) : 100, categoryId: categoryIds.get(categoryName) || null } });
      }
      persisted = true;
    }
    return NextResponse.json({ success: true, provider: result.provider, syllabus: parsed, persisted }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const authResponse = authErrorResponse(error);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: "Syllabus extraction failed" }, { status: 500 });
  }
}
