import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
test("explicit text windows extend coverage without automatic fan-out or reset of failed budgets",{timeout:60000},async t=>{
  const previous={...process.env},mysql=process.env.RUN_STUDY_MYSQL_TESTS==="1",directory=await mkdtemp(path.join(tmpdir(),"km-windows-"));
  if(mysql){const url=new URL(process.env.DATABASE_URL!);assert.equal(url.hostname,"127.0.0.1");assert.equal(url.pathname,"/study_budget_test");}
  else Object.assign(process.env,{NODE_ENV:"test",DATABASE_URL:"",SQLITE_PATH:path.join(directory,"db.sqlite")});
  Object.assign(process.env,{KNOWLEDGE_MIRROR_ENABLED:"true",NEXT_PUBLIC_STUDY_BUDDY_ENABLED:"true",STUDY_IMPORTS_ENABLED:"false",STUDY_SEMANTIC_ENABLED:"false",INNGEST_DEV:"1",INNGEST_EVENT_KEY:"",INNGEST_SIGNING_KEY:"",AI_PROVIDER:"openai",OPENAI_API_KEY:"fixture",OPENAI_MODEL:"window-fixture",AUTH_DEV_USER_ID:"",AUTH_SESSION_SECRET:"window-fixture-session-secret-longer-than-32-characters",STUDY_COST_CONTROLS_ENABLED:"true",STUDY_USER_DAILY_USD:"1",STUDY_SITE_DAILY_USD:"5",STUDY_MODEL_RATES_JSON:JSON.stringify({"openai:window-fixture":{input:"1",output:"2"}})});
  const {getDb,ensureTenantUser}=await import("../../lib/db");const {prisma,ensurePrismaTenantUser}=await import("../../lib/prisma");
  const {knowledgeQuery,knowledgeWrite,knowledgeGraph,knowledgeRun,knowledgeSource}=await import("../../lib/knowledge-mirror-store");
  const {processKnowledgeExtraction,pendingKnowledgeExtractions}=await import("../../lib/knowledge-mirror");
  const {createSessionToken}=await import("../../lib/auth");const {inngest}=await import("../../lib/inngest/client");
  const route=await import("../../app/api/knowledge-mirror/coverage/route");const statusRoute=await import("../../app/api/knowledge-mirror/extractions/route");
  const db=mysql?null:getDb();let calls=0,mode="valid";
  const early="Early concept is introduced in this fictional course paragraph.",late="Late concept is introduced in this final stored paragraph.";
  t.mock.method(inngest,"send",async()=>{throw new Error("Controlled delivery outage");});
  t.mock.method(globalThis,"fetch",async(input:unknown,init?:RequestInit)=>{
    assert.equal(String(input),"https://api.openai.com/v1/responses");calls++;
    if(mode==="offline")throw new Error("Controlled provider outage");
    if(mode==="edit_tail")await knowledgeWrite("UPDATE document_chunks SET content=? WHERE id='window-fence-chunk'",["x".repeat(1250)+" "+early.toLowerCase()]);
    const payload=JSON.parse(String(init?.body));assert.equal(payload.max_output_tokens,4096);
    const tail=JSON.stringify(payload.input).includes(late),quote=tail?late:early;
    if(tail)assert.match(JSON.stringify(payload.input),/PDF page 9/);
    return Response.json({status:"completed",usage:{input_tokens:100,output_tokens:40},output:[{type:"message",content:[{type:"output_text",text:JSON.stringify({concepts:[{name:tail?"Late concept":"Early concept",aliases:[],passage:1,quote,confidence:"medium"}],relations:[]})}]}]});
  });
  const request=(body?:unknown,user="window-owner",suffix="coverage?documentId=window-doc",origin?:string)=>new Request(`http://localhost/api/knowledge-mirror/${suffix}`,{method:body===undefined?"GET":"POST",headers:{authorization:`Bearer ${createSessionToken({userId:user})}`,"Content-Type":"application/json",...(origin?{origin}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const read=async()=>{const response=await route.GET(request());assert.equal(response.status,200);return response.json();};
  const queue=async()=>{const state=await read();const response=await route.POST(request({documentId:"window-doc",windowToken:state.nextWindow.token}));assert.equal(response.status,202);return response.json();};
  try{
    for(const user of ["window-owner","window-other"])if(mysql)await ensurePrismaTenantUser(user);else ensureTenantUser(user);
    await knowledgeWrite("INSERT INTO courses(id,user_id,code,name) VALUES ('window-course','window-owner','SYNTHETIC','Fictional windows')");
    await knowledgeWrite("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path) VALUES ('window-doc','window-owner','window-course','Fictional.pdf','window-v1','fixture')");
    for(let index=0;index<9;index++)await knowledgeWrite("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES (?,'window-owner','window-course','window-doc',?,?,?)",[`window-chunk-${index}`,index,index+1,index===8?"Fictional prefix. "+"x".repeat(1250)+" "+late:early]);
    assert.equal((await route.GET(new Request("http://localhost/api/knowledge-mirror/coverage?documentId=window-doc"))).status,401);
    assert.equal((await route.GET(request(undefined,"window-other"))).status,404);
    assert.equal((await route.POST(request({documentId:"window-doc",windowIndex:1}))).status,400);
    assert.equal((await route.POST(request({documentId:"window-doc"},"window-owner","coverage","https://evil.example"))).status,403);
    const initial=await read();assert.equal(initial.windowCount,2);assert.equal(initial.totalChunks,9);assert.equal(initial.completedWindows,0);assert.equal(calls,0);
    assert.equal((await knowledgeQuery("SELECT id FROM knowledge_extraction_runs WHERE user_id='window-owner' AND document_id='window-doc'")).length,0);
    const initialToken=initial.nextWindow.token;
    const first=await queue(),duplicate=await queue();assert.equal(first.runId,duplicate.runId);assert.equal(first.windowIndex,0);assert.equal((await knowledgeRun(first.runId))!.attempts,0);
    assert.equal((await processKnowledgeExtraction(first.runId)).status,"succeeded");assert.equal(calls,1);
    assert.equal((await read()).completedWindows,1);assert.equal((await read()).nextWindow.index,1);assert.equal((await pendingKnowledgeExtractions()).length,0,"next window never queues itself");
    // A delayed duplicate click must reuse window zero, not advance to window one.
    const replay=await route.POST(request({documentId:"window-doc",windowToken:initialToken}));assert.equal(replay.status,200);assert.equal((await replay.json()).runId,first.runId);assert.equal(calls,1);
    const nextToken=(await read()).nextWindow.token;
    const next=await queue();assert.equal(next.windowIndex,1);assert.notEqual(next.runId,first.runId);
    assert.equal((await processKnowledgeExtraction(next.runId)).status,"succeeded");assert.equal(calls,2);
    const finished=await read();assert.equal(finished.storedTextCovered,true);assert.equal(finished.processedChunks,9);assert.equal(finished.completedWindows,2);assert.equal(finished.nextWindow,null);
    const graph=await knowledgeGraph("window-owner","window-course");assert.equal(graph.nodes.length,2);assert.ok(graph.nodes.every(node=>node.progress.status==="not_assessed"));
    const tail=graph.evidence.find(item=>item.page===9)!;assert.ok(tail);assert.equal(tail.quote,late,"quotes beyond the legacy 1200-character prefix remain visible");
    assert.equal((await route.POST(request({documentId:"window-doc",windowToken:nextToken}))).status,200);assert.equal(calls,2);
    await knowledgeWrite("UPDATE documents SET file_hash='window-v2' WHERE id='window-doc'");
    assert.equal((await route.POST(request({documentId:"window-doc",windowToken:initialToken}))).status,409,"old version tokens cannot queue a changed source");
    assert.equal((await read()).completedWindows,0);assert.equal((await read()).nextWindow.index,0);assert.equal((await knowledgeGraph("window-owner","window-course")).nodes.length,0);
    const oldStatus=await statusRoute.GET(request(undefined,"window-owner",`extractions?runId=${next.runId}`));assert.equal((await oldStatus.json()).currentVersion,false);
    const failed=await queue();mode="offline";
    for(let attempt=0;attempt<3;attempt++)await assert.rejects(processKnowledgeExtraction(failed.runId));
    assert.equal((await read()).nextWindow.remainingAttempts,0);assert.equal((await route.POST(request({documentId:"window-doc",windowToken:(await read()).nextWindow.token}))).status,409);assert.equal((await knowledgeRun(failed.runId))!.attempts,3);
    await knowledgeWrite("UPDATE documents SET study_available=0 WHERE id='window-doc'");assert.equal((await route.GET(request())).status,404);
    await knowledgeWrite("UPDATE documents SET study_available=1 WHERE id='window-doc'");
    // Bounds are truthful; imported 1800-character chunks fit, longer legacy chunks do not.
    await knowledgeWrite("UPDATE document_chunks SET content=? WHERE id='window-chunk-8'",["y".repeat(1801)]);assert.equal((await read()).limited,true);
    assert.equal(await knowledgeSource("window-owner","window-doc",32),null);assert.equal(await knowledgeSource("window-owner","window-doc",-1),null);
    for(let index=9;index<257;index++)await knowledgeWrite("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES (?,'window-owner','window-course','window-doc',?,?,?)",[`window-chunk-${index}`,index,index+1,early]);
    const capped=await read();assert.equal(capped.windowCount,32);assert.equal(capped.totalChunks,257);assert.equal(capped.limited,true);assert.equal(capped.storedTextCovered,false);
    // Editing only a suffix beyond the old 1200-character prefix must fence v2 publication.
    await knowledgeWrite("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path) VALUES ('window-fence','window-owner','window-course','Fictional fence.pdf','fence-v1','fixture')");
    await knowledgeWrite("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES ('window-fence-chunk','window-owner','window-course','window-fence',0,1,?)",["x".repeat(1250)+" "+early]);
    const fenceState=await (await route.GET(request(undefined,"window-owner","coverage?documentId=window-fence"))).json();
    const fenceResponse=await route.POST(request({documentId:"window-fence",windowToken:fenceState.nextWindow.token}));assert.equal(fenceResponse.status,202);
    mode="edit_tail";const fenceRun=(await fenceResponse.json()).runId;
    assert.equal((await processKnowledgeExtraction(fenceRun)).status,"conflict");
    assert.equal((await knowledgeQuery("SELECT id FROM knowledge_evidence WHERE run_id=?",[fenceRun])).length,0);
    const usage=await knowledgeQuery("SELECT id FROM study_usage WHERE user_id='window-owner'");assert.equal(usage.length,6,"failed and conflicted windows retain usage attempts");
    await knowledgeWrite("DELETE FROM documents WHERE id='window-doc'");assert.equal((await knowledgeQuery("SELECT id FROM knowledge_extraction_runs WHERE user_id='window-owner' AND document_id='window-doc'")).length,0);
  }finally{
    if(mysql){await prisma.user.deleteMany({where:{id:{in:["window-owner","window-other"]}}});await prisma.$disconnect();}else db!.close();
    await rm(directory,{recursive:true,force:true});for(const key of Object.keys(process.env))if(!(key in previous))delete process.env[key];Object.assign(process.env,previous);
  }
});
