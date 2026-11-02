import { loadEnvConfig } from "@next/env";
import { mkdtemp,rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { retrievalEvalChunks,retrievalEvalQuestions } from "../tests/fixtures/study-retrieval-eval";

async function main() {
  Object.assign(process.env,{NODE_ENV:"production"}); loadEnvConfig(process.cwd(),false);
  const directory=await mkdtemp(path.join(tmpdir(),"study-semantic-check-"));
  const userId=`semantic-check-${randomUUID()}`;
  Object.assign(process.env,{NODE_ENV:"test",DATABASE_URL:"",SQLITE_PATH:path.join(directory,"check.sqlite"),NEXT_PUBLIC_STUDY_BUDDY_ENABLED:"true",STUDY_SEMANTIC_ENABLED:"true"});
  const { getDb,ensureTenantUser }=await import("../lib/db");
  const { indexStudyDocument,chunkVectorId,sourceVectorVersion,fuseStudyPassages,retrieveHybridStudyPassages }=await import("../lib/study-semantic");
  const { embedStudyText,queryStudyVectors,deleteStudyNamespace,vectorRequest,studyNamespace,vectorKey }=await import("../lib/study-vector-client");
  const { studyChunks }=await import("../lib/study-workspace");
  const { retrieveStudyPassages }=await import("../lib/study-retrieval");
  const db=getDb(); let inputTokens=0;
  try {
    ensureTenantUser(userId);
    db.prepare("INSERT INTO courses(id,user_id,code,name) VALUES ('engineering',?,'ENG','Synthetic engineering')").run(userId);
    for(const chunk of retrievalEvalChunks) {
      db.prepare("INSERT INTO documents(id,user_id,course_id,file_name,file_hash,stored_path) VALUES (?,?,'engineering',?,?,'fixture-only')").run(chunk.document_id,userId,`${chunk.id}.pdf`,vectorKey(chunk.content));
      db.prepare("INSERT INTO document_chunks(id,user_id,course_id,document_id,chunk_index,page_number,content) VALUES (?,?,'engineering',?,0,1,?)").run(chunk.id,userId,chunk.document_id,chunk.content);
      console.log(`Indexing synthetic fixture: ${chunk.id}`);
      const result=await indexStudyDocument(chunk.document_id); assert.equal(result.status,"indexed"); inputTokens+=result.inputTokens||0;
      assert.equal((await indexStudyDocument(chunk.document_id)).status,"unchanged");
    }
    const chunks=await studyChunks(userId,"engineering",retrievalEvalChunks.map(c=>c.document_id));
    const versions=chunks.map(c=>sourceVectorVersion(c.document_id,c.hash));
    // Query embeddings are batched for this diagnostic only; app requests use one query.
    const queryVectors:number[][]=[];
    for(let i=0;i<retrievalEvalQuestions.length;i+=32) {
      const embedded=await embedStudyText(retrievalEvalQuestions.slice(i,i+32).map(q=>q.question)); queryVectors.push(...embedded.vectors); inputTokens+=embedded.inputTokens;
    }
    // Upserts can become searchable asynchronously; measure after visibility, not during propagation.
    let visible=false;
    for(let attempt=0;attempt<30;attempt++) {
      const matches=await queryStudyVectors(userId,"engineering",versions,queryVectors[0]);
      if(matches.length===chunks.length) {visible=true;break;}
      await new Promise(resolve=>setTimeout(resolve,500));
    }
    assert.ok(visible,"Synthetic index did not become searchable within the readiness window");
    let lexicalHits=0,hybridHits=0,missing=0,answerable=0;
    for(let i=0;i<retrievalEvalQuestions.length;i+=4) {
      await Promise.all(retrievalEvalQuestions.slice(i,i+4).map(async(q,j)=>{
        const lexical=retrieveStudyPassages(chunks,q.question,6);
        const matches=await queryStudyVectors(userId,"engineering",versions,queryVectors[i+j]);
        const hybrid=fuseStudyPassages(chunks,lexical,matches);
        if(q.expected) { answerable++; if(lexical.slice(0,3).some(c=>c.id===q.expected))lexicalHits++; if(hybrid.slice(0,3).some(c=>c.id===q.expected))hybridHits++; else console.log(`Hybrid retrieval miss: ${q.question}; best ${matches[0]?.score.toFixed(3)}; expected ${matches.find(m=>m.id===chunkVectorId(chunks.find(c=>c.id===q.expected)!))?.score.toFixed(3)}`); }
        else { if(!hybrid.length)missing++; else console.log(`Unrelated question retrieved material: ${q.question}; highest score ${matches[0]?.score.toFixed(3)}`); }
      }));
    }
    const query=queryVectors[0], only=chunks[1];
    const scoped=await queryStudyVectors(userId,"engineering",[sourceVectorVersion(only.document_id,only.hash)],query);
    assert.ok(scoped.every(m=>m.id===chunkVectorId(only)),"Selected-source filter failed");
    assert.deepEqual(await queryStudyVectors(userId,"other-course",versions,query),[],"Course filter failed");
    const actual=await retrieveHybridStudyPassages(userId,"engineering",chunks,"Why does water speed up in a narrower tube?");
    assert.equal(actual.mode,"hybrid");assert.ok(actual.passages.some(c=>c.id==="continuity"));
    inputTokens+=actual.inputTokens;
    // A perfectly matching but unselected vector must never pass the remote filter.
    await vectorRequest(`/upsert/${studyNamespace(userId)}`,[{id:"synthetic-unselected",vector:query,metadata:{course:vectorKey("engineering"),version:vectorKey("unselected")}}]);
    assert.ok((await queryStudyVectors(userId,"engineering",versions,query)).every(m=>m.id!=="synthetic-unselected"));
    console.log(`Live retrieval: lexical ${lexicalHits}/${answerable}; hybrid ${hybridHits}/${answerable} expected passages in top 3. Unrelated questions with no passages: ${missing}/10.`);
    console.log(`Reported embedding tokens for successful diagnostic requests: ${inputTokens}. Includes 10 documents, 50 questions and one app-path query; no generated answers.`);
    console.log("Actual indexing, unchanged-document skip, selected-source/course filtering, canonical hydration and application hybrid retrieval passed. This is synthetic retrieval evidence, not real-course answer accuracy.");
  } finally {
    try { await deleteStudyNamespace(userId); console.log("Disposable Vector namespace deleted."); }
    finally { db.close(); await rm(directory,{recursive:true,force:true}); }
  }
}
main().catch(error=>{
  const cause=error?.cause || error;
  const safe=String(cause?.message || "").match(/(?:Vector|Embedding) request failed \(\d+\)|Index request limit reached|Embedding batch exceeds preview bounds|Invalid embedding dimensions or data|Incomplete embeddings/);
  if(safe)console.error(safe[0]);
  else console.error(`Failure type: ${cause?.name}; ${String(cause?.message||"unknown").replace(/https?:\/\/\S+/g,"[endpoint]").slice(0,160)}`);
  console.error(error instanceof assert.AssertionError ? error.message : "Semantic check failed; check service configuration/connectivity. No student data was used.");process.exitCode=1;});
