import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("a denied gradebook keeps the owned course visible and permits a complete retry", async t => {
  const previous = { ...process.env };
  const directory = await mkdtemp(path.join(tmpdir(), "canvas-partial-course-"));
  Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory, "test.sqlite"), CANVAS_ALLOWED_HOSTS: "canvas.example.edu", AUTH_DEV_USER_ID: "", AUTH_SESSION_SECRET: "canvas-partial-course-secret-longer-than-32" });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { createSessionToken } = await import("../../lib/auth");
  const sync = await import("../../app/api/canvas/sync/route");
  const courses = await import("../../app/api/courses/route");
  const db = getDb();
  const lastSync = () => db.prepare<[string], { last_synced_at: string | null }>("SELECT last_synced_at FROM user_settings WHERE user_id=?").get(owner)?.last_synced_at;
  const savedAssignment = () => db.prepare<[string], { id: string; name: string; score_received: number | null }>("SELECT id,name,score_received FROM assignments WHERE user_id=?").get(owner);
  let denied = true, gradebookReads = 0;
  const owner = "partial-owner", other = "partial-other";
  const course = { id: 41, name: "Showcase course", course_code: "DEMO" };
  const assignment = { id: 43, name: "Showcase assignment", description: "Read the lecture.", due_at: "2026-11-22T17:00:00Z", points_possible: 10, submission: { score: 8, submitted_at: "2026-11-16T12:00:00Z" } };
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    const url = new URL(String(input));
    assert.equal(url.origin, "https://canvas.example.edu");
    if (url.pathname === "/api/v1/courses") return Response.json([course]);
    if (url.pathname.endsWith("/assignment_groups")) {
      gradebookReads++;
      return denied ? new Response(null, { status: 403 }) : Response.json([{ id: 42, name: "Work", group_weight: 100, assignments: [assignment] }]);
    }
    if (url.pathname === "/api/v1/announcements") return Response.json([]);
    throw new Error("Unexpected fixture request");
  });
  const headers = (user: string) => ({ authorization: `Bearer ${createSessionToken({ userId: user })}`, "Content-Type": "application/json" });
  const refresh = () => sync.POST(new Request("http://localhost/api/canvas/sync", { method: "POST", headers: headers(owner), body: JSON.stringify({ token: "fixture-token", domain: "https://canvas.example.edu", selectedCourseIds: [41] }) }));
  const visible = async (user: string) => (await (await courses.GET(new Request("http://localhost/api/courses", { headers: headers(user) }))).json()).courses;
  try {
    ensureTenantUser(owner); ensureTenantUser(other);
    let response = await refresh();
    assert.equal(response.status, 207);
    assert.deepEqual(Object.fromEntries(Object.entries(await response.json()).filter(([key]) => ["success", "partial", "syncedCoursesCount", "savedCoursesCount"].includes(key))), { success: false, partial: true, syncedCoursesCount: 0, savedCoursesCount: 1 });
    const initial = await visible(owner);
    assert.equal(initial.length, 1); assert.equal(initial[0].name, course.name);
    assert.equal((await visible(other)).length, 0);
    assert.equal(lastSync(), null);

    denied = false;
    response = await refresh(); assert.equal(response.status, 200);
    assert.equal((await response.json()).syncedCoursesCount, 1);
    assert.equal(gradebookReads, 2, "failed sync must not populate the successful-sync cache");
    const saved = savedAssignment();
    assert.equal(saved?.name, assignment.name); assert.equal(saved?.score_received, 8);
    assert.equal((await visible(owner))[0].id, initial[0].id);

    const timestamp = "2000-01-01T00:00:00.000Z";
    db.prepare("UPDATE user_settings SET last_synced_at=? WHERE user_id=?").run(timestamp, owner);
    denied = true; course.name = "Updated course title";
    response = await refresh(); assert.equal(response.status, 207);
    assert.equal((await visible(owner))[0].name, course.name);
    assert.deepEqual(savedAssignment(), saved);
    assert.equal(lastSync(), timestamp);
  } finally {
    db.close(); await rm(directory, { recursive: true, force: true });
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  }
});
