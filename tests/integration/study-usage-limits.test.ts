import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";

test("usage admission caps concurrent and daily attempts; recovery preserves uncertainty and late usage", async t => {
  const previous = { ...process.env };
  const directory = await mkdtemp(path.join(tmpdir(), "study-limits-"));
  Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory, "test.sqlite"), NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", STUDY_SEMANTIC_ENABLED: "false", AI_PROVIDER: "openai", OPENAI_API_KEY: "fixture", AUTH_DEV_USER_ID: "", AUTH_SESSION_SECRET: "study-limits-fixture-longer-than-32-characters" });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { beginStudyUsage, recordStudyUsage, settleStudyUsage, reconcileStudyUsage, StudyUsageLimitError } = await import("../../lib/study-usage");
  const { trackedStudyEmbedding } = await import("../../lib/study-embedding");
  const { createSessionToken } = await import("../../lib/auth");
  const workspace = await import("../../app/api/study/workspace/route");
  const db = getDb(); let providerCalls = 0;
  t.mock.method(globalThis, "fetch", async () => { providerCalls++; throw new Error("No provider calls expected"); });
  const read = (id: string) => db.prepare("SELECT status,input_tokens,output_tokens FROM study_usage WHERE id=?").get(id) as { status: string; input_tokens: number | null; output_tokens: number | null };
  const stale = new Date(Date.now() - 11 * 60_000).toISOString();
  const insert = db.prepare("INSERT INTO study_usage(id,user_id,feature,provider,status,started_at) VALUES (?,'student',?,'openai',?,?)");
  try {
    ensureTenantUser("student"); ensureTenantUser("other");
    const raced = await Promise.allSettled([0,1,2].map(() => beginStudyUsage("student", "answer", "openai")));
    const admitted = raced.filter(result => result.status === "fulfilled").map(result => (result as PromiseFulfilledResult<string>).value);
    assert.equal(admitted.length, 2); assert.equal(raced.filter(result => result.status === "rejected" && result.reason instanceof StudyUsageLimitError).length, 1);
    await assert.rejects(trackedStudyEmbedding("student", "query_embedding", ["test"]), StudyUsageLimitError);
    const other = await beginStudyUsage("other", "answer", "openai"); assert.equal(read(other).status, "pending");
    db.prepare("INSERT INTO courses(id,user_id,code,name) VALUES ('mechanics','student','ME','Mechanics')").run();
    db.prepare("INSERT INTO assignments(id,user_id,course_id,name,description) VALUES ('beam','student','mechanics','Beam','Calculate bending stress')").run();
    db.prepare("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path) VALUES ('source','student','mechanics','Beam.pdf','hash','fixture')").run();
    db.prepare("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES ('chunk','student','mechanics','source',0,1,'Bending stress uses sigma = M y / I.')").run();
    const response = await workspace.POST(new Request("http://localhost/api/study/workspace", { method: "POST", headers: { authorization: `Bearer ${createSessionToken({userId:"student"})}`, "Content-Type":"application/json" }, body: JSON.stringify({assignment:"beam",revision:0,sourceIds:["source"],query:"bending stress"}) }));
    assert.equal(response.status,429); assert.equal(response.headers.get("Retry-After"),"60"); assert.match((await response.json()).error,/two requests/);
    assert.equal(providerCalls,0);
    await recordStudyUsage("student",admitted[0],{inputTokens:123,outputTokens:45});
    db.prepare("UPDATE study_usage SET started_at=? WHERE user_id='student'").run(stale);
    assert.equal(await reconcileStudyUsage(),2); assert.equal(await reconcileStudyUsage(),0);
    assert.deepEqual(read(admitted[0]),{status:"interrupted",input_tokens:123,output_tokens:45});
    assert.equal(read(other).status,"pending","fresh attempts in another account are untouched");
    await recordStudyUsage("student",admitted[1],{inputTokens:80,outputTokens:20});
    await settleStudyUsage("student",admitted[1],"succeeded");
    assert.deepEqual(read(admitted[1]),{status:"interrupted",input_tokens:80,output_tokens:20});
    await recordStudyUsage("student",admitted[1],{inputTokens:1,outputTokens:1}); assert.equal(read(admitted[1]).input_tokens,80);
    const released = await beginStudyUsage("student","answer","openai"); await settleStudyUsage("student",released,"failed");
    // Lazy reconciliation works even when the hosted cron is not registered.
    const lazy = await beginStudyUsage("student","answer","openai");
    db.prepare("UPDATE study_usage SET started_at=? WHERE id=?").run(stale,lazy);
    const following = await beginStudyUsage("student","answer","openai"); assert.equal(read(lazy).status,"interrupted"); await settleStudyUsage("student",following,"failed");
    db.prepare("DELETE FROM study_usage WHERE user_id='student'").run();
    const now = new Date().toISOString();
    for(let i=0;i<60;i++)insert.run(`daily-${i}`,"answer",i%2 ? "interrupted" : "failed",now);
    await assert.rejects(beginStudyUsage("student","answer","openai"), error => error instanceof StudyUsageLimitError && error.retryAfter>0 && error.retryAfter<=86400);
    assert.equal((db.prepare("SELECT COUNT(*) n FROM study_usage WHERE user_id='student'").get() as {n:number}).n,60);
    // An older UTC day no longer consumes today's allowance.
    db.prepare("UPDATE study_usage SET started_at=? WHERE id='daily-0'").run(new Date(Date.now()-86_400_000).toISOString());
    const daily = await beginStudyUsage("student","answer","openai"); await settleStudyUsage("student",daily,"failed");
    for(let i=0;i<199;i++)insert.run(`embedding-${i}`,i%2 ? "index_embedding" : "query_embedding","failed",now);
    const last = await beginStudyUsage("student","query_embedding","openai"); await settleStudyUsage("student",last,"failed");
    await assert.rejects(beginStudyUsage("student","index_embedding","openai"),StudyUsageLimitError);
    for(let i=0;i<105;i++)insert.run(`abandoned-${i}`,"answer","pending",stale);
    assert.equal(await reconcileStudyUsage(),100); assert.equal(await reconcileStudyUsage(),5); assert.equal(await reconcileStudyUsage(),0);
    assert.equal(providerCalls,0,"recovery never replays provider calls");
  } finally {
    db.close(); await rm(directory,{recursive:true,force:true});
    for(const key of Object.keys(process.env))if(!(key in previous))delete process.env[key];
    Object.assign(process.env,previous);
  }
});
