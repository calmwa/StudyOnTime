import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("academic evidence is own, current, explicitly refreshed and privately opted in across adapters",{timeout:60000},async t=>{
 const previous={...process.env},mysql=process.env.RUN_STUDY_MYSQL_TESTS==="1",directory=await mkdtemp(path.join(tmpdir(),"academic-evidence-"));
 if(mysql){const url=new URL(process.env.DATABASE_URL!);assert.equal(url.hostname,"127.0.0.1");assert.equal(url.pathname,"/study_budget_test");}
 else Object.assign(process.env,{NODE_ENV:"test",DATABASE_URL:"",SQLITE_PATH:path.join(directory,"fixture.sqlite")});
 Object.assign(process.env,{CANVAS_ALLOWED_HOSTS:"canvas.example.edu",NEXT_PUBLIC_STUDY_BUDDY_ENABLED:"true",KNOWLEDGE_MIRROR_ENABLED:"false",STUDY_IMPORTS_ENABLED:"false",STUDY_SEMANTIC_ENABLED:"false",STUDY_WEB_RESEARCH_ENABLED:"true",STORAGE_PROVIDER:"local",AUTH_DEV_USER_ID:"",AUTH_SESSION_SECRET:"m2-academic-session-secret-longer-than-thirty-two-characters",AI_PROVIDER:"openai",OPENAI_API_KEY:"fixture",OPENAI_MODEL:"m2-academic-fixture",STUDY_TUTOR_MODEL:"m2-academic-fixture",STUDY_COST_CONTROLS_ENABLED:"true",STUDY_USER_DAILY_USD:"2",STUDY_SITE_DAILY_USD:"10",STUDY_MODEL_RATES_JSON:JSON.stringify({"openai:m2-academic-fixture":{input:"1",output:"2"}})});
 const {getDb,ensureTenantUser}=await import("../../lib/db"),{prisma,ensurePrismaTenantUser}=await import("../../lib/prisma");
 const {knowledgeQuery:query,knowledgeWrite:write}=await import("../../lib/knowledge-mirror-store"),{encryptToken}=await import("../../lib/crypto");
 const {syncCanvasToDatabase}=await import("../../lib/canvas"),{createSessionToken}=await import("../../lib/auth");
 const endpoint=await import("../../app/api/study/academic-evidence/route"),workspace=await import("../../app/api/study/workspace/route"),account=await import("../../app/api/account/data/route"),exporting=await import("../../app/api/account/export/route");
 const {readStudyMemoryControls,changeStudyMemory}=await import("../../lib/study-memory"),{prepareStudentLearningPrompt,revalidateStudentLearningPrompt}=await import("../../lib/student-learning-prompt");
 const owner="m2-academic-owner",foreign="m2-academic-foreign",course=`course-canvas-41-${owner}`,assignment=`asg-canvas-71-${owner}`,domain="https://canvas.example.edu",token="m2-academic-fixture-token";
 const db=mysql?null:getDb();let sourceCalls=0,providerCalls=0,denied=false,comment="Check the inner derivative.",posted=true,wrongUser=false,assignmentName="Fictional task";
 let hold: {started:Promise<void>;release:()=>void;wait:()=>Promise<void>}|undefined;
 let sourceHold: typeof hold;
 const held=()=>{let entered!:()=>void,release!:()=>void;const started=new Promise<void>(r=>{entered=r;}),waiting=new Promise<void>(r=>{release=r;});return{started,release,async wait(){entered();await waiting;}};};
 const learnerMessages:string[]=[],stages:string[]=[];
 const remoteAssignment=()=>({id:71,course_id:41,name:assignmentName,description:"Explain the chain rule.",due_at:null,points_possible:10,submission:{score:8,workflow_state:"graded",graded_at:"2026-11-20T10:00:00Z"},rubric:[{id:"method",description:"Explain the method",points:2}]});
 t.mock.method(globalThis,"fetch",async(url:unknown,init?:RequestInit)=>{
  const parsed=new URL(String(url));
  if(parsed.origin===domain){sourceCalls++;assert.equal((init?.headers as Record<string,string>).Authorization,`Bearer ${token}`);assert.equal(init?.redirect,"error");
   if(parsed.pathname==="/api/v1/courses")return Response.json([{id:41,name:"Fictional course",course_code:"FIC",enrollments:[{type:"student",computed_current_score:80}]}]);
   if(parsed.pathname==="/api/v1/courses/41/assignment_groups")return Response.json([{id:1,name:"Assignments",group_weight:100,assignments:[remoteAssignment()]}]);
   if(parsed.pathname==="/api/v1/announcements")return Response.json([]);
   if(parsed.pathname==="/api/v1/users/self")return Response.json({id:501,name:"PRIVATE_AUTHOR_SELF"});
   if(parsed.pathname==="/api/v1/courses/41/assignments/71")return Response.json(remoteAssignment());
   assert.equal(parsed.pathname,"/api/v1/courses/41/assignments/71/submissions/501");assert.doesNotMatch(parsed.search,/read_status|submission_history|user\[\]|quiz/);
   if(sourceHold){const gate=sourceHold;sourceHold=undefined;await gate.wait();}
   if(denied)return Response.json({private:"UPSTREAM_PRIVATE_ERROR"},{status:403});
   return Response.json({assignment_id:71,user_id:wrongUser?777:501,attempt:2,assignment_visible:true,workflow_state:"graded",grade_matches_current_submission:true,score:8,posted_at:posted?"2026-11-20T12:00:00Z":null,graded_at:"2026-11-20T10:00:00Z",grader_id:99,body:"PRIVATE_SUBMISSION_BODY",quiz_answers:"PRIVATE_QUIZ_KEY",submission_comments:[{id:1,author_id:99,author_name:"PRIVATE_AUTHOR_GRADER",created_at:"2026-11-20T09:00:00Z",edited_at:"2026-11-20T11:00:00Z",comment}],rubric_assessment:{method:{points:1,comments:"Show your intermediate step."}}});
  }
  assert.equal(String(url),"https://api.openai.com/v1/responses");providerCalls++;
  const payload=JSON.parse(String(init?.body));assert.equal(payload.store,false);
  const prompt=JSON.stringify(payload.input);
  if(payload.text?.format?.name==="study_research_plan"){
   stages.push("plan");assert.doesNotMatch(prompt,/academicObservations|Another source edit|PRIVATE_AUTHOR/);
   return Response.json({status:"completed",usage:{input_tokens:100,output_tokens:50},output:[{type:"message",content:[{type:"output_text",text:JSON.stringify({intent:"learning",searchQuery:"chain rule composed functions"})}]}]});
  }
  if(payload.tools){
   stages.push("search");assert.doesNotMatch(prompt,/academicObservations|Another source edit|PRIVATE_AUTHOR/);
   const url="https://teaching.example.edu/chain-rule",notes="The chain rule multiplies the inner and outer derivatives. [1]";
   return Response.json({status:"completed",usage:{input_tokens:100,output_tokens:50},output:[{type:"web_search_call",status:"completed",action:{type:"search",sources:[{url}]}},{type:"message",content:[{type:"output_text",text:notes,annotations:[{type:"url_citation",url,title:"Fictional tutorial",start_index:notes.indexOf("[1]"),end_index:notes.length}]}]}]});
  }
  stages.push("final");learnerMessages.push(payload.input.filter((m:{role:string})=>m.role==="user").map((m:{content:string})=>m.content).find((content:string)=>content.startsWith("Private learner context:"))||"");
  if(hold){const current=hold;hold=undefined;await current.wait();}
  return Response.json({status:"completed",usage:{input_tokens:100,output_tokens:50},output:[{type:"message",content:[{type:"output_text",text:JSON.stringify({status:"supported",answer:prompt.includes("Public web research notes")?"Review the chain rule. [Web 1]":"Review the chain rule. [Assignment]",courseConnection:"",lesson:null,calculations:[],evidence:prompt.includes("Public web research notes")?[{kind:"web",source:1,quote:""}]:[{kind:"assignment",source:1,quote:"Explain the chain rule."}]})}]}]});
 });
 const request=(body?:unknown,user=owner,origin="http://localhost")=>new Request(`http://localhost/api/study/academic-evidence${body===undefined?`?assignmentId=${assignment}`:""}`,{method:body===undefined?"GET":"POST",headers:{authorization:`Bearer ${createSessionToken({userId:user})}`,"Content-Type":"application/json",Origin:origin},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const read=async()=>{const r=await endpoint.GET(request());assert.equal(r.status,200);return r.json();};
 const mutate=async(action:"refresh"|"remove",changes:Record<string,unknown>={})=>{ await write("DELETE FROM request_budgets WHERE user_id=?",[owner]); return endpoint.POST(request({action,assignmentId:assignment,revision:(await read()).revision,requestId:randomUUID(),...changes})); };
 const refresh=async()=>{const response=await mutate("refresh");assert.equal(response.status,200);return response.json();};
 const memory=async(enabled:boolean)=>{const saved=(await readStudyMemoryControls(owner,course))!;assert.equal((await changeStudyMemory(owner,course,saved.revision,{action:"academic_evidence",enabled})).status,"saved");};
 const sourceInput=()=>({userId:owner,courseId:course,assignmentId:assignment,selectedSources:[],query:"Explain the chain rule"});
 const state=async()=>{const r=await workspace.GET(new Request(`http://localhost/api/study/workspace?assignment=${assignment}`,{headers:{authorization:`Bearer ${createSessionToken({userId:owner})}`}}));assert.equal(r.status,200);return (await r.json()).state;};
 const teach=async(research="class")=>workspace.POST(new Request("http://localhost/api/study/workspace",{method:"POST",headers:{authorization:`Bearer ${createSessionToken({userId:owner})}`,"Content-Type":"application/json"},body:JSON.stringify({assignment,revision:(await state()).revision,sourceIds:[],query:"Explain the chain rule",research})}));
 const usage=()=>query<{id:string;status:string;input_tokens:number|null}>("SELECT id,status,input_tokens FROM study_usage WHERE user_id=?",[owner]);
 try{
  for(const user of [owner,foreign])if(mysql)await ensurePrismaTenantUser(user);else ensureTenantUser(user);
  if(!mysql)await write("INSERT INTO user_settings(user_id) VALUES (?)",[owner]);
  await write("UPDATE user_settings SET canvas_domain=?,encrypted_canvas_token=? WHERE user_id=?",[domain,encryptToken(token),owner]);
  assert.equal((await syncCanvasToDatabase(token,domain,[41],owner,true)).syncedCoursesCount,1);
  t.beforeEach(async()=>{await write("DELETE FROM request_budgets WHERE user_id=?",[owner]);});
  await t.test("reads are private/read-only and refresh requires a successful current-connection sync",async()=>{
   const before=sourceCalls;assert.equal((await read()).status,"not_refreshed");assert.equal(sourceCalls,before);
   assert.equal((await endpoint.GET(new Request(`http://localhost/api/study/academic-evidence?assignmentId=${assignment}`))).status,401);
   assert.equal((await endpoint.GET(request(undefined,foreign))).status,404);
   assert.equal((await endpoint.POST(request({action:"refresh",assignmentId:assignment,revision:0,requestId:randomUUID()},owner,"https://hostile.example"))).status,403);
   const [row]=await query<{canvas_snapshot_at:Date|string}>("SELECT canvas_snapshot_at FROM courses WHERE id=?",[course]);
   await write("UPDATE courses SET canvas_snapshot_at=NULL WHERE id=?",[course]);assert.equal((await mutate("refresh")).status,409);assert.equal(sourceCalls,before);
   await write("UPDATE courses SET canvas_snapshot_at=? WHERE id=?",[row.canvas_snapshot_at,course]);
   const view=await refresh();assert.equal(view.status,"ready");assert.equal(view.snapshot.grade.score,8);assert.equal(view.snapshot.comments[0].authorRelation,"grader");
   assert.doesNotMatch(JSON.stringify(view),/PRIVATE_SUBMISSION|PRIVATE_QUIZ|UPSTREAM_PRIVATE|encrypted_canvas|scope_fingerprint/);
   const calls=sourceCalls,rows=await query("SELECT * FROM assignment_academic_evidence");await read();assert.equal(sourceCalls,calls);assert.deepEqual(await query("SELECT * FROM assignment_academic_evidence"),rows);
  });
  await t.test("held source refresh rejects connection replacement and successful resync without overwriting prior evidence",async()=>{
   for(const change of ["connection","sync"]){
    const before=await query("SELECT * FROM assignment_academic_evidence WHERE user_id=?",[owner]),gate=held();sourceHold=gate;
    const pending=mutate("refresh");
    try{
     await Promise.race([gate.started,pending.then(r=>{throw Error(`Refresh returned ${r.status} before held source`);})]);
     if(change==="connection")await write("UPDATE user_settings SET encrypted_canvas_token=? WHERE user_id=?",[encryptToken(token),owner]);
     else assert.equal((await syncCanvasToDatabase(token,domain,[41],owner,true)).syncedCoursesCount,1);
    }finally{gate.release();}
    assert.equal((await pending).status,409);assert.deepEqual(await query("SELECT * FROM assignment_academic_evidence WHERE user_id=?",[owner]),before);
   }
  });
  await t.test("current retries replay without another Canvas call and edited observations advance source provenance",async()=>{
   const body={action:"refresh",assignmentId:assignment,revision:(await read()).revision,requestId:randomUUID()};
   assert.equal((await endpoint.POST(request(body))).status,200);const calls=sourceCalls;assert.equal((await endpoint.POST(request(body))).status,200);assert.equal(sourceCalls,calls);
   assert.equal((await endpoint.POST(request({...body,action:"remove",revision:body.revision+1}))).status,409);
   const prepared=await prepareStudentLearningPrompt(sourceInput());assert.notEqual(prepared.status,"unavailable");
   comment="Edited grader feedback: explain the inner derivative.";const view=await refresh();assert.match(view.snapshot.comments[0].text,/Edited grader/);
   await memory(true);const current=await prepareStudentLearningPrompt(sourceInput());assert.notEqual(current.status,"unavailable");
   comment="Another source edit.";await refresh();if(current.status!=="unavailable")assert.equal(await revalidateStudentLearningPrompt(current.snapshot),false);
   assignmentName="Long assignment "+"x".repeat(235);await write("UPDATE assignments SET name=? WHERE id=?",[assignmentName,assignment]);
   const bounded=await refresh();assert.equal(bounded.status,"ready");assert.equal(bounded.snapshot.assignmentName.length,240);assert.equal((await read()).status,"ready");
   assignmentName="Fictional task";await write("UPDATE assignments SET name=? WHERE id=?",[assignmentName,assignment]);await refresh();
  });
  await t.test("denied/wrong-user observations are suppressed without erasing prior data; removal purges and blocks stale restore",async()=>{
   denied=true;assert.equal((await refresh()).status,"unavailable");assert.equal((await read()).snapshot,null);
   const [stored]=await query<{payload_json:string}>("SELECT payload_json FROM assignment_academic_evidence WHERE user_id=?",[owner]);assert.match(stored.payload_json,/Another source edit/);
   denied=false;wrongUser=true;assert.equal((await refresh()).status,"unavailable");wrongUser=false;assert.equal((await refresh()).status,"ready");
   posted=false;const hidden=await refresh();assert.equal(hidden.snapshot.grade.score,null);assert.deepEqual(hidden.snapshot.rubric,[]);posted=true;await refresh();
   const stale={action:"refresh",assignmentId:assignment,revision:(await read()).revision,requestId:randomUUID()};
   assert.equal((await mutate("remove")).status,200);const calls=sourceCalls;assert.equal((await endpoint.POST(request(stale))).status,409);assert.equal(sourceCalls,calls);
   const [removed]=await query<{payload_json:null;source_hash:null}>("SELECT payload_json,source_hash FROM assignment_academic_evidence WHERE user_id=?",[owner]);assert.equal(removed.payload_json,null);assert.equal(removed.source_hash,null);
   await refresh();
  });
  await t.test("only explicit opened-assignment opt-in reaches actual final synthesis; course-only scope stays empty",async()=>{
   await memory(false);assert.equal((await teach()).status,200);assert.doesNotMatch(learnerMessages.at(-1)!,/academicObservations|Another source edit/);
   await memory(true);const response=await teach();assert.equal(response.status,200);assert.match(learnerMessages.at(-1)!,/academicObservations/);assert.match(learnerMessages.at(-1)!,/"earned":8/);
   assert.doesNotMatch(learnerMessages.at(-1)!,/PRIVATE_AUTHOR|canvas\.example|"canvasUserId"|"authorId"|"observedAt"/);
   assert.doesNotMatch(JSON.stringify(await response.json()),/academicFingerprint|academicObservations|PRIVATE_AUTHOR/);
   const courseOnly=await prepareStudentLearningPrompt({...sourceInput(),assignmentId:undefined});assert.equal(courseOnly.text,"");
  });
  await t.test("academic observations stay out of actual topic planning and public search",async()=>{
   process.env.STUDY_WEB_SEARCH_USD="0.01";await memory(true);const first=stages.length;
   const reply=await teach("web");assert.equal(reply.status,200);assert.deepEqual(stages.slice(first),["plan","search","final"]);
   assert.match(learnerMessages.at(-1)!,/academicObservations/);
  });
  await t.test("held answers reject edited/removed/revoked/changed-connection evidence and keep actual usage",async()=>{
   for(const change of ["edit","remove","revoke","connection"]){
    await write("DELETE FROM request_budgets WHERE user_id=?",[owner]);await refresh();await memory(true);
    const before=await state(),prior=await usage(),gate=held();hold=gate;const pending=teach();
    try{
     await Promise.race([gate.started,pending.then(r=>{throw Error(`Answer returned ${r.status} before held generation`);})]);
     if(change==="edit"){comment+=" New edit.";await refresh();}
     if(change==="remove")assert.equal((await mutate("remove")).status,200);
     if(change==="revoke")await memory(false);
     if(change==="connection")await write("UPDATE user_settings SET encrypted_canvas_token=? WHERE user_id=?",[encryptToken("rotated-fixture-token"),owner]);
    }finally{gate.release();}
    assert.equal((await pending).status,409);assert.deepEqual(await state(),before);
    const settled=(await usage()).filter(row=>!prior.some(old=>old.id===row.id));assert.equal(settled.length,1);assert.equal(settled[0].status,"conflict");assert.equal(Number(settled[0].input_tokens),100);
    await write("UPDATE user_settings SET encrypted_canvas_token=? WHERE user_id=?",[encryptToken(token),owner]);
   }
  });
  await t.test("current scoped export and actual account deletion cover observations without credentials or another owner",async()=>{
   await refresh();const before=providerCalls;
   const exported=await exporting.GET(new Request("http://localhost/api/account/export",{headers:{authorization:`Bearer ${createSessionToken({userId:owner})}`}}));assert.equal(exported.status,200);
   const payload=await exported.json();assert.equal(payload.academicEvidence.evidence[0].snapshot.grade.score,8);
   assert.doesNotMatch(JSON.stringify(payload),/m2-academic-fixture-token|encrypted_canvas_token|canvas_snapshot_connection|canvasSnapshotConnection|scope_fingerprint|action_fingerprint/);
   const deleted=await account.DELETE(new Request("http://localhost/api/account/data",{method:"DELETE",headers:{authorization:`Bearer ${createSessionToken({userId:owner})}`,"Content-Type":"application/json"},body:JSON.stringify({confirm:"DELETE"})}));assert.equal(deleted.status,200);
   assert.equal((await query("SELECT * FROM assignment_academic_evidence WHERE user_id=?",[owner])).length,0);assert.equal((await query("SELECT id FROM users WHERE id=?",[foreign])).length,1);assert.equal(providerCalls,before);
  });
 }finally{
  hold?.release();sourceHold?.release();if(mysql){await prisma.user.deleteMany({where:{id:{in:[owner,foreign]}}});await prisma.$disconnect();}else db!.close();
  await rm(directory,{recursive:true,force:true});for(const key of Object.keys(process.env))if(!(key in previous))delete process.env[key];Object.assign(process.env,previous);
 }
});
