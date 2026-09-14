import test from "node:test";
import assert from "node:assert/strict";
import { createDemoSession, verifyDemoSession, DEMO_PASSWORD, DEMO_USERNAME, DEMO_COOKIE } from "../../lib/public-demo-session";
import { verifySessionToken } from "../../lib/auth";
import { POST, DELETE } from "../../app/api/demo/session/route";
import { createPublicDemoCourses } from "../../lib/public-demo-data";

process.env.AUTH_SESSION_SECRET = "test-public-preview-signing-secret-at-least-32";

test("preview sessions expire, reject tampering, and cannot authenticate a real account", () => {
  const now = Date.now();
  const token = createDemoSession(now);
  assert.equal(verifyDemoSession(token, now), true);
  assert.equal(verifyDemoSession(token, now + 7_200_000), false);
  assert.equal(verifyDemoSession(`${token}x`, now), false);
  assert.equal(verifyDemoSession(token.replace("demo.", "user."), now), false);
  assert.equal(verifySessionToken(token), null);
});

test("demo login validates credentials and origin and sets only a scoped preview cookie", async () => {
  const request = (body: unknown, origin = "https://studyontime.com") => new Request("https://studyontime.com/api/demo/session", { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify(body) });
  assert.equal((await POST(request({ username: DEMO_USERNAME, password: "wrong" }))).status, 401);
  assert.equal((await POST(request({ username: DEMO_USERNAME, password: DEMO_PASSWORD }, "https://evil.example"))).status, 403);
  assert.equal((await POST(request({ padding: "x".repeat(2000) }))).status, 413);
  const response = await POST(request({ username: DEMO_USERNAME, password: DEMO_PASSWORD, userId: "victim" }));
  assert.equal(response.status, 200);
  const cookie = response.headers.get("set-cookie")!;
  assert.match(cookie, new RegExp(`^${DEMO_COOKIE}=`));
  assert.match(cookie, /Path=\/demo;/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=lax/i);
  assert.doesNotMatch(cookie, /ac_session=|victim/);
  const logout = await DELETE(new Request("https://studyontime.com/api/demo/session", { method: "DELETE", headers: { origin: "https://studyontime.com" } }));
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get("set-cookie")!, /Max-Age=0/);
});

test("sample courses contain coherent grades, upcoming, overdue and zero-point assignments without live URLs", () => {
  const now = Date.now();
  const courses = createPublicDemoCourses(now);
  assert.equal(courses.length, 3);
  for (const course of courses) {
    assert.equal(course.canvas_url, undefined);
    assert.equal(course.grades.currentGradePercent, course.assignments![0].score_received! / 50 * 100);
    assert.ok(course.assignments!.some(a => !a.is_graded && Date.parse(a.due_at!) < now));
    assert.ok(course.assignments!.some(a => a.points_possible === 0 && a.omit_from_final_grade));
    assert.ok(course.upcomingAssignments.every(a => Date.parse(a.due_at) > now));
    assert.deepEqual(course.categories[0].assignments!.map(a => a.id), course.assignments!.map(a => a.id));
  }
});
