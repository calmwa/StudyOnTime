import { NextResponse } from "next/server";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensureTenantUser, getDb } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    ensureTenantUser(userId);
    const documents = getDb().prepare(`SELECT d.*, c.code AS course_code, c.name AS course_name FROM documents d JOIN courses c ON c.id = d.course_id WHERE d.user_id = ? ORDER BY d.created_at DESC`).all(userId);
    return NextResponse.json({ documents }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const authResponse = authErrorResponse(error);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: error instanceof Error ? error.message : "Document listing failed" }, { status: 500 });
  }
}
