import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("personal completion is tenant-private, reversible and survives Canvas sync without changing submissions", async t => {
  const dir = await mkdtemp(path.join(tmpdir(), "assignment-completion-"));
  Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(dir, "test.sqlite"), CANVAS_ALLOWED_HOSTS: "canvas.example.edu", AUTH_DEV_USER_ID: "" });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { syncCanvasToDatabase } = await import("../../lib/canvas");
  const { createSessionToken } = await import("../../lib/auth");
  const completion = await import("../../app/api/assignments/completion/route");
  const courses = await import("../../app/api/courses/route");
  const db = getDb(), user = "completion-a", other = "completion-b";
  ensureTenantUser(user); ensureTenantUser(other);
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/courses")) return Response.json([{ id: 1, name: "Test course", course_code: "TEST" }]);
    if (url.pathname.endsWith("assignment_groups")) return Response.json([{ id: 2, name: "Work", group_weight: 100, assignments: [{ id: 3, name: "Worksheet", points_possible: 0, due_at: new Date(Date.now() + 86400000).toISOString(), submission: { score: null, submitted_at: null } }] }]);
    if (url.pathname.endsWith("announcements")) return Response.json([]);
    throw new Error("Unexpected Canvas request");
  });
  const sync = () => syncCanvasToDatabase("fixture-token", "https://canvas.example.edu", [1], user, true);
  const headers = (owner: string) => ({ "content-type": "application/json", authorization: `Bearer ${createSessionToken({ userId: owner })}` });
  const id = `asg-canvas-3-${user}`;
  const patch = (owner: string, completed: unknown) => completion.PATCH(new Request("http://localhost/api/assignments/completion", { method: "PATCH", headers: headers(owner), body: JSON.stringify({ id, completed }) }));
  try {
    await sync();
    assert.equal((await patch(other, true)).status, 404);
    assert.equal((await patch(user, "true")).status, 400);
    assert.equal((await patch(user, true)).status, 200);
    await sync();
    const row = db.prepare("SELECT is_completed_locally, is_submitted, is_graded FROM assignments WHERE id = ?").get(id);
    assert.deepEqual(row, { is_completed_locally: 1, is_submitted: 0, is_graded: 0 });
    const result = await (await courses.GET(new Request("http://localhost/api/courses", { headers: headers(user) }))).json();
    assert.equal(result.courses[0].assignments[0].is_completed_locally, 1);
    assert.equal(result.courses[0].categories[0].assignments[0].is_completed_locally, true);
    assert.equal(result.courses[0].upcomingAssignments.length, 0);
    assert.equal((await patch(user, false)).status, 200);
    assert.equal((db.prepare("SELECT is_completed_locally FROM assignments WHERE id = ?").get(id) as any).is_completed_locally, 0);
  } finally { db.close(); await rm(dir, { recursive: true, force: true }); }
});
