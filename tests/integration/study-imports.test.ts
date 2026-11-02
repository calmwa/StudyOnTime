import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { engineeringPdf, beamLecture } from "../fixtures/engineering-pdf";

test("Canvas imports preserve pages, recover retries, withdraw access and fence cancelled workers", async t => {
  const previous = { ...process.env };
  const directory = await mkdtemp(path.join(tmpdir(), "study-imports-"));
  const user = `import-test-${randomUUID()}`, domain = "https://fixture.instructure.com";
  Object.assign(process.env, { NODE_ENV: "test", DATABASE_URL: "", SQLITE_PATH: path.join(directory,"test.sqlite"), STORAGE_PROVIDER: "local", NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", STUDY_IMPORTS_ENABLED: "true", AUTH_DEV_USER_ID: "", AUTH_SESSION_SECRET: "import-test-secret-at-least-32-characters", AI_PROVIDER: "offline" });
  const { getDb, ensureTenantUser } = await import("../../lib/db");
  const store = await import("../../lib/study-import-store");
  const pipeline = await import("../../lib/study-imports");
  const { studyContext, studyChunks } = await import("../../lib/study-workspace");
  const { createSessionToken } = await import("../../lib/auth");
  const documents = await import("../../app/api/documents/route");
  const document = await import("../../app/api/documents/[id]/route");
  const exporter = await import("../../app/api/account/export/route");
  const { summarySources } = await import("../../lib/summary-sources");
  const imports = await import("../../app/api/study/imports/route");
  const db = getDb();
  let bytes = engineeringPdf(beamLecture), listingStatus = 200, downloadStatus = 200, downloads = 0;
  let cancelDuringDownload = false, useCdn = false;
  let file = { id: 12, display_name: "syllabus.pdf", updated_at: "2026-09-01", size: bytes.length, content_type: "application/pdf", url: `${domain}/files/12/download` };
  let files = [file];
  const request = (route: string, owner = user) => new Request(`http://localhost/api/${route}`, { headers: { authorization: `Bearer ${createSessionToken({ userId: owner })}` } });
  const visible = async () => (await studyContext(user,"assignment"))!.sources;
  const queue = () => store.queueStudyImport(user,"course",domain,true);
  const prepare = async () => {
    const run = await queue(); const ids = await pipeline.discoverStudyMaterials("course",run.runId);
    for (const id of ids) await pipeline.prepareStudyMaterial("course",run.runId,id);
    await store.finishStudyImport("course",run.runId); return run;
  };
  try {
    ensureTenantUser(user); ensureTenantUser("outsider");
    db.prepare("INSERT INTO courses(id,user_id,canvas_id,code,name) VALUES ('course',?,42,'ME','Mechanics')").run(user);
    db.prepare("INSERT INTO assignments(id,user_id,course_id,name) VALUES ('assignment',?,'course','Beam analysis')").run(user);
    db.prepare("INSERT INTO user_settings(canvas_domain,encrypted_canvas_token,user_id) VALUES (?,'fixture-token',?)").run(domain,user);
    t.mock.method(globalThis,"fetch",async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      if(new URL(url).hostname==="fixture.cluster23.canvas-user-content.com") {
        assert.equal(init?.redirect,"manual");assert.equal(new Headers(init?.headers).get("authorization"),null,"never forward school credentials to CDN");
        return new Response(new Uint8Array(bytes));
      }
      assert.equal(new URL(url).origin,domain,"never send Canvas credentials to another host");
      assert.equal(new Headers(init?.headers).get("authorization"),"Bearer fixture-token");
      assert.equal(init?.redirect,url.includes("/files/12/download")?"manual":"error");
      if (url.includes("/courses/42/files")) return listingStatus === 200 ? Response.json(files) : new Response(null,{ status:listingStatus });
      if (url.includes("/api/v1/files/")) return Response.json(file);
      if(useCdn)return new Response(null,{status:302,headers:{location:"https://fixture.cluster23.canvas-user-content.com/file?signature=fixture"}});
      downloads++;
      if (cancelDuringDownload) await store.queueStudyImport(user,"course",domain,false);
      return new Response(new Uint8Array(bytes),{status:downloadStatus});
    });
    await t.test("imports real PDF pages once and rejects premature completion",async () => {
      const run = await queue(); assert.equal((await queue()).runId,run.runId);
      const ids = await pipeline.discoverStudyMaterials("course",run.runId);
      await assert.rejects(store.finishStudyImport("course",run.runId),/unfinished/);
      await pipeline.prepareStudyMaterial("course",run.runId,ids[0]);
      await pipeline.prepareStudyMaterial("course",run.runId,ids[0]);
      await store.finishStudyImport("course",run.runId);
      assert.equal(downloads,1); assert.equal((await visible()).length,1);
      const chunks = await studyChunks(user,"course",[(await visible())[0].id]);
      assert.deepEqual(chunks.map(c => c.page),[1,2]);
      await prepare(); assert.equal(downloads,1,"unchanged resync skips extraction/download");
      assert.equal((await document.GET(request("documents/x","outsider"),{params:Promise.resolve({id:chunks[0].document_id})})).status,404);
    });
    await t.test("metadata-only revisions clean up replaced storage; changed bytes retire old citations",async () => {
      const old = db.prepare("SELECT stored_path FROM documents WHERE study_available=1").get() as {stored_path:string};
      file = {...file,updated_at:"2026-09-02"}; files=[file]; await prepare();
      await assert.rejects(access(path.join(process.cwd(),"uploads",old.stored_path.replace("local:",""))));
      const oldId = (await visible())[0].id;
      bytes = engineeringPdf([...beamLecture,"Revised lecture adds a new example."]); file={...file,updated_at:"2026-09-03",size:bytes.length}; files=[file];
      await prepare(); assert.notEqual((await visible())[0].id,oldId);
      assert.equal((await document.GET(request("documents/x"),{params:Promise.resolve({id:oldId})})).status,404);
      assert.deepEqual(await studyChunks(user,"course",[oldId]),[]);
    });
    await t.test("partial discovery failure preserves sources; authorization loss withdraws them everywhere",async () => {
      listingStatus=500; let run=await queue(); await assert.rejects(pipeline.discoverStudyMaterials("course",run.runId));
      assert.equal((await visible()).length,1);
      listingStatus=200; files=[{...file,display_name:undefined as unknown as string}];
      await assert.rejects(pipeline.discoverStudyMaterials("course",run.runId));
      assert.equal((await visible()).length,1); files=[file];
      listingStatus=403; await assert.rejects(pipeline.discoverStudyMaterials("course",run.runId));
      assert.equal((await visible()).length,0);
      assert.deepEqual((await (await documents.GET(request("documents"))).json()).documents,[]);
      const exported=await (await exporter.GET(request("account/export"))).json();
      assert.deepEqual(exported.documents,[]); assert.deepEqual(exported.documentChunks,[]);
      assert.equal((await summarySources(user,"policy","assignment"))?.sources.length,1);
      listingStatus=200; await prepare(); assert.equal((await visible()).length,1);
      files=[]; await prepare(); assert.equal((await visible()).length,0);
      files=[file]; await prepare();
    });
    await t.test("school changes and disabling imports immediately revoke access",async () => {
      db.prepare("UPDATE user_settings SET canvas_domain='https://other.instructure.com' WHERE user_id=?").run(user);
      assert.equal((await visible()).length,0);
      db.prepare("UPDATE user_settings SET canvas_domain=? WHERE user_id=?").run(domain,user);
      db.prepare("UPDATE user_settings SET encrypted_canvas_token=NULL WHERE user_id=?").run(user);
      assert.equal((await visible()).length,0);
      db.prepare("UPDATE user_settings SET encrypted_canvas_token='fixture-token' WHERE user_id=?").run(user);
      const old=await queue(); await store.queueStudyImport(user,"course",domain,false);
      assert.equal(await store.withStudyRun("course",old.runId,async()=>true,()=>true),null);
      assert.equal((await visible()).length,0);
      await prepare();
    });
    await t.test("retryable processing and abandoned runs recover without stale writes",async () => {
      file={...file,updated_at:"2026-09-04"}; files=[file];
      let run=await queue(); const ids=await pipeline.discoverStudyMaterials("course",run.runId);
      downloadStatus=500; await assert.rejects(pipeline.prepareStudyMaterial("course",run.runId,ids[0]));
      assert.equal((await store.getStudyMaterial(ids[0]))?.status,"failed");
      await assert.rejects(store.finishStudyImport("course",run.runId));
      downloadStatus=200; await pipeline.prepareStudyMaterial("course",run.runId,ids[0]); await store.finishStudyImport("course",run.runId);
      run=await queue(); await pipeline.discoverStudyMaterials("course",run.runId);
      db.prepare("UPDATE study_imports SET requested_at=? WHERE course_id='course'").run(Date.now()-7*3_600_000);
      assert.equal((await store.dueStudyImports()).length,1);
      const replacement=await queue(); assert.notEqual(replacement.runId,run.runId);
      await store.finishStudyImport("course",run.runId,true);
      assert.equal((await store.getStudyImport("course"))?.status,"queued");
      await prepare();
    });
    await t.test("supported Canvas CDN redirect imports real pages without forwarding credentials",async()=>{
      useCdn=true;file={...file,updated_at:"2026-09-04T14:00:00Z"};files=[file];
      await prepare();assert.equal((await visible()).length,1);
      const chunks=await studyChunks(user,"course",[(await visible())[0].id]);assert.deepEqual(chunks.map(item=>item.page),[1,2,3]);
      useCdn=false;
    });
    await t.test("unsupported formats and external download hosts are explicit",async () => {
      file={...file,display_name:"slides.pptx",updated_at:"2026-09-05"}; files=[file]; await prepare();
      assert.equal((await store.listStudyMaterials(user,"course"))[0].status,"unsupported");
      file={...file,display_name:"slides.pdf",url:"https://external.example/file",updated_at:"2026-09-06"}; files=[file]; await prepare();
      assert.match((await store.listStudyMaterials(user,"course"))[0].message!,/external download host/);
      assert.equal((await visible()).length,0);
    });
    await t.test("disabling while download runs prevents promotion and release gates deny API access",async () => {
      file={...file,url:`${domain}/files/12/download`,updated_at:"2026-09-07"}; files=[file]; cancelDuringDownload=true;
      await prepare(); assert.equal((await visible()).length,0);
      assert.equal((await store.getStudyImport("course"))?.status,"disabled");
      assert.equal((await imports.GET(request("study/imports?course=course","outsider"))).status,404);
      assert.equal((await imports.GET(new Request("http://localhost/api/study/imports?course=course"))).status,401);
      process.env.NEXT_PUBLIC_STUDY_BUDDY_ENABLED="false";
      assert.equal((await imports.GET(request("study/imports?course=course"))).status,404);
    });
  } finally {
    t.mock.restoreAll(); db.close(); await rm(directory,{recursive:true,force:true});
    await rm(path.join(process.cwd(),"uploads","documents",createHash("sha256").update(user).digest("hex")),{recursive:true,force:true});
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env,previous);
  }
});
