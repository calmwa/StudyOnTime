import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("briefs cache by tenant and source version, limit spend, validate evidence, and survive provider failures", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(),"summary-test-"));
  const previous = { ...process.env };
  Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", AUTH_DEV_USER_ID: "", SQLITE_PATH: path.join(dir,"test.sqlite"), AI_PROVIDER: "openai", OPENAI_API_KEY: "fixture", AUTH_SESSION_SECRET: "summary-fixture-session-secret-32-characters" });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { createSessionToken } = await import("../../lib/auth");
  const { POST } = await import("../../app/api/ai/summary/route");
  const db = getDb(); ensureTenantUser("owner"); ensureTenantUser("other");
  db.prepare("INSERT INTO courses (id,user_id,code,name) VALUES ('course','owner','CS','Algorithms')").run();
  db.prepare("INSERT INTO assignments (id,user_id,course_id,name,description) VALUES ('assignment','owner','course','Project','Submit code and a PDF report.')").run();
  db.prepare("INSERT INTO announcements (id,user_id,course_id,title,message) VALUES ('announcement','owner','course','Exam update','Bring a calculator on Friday.')").run();
  db.prepare("INSERT INTO documents (id,user_id,course_id,file_name,file_hash) VALUES ('policy','owner','course','Syllabus','one')").run();
  db.prepare("INSERT INTO document_chunks (id,user_id,document_id,course_id,chunk_index,content) VALUES ('chunk','owner','policy','course',0,'Late work requires approval; no penalty is specified.')").run();
  let calls=0, mode="valid";
  t.mock.method(globalThis,"fetch",async (_url: unknown, init: RequestInit) => {
    calls++;
    const body = JSON.parse(String(init.body));
    assert.ok(body.max_output_tokens <= 1600);
    assert.equal(body.store,false);
    if (mode === "offline") throw new Error("fixture provider unavailable");
    const policy = body.input[0].content.includes("late-work");
    const announcement = body.input[0].content.includes("Summarize the announcement");
    const brief = { summary: policy ? "Late work requires approval; the penalty is not specified." : announcement ? "Bring a calculator on Friday." : "Submit code and a PDF report.", checklist: policy || announcement ? [] : ["Code","PDF report"], evidence: [{ source: policy ? 2 : 1, quote: mode === "fabricated" ? "Full credit is guaranteed." : policy ? "Late work requires approval; no penalty is specified." : announcement ? "Bring a calculator on Friday." : "Submit code and a PDF report." }] };
    return Response.json({ status: "completed", usage: { input_tokens: 200, output_tokens: 80 }, output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(brief) }] }] });
  });
  const req = (kind="assignment",id="assignment",user="owner") => new Request("http://localhost/api/ai/summary", { method:"POST", headers: { authorization:`Bearer ${createSessionToken({userId:user})}`, "content-type":"application/json" },body:JSON.stringify({kind,id}) });
  try {
    assert.equal((await POST(new Request("http://localhost/api/ai/summary",{method:"POST"}))).status,401);
    assert.equal((await POST(req("arbitrary"))).status,400);
    assert.equal((await POST(req("assignment","assignment","other"))).status,404);
    assert.equal(calls,0);
    const concurrent = await Promise.all([POST(req()),POST(req())]);
    assert.ok(concurrent.some(r=>r.status===200)); assert.equal(calls,1);
    assert.equal((await (await POST(req())).json()).cached,true); assert.equal(calls,1);
    const usage=db.prepare("SELECT input_tokens,output_tokens FROM ai_summaries WHERE payload IS NOT NULL").get();
    assert.deepEqual(usage,{input_tokens:200,output_tokens:80});
    db.prepare("UPDATE assignments SET description=description || ' Include tests.' WHERE id='assignment'").run();
    assert.equal((await (await POST(req())).json()).cached,false); assert.equal(calls,2);
    assert.equal((await POST(req("policy"))).status,200);
    // A changed policy invalidates the assignment-specific policy cache.
    db.prepare("UPDATE document_chunks SET content=content || ' Ask before the due date.' WHERE id='chunk'").run();
    assert.equal((await (await POST(req("policy"))).json()).cached,false);
    assert.equal((await POST(req("announcement","announcement"))).status,200);
    mode="fabricated";
    db.prepare("UPDATE assignments SET description=description || ' Version 3.' WHERE id='assignment'").run();
    assert.equal((await POST(req())).status,503);
    const failedCalls=calls;
    assert.equal((await POST(req())).status,503); assert.equal(calls,failedCalls);
    db.prepare("UPDATE assignments SET description=? WHERE id='assignment'").run("x".repeat(48001));
    assert.equal((await POST(req())).status,422); assert.equal(calls,failedCalls);
    db.prepare("UPDATE assignments SET description='Submit code and a PDF report. Version 4.' WHERE id='assignment'").run();
    // Existing minute budget is exhausted by six generations; cache still reads free.
    assert.equal((await POST(req())).status,429);
    assert.equal((await POST(req("announcement","announcement"))).status,200);
    db.prepare("DELETE FROM request_budgets").run(); mode="offline";
    db.prepare("UPDATE assignments SET description=description || ' Version 5.' WHERE id='assignment'").run();
    assert.equal((await POST(req())).status,503);
    db.prepare("DELETE FROM users WHERE id='owner'").run();
    assert.equal((db.prepare("SELECT COUNT(*) n FROM ai_summaries").get() as {n:number}).n,0);
  } finally {
    t.mock.restoreAll(); db.close();
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env,previous); await rm(dir,{recursive:true,force:true});
  }
});
