import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("owned academic context refreshes canonical facts without losing saved study scope", async () => {
  const previous = { ...process.env };
  const mysql = process.env.RUN_STUDY_MYSQL_TESTS === "1";
  const directory = await mkdtemp(path.join(tmpdir(), "academic-context-"));
  if (mysql) {
    const url = new URL(process.env.DATABASE_URL!);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.pathname, "/study_budget_test");
  } else {
    Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory, "test.sqlite") });
  }
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { prisma, ensurePrismaTenantUser } = await import("../../lib/prisma");
  const { academicAssignmentContext } = await import("../../lib/academic-context");
  const { studyContext, saveStudyState } = await import("../../lib/study-workspace");
  const { recommendStudyAssignments } = await import("../../lib/study-recommendations");
  const db = mysql ? null : getDb();
  const execute = async (sql: string, ...values: (string | number | null)[]) => {
    if (mysql) await prisma.$executeRawUnsafe(sql, ...values);
    else db!.prepare(sql).run(...values);
  };
  try {
    for (const user of ["context-owner", "context-stranger"]) {
      if (mysql) await ensurePrismaTenantUser(user); else {
        ensureTenantUser(user);
        db!.prepare("INSERT INTO user_settings(user_id) VALUES (?)").run(user);
      }
    }
    await execute("INSERT INTO courses(id,user_id,code,name) VALUES ('context-course','context-owner','ME','Mechanics'),('context-foreign','context-stranger','CS','Private')");
    await execute("INSERT INTO assignments(id,user_id,course_id,name,description,canvas_id,due_at) VALUES ('context-task','context-owner','context-course','Beam','Original instructions',123,'2026-10-21 12:00:00')");
    await execute("UPDATE user_settings SET last_synced_at='2026-10-19 14:00:00' WHERE user_id='context-owner'");
    await execute("INSERT INTO study_tasks(id,user_id,course_id,assignment_id,title,scheduled_date,planned_minutes,actual_minutes,is_completed) VALUES ('context-plan','context-owner','context-course','context-task','Review','2026-10-19',30,15,1),('context-next','context-owner','context-course','context-task','Practice','2026-10-20',45,0,0),('context-noise','context-stranger','context-foreign','context-task','Foreign','2026-10-19',900,900,1)");
    assert.equal(await academicAssignmentContext("context-stranger", "context-task"), null);
    assert.equal(await academicAssignmentContext("context-owner", "missing"), null);
    const first = (await academicAssignmentContext("context-owner", "context-task"))!;
    assert.deepEqual(first.activity, { plannedMinutes: 75, loggedMinutes: 15, completedTasks: 1, totalTasks: 2 });
    assert.equal(first.status.status, "unfinished");
    assert.equal(first.status.submitted, false);
    assert.equal(first.provenance, "canvas");
    assert.equal(first.dueAt, "2026-10-21T12:00:00.000Z");
    assert.equal(first.lastSyncedAt, "2026-10-19T14:00:00.000Z");
    assert.equal((await academicAssignmentContext("context-owner", "context-task"))!.revision, first.revision);
    const context = (await studyContext("context-owner", "context-task"))!;
    assert.deepEqual(context.assignment, first);
    assert.ok(await saveStudyState("context-owner", context, { revision: 1, sourceIds: [], messages: [{ role: "user", content: "Keep my question" }] }));
    await execute("UPDATE assignments SET description='Revised instructions',due_at=NULL,is_completed_locally=1 WHERE id='context-task'");
    await execute("UPDATE courses SET is_hidden=1 WHERE id='context-course'");
    const updated = (await studyContext("context-owner", "context-task"))!;
    assert.notEqual(updated.assignment.revision, first.revision);
    assert.equal(updated.assignment.description, "Revised instructions");
    assert.equal(updated.assignment.dueAt, null);
    assert.equal(updated.assignment.status.status, "completed_locally");
    assert.equal(updated.assignment.status.submitted, false);
    assert.equal(updated.assignment.courseHidden, true, "explicit owner review remains available");
    assert.match(updated.state.messages[0].id!, /^[a-f0-9]{64}$/);
    assert.equal(updated.state.messages[0].id, (await studyContext("context-owner", "context-task"))!.state.messages[0].id);
    assert.equal(updated.state.messages[0].createdAt, undefined, "legacy messages do not invent interaction times");
    assert.deepEqual(updated.state, { revision: 1, sourceIds: [], messages: [{ id: updated.state.messages[0].id, role: "user", content: "Keep my question" }] });
    for (const [column, status] of [["is_submitted", "submitted"], ["is_graded", "graded"], ["is_excused", "excused"]]) {
      await execute(`UPDATE assignments SET ${column}=1 WHERE id='context-task'`);
      const facts = (await academicAssignmentContext("context-owner", "context-task"))!;
      assert.equal(facts.status.status, status);
      assert.equal(facts.status.eligibleForStudyRecommendation, false);
      const recommendations = recommendStudyAssignments([{ id: facts.courseId, code: "ME", assignments: [{ id: facts.id, name: facts.name, due_at: facts.dueAt, is_submitted: facts.status.submitted!, is_graded: facts.status.graded!, is_excused: facts.status.excused!, is_completed_locally: facts.status.completedLocally! }] }], [], new Date());
      assert.deepEqual(recommendations, []);
    }
    await execute("UPDATE study_tasks SET actual_minutes=20 WHERE id='context-plan'");
    const beforeActivity = (await academicAssignmentContext("context-owner", "context-task"))!;
    await execute("UPDATE study_tasks SET actual_minutes=25 WHERE id='context-plan'");
    const afterActivity = (await academicAssignmentContext("context-owner", "context-task"))!;
    assert.equal(afterActivity.revision, beforeActivity.revision);
    assert.equal(afterActivity.activity.loggedMinutes, 25);
    await execute("UPDATE assignments SET canvas_id=NULL WHERE id='context-task'");
    await execute("UPDATE user_settings SET last_synced_at=NULL WHERE user_id='context-owner'");
    const local = (await academicAssignmentContext("context-owner", "context-task"))!;
    assert.equal(local.provenance, "local"); assert.equal(local.lastSyncedAt, null);
    // Inconsistent foreign keys must not turn another owner's course into context.
    await execute("INSERT INTO assignments(id,user_id,course_id,name) VALUES ('context-invalid','context-owner','context-foreign','Invalid')");
    assert.equal(await academicAssignmentContext("context-owner", "context-invalid"), null);
  } finally {
    if (mysql) {
      await prisma.assignment.deleteMany({ where: { id: "context-invalid" } });
      await prisma.user.deleteMany({ where: { id: { in: ["context-owner", "context-stranger"] } } });
      await prisma.$disconnect();
    } else db!.close();
    await rm(directory, { recursive: true, force: true });
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  }
});
