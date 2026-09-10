import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:net";

test("an unreachable MySQL server fails Canvas setup and dashboard requests safely", async () => {
  // Exercise the real driver/pool without contacting Aiven or writing user records.
  const server = createServer(socket => socket.destroy());
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const previous = { ...process.env };
  Object.assign(process.env, {
    NODE_ENV: "test", AUTH_DEV_USER_ID: "",
    AUTH_SESSION_SECRET: "database-outage-fixture-session-secret-at-least-32",
    DATABASE_URL: `mysql://fixture:fixture@127.0.0.1:${address.port}/fixture?connect_timeout=1&pool_timeout=1`,
  });
  const { prisma } = await import("../../lib/prisma");
  try {
    const { createSessionToken } = await import("../../lib/auth");
    const settings = await import("../../app/api/settings/route");
    const canvasTest = await import("../../app/api/canvas/test/route");
    const canvasCourses = await import("../../app/api/canvas/courses/route");
    const sync = await import("../../app/api/canvas/sync/route");
    const courses = await import("../../app/api/courses/route");
    const tasks = await import("../../app/api/tasks/route");
    const announcements = await import("../../app/api/announcements/route");
    const request = (method = "GET", body?: unknown) => new Request("http://localhost/api/test", {
      method, headers: { "Content-Type": "application/json", authorization: `Bearer ${createSessionToken({ userId: "outage-fixture" })}` },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    assert.equal((await settings.GET(new Request("http://localhost/api/settings"))).status, 401);
    const responses = await Promise.all([
      settings.GET(request()), settings.POST(request("POST", { canvas_token: "fixture-pat-never-save" })),
      canvasTest.POST(request("POST", { token: "fixture-pat-never-save", domain: "https://school.instructure.com" })),
      canvasCourses.GET(request()), sync.POST(request("POST", {})), courses.GET(request()),
      tasks.GET(request()), announcements.GET(request()),
    ]);
    for (const response of responses) {
      assert.equal(response.status, 503);
      assert.equal(response.headers.get("Retry-After"), "5");
      const body = await response.json();
      assert.equal(body.code, "DATABASE_UNAVAILABLE");
      assert.equal(body.success, false);
      assert.doesNotMatch(JSON.stringify(body), /prisma|executeRaw|fixture|pool connections|45028/i);
    }
  } finally {
    await prisma.$disconnect();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  }
});
