import test from "node:test";
import assert from "node:assert/strict";

test("quiz routes enforce isolation, reject empty context, and recover from invalid AI", async (t) => {
  const originalDatabase = process.env.DATABASE_URL;
  const originalBackground = process.env.BACKGROUND_SYNC_ENABLED;
  const originalDevUser = process.env.AUTH_DEV_USER_ID;
  process.env.DATABASE_URL = "mysql://fixture:fixture@127.0.0.1:3306/fixture";
  delete process.env.AUTH_DEV_USER_ID;
  const restore: (() => void)[] = [];
  const replace = (target: any, key: string, value: any) => { const previous = target[key]; target[key] = value; restore.push(() => { target[key] = previous; }); };
  try {
    const { prisma } = await import("../../lib/prisma");
    const { createSessionToken } = await import("../../lib/auth");
    const sync = await import("../../app/api/canvas/sync/route");
    const route = await import("../../app/api/rag/quiz/route");
    replace(prisma.user, "upsert", async () => ({}));
    replace(prisma, "$executeRaw", async () => 1);
    replace(prisma, "$queryRawUnsafe", async () => []);
    replace(prisma, "$transaction", async (run: any) => run({ $executeRaw: async () => 1, $queryRaw: async () => [{ count: 1 }] }));
    replace(prisma.course, "findFirst", async ({ where }: any) => where.userId === "quiz-owner" ? { code: "CS", name: "Algorithms" } : null);
    replace(prisma.userSettings, "findUnique", async () => null);
    process.env.BACKGROUND_SYNC_ENABLED = "false";
    let enqueued = false;
    replace(prisma.syncJob, "create", async () => { enqueued = true; return {}; });
    const queued = await sync.POST(new Request("http://localhost/api/canvas/sync", { method: "POST", headers: { authorization: `Bearer ${createSessionToken({ userId: "quiz-owner" })}`, "Content-Type": "application/json" }, body: JSON.stringify({ async: true, token: "fixture-token" }) }));
    assert.equal(queued.status, 503);
    assert.equal(enqueued, false);
    let chunks: any[] = [];
    replace(prisma.documentChunk, "findMany", async () => chunks);
    let aiCalls = 0;
    t.mock.method(globalThis, "fetch", async () => { aiCalls++; return Response.json({ message: { content: "not valid quiz JSON" } }); });
    const request = (user = "quiz-owner") => new Request("http://localhost/api/rag/quiz", { method: "POST", headers: { authorization: `Bearer ${createSessionToken({ userId: user })}`, "Content-Type": "application/json" }, body: JSON.stringify({ course_id: "course", provider: "ollama" }) });
    assert.equal((await route.POST(new Request("http://localhost/api/rag/quiz", { method: "POST" }))).status, 401);
    assert.equal((await route.POST(request("other-user"))).status, 404);
    assert.equal((await route.POST(request())).status, 422);
    assert.equal(aiCalls, 0);
    chunks = [0, 1, 2].map(chunkIndex => ({ id: String(chunkIndex), documentId: "notes", courseId: "course", chunkIndex, content: `Course passage ${chunkIndex}`, document: { fileName: "notes.txt" } }));
    const response = await route.POST(request());
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.provider, "fallback");
    assert.deepEqual(data.quiz.questions.map((q: any) => q.source), [1, 2, 3]);
    assert.equal(data.sources[0].source_url, "/api/documents/notes");
    assert.equal(aiCalls, 1);
  } finally {
    restore.reverse().forEach(reset => reset());
    if (originalBackground === undefined) delete process.env.BACKGROUND_SYNC_ENABLED; else process.env.BACKGROUND_SYNC_ENABLED = originalBackground;
    if (originalDatabase === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = originalDatabase;
    if (originalDevUser === undefined) delete process.env.AUTH_DEV_USER_ID; else process.env.AUTH_DEV_USER_ID = originalDevUser;
  }
});
