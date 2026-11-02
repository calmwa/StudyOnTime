import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";

test("monetary reservations enforce student/site budgets atomically and retain uncertain costs", async t => {
  const previous = { ...process.env };
  const directory = await mkdtemp(path.join(tmpdir(), "study-cost-"));
  Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory,"test.sqlite"), NEXT_PUBLIC_STUDY_BUDDY_ENABLED:"true", STUDY_SEMANTIC_ENABLED:"false", STUDY_COST_CONTROLS_ENABLED:"true", STUDY_USER_DAILY_USD:"1", STUDY_SITE_DAILY_USD:"2", STUDY_MODEL_RATES_JSON:JSON.stringify({"openai:gpt-5-nano":{input:"1",output:"2"},"openai:text-embedding-3-small":{input:"1",output:"0"}}), AI_PROVIDER:"openai", OPENAI_MODEL:"gpt-5-nano", OPENAI_API_KEY:"fixture", AUTH_DEV_USER_ID:"", AUTH_SESSION_SECRET:"study-cost-test-secret-longer-than-32-characters" });
  const { getDb,ensureTenantUser }=await import("../../lib/db");
  const { beginStudyUsage,recordStudyUsage,settleStudyUsage,reconcileStudyUsage }=await import("../../lib/study-usage");
  const { quoteStudyCost,StudyCostLimitError,StudyCostConfigurationError }=await import("../../lib/study-cost");
  const { trackedStudyEmbedding }=await import("../../lib/study-embedding");
  const { createSessionToken }=await import("../../lib/auth");
  const workspace=await import("../../app/api/study/workspace/route");
  const db=getDb();let calls=0, allowAnswer=false, revision=0;
  t.mock.method(globalThis,"fetch",async(_url:unknown,init:RequestInit)=>{
    calls++; if (!allowAnswer) throw new Error("No provider call expected");
    const request=JSON.parse(String(init.body)); assert.equal(request.model,"gpt-5-nano"); assert.equal(request.max_output_tokens,1600);
    return Response.json({status:"completed",usage:{input_tokens:100,output_tokens:20},output:[{type:"message",content:[{type:"output_text",text:JSON.stringify({status:"supported",explanation:"Use consistent units in the flexure equation.",evidence:[{source:1,quote:"Bending stress uses sigma = M y / I."}]})}]}]});
  });
  const input={texts:["Synthetic beam question"],maxOutputTokens:1600};
  const begin=(user="student")=>beginStudyUsage(user,"answer","openai","gpt-5-nano",input);
  const site=()=>db.prepare("SELECT reserved_micros FROM study_cost_budgets WHERE user_id IS NULL").get() as {reserved_micros:number}|undefined;
  try {
    ensureTenantUser("student");ensureTenantUser("other");
    const quote=quoteStudyCost("openai","gpt-5-nano",input)!;
    assert.ok(quote.reservation>3200);
    assert.ok(quoteStudyCost("openai","gpt-5-nano",{texts:["😀".repeat(100)],maxOutputTokens:1600})!.reservation>quoteStudyCost("openai","gpt-5-nano",{texts:["a".repeat(100)],maxOutputTokens:1600})!.reservation);
    assert.throws(()=>quoteStudyCost("openai","unpriced",input),StudyCostConfigurationError);
    assert.throws(()=>quoteStudyCost("gemini","gpt-5-nano",input),StudyCostConfigurationError);
    process.env.STUDY_SITE_DAILY_USD=(quote.reservation/1e6).toFixed(6);
    const concurrent=await Promise.allSettled([begin(),begin("other")]);
    assert.equal(concurrent.filter(r=>r.status==="fulfilled").length,1);
    assert.equal(concurrent.filter(r=>r.status==="rejected" && r.reason instanceof StudyCostLimitError).length,1);
    const accepted=concurrent.find(r=>r.status==="fulfilled") as PromiseFulfilledResult<string>;
    const owner=(db.prepare("SELECT user_id FROM study_usage WHERE id=?").get(accepted.value) as {user_id:string}).user_id;
    const savedRates=process.env.STUDY_MODEL_RATES_JSON!;
    process.env.STUDY_MODEL_RATES_JSON="{}";
    await recordStudyUsage(owner,accepted.value,{inputTokens:120,outputTokens:30},"gpt-5-nano");
    process.env.STUDY_MODEL_RATES_JSON=savedRates;
    await settleStudyUsage(owner,accepted.value,"rejected");
    assert.equal((db.prepare("SELECT estimated_cost_micros FROM study_usage WHERE id=?").get(accepted.value) as {estimated_cost_micros:number}).estimated_cost_micros,180);
    assert.equal(site()!.reserved_micros,quote.reservation,"rejected/successful output does not refund conservative daily reservations");
    await assert.rejects(begin(),StudyCostLimitError);
    await assert.rejects(trackedStudyEmbedding("student","query_embedding",["beam"]),StudyCostLimitError);
    assert.equal(calls,0);
    db.prepare("DELETE FROM users WHERE id=?").run(owner);
    assert.equal(site()!.reserved_micros,quote.reservation,"account deletion cannot reset site-wide operating spend");
    ensureTenantUser(owner);
    db.prepare("DELETE FROM study_cost_budgets").run();db.prepare("DELETE FROM study_usage").run();
    process.env.STUDY_SITE_DAILY_USD="2";process.env.STUDY_USER_DAILY_USD=(quote.reservation/1e6).toFixed(6);
    const held=await begin();await settleStudyUsage("student",held,"failed");
    await assert.rejects(begin(),StudyCostLimitError);
    assert.equal(site()!.reserved_micros,quote.reservation,"per-user denial rolls back all site changes");
    const other=await begin("other");
    db.prepare("UPDATE study_usage SET started_at=? WHERE id=?").run(new Date(Date.now()-11*60000).toISOString(),other);
    assert.equal(await reconcileStudyUsage(),1);assert.equal(site()!.reserved_micros,quote.reservation*2);
    await recordStudyUsage("other",other,{inputTokens:10,outputTokens:5},"gpt-5-nano");
    assert.equal((db.prepare("SELECT estimated_cost_micros FROM study_usage WHERE id=?").get(other) as {estimated_cost_micros:number}).estimated_cost_micros,20);
    assert.equal(site()!.reserved_micros,quote.reservation*2);
    // Exercise the real route's budget error without sending an AI request.
    db.prepare("INSERT INTO courses(id,user_id,code,name) VALUES ('mechanics','student','ME','Mechanics')").run();
    db.prepare("INSERT INTO assignments(id,user_id,course_id,name,description) VALUES ('beam','student','mechanics','Beam','Bending stress')").run();
    db.prepare("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path) VALUES ('source','student','mechanics','Beam.pdf','hash','fixture')").run();
    db.prepare("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES ('chunk','student','mechanics','source',0,1,'Bending stress uses sigma = M y / I.')").run();
    const ask=()=>workspace.POST(new Request("http://localhost/api/study/workspace",{method:"POST",headers:{authorization:`Bearer ${createSessionToken({userId:"student"})}`,"Content-Type":"application/json"},body:JSON.stringify({assignment:"beam",revision,sourceIds:["source"],query:"bending stress"})}));
    const response=await ask();assert.equal(response.status,429);assert.ok(response.headers.get("Retry-After"));assert.match((await response.json()).error,/operating budget/);
    const legacyQuery=await import("../../app/api/rag/query/route");
    const legacyQuiz=await import("../../app/api/rag/quiz/route");
    for (const legacy of [legacyQuery,legacyQuiz]) {
      const fallback=await legacy.POST(new Request("http://localhost/api/rag/query",{method:"POST",headers:{authorization:`Bearer ${createSessionToken({userId:"student"})}`,"Content-Type":"application/json"},body:JSON.stringify({course_id:"mechanics",query:"bending stress",topic:"bending stress"})}));
      assert.equal(fallback.status,200);
    }
    assert.equal(calls,0,"legacy Study Buddy routes cannot bypass operating budgets");
    process.env.STUDY_USER_DAILY_USD="1"; allowAnswer=true;
    const success=await ask();assert.equal(success.status,200);revision=(await success.json()).state.revision;
    const actual=db.prepare("SELECT estimated_cost_micros,cost_reservation_micros FROM study_usage WHERE user_id='student' AND status='succeeded'").get() as {estimated_cost_micros:number;cost_reservation_micros:number};
    assert.equal(actual.estimated_cost_micros,140);assert.ok(actual.cost_reservation_micros>actual.estimated_cost_micros);
    process.env.STUDY_MODEL_RATES_JSON="{}";assert.equal((await ask()).status,503);assert.equal(calls,1);
    process.env.STUDY_MODEL_RATES_JSON=savedRates;
    process.env.STUDY_USER_DAILY_USD="NaN";assert.throws(()=>quoteStudyCost("openai","gpt-5-nano",input),StudyCostConfigurationError);
    process.env.STUDY_COST_CONTROLS_ENABLED="false";assert.equal(quoteStudyCost("openai","unpriced",input),null);
    Object.assign(process.env,{NODE_ENV:"production"});assert.throws(()=>quoteStudyCost("openai","unpriced",input),StudyCostConfigurationError,"production cannot bypass monetary controls with a false flag");
  } finally {
    db.close();await rm(directory,{recursive:true,force:true});
    for(const key of Object.keys(process.env))if(!(key in previous))delete process.env[key];
    Object.assign(process.env,previous);
  }
});
