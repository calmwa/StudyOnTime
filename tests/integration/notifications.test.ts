import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";

test("notification inbox persists preferences, deduplicates, isolates users, and verifies Canvas submissions",async(t)=>{
 const dir=await mkdtemp(path.join(tmpdir(),'notifications-'));
 Object.assign(process.env,{NODE_ENV:'test',DATABASE_URL:'',SQLITE_PATH:path.join(dir,'test.sqlite'),AUTH_DEV_USER_ID:'',AUTH_SESSION_SECRET:'notification-fixture-session-secret-long-enough',ENCRYPTION_SECRET:'notification-fixture-encryption-secret-long-enough'});
 const {getDb,ensureTenantUser}=await import('../../lib/db');const {encryptToken}=await import('../../lib/crypto');
 const {createSessionToken}=await import('../../lib/auth');
 const {savePreferences,processNotifications,notificationInbox}=await import('../../lib/notifications');
 const inboxRoute=await import('../../app/api/notifications/route');const prefsRoute=await import('../../app/api/notifications/preferences/route');const processRoute=await import('../../app/api/notifications/process/route');
 const db=getDb();ensureTenantUser('a');ensureTenantUser('b');
 const now=new Date();const due=new Date(now.getTime()+3600000).toISOString();
 const preferences={assignmentsEnabled:true,leadMinutes:120,repeatMinutes:0,announcementsEnabled:true};
 const req=(user:string,method='GET',body?:unknown)=>new Request('http://localhost/api/notifications',{method,headers:{authorization:`Bearer ${createSessionToken({userId:user})}`,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 try{
  assert.equal((await inboxRoute.GET(new Request('http://localhost/api/notifications'))).status,401);
  assert.equal((await prefsRoute.PUT(req('a','PUT',{...preferences,leadMinutes:0}))).status,400);
  assert.equal((await processRoute.POST(new Request('http://localhost/api/notifications/process',{method:'POST'}))).status,401);
  db.prepare("INSERT INTO courses(id,user_id,canvas_id,code,name) VALUES('c','a',10,'CS 100','Fixture')").run();
  db.prepare("INSERT INTO assignments(id,user_id,course_id,canvas_id,name,due_at,points_possible) VALUES('assignment','a','c',11,'Due soon',?,10)").run(due);
  db.prepare("INSERT INTO announcements(id,user_id,course_id,title,message,posted_at) VALUES('old','a','c','Old news','',?)").run(new Date(now.getTime()-3600000).toISOString());
  await savePreferences('a',preferences,now);
  db.prepare("INSERT INTO announcements(id,user_id,course_id,title,message,posted_at) VALUES('new','a','c','New news','',?)").run(now.toISOString());
  assert.equal((await processNotifications('a',now)).created,2);
  const duplicate=await processNotifications('a',now);assert.equal(duplicate.processed,false);
  assert.equal((await processNotifications('a',new Date(now.getTime()+61000))).created,0);
  const inbox=await notificationInbox('a',now);assert.equal(inbox.unreadCount,2);assert.equal((await notificationInbox('b',now)).unreadCount,0);
  assert.ok(inbox.notifications.some(n=>n.href.includes('assignment=')));
  const id=inbox.notifications[0].id;
  await inboxRoute.PATCH(req('b','PATCH',{id}));assert.equal((await notificationInbox('a',now)).unreadCount,2);
  await inboxRoute.PATCH(req('a','PATCH',{id}));assert.equal((await notificationInbox('a',now)).unreadCount,1);
  await inboxRoute.PATCH(req('a','PATCH',{all:true}));assert.equal((await notificationInbox('a',now)).unreadCount,0);
  assert.equal((await inboxRoute.PATCH(req('a','PATCH',{all:true,userId:'b'}))).status,400);
  // Live Canvas says submitted even though the synced local row still says unsubmitted.
  db.prepare("INSERT INTO user_settings(user_id,app_mode,encrypted_canvas_token,canvas_domain) VALUES('a','live',?,'https://school.instructure.com')").run(encryptToken('fixture-token'));
  let state='submitted';let calls=0;
  t.mock.method(globalThis,'fetch',async()=>{calls++;if(state==='failed')throw Error('Offline');return Response.json([{id:1,name:'Work',group_weight:100,assignments:[{id:11,name:'Due soon',due_at:due,points_possible:10,submission:{workflow_state:state,submitted_at:state==='submitted'?now.toISOString():null,score:null}}]}]);});
  await processNotifications('a',new Date(now.getTime()+122000));
  assert.equal(calls,1);assert.equal((await notificationInbox('a',now)).notifications.filter(n=>n.kind==='assignment_due').length,0);
  state='unsubmitted';await processNotifications('a',new Date(now.getTime()+183000));
  assert.equal((await notificationInbox('a',now)).notifications.filter(n=>n.kind==='assignment_due').length,1);
  state='failed';await assert.rejects(processNotifications('a',new Date(now.getTime()+244000)));
  assert.match((await notificationInbox('a',now)).processingError||'',/no new reminders/);
  state='unsubmitted';
  db.prepare("DELETE FROM announcements WHERE id='new' AND user_id='a'").run();
  await processNotifications('a',new Date(now.getTime()+305000));
  assert.equal((await notificationInbox('a',now)).notifications.filter(n=>n.kind==='announcement').length,0);
  assert.equal((await notificationInbox('a',now)).processingError,null);
  await processNotifications('a',new Date(now.getTime()+3600001));
  assert.equal((await notificationInbox('a',new Date(now.getTime()+3600001))).notifications.filter(n=>n.kind==='assignment_due').length,0);
 }finally{db.close();await rm(dir,{recursive:true,force:true});}
});
