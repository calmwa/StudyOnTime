import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("semantic indexing and retrieval preserve authorization, limits, fallback and cleanup",async t=>{
  const previous={...process.env};
  const directory=await mkdtemp(path.join(tmpdir(),"semantic-test-"));
  Object.assign(process.env,{NODE_ENV:"test",DATABASE_URL:"",SQLITE_PATH:path.join(directory,"test.sqlite"),NEXT_PUBLIC_STUDY_BUDDY_ENABLED:"true",STUDY_SEMANTIC_ENABLED:"true",OPENAI_API_KEY:"fixture",UPSTASH_VECTOR_REST_URL:"https://fixture.upstash.io",UPSTASH_VECTOR_REST_TOKEN:"fixture"});
  const {getDb,ensureTenantUser}=await import("../../lib/db");
  const {indexStudyDocument,retrieveHybridStudyPassages,chunkVectorId,sourceVectorVersion,pendingStudyIndexes,failStudyIndex,fuseStudyPassages}=await import("../../lib/study-semantic");
  const {studyChunks}=await import("../../lib/study-workspace");
  const {studyNamespace,deleteStudyNamespace,embedStudyText}=await import("../../lib/study-vector-client");
  const db=getDb();let embeddingCalls=0,queryCalls=0,deleteCalls=0,mode="normal";
  const vectors=new Map<string,unknown>();
  try {
    ensureTenantUser("student");
    db.prepare("INSERT INTO courses(id,user_id,code,name) VALUES ('mechanics','student','ME','Mechanics')").run();
    for(const id of ["beam","other"]) {
      db.prepare("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path) VALUES (?,'student','mechanics',?,'hash','fixture')").run(id,`${id}.pdf`);
      db.prepare("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES (?,'student','mechanics',?,0,1,'Bending stress uses sigma = M y / I.')").run(id,id);
    }
    t.mock.method(globalThis,"fetch",async(url:unknown,init:RequestInit)=>{
      const pathname=new URL(String(url)).pathname;
      const body=init.body ? JSON.parse(String(init.body)) : undefined;
      if(pathname==="/v1/embeddings") {
        embeddingCalls++;return Response.json({data:body.input.map((_:string,index:number)=>({index,embedding:mode==="malformed" ? [1] : Array(1536).fill(0.01)})),usage:{total_tokens:12}});
      }
      if(pathname==="/info")return Response.json({result:{dimension:1536,similarityFunction:"COSINE"}});
      assert.ok(pathname.endsWith(studyNamespace("student")));
      if(pathname.startsWith("/upsert/")) {
        for(const v of body)vectors.set(v.id,v);
        if(mode==="withdraw")db.prepare("UPDATE documents SET study_available=0 WHERE id='other'").run();
        return Response.json({result:"Success"});
      }
      if(pathname.startsWith("/query/")) {
        queryCalls++; assert.ok(body.filter.includes(sourceVectorVersion("beam","hash")));
        assert.ok(!body.filter.includes(sourceVectorVersion("other","hash")));
        if(mode==="offline")return new Response("unavailable",{status:503});
        return Response.json({result:[{id:[...vectors.keys()][0],score:0.99},{id:"foreign-or-stale",score:1}]});
      }
      if(pathname.startsWith("/delete/")) {deleteCalls++;assert.equal(init.method,"DELETE");assert.ok(Array.isArray(body.ids));return Response.json({result:{deleted:body.ids.length}});}
      if(pathname.startsWith("/delete-namespace/")) {deleteCalls++;assert.equal(init.method,"DELETE");return Response.json({result:"Success"});}
      throw new Error("Unexpected provider call");
    });
    assert.equal((await indexStudyDocument("beam")).status,"indexed");
    assert.equal((await indexStudyDocument("beam")).status,"unchanged");assert.equal(embeddingCalls,1);
    const chunks=await studyChunks("student","mechanics",["beam"]);
    let result=await retrieveHybridStudyPassages("student","mechanics",chunks,"bending stress");
    assert.equal(result.mode,"hybrid");assert.deepEqual(result.passages.map(c=>c.id),["beam"]);
    assert.equal(fuseStudyPassages(chunks,[],[{id:chunkVectorId(chunks[0]),score:1},{id:chunkVectorId(chunks[0]),score:1}]).length,1);
    mode="offline"; result=await retrieveHybridStudyPassages("student","mechanics",chunks,"bending stress");
    assert.equal(result.mode,"lexical-fallback");assert.equal(result.inputTokens,12);assert.equal(result.passages.length,1);
    const usage=db.prepare("SELECT feature,status,input_tokens,output_tokens FROM study_usage WHERE user_id='student' ORDER BY started_at,id").all() as {feature:string;status:string;input_tokens:number;output_tokens:number}[];
    assert.equal(usage.length,3,"unchanged indexing adds no usage; query usage survives Vector failure");
    assert.equal(usage.filter(row=>row.feature==="index_embedding").length,1);
    assert.ok(usage.every(row=>row.status==="succeeded" && row.input_tokens===12 && row.output_tokens===0));
    const calls=embeddingCalls;
    process.env.STUDY_SEMANTIC_ENABLED="false";
    assert.equal((await indexStudyDocument("other")).status,"paused");
    assert.equal((await retrieveHybridStudyPassages("student","mechanics",chunks,"bending stress")).mode,"lexical");assert.equal(embeddingCalls,calls);
    process.env.STUDY_SEMANTIC_ENABLED="true";
    mode="malformed";await assert.rejects(embedStudyText(["fixture"]),/Invalid embedding/);
    await assert.rejects(embedStudyText(["a".repeat(2001)]),/bounds/);
    mode="withdraw";await assert.rejects(indexStudyDocument("other"),/indexing failed/);assert.equal(deleteCalls,1);
    db.prepare("UPDATE documents SET study_available=1 WHERE id='other'").run();
    await failStudyIndex("other");assert.deepEqual(await pendingStudyIndexes(),[]);
    db.prepare("UPDATE documents SET file_hash='updated' WHERE id='beam'").run();
    const updated=await studyChunks("student","mechanics",["beam"]);
    const before=queryCalls;assert.equal((await retrieveHybridStudyPassages("student","mechanics",updated,"bending stress")).mode,"lexical");assert.equal(queryCalls,before);
    await deleteStudyNamespace("student");assert.equal(deleteCalls,2);
  } finally {
    db.close();await rm(directory,{recursive:true,force:true});
    for(const key of Object.keys(process.env))if(!(key in previous))delete process.env[key];
    Object.assign(process.env,previous);
  }
});
