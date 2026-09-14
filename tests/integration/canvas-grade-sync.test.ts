import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("Canvas sync persists points-mode totals, excused work, and explicit grade withdrawal", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "canvas-grades-"));
  Object.assign(process.env, { CANVAS_ALLOWED_HOSTS: "canvas.example.edu", NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(dir, "test.sqlite"), AUTH_DEV_USER_ID: "" });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { createSessionToken } = await import("../../lib/auth");
  const { syncCanvasToDatabase } = await import("../../lib/canvas");
  const courses = await import("../../app/api/courses/route");
  const db = getDb();
  const user = "canvas-grade-fixture";
  ensureTenantUser(user);
  let hidden = false;
  const due = new Date(Date.now() + 86400000).toISOString();
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/courses")) return Response.json([{ id: 81, name: "Points course", course_code: "TEST 81", apply_assignment_group_weights: false, hide_final_grades: hidden, enrollments: [{ type: "student", computed_current_score: hidden ? null : 90, computed_current_grade: null }] }]);
    if (url.pathname.endsWith("assignment_groups")) return Response.json([{ id: 82, name: "Work", group_weight: 0, assignments: [
      { id: 83, name: "Scored offline", due_at: due, points_possible: 100, submission: { score: 90, workflow_state: "graded", submitted_at: null, excused: false } },
      { id: 84, name: "Excused assignment", due_at: due, points_possible: 100, submission: { score: null, submitted_at: null, excused: true } },
      { id: 85, name: "Unscored practice", due_at: due, points_possible: 10, omit_from_final_grade: true, submission: { score: 0 } },
    ] }]);
    if (url.pathname.endsWith("announcements")) return Response.json([]);
    throw new Error("Unexpected fixture URL");
  });
  const request = () => new Request("http://localhost/api/courses", { headers: { authorization: `Bearer ${createSessionToken({ userId: user })}` } });
  try {
    assert.equal((await syncCanvasToDatabase("fixture-token", "https://canvas.example.edu", undefined, user, true)).syncedCoursesCount, 1);
    const response = await courses.GET(request());
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.courses[0].grades.currentGradePercent, 90);
    assert.equal(body.courses[0].grades.gradeSource, "canvas");
    assert.equal(body.courses[0].grades.gradingMode, "points");
    assert.equal(body.courses[0].upcomingAssignments.length, 0);
    assert.equal(body.courses[0].assignments.find((a: any) => a.canvas_id === 84).is_excused, 1);
    assert.equal(body.courses[0].assignments.find((a: any) => a.canvas_id === 83).is_submitted, 1);
    assert.equal(body.courses[0].grades.categoryBreakdown[0].totalEarnedInCat, 90);
    hidden = true;
    await syncCanvasToDatabase("fixture-token", "https://canvas.example.edu", undefined, user, true);
    const withdrawn = await (await courses.GET(request())).json();
    assert.equal(withdrawn.courses[0].grades.currentGradePercent, null);
    assert.equal(withdrawn.courses[0].canvas_grade_status, "hidden");
  } finally {
    db.close();
    await rm(dir, { recursive: true, force: true });
  }
});
