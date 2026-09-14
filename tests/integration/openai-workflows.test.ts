import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("OpenAI powers authenticated chat, grounded answers, quizzes, and syllabus extraction", async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), "coursepilot-openai-"));
  Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", AUTH_DEV_USER_ID: "", SQLITE_PATH: path.join(directory, "test.sqlite"), AI_PROVIDER: "openai", OPENAI_API_KEY: "fixture-openai-key", AUTH_SESSION_SECRET: "openai-workflow-fixture-session-secret-32-characters" });
  const { ensureTenantUser, getDb } = await import("../../lib/db");
  const { createSessionToken } = await import("../../lib/auth");
  const chat = await import("../../app/api/ai/chat/route");
  const query = await import("../../app/api/rag/query/route");
  const quiz = await import("../../app/api/rag/quiz/route");
  const syllabus = await import("../../app/api/ai/syllabus/route");
  const db = getDb(); const user = "openai-fixture-user"; ensureTenantUser(user);
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(String(url), "https://api.openai.com/v1/responses"); calls++;
    const body = JSON.parse(String(options.body)); assert.equal(body.store, false);
    const system = body.input.find((message: any) => message.role === "system")?.content || "";
    const text = system.includes("active-recall quiz") ? JSON.stringify({ questions: [{ question: "What does BFS use?", answer: "A queue", explanation: "A queue explores each level in order.", source: 1 }, { question: "What is a graph?", answer: "Vertices and edges", explanation: "Edges connect vertices.", source: 1 }, { question: "What does BFS explore first?", answer: "The starting vertex", explanation: "Then adjacent vertices.", source: 1 }] })
      : system.includes("Extract syllabus facts") ? JSON.stringify({ courseName: "Algorithms", instructor: null, term: null, gradingScale: null, categories: [], assignments: [] })
      : "Breadth first search uses a queue to explore graph vertices by level. [Source 1]";
    return Response.json({ status: "completed", output: [{ type: "message", content: [{ type: "output_text", text }] }] });
  });
  const req = (body: unknown) => new Request("http://localhost/api/test", { method: "POST", headers: { authorization: `Bearer ${createSessionToken({ userId: user })}`, "content-type": "application/json" }, body: JSON.stringify(body) });
  try {
    db.prepare("INSERT INTO courses (id,user_id,code,name) VALUES (?,?,?,?)").run("openai-course", user, "CS101", "Algorithms");
    db.prepare("INSERT INTO documents (id,user_id,course_id,file_name,file_hash) VALUES (?,?,?,?,?)").run("openai-document", user, "openai-course", "Graph notes", "fixture-hash");
    db.prepare("INSERT INTO document_chunks (id,user_id,document_id,course_id,chunk_index,content,token_count) VALUES (?,?,?,?,?,?,?)").run("openai-chunk", user, "openai-document", "openai-course", 0, "Breadth first search uses a queue. A graph contains vertices and edges. Breadth first search explores graph vertices by level, starting at the starting vertex.", 30);
    for (const [route, body] of [[chat, { messages: [{ role: "user", content: "Explain graph traversal" }], provider: "openai" }], [quiz, { course_id: "openai-course", provider: "openai" }], [syllabus, { text: "Algorithms course syllabus. We study graphs and traversal algorithms." }]] as const) {
      const response = await route.POST(req(body)); const data = await response.json();
      assert.equal(response.status, 200); assert.equal(data.provider, "openai");
    }
    const answer = await query.POST(req({ course_id: "openai-course", query: "breadth first search graph queue", provider: "openai" }));
    const data = await answer.json(); assert.equal(answer.status, 200); assert.match(data.answer, /Breadth first search/); assert.ok(data.sources.length);
    assert.equal(calls, 4);
  } finally { t.mock.restoreAll(); db.close(); await rm(directory, { recursive: true, force: true }); }
});
