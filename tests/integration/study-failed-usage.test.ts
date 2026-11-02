import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("failed provider outputs retain validated usage without partial text or budget refunds", async t => {
  const previous = { ...process.env };
  const directory = await mkdtemp(path.join(tmpdir(), "study-failed-usage-"));
  Object.assign(process.env, { NODE_ENV:"test",DATABASE_URL:"",SQLITE_PATH:path.join(directory,"test.sqlite"),AI_PROVIDER:"openai",OPENAI_API_KEY:"fixture",OPENAI_MODEL:"fixture",STUDY_COST_CONTROLS_ENABLED:"true",STUDY_USER_DAILY_USD:"1",STUDY_SITE_DAILY_USD:"2",STUDY_MODEL_RATES_JSON:JSON.stringify({"openai:fixture":{input:"1",output:"2"},"openai:text-embedding-3-small":{input:"1",output:"0"}}) });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const { generateLegacyStudyResponse } = await import("../../lib/study-legacy-ai");
  const { trackedStudyEmbedding } = await import("../../lib/study-embedding");
  const db = getDb(); let body: unknown, status = 200, transport = false;
  t.mock.method(globalThis,"fetch",async () => { if (transport) throw new Error("transport failed"); return Response.json(body,{status}); });
  const usage = () => db.prepare("SELECT status,input_tokens,output_tokens,estimated_cost_micros,cost_reservation_micros FROM study_usage ORDER BY rowid DESC LIMIT 1").get() as {status:string;input_tokens:number|null;output_tokens:number|null;estimated_cost_micros:number|null;cost_reservation_micros:number};
  const ask = () => generateLegacyStudyResponse("student",[{role:"user",content:"Explain bending stress"}]);
  try {
    ensureTenantUser("student");
    for (const responseStatus of ["incomplete","failed","completed"]) {
      body = {status:responseStatus,usage:{input_tokens:100,output_tokens:20},output:[]};
      await assert.rejects(ask());
      assert.deepEqual({status:usage().status,input:usage().input_tokens,output:usage().output_tokens,cost:usage().estimated_cost_micros},{status:"failed",input:100,output:20,cost:140});
    }
    body = {status:"incomplete",usage:{input_tokens:-1,output_tokens:"99"},output:[]};
    await assert.rejects(ask()); assert.equal(usage().input_tokens,null); assert.equal(usage().output_tokens,null); assert.equal(usage().estimated_cost_micros,null);
    body = {status:"incomplete",usage:{input_tokens:10},output:[]};
    await assert.rejects(ask()); assert.equal(usage().input_tokens,10); assert.equal(usage().output_tokens,null); assert.equal(usage().estimated_cost_micros,null);
    body = {error:{code:"rate_limit_exceeded",message:"PRIVATE"}};status=429;
    await assert.rejects(ask(),error=>error instanceof Error && !error.message.includes("PRIVATE")); assert.equal(usage().input_tokens,null);
    transport=true; await assert.rejects(ask()); assert.equal(usage().input_tokens,null); transport=false;status=200;
    for (const data of [[],[{index:0,embedding:[1]}]]) {
      body = {usage:{total_tokens:77},data};
      await assert.rejects(trackedStudyEmbedding("student","query_embedding",["beam"]));
      assert.equal(usage().status,"failed");assert.equal(usage().input_tokens,77);assert.equal(usage().output_tokens,0);assert.equal(usage().estimated_cost_micros,77);
    }
    const reserved = db.prepare("SELECT SUM(cost_reservation_micros) AS total FROM study_usage").get() as {total:number};
    const site = db.prepare("SELECT reserved_micros FROM study_cost_budgets WHERE user_id IS NULL").get() as {reserved_micros:number};
    assert.equal(site.reserved_micros,reserved.total,"Failures never release an uncertain operating reservation");
  } finally {
    db.close(); await rm(directory,{recursive:true,force:true});
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env,previous);
  }
});
