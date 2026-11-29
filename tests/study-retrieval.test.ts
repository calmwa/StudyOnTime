import test from "node:test";
import assert from "node:assert/strict";
import { retrieveStudyPassages, studyRetrievalQuery } from "../lib/study-retrieval.ts";
const chunks = [
  {id:"beam",document_id:"lecture-1",content:"Bending stress uses sigma = M y / I. Use consistent units for moment and inertia.",score:0},
  {id:"thermal",document_id:"lecture-2",content:"Thermal expansion depends on temperature change and material properties.",score:0},
  {id:"load",document_id:"lecture-1",content:"Begin beam analysis with a free body diagram showing loads and supports.",score:0},
];
test("assignment context helps broad questions while explicit topic changes exclude previous topics", () => {
  for (const question of ["How should I start?", "Help me with my homework"]) {
    const query=studyRetrievalQuery(question,"Calculate maximum bending stress.");
    assert.equal(retrieveStudyPassages(chunks,query)[0]?.id,"beam",question);
  }
  const changed=studyRetrievalQuery("Explain thermal expansion","Beam analysis","Which equation gives bending stress?");
  assert.doesNotMatch(changed,/bending/);
  assert.deepEqual(retrieveStudyPassages(chunks,changed).map(c=>c.id),["thermal"]);
  assert.deepEqual(retrieveStudyPassages(chunks,"What is the transistor switching frequency?"),[]);
});
test("referential follow-ups retain question context and engineering symbols match their names", () => {
  const query=studyRetrievalQuery("What units does that use?","Thermal assignment","Which equation gives bending stress?");
  assert.match(query,/bending stress/); assert.equal(retrieveStudyPassages(chunks,query)[0].id,"beam");
  assert.equal(retrieveStudyPassages(chunks,"What does σ mean?")[0].id,"beam");
});
test("bounded retrieval removes duplicate passages and prevents one document monopolizing all slots", () => {
  const many=Array.from({length:20},(_,i)=>({id:String(i),document_id:"long",content:`Bending stress example ${i} with units.`,score:0}));
  const results=retrieveStudyPassages([...many,{...many[0],id:"duplicate"},{id:"other",document_id:"other",content:"Bending stress assumptions for an elastic beam.",score:0}],"bending stress",100);
  assert.ok(results.length <= 6); assert.ok(results.filter(c=>c.document_id==="long").length<=3);
  assert.ok(results.some(c=>c.id==="other")); assert.equal(new Set(results.map(c=>c.content)).size,results.length);
});
