import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
test("connecting Canvas removes only seeded records and empty personal accounts stay empty", async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "demo-isolation-"));
  Object.assign(process.env, { DATABASE_URL: "", SQLITE_PATH: path.join(directory,"test.sqlite"), AUTH_DEV_USER_ID:"", NODE_ENV:"test", LOCAL_DEV_MODE:"", AUTH_SESSION_SECRET:"test-demo-isolation-session-secret-long-enough" });
  const {getDb,ensureTenantUser}=await import("../../lib/db");
  const {removeDemoData}=await import("../../lib/demo-data");
  const {createSessionToken}=await import("../../lib/auth");
  const courses=await import("../../app/api/courses/route");
  const {seedDemoData}=await import("../../lib/seed");
  const db=getDb();ensureTenantUser("a");ensureTenantUser("b");
  const req=(id:string)=>new Request("http://localhost/api/courses",{headers:{authorization:`Bearer ${createSessionToken({userId:id})}`}});
  try {
    assert.equal((await (await courses.GET(req("a"))).json()).courses.length,0);
    process.env.LOCAL_DEV_MODE = "browser";
    process.env.AUTH_DEV_USER_ID = "fixture-user";
    assert.equal((await (await courses.GET(req("a"))).json()).courses.length,0, "Local fixture mode must not seed a separately authenticated personal account");
    process.env.LOCAL_DEV_MODE = "";
    process.env.AUTH_DEV_USER_ID = "";
    seedDemoData("a"); seedDemoData("b");
    db.prepare("INSERT INTO courses (id,user_id,code,name,canvas_id) VALUES ('real','a','ITCS 6156','Real course',999)").run();
    removeDemoData("a");
    const policies=await import("../../app/api/courses/[id]/policies/route");
    const context={params:Promise.resolve({id:"real"})};
    assert.equal((await policies.GET(req("b"),context)).status,404);
    assert.equal((await policies.GET(req("a"),context)).status,200);
    assert.deepEqual(db.prepare("SELECT id FROM courses WHERE user_id='a'").all(),[{id:"real"}]);
    assert.equal((db.prepare("SELECT COUNT(*) n FROM courses WHERE user_id='b'").get() as any).n,4);
    assert.equal((db.prepare("SELECT COUNT(*) n FROM assignments WHERE user_id='a'").get() as any).n,0);
    assert.equal((db.prepare("SELECT COUNT(*) n FROM documents WHERE user_id='a'").get() as any).n,0);
  } finally { db.close();rmSync(directory,{recursive:true,force:true}); }
});
