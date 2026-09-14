import test from "node:test";
import assert from "node:assert/strict";

test("background workers authenticate and refuse to send a changed school's saved token to an old job host", async (t) => {
  Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "mysql://fixture:fixture@127.0.0.1:33316/fixture", AUTH_DEV_USER_ID: "", ENCRYPTION_SECRET: "worker-security-encryption-fixture-at-least-32-chars", JOB_WORKER_SECRET: "worker-fixture-secret-at-least-32-characters" });
  const { prisma } = await import("../../lib/prisma");
  const { encryptToken } = await import("../../lib/crypto");
  const worker = await import("../../app/api/jobs/process/route");
  const job = { id: "fixture-job", userId: "fixture-user", status: "running", lockedAt: new Date(), attempts: 1, jobType: "canvas_sync", payloadJson: JSON.stringify({ domain: "https://old-school.instructure.com" }) };
  let queries = 0, calls = 0, completed = false;
  // Prisma delegates are proxies whose method descriptors are not exposed to MockTracker.
  const originals: { target: any; key: string; value: any }[] = [];
  const mock = (target: any, key: string, value: any) => { originals.push({ target, key, value: target[key] }); target[key] = value; };
  mock(prisma.syncJob, "findFirst", async () => { queries++; return job; });
  mock(prisma.syncJob, "updateMany", async (args: any) => { if (args.data.status === "completed") completed = true; return { count: 1 }; });
  mock(prisma.syncJob, "findUnique", async () => job);
  mock(prisma.userSettings, "findUnique", async () => ({ canvasDomain: "https://new-school.instructure.com", encryptedCanvasToken: encryptToken("fixture-new-school-token") }));
  t.mock.method(globalThis, "fetch", async () => { calls++; throw new Error("Unexpected outgoing request"); });
  try {
    assert.equal((await worker.POST(new Request("http://localhost/api/jobs/process", { method: "POST" }))).status, 401);
    assert.equal(queries, 0);
    const response = await worker.POST(new Request("http://localhost/api/jobs/process", { method: "POST", headers: { authorization: `Bearer ${process.env.JOB_WORKER_SECRET}` } }));
    assert.equal(response.status, 502); assert.equal(calls, 0); assert.equal(completed, false);
    assert.ok(!(await response.text()).includes("fixture-new-school-token"));
  } finally { t.mock.restoreAll(); for (const original of originals) original.target[original.key] = original.value; await prisma.$disconnect(); }
});
