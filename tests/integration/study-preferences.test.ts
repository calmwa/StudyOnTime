import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("explicit study defaults persist privately, isolate owners, conflict and reset without changing academic settings",{timeout:40000},async t=>{
 const previous={...process.env},mysql=process.env.RUN_STUDY_MYSQL_TESTS==='1',directory=await mkdtemp(path.join(tmpdir(),'study-preferences-'));
 if(mysql){const url=new URL(process.env.DATABASE_URL!);assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/study_budget_test');}
 else Object.assign(process.env,{NODE_ENV:'test',DATABASE_URL:'',SQLITE_PATH:path.join(directory,'preferences.sqlite')});
 Object.assign(process.env,{NEXT_PUBLIC_STUDY_BUDDY_ENABLED:'true',KNOWLEDGE_MIRROR_ENABLED:'true',STUDY_IMPORTS_ENABLED:'false',STUDY_SEMANTIC_ENABLED:'false',AUTH_DEV_USER_ID:'',AUTH_SESSION_SECRET:'study-preferences-fixture-secret-longer-than-thirty-two-characters',AI_PROVIDER:'ollama',OLLAMA_BASE_URL:'http://127.0.0.1:1'});
 const {getDb,ensureTenantUser}=await import('../../lib/db'),{prisma,ensurePrismaTenantUser}=await import('../../lib/prisma');
 const {knowledgeQuery:query,knowledgeWrite:write}=await import('../../lib/knowledge-mirror-store');
 const {createSessionToken}=await import('../../lib/auth'),{readStudyPreferences,saveStudyPreferences}=await import('../../lib/study-preferences');
 const {prepareStudentLearningPrompt,revalidateStudentLearningPrompt}=await import('../../lib/student-learning-prompt');
 const settingsRoute=await import('../../app/api/settings/route');
 const route=await import('../../app/api/study/preferences/route'),exportRoute=await import('../../app/api/account/export/route'),account=await import('../../app/api/account/data/route');
 const owner='preferences-owner',foreign='preferences-foreign',db=mysql?null:getDb();let providerCalls=0;t.mock.method(globalThis,'fetch',async()=>{providerCalls++;throw Error('No provider allowed');});
 const headers=(user=owner)=>({authorization:`Bearer ${createSessionToken({userId:user})}`,'Content-Type':'application/json'});
 const get=(user=owner)=>route.GET(new Request('http://localhost/api/study/preferences',{headers:headers(user)}));
 const post=(body:unknown,user=owner,origin='http://localhost')=>route.POST(new Request('http://localhost/api/study/preferences',{method:'POST',headers:{...headers(user),Origin:origin},body:JSON.stringify(body)}));
 const choices={defaultDepth:'lesson' as const,explanationStyle:'step_by_step' as const,examples:'prefer_examples' as const};
 try{
  for(const user of [owner,foreign])if(mysql)await ensurePrismaTenantUser(user);else ensureTenantUser(user);
  if(!mysql)await write("INSERT INTO user_settings(user_id) VALUES (?)",[owner]);
  await write("UPDATE user_settings SET canvas_domain='https://fixture.instructure.com',encrypted_canvas_token='TOKEN_SENTINEL',scheduler_prefs_json='SCHEDULER_SENTINEL',canvas_course_selection_json='SELECTION_SENTINEL' WHERE user_id=?",[owner]);
  await write("INSERT INTO courses(id,user_id,code,name) VALUES ('preferences-course',?,'FIXTURE','Fictional preferences course')",[owner]);
  const beforeSettings=await query("SELECT app_mode,canvas_domain,encrypted_canvas_token,scheduler_prefs_json,canvas_course_selection_json FROM user_settings WHERE user_id=?",[owner]);
  const defaults=await get();assert.equal(defaults.status,200);assert.equal((await defaults.json()).preferences,null);assert.match(defaults.headers.get('cache-control')!,/no-store/);
  assert.equal((await route.GET(new Request('http://localhost/api/study/preferences'))).status,401);
  assert.equal((await post({action:'save',revision:0,preferences:choices},owner,'https://hostile.example')).status,403);
  assert.equal((await post({action:'save',revision:0,preferences:{...choices,learningStyle:'visual'}})).status,400);
  assert.equal((await post({action:'save',revision:0,preferences:choices,userId:foreign})).status,400);
  assert.equal((await route.GET(new Request(`http://localhost/api/study/preferences?userId=${owner}`,{headers:headers(foreign)}))).status,400);
  assert.equal((await post({action:'save',revision:0,preferences:choices})).status,200);
  assert.deepEqual((await readStudyPreferences(owner))!.preferences,choices);assert.equal((await readStudyPreferences(foreign))!.preferences,null);
  const input={userId:owner,courseId:'preferences-course',selectedSources:[],query:'Explain a fictional general topic'};
  const prepared=await prepareStudentLearningPrompt(input);assert.notEqual(prepared.status,'unavailable');if(prepared.status==='unavailable')throw Error('Fixture preparation failed');
  assert.match(prepared.text,/"responsePreferences"/);assert.doesNotMatch(prepared.text,/TOKEN_SENTINEL|SCHEDULER_SENTINEL|SELECTION_SENTINEL|preferences-owner|defaultDepth/);
  assert.equal(await revalidateStudentLearningPrompt(prepared.snapshot),true);
  const updates=await Promise.all([saveStudyPreferences(owner,1,{...choices,examples:'when_useful'}),saveStudyPreferences(owner,1,{...choices,explanationStyle:'direct'})]);
  assert.deepEqual(updates.map(r=>r.status).sort(),['conflict','saved']);assert.equal(await revalidateStudentLearningPrompt(prepared.snapshot),false);
  assert.equal((await post({action:'save',revision:0,preferences:choices})).status,409);
  const reset=await post({action:'reset',revision:2});assert.equal(reset.status,200);assert.deepEqual(await reset.json(),{revision:3,preferences:null,provenance:'not_set'});
  assert.equal((await post({action:'save',revision:1,preferences:choices})).status,409,'stale tab cannot restore preferences after reset');
  const rowsBeforeRead=await query('SELECT * FROM user_settings ORDER BY user_id');await get();assert.deepEqual(await query('SELECT * FROM user_settings ORDER BY user_id'),rowsBeforeRead);
  await saveStudyPreferences(owner,3,choices);
  process.env.KNOWLEDGE_MIRROR_ENABLED='false';
  const disabled=await prepareStudentLearningPrompt(input);assert.equal(disabled.status,'ready');
  assert.match(disabled.text,/"student_selected"/);assert.equal(disabled.snapshot.fingerprint,null);assert.equal(await revalidateStudentLearningPrompt(disabled.snapshot),true);
  const exported=await (await exportRoute.GET(new Request('http://localhost/api/account/export',{headers:headers()}))).json();assert.deepEqual(exported.studyPreferences.preferences,choices);
  assert.deepEqual(await query("SELECT app_mode,canvas_domain,encrypted_canvas_token,scheduler_prefs_json,canvas_course_selection_json FROM user_settings WHERE user_id=?",[owner]),beforeSettings);
  const modeBefore=await (await settingsRoute.GET(new Request('http://localhost/api/settings',{headers:headers(foreign)}))).json();
  assert.equal((await saveStudyPreferences(foreign,0,choices)).status,'saved');
  const modeAfter=await (await settingsRoute.GET(new Request('http://localhost/api/settings',{headers:headers(foreign)}))).json();
  assert.equal(modeAfter.app_mode,modeBefore.app_mode,'creating preference settings cannot switch a live account into demo mode');
  const foreignBefore=await query('SELECT * FROM user_settings WHERE user_id=?',[foreign]);
  const deletion=await account.DELETE(new Request('http://localhost/api/account/data',{method:'DELETE',headers:headers(),body:JSON.stringify({confirm:'DELETE'})}));assert.equal(deletion.status,200);
  assert.equal(await readStudyPreferences(owner),null);assert.equal(await revalidateStudentLearningPrompt(disabled.snapshot),false);assert.equal((await saveStudyPreferences(owner,4,choices)).status,'unavailable');
  assert.deepEqual(await query('SELECT * FROM user_settings WHERE user_id=?',[foreign]),foreignBefore);assert.equal(providerCalls,0);
 }finally{
  if(mysql){await prisma.user.deleteMany({where:{id:{in:[owner,foreign]}}});await prisma.$disconnect();}else db!.close();await rm(directory,{recursive:true,force:true});for(const key of Object.keys(process.env))if(!(key in previous))delete process.env[key];Object.assign(process.env,previous);
 }
});
