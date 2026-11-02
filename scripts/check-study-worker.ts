import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { engineeringPdf, beamLecture } from "../tests/fixtures/engineering-pdf";

async function freePort() {
  const server = createServer(); server.listen(0,"127.0.0.1"); await once(server,"listening");
  const port = (server.address() as {port:number}).port;
  await new Promise<void>(resolve=>server.close(()=>resolve())); return port;
}
async function main() {
  const binary = process.env.STUDY_INNGEST_CLI;
  if (!binary || !path.isAbsolute(binary)) throw new Error("Set STUDY_INNGEST_CLI to the installed Inngest CLI's absolute path.");
  const directory = await mkdtemp(path.join(tmpdir(),"study-worker-"));
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const user = `worker-check-${randomUUID()}`, domain = "https://fixture.instructure.com";
  Object.assign(process.env,{NODE_ENV:"test",DATABASE_URL:"",SQLITE_PATH:path.join(directory,"test.sqlite"),STORAGE_PROVIDER:"local",NEXT_PUBLIC_STUDY_BUDDY_ENABLED:"true",STUDY_IMPORTS_ENABLED:"true",STUDY_SEMANTIC_ENABLED:"false",INNGEST_DEV:"1",INNGEST_BASE_URL:base,INNGEST_EVENT_API_BASE_URL:base,INNGEST_API_BASE_URL:base,INNGEST_EVENT_KEY:"",INNGEST_SIGNING_KEY:"",OPENAI_API_KEY:"",AUTH_DEV_USER_ID:"",AUTH_SESSION_SECRET:randomUUID()+randomUUID()});
  const originalFetch = globalThis.fetch;
  const bytes = engineeringPdf(beamLecture); let downloads = 0;
  globalThis.fetch = async (input,init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.origin === domain) {
      assert.equal(new Headers(init?.headers).get("authorization"),"Bearer fixture-token");
      if (url.pathname.endsWith("/files")) return Response.json([{id:12,display_name:"Beam.pdf",updated_at:"2026-09-01",size:bytes.length,content_type:"application/pdf",url:`${domain}/files/12/download`}]);
      if (url.pathname === "/api/v1/files/12") return Response.json({id:12,display_name:"Beam.pdf",updated_at:"2026-09-01",size:bytes.length,content_type:"application/pdf",url:`${domain}/files/12/download`});
      if (url.pathname === "/files/12/download") { downloads++; return new Response(new Uint8Array(bytes)); }
      throw new Error("Unexpected fixture Canvas request");
    }
    if (url.hostname !== "127.0.0.1") throw new Error("Worker diagnostic blocked a non-local request");
    return originalFetch(input,init);
  };
  const { getDb,ensureTenantUser } = await import("../lib/db");
  const { queueStudyImport,getStudyImport,listStudyMaterials } = await import("../lib/study-import-store");
  const { inngest,dispatchStudyImport } = await import("../lib/inngest/client");
  const { importCourseMaterials } = await import("../lib/inngest/study-functions");
  const { serve } = await import("inngest/node");
  const { studyChunks } = await import("../lib/study-workspace");
  const { createSessionToken } = await import("../lib/auth");
  const source = await import("../app/api/study/source/route");
  const { deleteStoredDocument } = await import("../lib/storage");
  const db = getDb();
  const server = createServer(serve({client:inngest,functions:[importCourseMaterials]}));
  server.listen(0,"127.0.0.1"); await once(server,"listening");
  const endpoint = `http://127.0.0.1:${(server.address() as {port:number}).port}/api/inngest`;
  const child = spawn(binary,["dev","--host","127.0.0.1","--port",String(port),"--no-discovery","--no-poll","--sdk-url",endpoint,"--connect-gateway-port",String(await freePort()),"--connect-gateway-grpc-port",String(await freePort()),"--connect-executor-grpc-port",String(await freePort())],{cwd:directory,env:{NODE_ENV:"test",PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:process.env.TMPDIR},stdio:"ignore"});
  let spawnFailed=false;child.on("error",()=>{spawnFailed=true;});
  try {
    ensureTenantUser(user);
    db.prepare("INSERT INTO courses(id,user_id,canvas_id,code,name) VALUES ('course',?,42,'ME','Synthetic mechanics')").run(user);
    db.prepare("INSERT INTO user_settings(canvas_domain,encrypted_canvas_token,user_id) VALUES (?,'fixture-token',?)").run(domain,user);
    let ready=false;
    for(let attempt=0;attempt<60;attempt++) {
      if(spawnFailed || child.exitCode !== null) throw new Error("Local Inngest CLI stopped before becoming ready");
      try {const response=await originalFetch(`${base}/dev`,{signal:AbortSignal.timeout(500)}); if(response.ok){ready=true;break;}} catch {}
      await new Promise(resolve=>setTimeout(resolve,500));
    }
    assert.ok(ready,"Local Inngest server did not become ready");
    const run = await queueStudyImport(user,"course",domain,true);
    await dispatchStudyImport("course",run.runId);
    let finished=false;
    for(let attempt=0;attempt<120;attempt++) {
      const current=await getStudyImport("course");
      if(current?.status === "completed") {finished=true;break;}
      if(current?.status === "failed") throw new Error("Synthetic import worker failed");
      if(attempt%20===0) console.log("Waiting for local Inngest to execute the PDF import...");
      await new Promise(resolve=>setTimeout(resolve,500));
    }
    assert.ok(finished,"Local worker did not complete within 60 seconds");
    const materials=await listStudyMaterials(user,"course");assert.equal(materials.length,1);assert.equal(materials[0].status,"ready");
    const chunks=await studyChunks(user,"course",[materials[0].documentId!]);assert.deepEqual(chunks.map(chunk=>chunk.page),[1,2]);assert.equal(downloads,1);
    const response=await source.GET(new Request(`http://localhost/api/study/source?${new URLSearchParams({id:chunks[0].document_id,hash:chunks[0].hash,page:"2"})}`,{headers:{authorization:`Bearer ${createSessionToken({userId:user})}`}}));
    assert.equal(response.status,200);assert.equal(response.headers.get("content-type"),"application/pdf");
    console.log("Actual local Inngest event → PDF import → page extraction → authenticated source viewer passed. Canvas responses were synthetic; no hosted worker or school access was tested.");
  } finally {
    child.kill("SIGTERM");
    await Promise.race([once(child,"exit"),new Promise(resolve=>setTimeout(resolve,3000))]);
    if(child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));
    for(const row of db.prepare("SELECT stored_path FROM documents WHERE user_id=?").all(user) as {stored_path:string}[]) await deleteStoredDocument(user,row.stored_path);
    db.close();globalThis.fetch=originalFetch;await rm(directory,{recursive:true,force:true});
  }
}
main().catch(error=>{console.error(error instanceof Error ? error.message : "Local worker check failed");process.exitCode=1;});
