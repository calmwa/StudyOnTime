import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("missing selected Canvas courses report partial failure, preserve work and allow retry in both databases", async t => {
  const previous = { ...process.env }, mysql = process.env.RUN_STUDY_MYSQL_TESTS === "1";
  const directory = await mkdtemp(path.join(tmpdir(), "canvas-selected-course-"));
  if (mysql) {
    const url = new URL(process.env.DATABASE_URL!);
    assert.equal(url.hostname, "127.0.0.1"); assert.equal(url.pathname, "/study_budget_test");
  } else Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory, "test.sqlite") });
  Object.assign(process.env, { NODE_ENV: "test", CANVAS_ALLOWED_HOSTS: "canvas.example.edu", AUTH_DEV_USER_ID: "", AUTH_SESSION_SECRET: "selected-course-fixture-secret-longer-than-32", STORAGE_PROVIDER: "local" });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { prisma, ensurePrismaTenantUser } = await import("../../lib/prisma");
  const { knowledgeQuery, knowledgeWrite } = await import("../../lib/knowledge-mirror-store");
  const { createSessionToken } = await import("../../lib/auth");
  const { syncCanvasToDatabase } = await import("../../lib/canvas");
  const sync = await import("../../app/api/canvas/sync/route"), courses = await import("../../app/api/courses/route");
  const user = "selected-course-owner", other = "selected-course-other";
  let available = [41, 99], courseReads = 0;
  const due = "2026-11-22T17:00:00.000Z", description = "Keep these instructor requirements.";
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    const url = new URL(String(input)); assert.equal(url.origin, "https://canvas.example.edu");
    if (url.pathname === "/api/v1/courses") {
      courseReads++;
      return Response.json(available.map(id => ({ id, name: `Course ${id}`, course_code: `TEST ${id}`, apply_assignment_group_weights: false, enrollments: [{ type: "student", computed_current_score: 80 }] })));
    }
    if (url.pathname.endsWith("/assignment_groups")) {
      const id = Number(url.pathname.split("/")[4]);
      return Response.json([{ id: id * 10, name: "Work", group_weight: 100, assignments: [{ id: id * 100, name: `Assignment ${id}`, description, due_at: due, points_possible: 10, submission: { score: 8, workflow_state: "graded" } }] }]);
    }
    if (url.pathname === "/api/v1/announcements") return Response.json([]);
    throw new Error("Unexpected Canvas fixture request");
  });
  const request = (owner = user, body?: unknown) => new Request(`http://localhost/api/${body ? "canvas/sync" : "courses"}`, { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${createSessionToken({ userId: owner })}`, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const refresh = () => sync.POST(request(user, { token: "fixture-token", domain: "https://canvas.example.edu", selectedCourseIds: [41, 99] }));
  const snapshot = () => knowledgeQuery("SELECT id,course_id,name,description,due_at,score_received,simulated_score,is_completed_locally FROM assignments WHERE user_id=? ORDER BY canvas_id", [user]);
  const lastSync = async () => new Date((await knowledgeQuery<{ last_synced_at: Date | string }>("SELECT last_synced_at FROM user_settings WHERE user_id=?", [user]))[0].last_synced_at).getTime();
  try {
    for (const owner of [user, other]) if (mysql) await ensurePrismaTenantUser(owner); else ensureTenantUser(owner);
    assert.equal((await refresh()).status, 200);
    const dashboard = await (await courses.GET(request())).json();
    assert.equal(dashboard.courses.length, 2);
    for (const course of dashboard.courses) {
      assert.equal(course.grades.currentGradePercent, 80); assert.equal(course.grades.gradeSource, "canvas");
      assert.equal(course.assignments.length, 1); assert.equal(new Date(course.assignments[0].due_at).toISOString(), due);
      assert.equal(course.assignments[0].score_received, 8); assert.equal(course.assignments[0].description, description);
    }
    const retained = dashboard.courses.find((course: { canvas_id: number }) => course.canvas_id === 99).assignments[0];
    await knowledgeWrite("UPDATE assignments SET simulated_score=9,is_completed_locally=1 WHERE id=? AND user_id=?", [retained.id, user]);
    const saved = await snapshot(), timestamp = new Date("2000-01-01T00:00:00.000Z");
    await knowledgeWrite("UPDATE user_settings SET last_synced_at=? WHERE user_id=?", [timestamp, user]);
    available = [41];
    const partial = await refresh(); assert.equal(partial.status, 207);
    const result = await partial.json(); assert.equal(result.success, false); assert.equal(result.partial, true);
    assert.equal(result.syncedCoursesCount, 1); assert.match(result.error, /selected course.*not returned/i);
    assert.deepEqual(await snapshot(), saved); assert.equal(await lastSync(), timestamp.getTime());
    assert.equal((await (await courses.GET(request(other))).json()).courses.length, 0);
    available = [41, 99];
    assert.equal((await refresh()).status, 200); assert.equal(courseReads, 3, "partial sync does not suppress retry through the success cache");
    assert.deepEqual(await snapshot(), saved); assert.ok(await lastSync() > timestamp.getTime());
    available = [];
    const missing = await syncCanvasToDatabase("fixture-token", "https://canvas.example.edu", [41, 99], user, true);
    assert.equal(missing.syncedCoursesCount, 0); assert.match(missing.errors.join(" "), /2 selected course.*not returned/i);
    assert.deepEqual(await snapshot(), saved);
  } finally {
    if (mysql) { await prisma.user.deleteMany({ where: { id: { in: [user, other] } } }); await prisma.$disconnect(); }
    else getDb().close();
    await rm(directory, { recursive: true, force: true });
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key]; Object.assign(process.env, previous);
  }
});
