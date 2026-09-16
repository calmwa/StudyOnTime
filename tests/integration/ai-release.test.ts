import test from "node:test";
import assert from "node:assert/strict";

test("only Study Buddy is paused in production; other AI routes retain their authentication flow", async () => {
  const previous = { ...process.env };
  const { studyBuddyEnabled } = await import("../../lib/study-buddy-release");
  try {
    delete process.env.NEXT_PUBLIC_STUDY_BUDDY_ENABLED;
    Object.assign(process.env, { NODE_ENV: "production", AUTH_DEV_USER_ID: "" });
    assert.equal(studyBuddyEnabled(),false);
    const buddy = await Promise.all([import("../../app/api/rag/query/route"),import("../../app/api/rag/quiz/route")]);
    const others = await Promise.all([import("../../app/api/ai/summary/route"),import("../../app/api/ai/chat/route"),import("../../app/api/ai/syllabus/route"),import("../../app/api/rag/ingest-file/route")]);
    for (const endpoint of buddy) assert.equal((await endpoint.POST(new Request("http://localhost/api/test",{method:"POST"}))).status,404);
    for (const endpoint of others) assert.equal((await endpoint.POST(new Request("http://localhost/api/test",{method:"POST"}))).status,401);
    Object.assign(process.env, { NODE_ENV: "development" });
    assert.equal(studyBuddyEnabled(),true);
    process.env.NEXT_PUBLIC_STUDY_BUDDY_ENABLED="false";
    assert.equal(studyBuddyEnabled(),false);
    Object.assign(process.env, { NODE_ENV: "production", NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true" });
    assert.equal(studyBuddyEnabled(),true);
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env,previous);
  }
});
