import { NextResponse } from "next/server";
import { getDb, ensureTenantUser } from "@/lib/db";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensurePrismaTenantUser, isMysqlConfigured, prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  try {
    const { assignmentId, courseId, simulatedScore, resetAll } = await req.json();
    const userId = requireTenantUserId(req);
    if (isMysqlConfigured()) {
      await ensurePrismaTenantUser(userId);
      if (resetAll && courseId) {
        await prisma.assignment.updateMany({ where: { courseId, userId }, data: { simulatedScore: null } });
        return NextResponse.json({ success: true, message: "Reset all simulated scores" });
      }
      if (assignmentId) {
        const score = simulatedScore === null || simulatedScore === undefined ? null : Number(simulatedScore);
        if (score !== null && (!Number.isFinite(score) || score < 0)) return NextResponse.json({ error: "simulatedScore must be a non-negative number or null" }, { status: 400 });
        const assignment = await prisma.assignment.findFirst({ where: { id: assignmentId, userId }, select: { pointsPossible: true } });
        if (!assignment) return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
        if (score !== null && score > assignment.pointsPossible) return NextResponse.json({ error: "simulatedScore cannot exceed points_possible" }, { status: 400 });
        await prisma.assignment.updateMany({ where: { id: assignmentId, userId }, data: { simulatedScore: score } });
        return NextResponse.json({ success: true });
      }
      return NextResponse.json({ error: "Missing assignmentId or courseId" }, { status: 400 });
    }
    const db = getDb();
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
    return NextResponse.json({ error: "The request could not be completed. Please try again." }, { status: 500 });
  }
}
