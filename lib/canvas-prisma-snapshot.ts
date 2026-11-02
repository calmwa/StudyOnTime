import { Prisma } from "@prisma/client";
import type { CanvasAssignmentGroup } from "./canvas";
import { canvasAssignmentStatus } from "./canvas-grades";
import { replaceAssignmentFileLinksMysql } from "./assignment-file-links";

type Stage = (operation: string, resourceId: number, fields: Record<string, number | string | boolean | null>) => void;

/** Batched, parameterized MySQL upserts inside the caller's course transaction. */
export async function saveCanvasGradebook(tx: Prisma.TransactionClient, userId: string, courseId: string, groups: CanvasAssignmentGroup[], stage: Stage, linkContext: { domain: string; courseCanvasId: number }) {
  const groupIds = groups.map(group => `cat-canvas-${group.id}-${userId}`);
  const assignments = groups.flatMap(group => (group.assignments || []).map(assignment => ({ ...assignment, categoryId: `cat-canvas-${group.id}-${userId}` })));
  stage("assignment.snapshot_read", assignments[0]?.id || 0, { assignments: assignments.length, groups: groups.length });
  const previous = await tx.assignment.findMany({ where: { userId, courseId } });
  const byCanvasId = new Map(previous.map(assignment => [assignment.canvasId, assignment]));
  // Guard parent relations before using ON DUPLICATE KEY UPDATE. Imported IDs
  // are scoped by owner, and a Canvas resource must not move between courses.
  const foreignAssignments = assignments.length ? await tx.assignment.count({ where: { userId, canvasId: { in: assignments.map(a => a.id) }, courseId: { not: courseId } } }) : 0;
  const foreignGroups = groupIds.length ? await tx.assignmentCategory.count({ where: { id: { in: groupIds }, OR: [{ userId: { not: userId } }, { courseId: { not: courseId } }] } }) : 0;
  if (foreignAssignments || foreignGroups) throw Object.assign(new Error("Canvas resource parent conflict"), { code: "P2002" });

  for (let offset = 0; offset < groups.length; offset += 100) {
    const batch = groups.slice(offset, offset + 100);
    stage("assignmentCategory.upsert_batch", batch[0].id, { rows: batch.length });
    await tx.$executeRaw(Prisma.sql`INSERT INTO assignment_categories (id,user_id,course_id,canvas_id,name,weight)
      VALUES ${Prisma.join(batch.map(group => Prisma.sql`(${`cat-canvas-${group.id}-${userId}`},${userId},${courseId},${group.id},${group.name},${group.group_weight})`))}
      ON DUPLICATE KEY UPDATE name=VALUES(name),weight=VALUES(weight)`);
  }
  for (let offset = 0; offset < assignments.length; offset += 100) {
    const batch = assignments.slice(offset, offset + 100);
    const largest = batch.reduce((a, b) => Buffer.byteLength(a.description || "") >= Buffer.byteLength(b.description || "") ? a : b);
    stage("assignment.upsert_batch", largest.id, { rows: batch.length, largestDescriptionBytes: Buffer.byteLength(largest.description || ""), largestNameBytes: Math.max(...batch.map(a => Buffer.byteLength(a.name))) });
    const rows = batch.map(assignment => {
      const old = byCanvasId.get(assignment.id);
      const status = canvasAssignmentStatus(assignment);
      const hasScore = assignment.submission && "score" in assignment.submission;
      const score = hasScore ? assignment.submission?.score ?? null : old?.scoreReceived ?? null;
      const name = assignment.name.toLowerCase();
      const type = /exam|midterm|final/.test(name) ? "exam" : name.includes("quiz") ? "quiz" : name.includes("project") ? "project" : /reading|critique/.test(name) ? "reading" : "assignment";
      const description = "description" in assignment ? assignment.description || "" : old?.description || "";
      return Prisma.sql`(${old?.id || `asg-canvas-${assignment.id}-${userId}`},${userId},${courseId},${assignment.categoryId},${assignment.id},${assignment.name},${description},${assignment.due_at ? new Date(assignment.due_at) : null},${assignment.points_possible ?? 0},${Number(assignment.points_possible != null)},${score},${Number(status.isSubmitted ?? old?.isSubmitted ?? false)},${Number(hasScore ? score !== null : old?.isGraded ?? false)},${Number(status.isExcused ?? old?.isExcused ?? false)},${Number(status.omitFromFinalGrade ?? old?.omitFromFinalGrade ?? false)},${type})`;
    });
    await tx.$executeRaw(Prisma.sql`INSERT INTO assignments
      (id,user_id,course_id,category_id,canvas_id,name,description,due_at,points_possible,points_possible_known,score_received,is_submitted,is_graded,is_excused,omit_from_final_grade,assignment_type)
      VALUES ${Prisma.join(rows)}
      ON DUPLICATE KEY UPDATE category_id=VALUES(category_id),name=VALUES(name),description=VALUES(description),due_at=VALUES(due_at),points_possible=VALUES(points_possible),points_possible_known=VALUES(points_possible_known),score_received=VALUES(score_received),is_submitted=VALUES(is_submitted),is_graded=VALUES(is_graded),is_excused=VALUES(is_excused),omit_from_final_grade=VALUES(omit_from_final_grade),assignment_type=VALUES(assignment_type)`);
  }
  await replaceAssignmentFileLinksMysql(tx, { userId, courseId, ...linkContext,
    assignments: assignments.filter(a => "description" in a).map(a => ({ id: byCanvasId.get(a.id)?.id || `asg-canvas-${a.id}-${userId}`, description: a.description || "" })) });
}
