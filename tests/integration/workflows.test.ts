import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Explicit opt-in: these tests create and delete only disposable test tenants.
const enabled = process.env.RUN_MYSQL_TESTS === "1";
test("MySQL workflows, empty onboarding, isolation, storage, export, deletion, and jobs", { skip: !enabled }, async () => {
  let disposable = false;
  try {
    const database = new URL(process.env.DATABASE_URL || "");
    disposable = database.protocol === "mysql:" && database.hostname === "127.0.0.1" && database.pathname === "/study_budget_test";
  } catch { /* Fixed guidance below never logs connection credentials. */ }
  assert.ok(disposable, "Legacy MySQL checks require the disposable loopback /study_budget_test database; use check:legacy:mysql");
  const previous = { ...process.env };
  Object.assign(process.env, {
    NODE_ENV: "test", AUTH_DEV_USER_ID: "", LOCAL_DEV_MODE: "", CANVAS_ALLOWED_HOSTS: "canvas.example.edu",
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "", CLERK_SECRET_KEY: "", CLERK_JWT_KEY: "",
    AUTH_SESSION_SECRET: "legacy-mysql-fixture-session-secret-longer-than-32",
    ENCRYPTION_SECRET: "legacy-mysql-fixture-encryption-secret-longer-than-32",
    JOB_WORKER_SECRET: "legacy-mysql-fixture-worker-secret-longer-than-32", CRON_SECRET: "", BACKGROUND_SYNC_ENABLED: "false",
    STORAGE_PROVIDER: "local", S3_ENDPOINT: "", S3_BUCKET: "", S3_ACCESS_KEY_ID: "", S3_SECRET_ACCESS_KEY: "",
    AI_PROVIDER: "ollama", OLLAMA_BASE_URL: "http://127.0.0.1:1", OLLAMA_MODEL: "legacy-fixture",
    OPENAI_API_KEY: "", GEMINI_API_KEY: "", UPSTASH_VECTOR_REST_URL: "", UPSTASH_VECTOR_REST_TOKEN: "",
    NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", KNOWLEDGE_MIRROR_ENABLED: "false", STUDY_WEB_RESEARCH_ENABLED: "false",
    STUDY_IMPORTS_ENABLED: "false", STUDY_SEMANTIC_ENABLED: "false", STUDY_COST_CONTROLS_ENABLED: "false",
    INNGEST_DEV: "1", INNGEST_EVENT_KEY: "", INNGEST_SIGNING_KEY: "",
  });
  const { prisma, ensurePrismaTenantUser } = await import("../../lib/prisma");
  const { createSessionToken } = await import("../../lib/auth");
  const { getDb } = await import("../../lib/db");
  const courses = await import("../../app/api/courses/route");
  const settings = await import("../../app/api/settings/route");
  const tasks = await import("../../app/api/tasks/route");
  const simulate = await import("../../app/api/assignments/simulate/route");
  const scheduler = await import("../../app/api/scheduler/generate/route");
  const ingest = await import("../../app/api/rag/ingest-file/route");
  const query = await import("../../app/api/rag/query/route");
  const documents = await import("../../app/api/documents/[id]/route");
  const exporter = await import("../../app/api/account/export/route");
  const deletion = await import("../../app/api/account/data/route");
  const sync = await import("../../app/api/canvas/sync/route");
  const worker = await import("../../app/api/jobs/process/route");
  const jobs = await import("../../lib/jobs");
  const a = `test-${randomUUID()}`, b = `test-${randomUUID()}`;
  const nativeFetch = globalThis.fetch;
  const req = (user: string, method = "GET", body?: unknown, pathname = "/api/test") => new Request(`http://localhost${pathname}`, { method, headers: { authorization: `Bearer ${createSessionToken({ userId: user })}`, ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const ok = async (response: Response) => { const body = await response.json(); assert.equal(response.status, 200, JSON.stringify(body)); return body; };
  try {
    await Promise.all(Array.from({ length: 8 }, () => ensurePrismaTenantUser(a)));
    assert.equal(await prisma.user.count({ where: { id: a } }), 1);
    assert.equal(await prisma.userSettings.count({ where: { userId: a } }), 1);
    const { consumeRequestBudget } = await import("../../lib/request-budget");
    const fixedTime = Date.UTC(2026, 0, 1);
    const burst = await Promise.all(Array.from({ length: 12 }, () => consumeRequestBudget(a, "ai", fixedTime)));
    assert.equal(burst.filter(retry => retry === 0).length, 6, 'Concurrent MySQL callers must share one atomic budget');
    // Current-time route calls start a fresh window after this historical fixture.
    assert.throws(() => getDb(), /SQLite must not/);
    assert.equal((await courses.GET(new Request("http://localhost/api/courses"))).status, 401);
    assert.equal((await ok(await courses.GET(req(a)))).courses.length, 0);
    assert.equal((await ok(await courses.GET(req(a)))).overall.estimatedGPA, null);
    assert.equal((await ok(await courses.GET(req(b)))).courses.length, 0);
    // Real Canvas tokens and content can exceed MySQL's old VARCHAR(191) limit.
    await ok(await settings.POST(req(a, "POST", { canvas_token: "x".repeat(256) })));
    assert.ok((await prisma.userSettings.findUniqueOrThrow({ where: { userId: a } })).encryptedCanvasToken!.length > 191);
    await ok(await settings.POST(req(a, "POST", { app_mode: "live", canvas_token: "fixture-token", canvas_domain: "https://canvas.example.edu" })));
    let pageCount = 0, failPersistence = false;
    globalThis.fetch = async (input) => {
      const url = new URL(String(input));
      if (url.hostname === "canvas.example.edu") {
        if (url.pathname.endsWith("/courses")) { pageCount++; return Response.json([{ id: 901, course_code: "TEST 101", name: "Integration course", term: { name: "Test" } }]); }
        if (url.pathname.endsWith("assignment_groups")) return Response.json([{ id: 902, name: "Projects", group_weight: 100, assignments: [903, 904].map(id => ({ id, name: `Project ${id}`, description: failPersistence && id === 904 ? "x".repeat(70_000) : "", points_possible: 100, due_at: new Date(Date.now() + 7 * 86400000).toISOString() })) }]);
        if (url.pathname.endsWith("announcements")) return Response.json([]);
      }
      if (url.pathname === "/api/chat") return Response.json({ message: { content: "Gradient descent follows the negative gradient. [Source 1]" } });
      throw new Error(`Unexpected network request to ${url.hostname}`);
    };
    const result = await ok(await sync.POST(req(a, "POST", {})));
    assert.equal(result.syncedCoursesCount, 1);
    assert.equal(pageCount, 1);
    const own = await ok(await courses.GET(req(a)));
    assert.equal(own.courses.length, 1);
    assert.equal(own.overall.estimatedGPA, null, 'Ungraded courses must not fabricate a GPA');
    const courseId = own.courses[0].id, assignmentId = own.courses[0].assignments[0].id;
    const longTitle = "Semester project ".repeat(30);
    await prisma.assignment.update({ where: { id: assignmentId }, data: { name: longTitle } });
    assert.equal((await prisma.assignment.findUniqueOrThrow({ where: { id: assignmentId } })).name, longTitle);
    const timestamp = (await prisma.userSettings.findUniqueOrThrow({ where: { userId: a } })).lastSyncedAt;
    failPersistence = true;
    const { syncCanvasToDatabase } = await import("../../lib/canvas");
    const partial = await syncCanvasToDatabase('fixture-token', 'https://canvas.example.edu', undefined, a, true);
    assert.ok(partial.errors.length); assert.equal(partial.syncedCoursesCount, 0);
    assert.equal((await prisma.assignment.findUniqueOrThrow({ where: { id: assignmentId } })).name, longTitle, 'A failed course transaction must roll back earlier assignments');
    assert.deepEqual((await prisma.userSettings.findUniqueOrThrow({ where: { userId: a } })).lastSyncedAt, timestamp);
    failPersistence = false;
    assert.equal((await ok(await courses.GET(req(b)))).courses.length, 0);
    await ok(await simulate.POST(req(a, "POST", { assignmentId, simulatedScore: 85 })));
    assert.equal((await simulate.POST(req(b, "POST", { assignmentId, simulatedScore: 1 }))).status, 404);
    const linkedTask = await ok(await tasks.POST(req(a, "POST", { course_id: courseId, assignment_id: assignmentId, title: "Review", planned_minutes: 30 })));
    assert.equal((await ok(await tasks.GET(req(a)))).tasks.find((task: any) => task.id === linkedTask.id).assignment_id, assignmentId);
    assert.equal((await tasks.POST(req(a, "POST", { course_id: courseId, assignment_id: "nonexistent-assignment", title: "Invalid link" }))).status, 404);
    assert.equal((await tasks.POST(req(b, "POST", { course_id: courseId, title: "Intrusion" }))).status, 404);
    const plan = await ok(await scheduler.POST(req(a, "POST", {})));
    assert.ok(plan.generated > 0);
    assert.equal(new Set(plan.tasks.map((t: any) => t.assignmentId)).size, 2);
    const content = "Gradient descent minimizes loss by updating parameters opposite the gradient. Gradient descent uses a learning rate to control step size.";
    const upload = async (user: string) => {
      const form = new FormData(); form.set("course_id", courseId); form.set("file", new File([content], "notes.txt", { type: "text/plain" }));
      return ingest.POST(new Request("http://localhost/api/rag/ingest-file", { method: "POST", headers: { authorization: `Bearer ${createSessionToken({ userId: user })}` }, body: form }));
    };
    assert.equal((await upload(b)).status, 404);
    const uploaded = await ok(await upload(a));
    const doc = await documents.GET(req(a), { params: Promise.resolve({ id: uploaded.document_id }) });
    assert.match(await doc.text(), /Gradient descent/);
    assert.equal((await documents.GET(req(b), { params: Promise.resolve({ id: uploaded.document_id }) })).status, 404);
    const download = await documents.GET(req(a, "GET", undefined, "/api/documents/id?download=1"), { params: Promise.resolve({ id: uploaded.document_id }) });
    assert.equal(await download.text(), content);
    const answer = await ok(await query.POST(req(a, "POST", { course_id: courseId, query: "Explain gradient descent learning rate", provider: "ollama" })));
    assert.ok(answer.sources.length > 0); assert.match(answer.answer, /Source 1/);
    const exported = await ok(await exporter.GET(req(a)));
    assert.equal(exported.courses.length, 1); assert.ok(exported.documentChunks.length > 0);
    assert.ok(!JSON.stringify(exported).includes("fixture-token")); assert.ok(!JSON.stringify(exported).includes("encryptedCanvasToken"));
    assert.equal((await worker.POST(req(a, "POST", {}))).status, 401);
    // Use a direct job lease to avoid claiming any real user's queued work.
    const job = await prisma.syncJob.create({ data: { userId: a, jobType: "canvas_sync", status: "running", lockedAt: new Date(), attempts: 1 } });
    await jobs.completeSyncJob(job.id, new Date(0));
    assert.equal((await prisma.syncJob.findUniqueOrThrow({ where: { id: job.id } })).status, "running");
    await jobs.failSyncJob(job.id, job.lockedAt!, "fixture retry");
    const retry = await prisma.syncJob.findUniqueOrThrow({ where: { id: job.id } });
    assert.equal(retry.status, "queued"); assert.ok(retry.availableAt > new Date());
    assert.equal((await deletion.DELETE(req(a, "DELETE", { confirm: "wrong" }))).status, 400);
    await ok(await deletion.DELETE(req(a, "DELETE", { confirm: "DELETE" })));
    assert.equal(await prisma.course.count({ where: { userId: a } }), 0);
    assert.equal(await prisma.documentChunk.count({ where: { userId: a } }), 0);
    assert.equal(await prisma.user.count({ where: { id: b } }), 1);
    assert.equal((await ok(await courses.GET(req(a)))).courses.length, 0);
  } finally {
    globalThis.fetch = nativeFetch;
    try {
      const { deleteStoredDocument } = await import("../../lib/storage");
      for (const row of await prisma.document.findMany({ where: { userId: { in: [a, b] } } })) if (row.storedPath) await deleteStoredDocument(row.userId, row.storedPath);
      await prisma.user.deleteMany({ where: { id: { in: [a, b] } } });
    } finally {
      try { await prisma.$disconnect(); } finally {
        for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
        Object.assign(process.env, previous);
      }
    }
  }
});
