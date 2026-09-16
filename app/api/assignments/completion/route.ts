import { NextResponse } from "next/server";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { databaseErrorResponse } from "@/lib/database-errors";
import { getDb } from "@/lib/db";
import { isMysqlConfigured, prisma } from "@/lib/prisma";

/** Personal completion tracking only; never changes a Canvas submission or grade. */
export async function PATCH(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    const body = await request.json().catch(() => null);
    if (!body || typeof body.id !== "string" || !body.id.trim() || typeof body.completed !== "boolean") {
      return NextResponse.json({ error: "Assignment ID and a boolean completion status are required" }, { status: 400 });
    }
    const changed = isMysqlConfigured()
      ? (await prisma.assignment.updateMany({ where: { id: body.id, userId }, data: { completedLocally: body.completed } })).count
      : getDb().prepare("UPDATE assignments SET is_completed_locally = ? WHERE id = ? AND user_id = ?").run(Number(body.completed), body.id, userId).changes;
    if (!changed) return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return authErrorResponse(error) || databaseErrorResponse(error) || NextResponse.json({ error: "Unable to save assignment completion. Please try again." }, { status: 500 });
  }
}
