import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

test("MySQL Canvas imports recover from the production schema failure and isolate shared Canvas IDs", { skip: process.env.RUN_MYSQL_SYNC_TESTS !== "1" }, async (t) => {
  // This test simulates a missing column. Refuse any production/hosted database.
  const database = new URL(process.env.DATABASE_URL!);
  assert.ok(["127.0.0.1", "localhost"].includes(database.hostname));
  assert.ok(database.pathname.endsWith("_test"));
  Object.assign(process.env, { CANVAS_ALLOWED_HOSTS: "canvas.example.edu", AUTH_DEV_USER_ID: "", STORAGE_PROVIDER: "local", AUTH_SESSION_SECRET: "mysql-sync-test-session-secret-more-than-32" });
  const { prisma, ensurePrismaTenantUser } = await import("../../lib/prisma");
  const { syncCanvasToDatabase, fetchCanvasCourseFiles } = await import("../../lib/canvas");
  const { createSessionToken } = await import("../../lib/auth");
  const coursesRoute = await import("../../app/api/courses/route");
  const syncRoute = await import("../../app/api/canvas/sync/route");
  const filesRoute = await import("../../app/api/rag/sync-canvas/route");
  const { encryptToken } = await import("../../lib/crypto");
  const { deleteStoredDocument } = await import("../../lib/storage");
  const a = `test-${randomUUID()}`, b = `test-${randomUUID()}`;
  const logs: string[] = [];
  t.mock.method(console, "error", (...args: unknown[]) => logs.push(args.join(" ")));
  const names = ["PSYC-1101-004:PSYC-1101-006:PSYC-1101-007:PSYC-1101-008_Combined", "First-Year New Student Modules, College of Health and Human Services - Summer II/Fall 2026"];
  let restricted = false;
  let fileRevision = 1;
  let large = false;
  let malformedAnnouncements = false;
  const visited: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, options?: RequestInit) => {
    const url = new URL(String(input)); visited.push(url.pathname + url.search);
    const score = new Headers(options?.headers).get("authorization")?.endsWith("fixture-b") ? 20 : 40;
    if (url.pathname.endsWith("/courses")) return url.searchParams.has("page")
      ? Response.json([{ id: 12346, name: names[1], course_code: null, term: null }])
      : Response.json([{ id: 12345, name: names[0], course_code: names[0], term: null }], { headers: { link: '</api/v1/courses?page=2>; type="application/json"; rel="next"' } });
    if (url.pathname.endsWith("assignment_groups")) {
      if (url.pathname.includes("12346")) return restricted ? new Response(null, { status: 403 }) : Response.json([]);
      if (url.searchParams.has("page")) return Response.json([{ id: 23457, name: "Ungraded", group_weight: 0, assignments: [{ id: 34568, name: "Optional work", due_at: null, points_possible: null, description: null, submission: null }] }]);
      const assignments = [{ id: 34567, name: "Cross-listed assignment", due_at: null, points_possible: 50, description: null, submission: { score } }];
      if (large) for (let i = 0; i < 1000; i++) assignments.push({ ...assignments[0], id: 900000 + i, name: `Large course assignment ${i}` });
      return Response.json([{ id: 23456, name: "Work", group_weight: 100, assignments }], { headers: { link: '</api/v1/courses/12345/assignment_groups?page=2>; rel="next"' } });
    }
    if (url.pathname.endsWith("announcements")) {
      const context = url.searchParams.get("context_codes[]")!;
      if (context === "course_12346") return restricted ? new Response(null, { status: 403 }) : Response.json([]);
      const item = { id: 45678, context_code: context, title: "Course update", message: "An accessible announcement", posted_at: "2026-09-01T12:00:00Z" };
      if (url.searchParams.has("page")) return Response.json([{ ...item, id: 45679, ...(malformedAnnouncements ? { posted_at: null } : {}) }]);
      if (malformedAnnouncements) item.title = "Must not replace the complete snapshot";
      return Response.json([item, { ...item, id: 45680, posted_at: null, locked_for_user: true }], { headers: { link: '</api/v1/announcements?context_codes[]=course_12345&page=2>; rel="next"' } });
    }
    if (url.pathname.endsWith("/files")) return url.searchParams.has("page") ? Response.json([{ id: 2, display_name: "Second.txt", url: "https://canvas.example.edu/files/2", content_type: "text/plain" }]) : Response.json([{ id: 1, display_name: "First.txt", url: "https://canvas.example.edu/files/1", content_type: "text/plain" }], { headers: { link: '</api/v1/courses/12345/files?page=2>; rel="next"' } });
    if (/\/files\/[12]$/.test(url.pathname)) return new Response(`Revision ${fileRevision}: Read the chapter on confidence intervals and solve the practice questions with explanations.`);
    throw new Error("Unexpected fixture endpoint");
  });
  const sync = (userId: string) => syncCanvasToDatabase(userId === b ? "fixture-b" : "fixture-a", "https://canvas.example.edu", undefined, userId, true);
  let missingColumn = false;
  try {
    await ensurePrismaTenantUser(a); await ensurePrismaTenantUser(b);
    await prisma.$executeRawUnsafe("ALTER TABLE assignments DROP COLUMN points_possible_known"); missingColumn = true;
    const failed = await sync(a);
    assert.match(failed.errors.join(" "), /database needs an update/);
    assert.ok(logs.some(line => line.includes('"operation":"assignment.snapshot_read"') && line.includes("P2022") && line.includes("points_possible_known")));
    assert.equal(await prisma.course.count({ where: { userId: a } }), 2, "Course headers survive an assignment persistence failure");
    assert.equal((await prisma.userSettings.findUniqueOrThrow({ where: { userId: a } })).lastSyncedAt, null);
    await prisma.$executeRawUnsafe("ALTER TABLE assignments ADD COLUMN points_possible_known BOOLEAN NOT NULL DEFAULT true"); missingColumn = false;
    // Existing imports need not have today's generated ID format.
    const existingCourse = await prisma.course.findUniqueOrThrow({ where: { userId_canvasId: { userId: a, canvasId: 12345 } } });
    await prisma.assignment.create({ data: { id: `legacy-${a}`, userId: a, courseId: existingCourse.id, canvasId: 34567, name: "Migrated record" } });
    for (const user of [a, b]) {
      const result = await sync(user);
      assert.deepEqual(result.errors, []); assert.equal(result.syncedCoursesCount, 2);
      const response = await coursesRoute.GET(new Request("http://localhost/api/courses", { headers: { authorization: `Bearer ${createSessionToken({ userId: user })}` } }));
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.courses.length, 2);
      assert.deepEqual(body.courses.map((c: { name: string }) => c.name).sort(), [...names].sort());
      assert.ok(body.courses.every((c: { user_id: string }) => c.user_id === user));
      const assignment = await prisma.assignment.findUniqueOrThrow({ where: { userId_canvasId: { userId: user, canvasId: 34567 } } });
      assert.equal(assignment.scoreReceived, user === a ? 40 : 20);
      assert.equal((await prisma.assignment.findUniqueOrThrow({ where: { userId_canvasId: { userId: user, canvasId: 34568 } } })).pointsPossibleKnown, false);
      assert.equal(await prisma.announcement.count({ where: { userId: user } }), 2);
      assert.equal(await prisma.announcement.count({ where: { userId: user, canvasId: 45680 } }), 0);
    }
    assert.equal(await prisma.assignment.count({ where: { id: `legacy-${a}` } }), 1);
    restricted = true;
    const partial = await sync(b);
    assert.equal(partial.syncedCoursesCount, 1);
    assert.equal(partial.savedCoursesCount, 2);
    assert.match(partial.errors.join(" "), /403/);
    assert.equal(await prisma.announcement.count({ where: { userId: b } }), 2);
    assert.equal((await fetchCanvasCourseFiles(12345, "fixture-a", "https://canvas.example.edu")).length, 2);
    const importFiles = async (userId: string) => {
      const course = await prisma.course.findUniqueOrThrow({ where: { userId_canvasId: { userId, canvasId: 12345 } } });
      await prisma.userSettings.update({ where: { userId }, data: { canvasDomain: "https://canvas.example.edu", encryptedCanvasToken: encryptToken(userId === a ? "fixture-a" : "fixture-b") } });
      const response = await filesRoute.POST(new Request("http://localhost/api/rag/sync-canvas", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${createSessionToken({ userId })}` }, body: JSON.stringify({ course_id: course.id }) }));
      assert.equal(response.status, 200);
      assert.equal((await response.json()).indexed, 2);
    };
    await importFiles(a); await importFiles(b);
    const first = await prisma.document.findUniqueOrThrow({ where: { userId_canvasFileId: { userId: a, canvasFileId: 1 } } });
    fileRevision = 2;
    await importFiles(a);
    const updated = await prisma.document.findUniqueOrThrow({ where: { userId_canvasFileId: { userId: a, canvasFileId: 1 } } });
    assert.equal(updated.id, first.id); assert.notEqual(updated.fileHash, first.fileHash);
    assert.equal(await prisma.document.count({ where: { userId: a, canvasFileId: 1 } }), 1);
    assert.ok((await prisma.documentChunk.findMany({ where: { userId: b } })).every(chunk => chunk.content.includes("Revision 1")));
    await prisma.userSettings.update({ where: { userId: b }, data: { lastSyncedAt: null } });
    const partialResponse = await syncRoute.POST(new Request("http://localhost/api/canvas/sync", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${createSessionToken({ userId: b })}` }, body: "{}" }));
    assert.equal(partialResponse.status, 207);
    const partialBody = await partialResponse.json();
    assert.equal(partialBody.success, false); assert.equal(partialBody.partial, true);
    assert.match(partialBody.error, /403/);
    restricted = false; large = true; malformedAnnouncements = true;
    const largeResult = await sync(a);
    assert.equal(largeResult.syncedCoursesCount, 2);
    assert.match(largeResult.errors.join(" "), /incomplete announcements/);
    assert.equal(await prisma.assignment.count({ where: { userId: a } }), 1002);
    assert.equal(await prisma.assignment.count({ where: { userId: b } }), 2);
    assert.ok((await prisma.announcement.findMany({ where: { userId: a } })).every(item => item.title === "Course update"));
    assert.ok(visited.some(url => url.includes("assignment_groups?page=2")));
    assert.ok(logs.every(line => !line.includes("fixture-a") && !line.includes("fixture-b")));
    await prisma.assignment.updateMany({ where: { userId: a, canvasId: 34567 }, data: { completedLocally: true } });
    await sync(a);
    assert.equal((await prisma.assignment.findUniqueOrThrow({ where: { userId_canvasId: { userId: a, canvasId: 34567 } } })).completedLocally, true);
    assert.equal((await prisma.assignment.findUniqueOrThrow({ where: { userId_canvasId: { userId: b, canvasId: 34567 } } })).completedLocally, false);
    // Selection is per account and changing it bypasses the normal sync cache.
    malformedAnnouncements = false; large = false;
    await syncCanvasToDatabase("fixture-a", "https://canvas.example.edu", [12345], a, false);
    assert.equal(await prisma.course.count({ where: { userId: a, isHidden: false } }), 1);
    assert.equal(await prisma.course.count({ where: { userId: b, isHidden: false } }), 2);
    visited.length = 0;
    await sync(a);
    assert.ok(!visited.some(url => url.includes("/courses/12346/") || url.includes("course_12346")));
    assert.equal(await prisma.course.count({ where: { userId: a } }), 2, "Deselected records are retained");
    await syncCanvasToDatabase("fixture-a", "https://canvas.example.edu", [], a, false);
    await sync(a);
    assert.equal(await prisma.course.count({ where: { userId: a, isHidden: false } }), 0);
  } finally {
    if (missingColumn) await prisma.$executeRawUnsafe("ALTER TABLE assignments ADD COLUMN points_possible_known BOOLEAN NOT NULL DEFAULT true");
    for (const document of await prisma.document.findMany({ where: { userId: { in: [a, b] }, storedPath: { not: null } } })) await deleteStoredDocument(document.userId, document.storedPath!);
    await prisma.user.deleteMany({ where: { id: { in: [a, b] } } });
    await prisma.$disconnect();
  }
});
