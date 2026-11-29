import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { syntheticKnowledgeExtraction, syntheticKnowledgeText } from "../fixtures/knowledge-mirror";

test("practice corrections/removal preserve immutable scoring, current evidence and replay-safe deletion across adapters",{timeout:60000},async t=>{
 const previous={...process.env},mysql=process.env.RUN_STUDY_MYSQL_TESTS==="1",directory=await mkdtemp(path.join(tmpdir(),"practice-lifecycle-"));
 if(mysql){const url=new URL(process.env.DATABASE_URL!);assert.equal(url.hostname,"127.0.0.1");assert.equal(url.pathname,"/study_budget_test");}
 else Object.assign(process.env,{NODE_ENV:"test",DATABASE_URL:"",SQLITE_PATH:path.join(directory,"fixture.sqlite")});
 Object.assign(process.env,{NEXT_PUBLIC_STUDY_BUDDY_ENABLED:"true",KNOWLEDGE_MIRROR_ENABLED:"true",STUDY_IMPORTS_ENABLED:"false",STUDY_SEMANTIC_ENABLED:"false",STUDY_WEB_RESEARCH_ENABLED:"true",STORAGE_PROVIDER:"local",AUTH_DEV_USER_ID:"",AUTH_SESSION_SECRET:"lifecycle-session-secret-longer-than-thirty-two-characters",AI_PROVIDER:"openai",OPENAI_API_KEY:"fixture",OPENAI_MODEL:"lifecycle-fixture",STUDY_TUTOR_MODEL:"lifecycle-fixture",STUDY_COST_CONTROLS_ENABLED:"true",STUDY_USER_DAILY_USD:"2",STUDY_SITE_DAILY_USD:"10",STUDY_MODEL_RATES_JSON:JSON.stringify({"openai:lifecycle-fixture":{input:"1",output:"2"}})});
 const {getDb,ensureTenantUser}=await import("../../lib/db"),{prisma,ensurePrismaTenantUser}=await import("../../lib/prisma");
 const {knowledgeQuery:query,knowledgeWrite:write,knowledgeSource,queueKnowledgeRun,knowledgeGraph}=await import("../../lib/knowledge-mirror-store");
 const {processKnowledgeExtraction}=await import("../../lib/knowledge-mirror"),{submitKnowledgePractice,knowledgePracticeHistory,currentKnowledgePracticeAttempt}=await import("../../lib/knowledge-mirror-practice");
 const {readPracticeWork,mutatePracticeWork}=await import("../../lib/knowledge-practice-work"),{createSessionToken}=await import("../../lib/auth");
 const {prepareStudentLearningPrompt,revalidateStudentLearningPrompt}=await import("../../lib/student-learning-prompt"),{removePracticeAttempt}=await import("../../lib/knowledge-practice-controls");
 const endpoint=await import("../../app/api/knowledge-mirror/practice/attempt/route"),workspace=await import("../../app/api/study/workspace/route"),exporting=await import("../../app/api/account/export/route"),account=await import("../../app/api/account/data/route");
 const owner="lifecycle-owner",foreign="lifecycle-foreign",course="lifecycle-course",assignment=`${course}-assignment`,document=`${course}-doc`,db=mysql?null:getDb();
 let correctedOriginalId="";
 const hash=(v:string)=>createHash("sha256").update(v).digest("hex"),rubrics=new Map<string,string>();
 let extracting=true,gate:{started:Promise<void>;release:()=>void;wait:()=>Promise<void>}|undefined;
 const held=()=>{let enter!:()=>void,release!:()=>void;const started=new Promise<void>(r=>{enter=r;}),waiting=new Promise<void>(r=>{release=r;});return{started,release,async wait(){enter();await waiting;}};};
 t.mock.method(globalThis,"fetch",async(url:unknown)=>{
  assert.equal(String(url),"https://api.openai.com/v1/responses");
  if(gate){const current=gate;gate=undefined;await current.wait();}
  const value=extracting?syntheticKnowledgeExtraction:{status:"supported",answer:"Review composed functions. [Class 1]",courseConnection:"",lesson:null,calculations:[],evidence:[{kind:"class",source:1,quote:syntheticKnowledgeExtraction.concepts[0].quote}]};
  return Response.json({status:"completed",usage:{input_tokens:100,output_tokens:50},output:[{type:"message",content:[{type:"output_text",text:JSON.stringify(value)}]}]});
 });
 const request=(body:unknown,user=owner,origin="http://localhost")=>new Request("http://localhost/api/knowledge-mirror/practice/attempt",{method:"POST",headers:{authorization:`Bearer ${createSessionToken({userId:user})}`,"Content-Type":"application/json",Origin:origin},body:JSON.stringify(body)});
 const response=(value="a")=>({requestId:randomUUID(),rubricVersion:"v1",itemVersion:"v1",answers:[{criterionId:"method",value}]});
 const submit=async(courseId=course,user=owner)=>{const input=response(),saved=await submitKnowledgePractice(user,rubrics.get(courseId)!,input);assert.equal(saved.status,"recorded");if(saved.status!=="recorded"||saved.result.status!=="scored")throw Error("Expected scored fixture");return{input,result:saved.result};};
 const correction=(attemptId:string,value="b")=>({action:"correct",attemptId,revision:0,rubricId:rubrics.get(course)!,response:response(value)});
 const snapshotInput=()=>({userId:owner,courseId:course,assignmentId:assignment,selectedSources:[{id:document,hash:"lifecycle-v1"}],query:"Explain the chain rule"});
 try{
  for(const user of [owner,foreign])if(mysql)await ensurePrismaTenantUser(user);else ensureTenantUser(user);
  for(const [courseId,user] of [[course,owner],["lifecycle-second",owner],["lifecycle-private",foreign]]){
   await write("INSERT INTO courses(id,user_id,code,name) VALUES (?,?,'FIC','Fictional lifecycle course')",[courseId,user]);
   await write("INSERT INTO assignments(id,user_id,course_id,name,description) VALUES (?,?,?,'Fictional practice','Explain the chain rule.')",[`${courseId}-assignment`,user,courseId]);
   await write("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path) VALUES (?,?,?,'Fictional.pdf','lifecycle-v1','fixture')",[`${courseId}-doc`,user,courseId]);
   await write("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES (?,?,?,?,0,2,?)",[`${courseId}-chunk`,user,courseId,`${courseId}-doc`,syntheticKnowledgeText]);
   const source=(await knowledgeSource(user,`${courseId}-doc`))!,run=await queueKnowledgeRun(source,"openai","lifecycle-fixture");assert.equal((await processKnowledgeExtraction(run.id)).status,"succeeded");
   const graph=await knowledgeGraph(user,courseId),concept=graph.nodes.find(n=>n.name==="Chain rule")!,evidence=graph.evidence.find(e=>e.conceptId===concept.id)!,rubricId=hash(courseId);
   const definition={id:rubricId,version:"v1",itemId:`${courseId}-item`,itemVersion:"v1",userId:user,courseId,assignmentId:`${courseId}-assignment`,reviewStatus:"reviewed",criteria:[{id:"method",outcomeId:"method",conceptId:concept.id,evidenceId:evidence.id,points:1,rule:{kind:"choice",options:["a","b"],correct:"b"}}]};
   await write("INSERT INTO knowledge_practice_rubrics(id,user_id,course_id,assignment_id,evidence_id,item_id,item_version,rubric_version,review_state,definition) VALUES (?,?,?,?,?,?,'v1','v1','reviewed',?)",[rubricId,user,courseId,`${courseId}-assignment`,evidence.id,definition.itemId,JSON.stringify(definition)]);rubrics.set(courseId,rubricId);
  }
  extracting=false;t.beforeEach(async()=>{await write("DELETE FROM request_budgets WHERE user_id IN (?,?)",[owner,foreign]);});
  await t.test("correction atomically supersedes an immutable same-item record and replays once",async()=>{
   const original=await submit(),before=await query("SELECT * FROM knowledge_practice_attempts WHERE id=?",[original.result.attemptId]),prepared=await prepareStudentLearningPrompt(snapshotInput());
   const input=correction(original.result.attemptId),first=await endpoint.POST(request(input));assert.equal(first.status,201);const saved=await first.json();assert.equal(saved.result.earnedPoints,1);
   correctedOriginalId=original.result.attemptId;
   assert.equal((await endpoint.POST(request(input))).status,200);assert.equal((await endpoint.POST(request({...input,response:response("a")}))).status,409);
   assert.deepEqual(await query("SELECT * FROM knowledge_practice_attempts WHERE id=?",[original.result.attemptId]),before);
   assert.equal(await currentKnowledgePracticeAttempt(owner,original.result.attemptId),null);assert.equal((await submitKnowledgePractice(owner,rubrics.get(course)!,original.input)).status,"conflict");
   const history=await knowledgePracticeHistory(owner,assignment);assert.equal(history.attempts.length,1);assert.equal(history.attempts[0].correctionOf,original.result.attemptId);
   if(prepared.status!=="unavailable")assert.equal(await revalidateStudentLearningPrompt(prepared.snapshot),false);
   assert.match((await prepareStudentLearningPrompt(snapshotInput())).text,/"correctedAttempts":1/);assert.equal((await readPracticeWork(owner,saved.result.attemptId))!.current,null);
   const exported=await exporting.GET(new Request("http://localhost/api/account/export",{headers:{authorization:`Bearer ${createSessionToken({userId:owner})}`}}));const packet=await exported.json();
   assert.equal(packet.knowledgeMirror.supersededPractice.attempts[0].id,original.result.attemptId);assert.equal(packet.knowledgeMirror.practiceControls.controls[0].state,"superseded");
  });
  await t.test("retained corrected originals are inspectable and independently removable without changing the replacement",async()=>{
   const headers={authorization:`Bearer ${createSessionToken({userId:owner})}`},url=`http://localhost/api/knowledge-mirror/practice/attempt?assignmentId=${assignment}`;
   const reply=await endpoint.GET(new Request(url,{headers}));assert.equal(reply.status,200);const archive=await reply.json();assert.equal(archive.originals[0].id,correctedOriginalId);
   assert.equal((await endpoint.GET(new Request(url,{headers:{authorization:`Bearer ${createSessionToken({userId:foreign})}`}}))).status,404);
   const before=await knowledgePracticeHistory(owner,assignment);
   assert.equal((await endpoint.POST(request({action:"remove",attemptId:correctedOriginalId,revision:1,requestId:randomUUID()}))).status,201);
   assert.equal((await query("SELECT id FROM knowledge_practice_attempts WHERE id=?",[correctedOriginalId])).length,0);assert.deepEqual(await knowledgePracticeHistory(owner,assignment),before);
   const after=await(await endpoint.GET(new Request(url,{headers}))).json();assert.equal(after.originals.length,0);assert.equal(after.changes[0].state,"removed");
  });
  await t.test("invalid/cross-owner/course/item corrections cannot create a replacement",async()=>{
   const owned=await submit(),other=await submit("lifecycle-second"),privateAttempt=await submit("lifecycle-private",foreign),before=await query("SELECT id FROM knowledge_practice_attempts");
   assert.equal((await endpoint.POST(request(correction(owned.result.attemptId),foreign))).status,404);
   assert.equal((await endpoint.POST(request(correction(privateAttempt.result.attemptId)))).status,409);
   assert.equal((await endpoint.POST(request(correction(other.result.attemptId)))).status,409);
   assert.equal((await endpoint.POST(request({...correction(owned.result.attemptId),response:{...response(),verified:true}}))).status,422);
   assert.equal((await endpoint.POST(request({...correction(owned.result.attemptId),userId:foreign}))).status,400);
   assert.equal((await endpoint.POST(request(correction(owned.result.attemptId),owner,"https://hostile.example"))).status,403);
   assert.deepEqual(await query("SELECT id FROM knowledge_practice_attempts"),before);
  });
  await t.test("concurrent corrections have one winner and no orphan replacement",async()=>{
   const original=await submit(),before=(await query("SELECT id FROM knowledge_practice_attempts")).length;
   const values=await Promise.all([endpoint.POST(request(correction(original.result.attemptId))),endpoint.POST(request(correction(original.result.attemptId)))]);
   assert.deepEqual(values.map(v=>v.status).sort(),[201,409]);assert.equal((await query("SELECT id FROM knowledge_practice_attempts")).length,before+1);
  });
  await t.test("removal purges scored/work payload, preserves another owner and refuses original submit replay",async()=>{
   const original=await submit(),id=original.result.attemptId;
   assert.equal((await mutatePracticeWork(owner,{action:"save",attemptId:id,revision:0,requestId:randomUUID(),work:{steps:[{criterionId:"method",text:"ERASE_LIFECYCLE_WORK"}],assistance:"unknown",helpKinds:[],previousAttemptId:null}})).status,"recorded");
   const foreignBefore=await query("SELECT * FROM knowledge_practice_attempts WHERE user_id=?",[foreign]),input={action:"remove",attemptId:id,revision:0,requestId:randomUUID()};
   assert.equal((await endpoint.POST(request(input))).status,201);assert.equal((await endpoint.POST(request(input))).status,200);
   assert.equal((await query("SELECT id FROM knowledge_practice_attempts WHERE id=?",[id])).length,0);assert.equal((await query("SELECT id FROM knowledge_practice_work_revisions WHERE attempt_id=?",[id])).length,0);
   assert.equal((await submitKnowledgePractice(owner,rubrics.get(course)!,original.input)).status,"conflict");
   assert.doesNotMatch(JSON.stringify(await query("SELECT * FROM knowledge_practice_attempt_controls WHERE id=?",[id])),/ERASE_LIFECYCLE_WORK|"answers"|"response"|"result"/);
   assert.deepEqual(await query("SELECT * FROM knowledge_practice_attempts WHERE user_id=?",[foreign]),foreignBefore);
  });
  await t.test("withdrawn/hidden sources prohibit correction while owner removal remains available",async()=>{
   const original=await submit();await write("UPDATE courses SET is_hidden=1 WHERE id=?",[course]);
   assert.equal((await endpoint.POST(request(correction(original.result.attemptId)))).status,404);
   assert.equal((await removePracticeAttempt(owner,{attemptId:original.result.attemptId,revision:0,requestId:randomUUID()})).status,"removed");
   await write("UPDATE courses SET is_hidden=0 WHERE id=?",[course]);
  });
  await t.test("held actual tutoring rejects removed practice and retains consumed usage",async()=>{
   const original=await submit(),getState=async()=>{const r=await workspace.GET(new Request(`http://localhost/api/study/workspace?assignment=${assignment}`,{headers:{authorization:`Bearer ${createSessionToken({userId:owner})}`}}));assert.equal(r.status,200);return(await r.json()).state;};
   const before=await getState(),prior=await query<{id:string}>("SELECT id FROM study_usage WHERE user_id=?",[owner]),wait=held();gate=wait;
   const pending=workspace.POST(new Request("http://localhost/api/study/workspace",{method:"POST",headers:{authorization:`Bearer ${createSessionToken({userId:owner})}`,"Content-Type":"application/json"},body:JSON.stringify({assignment,revision:before.revision,sourceIds:[document],query:"Explain the chain rule",research:"class"})}));
   try{await Promise.race([wait.started,pending.then(r=>{throw Error(`Returned ${r.status} before held synthesis`);})]);assert.equal((await removePracticeAttempt(owner,{attemptId:original.result.attemptId,revision:0,requestId:randomUUID()})).status,"removed");}finally{wait.release();}
   assert.equal((await pending).status,409);assert.deepEqual(await getState(),before);
   const settled=(await query<{id:string;status:string;input_tokens:number}>("SELECT id,status,input_tokens FROM study_usage WHERE user_id=?",[owner])).filter(row=>!prior.some(old=>old.id===row.id));assert.equal(settled.length,1);assert.equal(settled[0].status,"conflict");assert.equal(Number(settled[0].input_tokens),100);
  });
  await t.test("account deletion cascades correction/removal markers and leaves the other owner",async()=>{
   await write("UPDATE documents SET stored_path=NULL WHERE user_id=?",[owner]);
   const reply=await account.DELETE(new Request("http://localhost/api/account/data",{method:"DELETE",headers:{authorization:`Bearer ${createSessionToken({userId:owner})}`,"Content-Type":"application/json"},body:JSON.stringify({confirm:"DELETE"})}));assert.equal(reply.status,200);
   assert.equal((await query("SELECT id FROM knowledge_practice_attempt_controls WHERE user_id=?",[owner])).length,0);assert.equal((await query("SELECT id FROM knowledge_practice_attempts WHERE user_id=?",[foreign])).length,1);
  });
 }finally{
  gate?.release();if(mysql){await prisma.user.deleteMany({where:{id:{in:[owner,foreign]}}});await prisma.$disconnect();}else db!.close();await rm(directory,{recursive:true,force:true});
  for(const key of Object.keys(process.env))if(!(key in previous))delete process.env[key];Object.assign(process.env,previous);
 }
});
