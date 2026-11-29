import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("Canvas partial responses, retries, rollback, omitted grades and large courses", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "canvas-resilience-"));
  Object.assign(process.env, { CANVAS_ALLOWED_HOSTS: "canvas.example.edu", NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(dir, "test.sqlite") });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { syncCanvasToDatabase, fetchCanvasCourses, CanvasApiError } = await import("../../lib/canvas");
  const db = getDb(); const user = "canvas-resilience-user";
  ensureTenantUser(user);
  const nativeFetch = globalThis.fetch;
  let mode = "valid", calls = 0, attempts = 0;
  const course = { id: 701, name: "Original course", course_code: "CS701" };
  const assignment = { id: 703, name: "Original assignment", due_at: "2026-12-01T12:00:00Z", points_possible: 100, submission: { score: 85, submitted_at: "2026-09-01T12:00:00Z" } };
  globalThis.fetch = async input => {
    const url = new URL(String(input)); calls++;
    assert.equal(url.origin, "https://canvas.example.edu");
    if (url.pathname.endsWith('/courses')) {
      attempts++;
      if (mode === 'rate-limit' && attempts === 1) return new Response('', { status: 429, headers: { 'retry-after': '0' } });
      if (mode === 'long-cooldown') return new Response('', { status: 429, headers: { 'retry-after': '120' } });
      if (mode === 'unauthorized') return new Response('', { status: 401 });
      if (mode === 'unsafe-page') return Response.json([course], { headers: { link: '<https://other.example.com/api/v1/courses>; rel="next"' } });
      if (mode === 'loop') return Response.json([course], { headers: { link: `<${url}>; rel="next"` } });
      if (mode === 'pages' && !url.searchParams.has('page')) return Response.json([course], { headers: { link: '<https://canvas.example.edu/api/v1/courses?page=2>; rel="next"' } });
      if (mode === 'pages') return Response.json([{ ...course, id: 702 }]);
      if (mode === 'inaccessible-course') return Response.json([course, { id: 799 }]);
      return Response.json([{ ...course, name: ['malformed', 'rollback'].includes(mode) ? 'Valid updated course title' : course.name }]);
    }
    if (url.pathname.endsWith('assignment_groups')) {
      const group: any = { id: 702, name: 'Projects', group_weight: 100, assignments: [assignment] };
      if (mode === 'missing-array') delete group.assignments;
      if (mode === 'malformed') group.assignments = [{ ...assignment, name: 'Should roll back' }, { ...assignment, id: 704, name: null }];
      if (mode === 'missing-date') group.assignments = [{ ...assignment, due_at: undefined }];
      if (mode === 'missing-submission') group.assignments = [{ ...assignment, submission: undefined }];
      if (mode === 'clear-grade') group.assignments = [{ ...assignment, submission: { score: null, submitted_at: null } }];
      if (mode === 'large') group.assignments = Array.from({ length: 1000 }, (_, index) => ({ ...assignment, id: 1000 + index, name: `Assignment ${index}` }));
      return Response.json([group]);
    }
    if (url.pathname.endsWith('announcements')) return Response.json([]);
    throw new Error('Unexpected fixture URL');
  };
  const sync = () => syncCanvasToDatabase('fixture-token', 'https://canvas.example.edu', undefined, user, true);
  const current = () => db.prepare('SELECT name, score_received, is_graded FROM assignments WHERE user_id = ? AND canvas_id = 703').get(user) as any;
  try {
    assert.equal((await sync()).syncedCoursesCount, 1);
    assert.equal(current().score_received, 85);
    const old = '2000-01-01T00:00:00.000Z';
    for (const failure of ['missing-array', 'malformed', 'missing-date']) {
      mode = failure;
      db.prepare('UPDATE user_settings SET last_synced_at = ? WHERE user_id = ?').run(old, user);
      const result = await sync();
      assert.equal(result.syncedCoursesCount, 0); assert.ok(result.errors.length);
      assert.equal(current().name, assignment.name); assert.equal(current().score_received, 85);
      assert.equal((db.prepare('SELECT name FROM courses WHERE user_id = ?').get(user) as any).name, failure === 'malformed' ? 'Valid updated course title' : course.name, 'valid course metadata is independent of the failed gradebook');
      assert.equal((db.prepare('SELECT last_synced_at FROM user_settings WHERE user_id = ?').get(user) as any).last_synced_at, old);
      const before = calls;
      await syncCanvasToDatabase('fixture-token', 'https://canvas.example.edu', undefined, user, false);
      assert.ok(calls > before, 'A partial failure must not suppress a normal retry');
    }
    mode = 'missing-submission'; await sync(); assert.equal(current().score_received, 85);
    mode = 'clear-grade'; await sync(); assert.equal(current().score_received, null); assert.equal(current().is_graded, 0);
    mode = 'rollback';
    db.exec("CREATE TRIGGER reject_fixture BEFORE UPDATE ON assignments BEGIN SELECT RAISE(ABORT, 'fixture failure'); END");
    assert.ok((await sync()).errors.length);
    assert.equal((db.prepare('SELECT name FROM courses WHERE user_id = ?').get(user) as any).name, 'Valid updated course title', 'a failed assignment write retains separately saved course metadata');
    db.exec('DROP TRIGGER reject_fixture');
    mode = 'rate-limit'; attempts = 0;
    assert.equal((await fetchCanvasCourses('fixture-token', 'https://canvas.example.edu')).length, 1); assert.equal(attempts, 2);
    for (const failure of ['long-cooldown', 'unauthorized', 'unsafe-page', 'loop']) {
      mode = failure; attempts = 0;
      await assert.rejects(fetchCanvasCourses('fixture-token', 'https://canvas.example.edu'), CanvasApiError);
      assert.equal(attempts, 1);
    }
    mode = 'pages'; assert.equal((await fetchCanvasCourses('fixture-token', 'https://canvas.example.edu')).length, 2);
    mode = 'inaccessible-course'; assert.match((await sync()).errors.join(' '), /inaccessible or incomplete/);
    mode = 'large'; assert.equal((await sync()).syncedCoursesCount, 1);
    assert.equal((db.prepare('SELECT COUNT(*) AS count FROM assignments WHERE user_id = ? AND canvas_id >= 1000').get(user) as any).count, 1000);
  } finally {
    globalThis.fetch = nativeFetch; db.close(); await rm(dir, { recursive: true, force: true });
  }
});
