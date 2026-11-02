import type { Middleware as InngestMiddleware } from "inngest";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { syntheticKnowledgeText, syntheticKnowledgeExtraction } from "../tests/fixtures/knowledge-mirror";
import { engineeringPdf } from "../tests/fixtures/engineering-pdf";

async function freePort() {
  const server = createServer(); server.listen(0,"127.0.0.1"); await once(server,"listening");
  const port = (server.address() as {port:number}).port;
  await new Promise<void>(resolve=>server.close(()=>resolve())); return port;
}
async function main() {
  if (process.argv.length > 2) throw new Error("This local diagnostic takes no command-line arguments");
  const binary = process.env.STUDY_INNGEST_CLI;
  if (!binary || !path.isAbsolute(binary)) throw new Error("Set STUDY_INNGEST_CLI to the installed Inngest CLI's absolute path.");
  const directory = await mkdtemp(path.join(tmpdir(),"knowledge-worker-"));
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const user = `worker-check-${randomUUID()}`, domain = "https://fixture.instructure.com";
  const savedCwd = process.cwd();
  // Keep credentials and .env loaders out of the isolated diagnostic process.
  const safeEnv = { PATH: process.env.PATH || "", HOME: process.env.HOME || "", TMPDIR: process.env.TMPDIR || "" };
  for (const key of Object.keys(process.env)) delete process.env[key];
  Object.assign(process.env, safeEnv);
  await symlink(path.join(savedCwd,"node_modules"),path.join(directory,"node_modules"),"dir");
  process.chdir(directory);
  Object.assign(process.env,{NODE_ENV:"test",DATABASE_URL:"",SQLITE_PATH:path.join(directory,"test.sqlite"),STORAGE_PROVIDER:"local",NEXT_PUBLIC_STUDY_BUDDY_ENABLED:"true",STUDY_IMPORTS_ENABLED:"true",STUDY_SEMANTIC_ENABLED:"false",KNOWLEDGE_MIRROR_ENABLED:"true",AI_PROVIDER:"openai",OPENAI_MODEL:"knowledge-worker-fixture",STUDY_COST_CONTROLS_ENABLED:"true",STUDY_USER_DAILY_USD:"1",STUDY_SITE_DAILY_USD:"5",STUDY_MODEL_RATES_JSON:JSON.stringify({"openai:knowledge-worker-fixture":{input:"1",output:"2"}}),INNGEST_DEV:"1",INNGEST_BASE_URL:base,INNGEST_EVENT_API_BASE_URL:base,INNGEST_API_BASE_URL:base,INNGEST_EVENT_KEY:"",INNGEST_SIGNING_KEY:"",OPENAI_API_KEY:"controlled-fixture-key",AUTH_DEV_USER_ID:"",AUTH_SESSION_SECRET:randomUUID()+randomUUID()});
  const originalFetch = globalThis.fetch;
  const bytes = engineeringPdf(["This is a fictional course used only for local integration validation.", syntheticKnowledgeText]); let downloads = 0, providerCalls = 0;
  let holdProvider = false, releaseProvider: (() => void) | undefined;
  let providerStarted: (() => void) | undefined;
  globalThis.fetch = async (input,init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.origin === "https://api.openai.com" && url.pathname === "/v1/responses") {
      providerCalls++;
      const payload = JSON.parse(String(init?.body));
      assert.equal(payload.max_output_tokens,4096); assert.equal(payload.store,false);
      assert.equal(payload.text.format.name,"knowledge_extraction");
      if (holdProvider) { providerStarted?.(); await new Promise<void>(resolve => {releaseProvider=resolve;}); }
      return Response.json({status:"completed",usage:{input_tokens:120,output_tokens:100},output:[{type:"message",content:[{type:"output_text",text:JSON.stringify({...syntheticKnowledgeExtraction,concepts:syntheticKnowledgeExtraction.concepts.map(concept=>({...concept,passage:2})),relations:syntheticKnowledgeExtraction.relations.map(relation=>({...relation,passage:2}))})}]}]});
    }
    if (url.origin === domain) {
      assert.equal(new Headers(init?.headers).get("authorization"),"Bearer fixture-token");
      if (url.pathname.endsWith("/files")) return Response.json([{id:12,display_name:"Synthetic knowledge.pdf",updated_at:"2026-09-01",size:bytes.length,content_type:"application/pdf",url:`${domain}/files/12/download`}]);
      if (url.pathname === "/api/v1/files/12") return Response.json({id:12,display_name:"Synthetic knowledge.pdf",updated_at:"2026-09-01",size:bytes.length,content_type:"application/pdf",url:`${domain}/files/12/download`});
      if (url.pathname === "/files/12/download") { downloads++; return new Response(new Uint8Array(bytes)); }
      throw new Error("Unexpected fixture Canvas request");
    }
    if (url.hostname !== "127.0.0.1") throw new Error("Worker diagnostic blocked a non-local request");
    return originalFetch(input,init);
  };
  const { getDb,ensureTenantUser } = await import("../lib/db");
  const { queueStudyImport,getStudyImport,listStudyMaterials } = await import("../lib/study-import-store");
  const { inngest,dispatchStudyImport } = await import("../lib/inngest/client");
  const { Middleware } = await import("inngest");
  const completedImports = new Set<string>(), completedExtractions = new Map<string, number>();
  class DiagnosticCompletion extends Middleware.BaseMiddleware {
    readonly id = "knowledge-local-diagnostic-completion";
    onRunComplete({ctx}: InngestMiddleware.OnRunCompleteArgs) {
      const runId = ctx.event.data.runId;
      if (typeof runId !== "string") return;
      if (ctx.event.name === "study/course.import.requested") completedImports.add(runId);
      if (ctx.event.name === "knowledge/extraction.requested") completedExtractions.set(runId,(completedExtractions.get(runId)||0)+1);
    }
  }
  inngest.middleware.push(DiagnosticCompletion);
  const { extractKnowledge, reconcileKnowledge } = await import("../lib/inngest/knowledge-functions");
  const { knowledgeGraph, knowledgeQuery } = await import("../lib/knowledge-mirror-store");
  const automation = await import("../app/api/knowledge-mirror/automation/route");
  const { importCourseMaterials } = await import("../lib/inngest/study-functions");
  const { serve } = await import("inngest/node");
  const { studyChunks } = await import("../lib/study-workspace");
  const { createSessionToken } = await import("../lib/auth");
  const source = await import("../app/api/study/source/route");
  const { deleteStoredDocument } = await import("../lib/storage");
  const db = getDb();
  const server = createServer(serve({client:inngest,functions:[importCourseMaterials,extractKnowledge,reconcileKnowledge]}));
  server.listen(0,"127.0.0.1"); await once(server,"listening");
  const endpoint = `http://127.0.0.1:${(server.address() as {port:number}).port}/api/inngest`;
  const child = spawn(binary,["dev","--host","127.0.0.1","--port",String(port),"--no-discovery","--no-poll","--sdk-url",endpoint,"--connect-gateway-port",String(await freePort()),"--connect-gateway-grpc-port",String(await freePort()),"--connect-executor-grpc-port",String(await freePort())],{cwd:directory,env:{NODE_ENV:"test",PATH:process.env.PATH,HOME:directory,TMPDIR:directory},stdio:"ignore"});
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
    const authHeaders = { authorization: `Bearer ${createSessionToken({userId:user})}`, "Content-Type":"application/json" };
    const setAutomation = (enabled: boolean) => automation.POST(new Request("http://localhost/api/knowledge-mirror/automation", {method:"POST",headers:authHeaders,body:JSON.stringify({courseId:"course",enabled})}));
    const run = await queueStudyImport(user,"course",domain,true);
    assert.equal((await setAutomation(true)).status,200);
    await dispatchStudyImport("course",run.runId);
    let finished=false;
    for(let attempt=0;attempt<120;attempt++) {
      const current=await getStudyImport("course");
      if(current?.status === "completed" && completedImports.has(run.runId)) {finished=true;break;}
      if(current?.status === "failed") throw new Error("Synthetic import worker failed");
      if(attempt%20===0) console.log("Waiting for local Inngest to execute the PDF import...");
      await new Promise(resolve=>setTimeout(resolve,500));
    }
    assert.ok(finished,"Local worker did not complete within 60 seconds");
    const materials=await listStudyMaterials(user,"course");assert.equal(materials.length,1);assert.equal(materials[0].status,"ready");
    const chunks=await studyChunks(user,"course",[materials[0].documentId!]);assert.deepEqual(chunks.map(chunk=>chunk.page),[1,2]);assert.equal(downloads,1);
    const response=await source.GET(new Request(`http://localhost/api/study/source?${new URLSearchParams({id:chunks[0].document_id,hash:chunks[0].hash,page:"2"})}`,{headers:{authorization:`Bearer ${createSessionToken({userId:user})}`}}));
    assert.equal(response.status,200);assert.equal(response.headers.get("content-type"),"application/pdf");
    async function waitUntil(check: () => Promise<boolean>, label: string) {
      for (let attempt=0;attempt<120;attempt++) {
        if (await check()) return;
        if (spawnFailed || child.exitCode !== null) throw new Error("Local Inngest stopped during execution");
        if (attempt%20===0) console.log(`Waiting for ${label}...`);
        await new Promise(resolve=>setTimeout(resolve,500));
      }
      throw new Error(`Timed out waiting for ${label}`);
    }
    await waitUntil(async()=> (await knowledgeGraph(user,"course")).nodes.length===2 && completedExtractions.size===1,"actual import-to-extraction event chain");
    const graph = await knowledgeGraph(user,"course");
    assert.equal(graph.edges.length,1); assert.ok(graph.evidence.every(item=>item.page===2));
    assert.ok(graph.nodes.every(node=>node.progress.status==="not_assessed")); assert.equal(providerCalls,1);
    let runs=await knowledgeQuery<{id:string;status:string;automatic_revision:number|null}>("SELECT id,status,automatic_revision FROM knowledge_extraction_runs WHERE user_id=?",[user]);
    assert.equal(runs.length,1);assert.equal(runs[0].status,"succeeded");assert.equal(runs[0].automatic_revision,1);
    // A second real import event must finish its final knowledge step, not merely
    // reuse a database completed flag, before unchanged-source assertions run.
    const again=await queueStudyImport(user,"course",domain,true);
    await dispatchStudyImport("course",again.runId);
    await waitUntil(async()=> (await getStudyImport("course"))?.status==="completed" && completedImports.has(again.runId),"unchanged import event");
    // Explicit scan duplicates go through the real event transport too. The
    // extraction claim reuses success and cannot spend again.
    // Use a fresh transport event ID; the normal dispatcher deliberately dedups
    // within a time bucket. The worker still receives only its opaque run ID.
    await inngest.send({id:randomUUID(),name:"knowledge/extraction.requested",data:{runId:runs[0].id}});
    await waitUntil(async()=> (completedExtractions.get(runs[0].id)||0)>=2,"replayed extraction event");
    assert.equal(providerCalls,1);assert.equal(downloads,1);
    assert.equal((await knowledgeQuery("SELECT id FROM knowledge_extraction_runs WHERE user_id=?",[user])).length,1);
    // Phase 9 explicit windows also traverse the real transport, independently
    // of the unchanged automatic v1 extraction scope.
    const coverage=await import("../app/api/knowledge-mirror/coverage/route");
    const documentId=chunks[0].document_id;
    const coverageState=await (await coverage.GET(new Request(`http://localhost/api/knowledge-mirror/coverage?${new URLSearchParams({documentId})}`,{headers:authHeaders}))).json();
    assert.equal(coverageState.windowCount,1);
    const windowResponse=await coverage.POST(new Request("http://localhost/api/knowledge-mirror/coverage",{method:"POST",headers:authHeaders,body:JSON.stringify({documentId,windowToken:coverageState.nextWindow.token})}));
    assert.equal(windowResponse.status,202);const windowRun=(await windowResponse.json()).runId;
    await waitUntil(async()=>completedExtractions.has(windowRun),"explicit coverage window event");
    const covered=await (await coverage.GET(new Request(`http://localhost/api/knowledge-mirror/coverage?${new URLSearchParams({documentId})}`,{headers:authHeaders}))).json();
    assert.equal(covered.storedTextCovered,true);assert.equal(providerCalls,2);
    // Change the source hash in this disposable fixture and hold its controlled
    // response. Disable/re-enable through the authenticated API while in flight.
    db.prepare("UPDATE documents SET file_hash='synthetic-version-two' WHERE user_id=?").run(user);
    holdProvider=true;
    let entered!: () => void;
    const started=new Promise<void>(resolve=>{entered=resolve;});providerStarted=entered;
    const { scanKnowledgeAutomation }=await import("../lib/knowledge-mirror-automation");
    await scanKnowledgeAutomation("course");
    let holdTimer: ReturnType<typeof setTimeout> | undefined;
    try { await Promise.race([started,new Promise<never>((_,reject)=>{holdTimer=setTimeout(()=>reject(new Error("Changed source event never reached controlled provider")),40960);})]); }
    finally { clearTimeout(holdTimer); }
    assert.equal((await setAutomation(false)).status,200);
    assert.equal((await setAutomation(true)).status,200);
    releaseProvider!();
    await waitUntil(async()=>{
      runs=await knowledgeQuery("SELECT id,status,automatic_revision FROM knowledge_extraction_runs WHERE user_id=? AND source_hash='synthetic-version-two'",[user]);
      return runs[0]?.status==="failed" && completedExtractions.has(runs[0].id);
    },"opt-out/re-enable publication fence");
    assert.equal((await knowledgeGraph(user,"course")).nodes.length,0);assert.equal(providerCalls,3);
    const usage=await knowledgeQuery<{status:string;feature:string}>("SELECT status,feature FROM study_usage WHERE user_id=? ORDER BY started_at",[user]);
    assert.equal(usage.length,3);assert.ok(usage.every(row=>row.feature==="concept_extraction"));
    assert.ok(usage.some(row=>row.status==="succeeded"));assert.ok(usage.some(row=>row.status==="conflict"));
    console.log("PASS: real local Inngest import → PDF preparation → opted-in extraction → current graph/source viewer; unchanged-source reuse; explicit coverage-window transport; in-flight opt-out/re-enable fencing; retained usage. All Canvas/provider responses were controlled; no hosted worker or school quality was tested.");
  } finally {
    releaseProvider?.();
    child.kill("SIGTERM");
    await Promise.race([once(child,"exit"),new Promise(resolve=>setTimeout(resolve,3000))]);
    if(child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));
    for(const row of db.prepare("SELECT stored_path FROM documents WHERE user_id=?").all(user) as {stored_path:string}[]) await deleteStoredDocument(user,row.stored_path);
    db.close();globalThis.fetch=originalFetch;process.chdir(savedCwd);await rm(directory,{recursive:true,force:true});
  }
}
main().catch(error=>{console.error(error instanceof Error ? error.message : "Local Knowledge Mirror worker check failed");process.exitCode=1;});
