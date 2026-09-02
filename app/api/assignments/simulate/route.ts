import { NextResponse } from "next/server";
import { getDb, ensureTenantUser } from "@/lib/db";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const { assignmentId, courseId, simulatedScore, resetAll } = await req.json();
    const db = getDb();
    const userId = requireTenantUserId(req);
    ensureTenantUser(userId);

    if (resetAll && courseId) {
      db.prepare("UPDATE assignments SET simulated_score = NULL WHERE course_id = ? AND user_id = ?").run(courseId, userId);
      return NextResponse.json({ success: true, message: "Reset all simulated scores" });
    }

    if (assignmentId) {
      const score = simulatedScore === null || simulatedScore === undefined ? null : Number(simulatedScore);
      if (score !== null && (!Number.isFinite(score) || score < 0)) {
        return NextResponse.json({ error: "simulatedScore must be a non-negative number or null" }, { status: 400 });
      }

      const assignment = db.prepare(
        "SELECT points_possible FROM assignments WHERE id = ? AND user_id = ?"
      ).get(assignmentId, userId) as { points_possible: number } | undefined;
      if (!assignment) {
        return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
      }
      if (score !== null && score > assignment.points_possible) {
        return NextResponse.json({ error: "simulatedScore cannot exceed points_possible" }, { status: 400 });
      }

      db.prepare("UPDATE assignments SET simulated_score = ? WHERE id = ? AND user_id = ?").run(
        score,
        assignmentId,
        userId
      );
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Missing assignmentId or courseId" }, { status: 400 });
  } catch (err: any) {
    const authResponse = authErrorResponse(err);
    if (authResponse) return authResponse;
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
