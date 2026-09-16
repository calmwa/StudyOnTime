import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("Canvas selection persists through refreshes, changed choices, failures, and tenant isolation", async t => {
  const dir = await mkdtemp(path.join(tmpdir(), "canvas-selection-"));
  Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(dir, "test.sqlite"), CANVAS_ALLOWED_HOSTS: "canvas.example.edu", AUTH_DEV_USER_ID: "" });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { syncCanvasToDatabase } = await import("../../lib/canvas");
  const { getCanvasCourseSelection } = await import("../../lib/canvas-course-selection");
  const { createSessionToken } = await import("../../lib/auth");
  const coursesRoute = await import("../../app/api/courses/route");
  const tasksRoute = await import("../../app/api/tasks/route");
  const announcementsRoute = await import("../../app/api/announcements/route");
  const db = getDb(), user = "selection-a", other = "selection-b", domain = "https://canvas.example.edu";
  ensureTenantUser(user); ensureTenantUser(other);
  const visited: number[] = [];
  let fail = false;
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/courses")) return Response.json([101, 102, 103].map(id => ({ id, name: id === 101 ? "Selected course" : "Training or old course", course_code: `TEST ${id}` })));
    if (url.pathname.endsWith("assignment_groups")) {
      const id = Number(url.pathname.split("/").at(-2)); visited.push(id);
      if (fail) return new Response(null, { status: 403 });
      return Response.json([]);
    }
    if (url.pathname.endsWith("announcements")) return Response.json([]);
    throw new Error("Unexpected Canvas request");
  });
  const sync = (ids?: number[], force = false, owner = user) => syncCanvasToDatabase("fixture-token", domain, ids, owner, force);
  const visible = (owner = user) => (db.prepare("SELECT canvas_id FROM courses WHERE user_id = ? AND is_hidden = 0 ORDER BY canvas_id").all(owner) as { canvas_id: number }[]).map(c => c.canvas_id);
  const request = (route: string) => new Request(`http://localhost/api/${route}`, { headers: { authorization: `Bearer ${createSessionToken({ userId: user })}` } });
  try {
    assert.equal((await sync([101])).syncedCoursesCount, 1);
    assert.deepEqual(visible(), [101]);
    assert.equal((await sync()).cached, true);
    await sync(undefined, true);
    assert.deepEqual(visited, [101, 101]);
    assert.deepEqual(await getCanvasCourseSelection(user, domain), [101]);
    await sync([102], false, other);
    // A changed choice applies even inside the last sync's ten-minute cache.
    assert.equal((await sync([101, 102])).syncedCoursesCount, 2);
    const hiddenId = `course-canvas-102-${user}`;
    db.prepare("INSERT INTO study_tasks (id, user_id, course_id, title, scheduled_date, planned_minutes) VALUES (?, ?, ?, 'Hidden study', '2026-09-16', 30)").run("hidden-task", user, hiddenId);
    db.prepare("INSERT INTO announcements (id, user_id, course_id, title, message, posted_at) VALUES (?, ?, ?, 'Hidden announcement', 'Hidden', '2026-09-16')").run("hidden-announcement", user, hiddenId);
    await sync([101]);
    assert.deepEqual(visible(), [101]); assert.deepEqual(visible(other), [102]);
    assert.equal((db.prepare("SELECT COUNT(*) AS n FROM courses WHERE user_id = ?").get(user) as { n: number }).n, 2);
    assert.equal((await (await coursesRoute.GET(request("courses"))).json()).courses.length, 1);
    assert.equal((await (await tasksRoute.GET(request("tasks"))).json()).tasks.length, 0);
    assert.equal((await (await announcementsRoute.GET(request("announcements"))).json()).announcements.length, 0);
    fail = true;
    assert.ok((await sync([103])).errors.length);
    assert.deepEqual(await getCanvasCourseSelection(user, domain), [103]);
    fail = false;
    assert.equal((await sync()).syncedCoursesCount, 1, "Failed selection changes must allow an immediate normal retry");
    assert.deepEqual(visible(), [103]);
    await sync([]); await sync(undefined, true);
    assert.deepEqual(visible(), []);
    assert.deepEqual(await getCanvasCourseSelection(user, domain), []);
    assert.deepEqual(visible(other), [102]);
    // Legacy accounts retain visible imports; another school's IDs are not reused.
    db.prepare("UPDATE user_settings SET canvas_course_selection_json = NULL WHERE user_id = ?").run(other);
    assert.deepEqual(await getCanvasCourseSelection(other, domain), [102]);
    await sync(undefined, true, other); assert.deepEqual(visible(other), [102]);
    assert.deepEqual(await getCanvasCourseSelection(other, "https://another.example.edu"), []);
  } finally { db.close(); await rm(dir, { recursive: true, force: true }); }
});
