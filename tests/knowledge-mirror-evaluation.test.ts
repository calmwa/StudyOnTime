import test from "node:test";
import assert from "node:assert/strict";
import { evaluateKnowledgeDataset, scoreKnowledgeAttempt, parseKnowledgeEvaluationDataset, evaluationRates } from "../lib/knowledge-mirror-evaluation.ts";
import type { KnowledgeEvaluationCase, KnowledgeEvaluationDataset } from "../lib/knowledge-mirror-evaluation.ts";
const sentence = "Force and Mass are distinct physical quantities.";
function fixture(): KnowledgeEvaluationCase {
  return { id: "private-case-name", courseKey: "private-course-name", sourceVersion: "private-version", passages: [{ id: "private-chunk", page: 3, content: sentence }, { id: "private-chunk-two", page: 9, content: sentence }], expected: { concepts: ["Force", "Mass"].map(name => ({ name, aliases: [], evidence: [{ passage: 1, quote: sentence }] })), relations: [{ from: "Force", to: "Mass", type: "related_to", evidence: [{passage:1,quote:sentence}] }] }, attempts: [{ id: "private-attempt", sourceVersion: "private-version", outcome: "completed", output: JSON.stringify({ concepts: ["Force", "Mass"].map(name => ({name,aliases:[],passage:1,quote:sentence,confidence:"high"})), relations: [{from:"Mass",to:"Force",type:"related_to",passage:1,quote:sentence,confidence:"high"}] }), latencyMs: 20, costMicros: 5 }] };
}
const dataset = (): KnowledgeEvaluationDataset => ({version:1,labeling:"synthetic",cases:[fixture()]});
test("evaluation scores symmetric relationships and separates page attribution from concept identity", () => {
  const sample = fixture();
  const exact = scoreKnowledgeAttempt(sample, sample.attempts[0]);
  assert.deepEqual(exact.concepts,{tp:2,fp:0,fn:0}); assert.deepEqual(exact.relations,{tp:1,fp:0,fn:0});
  const output = JSON.parse(sample.attempts[0].output!); output.concepts[0].passage=2;
  const page = scoreKnowledgeAttempt(sample,{...sample.attempts[0],output:JSON.stringify(output)});
  assert.equal(page.concepts.tp,2); assert.equal(page.attribution.incorrect,1); assert.equal(page.status,"accepted");
  sample.passages[1].page=3;
  assert.equal(scoreKnowledgeAttempt(sample,{...sample.attempts[0],output:JSON.stringify(output)}).attribution.incorrect,0,"chunks on the same physical page share page attribution");
});
test("quoted reversals and incorrect relationship types remain semantic errors even with valid attribution", () => {
  const sample=fixture(); sample.expected.relations[0].type="prerequisite_of";
  const output=JSON.parse(sample.attempts[0].output!); output.relations[0].type="prerequisite_of";
  const direction=scoreKnowledgeAttempt(sample,{...sample.attempts[0],output:JSON.stringify(output)});
  assert.equal(direction.relationErrors.direction,1); assert.deepEqual(direction.relations,{tp:0,fp:1,fn:1}); assert.equal(direction.attribution.correct,3);
  output.relations[0].type="part_of";
  assert.equal(scoreKnowledgeAttempt(sample,{...sample.attempts[0],output:JSON.stringify(output)}).relationErrors.type,1);
});
test("evaluation detects alias merges and splits without awarding duplicate true positives", () => {
  const sample=fixture(); sample.expected.relations=[];
  const merged={concepts:[{name:"Force",aliases:["Mass"],passage:1,quote:sentence,confidence:"high"}],relations:[]};
  const score=scoreKnowledgeAttempt(sample,{...sample.attempts[0],output:JSON.stringify(merged)});
  assert.equal(score.identity.merges,1); assert.deepEqual(score.concepts,{tp:0,fp:1,fn:2});
  sample.expected.concepts=[{name:"Force",aliases:["Mass"],evidence:[{passage:1,quote:sentence}]}];
  const split=scoreKnowledgeAttempt(sample,{...sample.attempts[0],output:JSON.stringify({...merged,concepts:[{...merged.concepts[0],aliases:[]},{...merged.concepts[0],name:"Mass",aliases:[]}]})});
  assert.equal(split.identity.splits,1); assert.deepEqual(split.concepts,{tp:1,fp:1,fn:0});
});
test("all attempts, stale versions, failed usage and missing accounting remain visible without private text", () => {
  const input=dataset(), item=input.cases[0];
  item.attempts.push({...item.attempts[0],id:"stale",sourceVersion:"old",costMicros:7},{...item.attempts[0],id:"failure",outcome:"failed",output:null,costMicros:null,latencyMs:null},{...item.attempts[0],id:"invalid",output:"NOT JSON",costMicros:8});
  const result=evaluateKnowledgeDataset(input); assert.equal(result.attemptCount,4); assert.equal(result.statuses.stale_source,1); assert.equal(result.statuses.provider_failed,1); assert.equal(result.statuses.invalid_output,1);
  assert.equal(result.recordedCost.knownMicros,20); assert.equal(result.recordedCost.totalMicros,null); assert.equal(result.recordedCost.unknownAttempts,1); assert.equal(result.concepts.fn,6);
  assert.equal(result.recordedProviderLatency.unknownAttempts,1);
  assert.doesNotMatch(JSON.stringify(result),/private-case|private-course|private-version|private-attempt|private-chunk|Force|Mass|NOT JSON/);
  assert.equal(result.releaseDecision,"not_evaluated"); assert.deepEqual(result,evaluateKnowledgeDataset(input));
});
test("abstention is explicit; empty predictions and undefined metrics do not masquerade as a perfect score", () => {
  const sample=fixture(); sample.attempts[0].output=JSON.stringify({concepts:[],relations:[]});
  assert.equal(scoreKnowledgeAttempt(sample,sample.attempts[0]).overAbstention,true);
  sample.expected={concepts:[],relations:[]};
  assert.equal(scoreKnowledgeAttempt(sample,sample.attempts[0]).usefulAbstention,true);
  assert.deepEqual(evaluationRates(0,0,0),{tp:0,fp:0,fn:0,precision:null,recall:null,f1:null});
});
test("dataset validation rejects malformed labels, ambiguity, duplicate attempts and unbounded content", () => {
  for (const mutate of [
    (input:KnowledgeEvaluationDataset)=>{input.cases[0].expected.concepts[0].evidence[0].quote="UNSUPPORTED PRIVATE TEXT";},
    (input:KnowledgeEvaluationDataset)=>{input.cases[0].attempts.push({...input.cases[0].attempts[0]});},
    (input:KnowledgeEvaluationDataset)=>{input.cases[0].expected.concepts[0].aliases=["Mass"];},
    (input:KnowledgeEvaluationDataset)=>{input.cases[0].passages[0].content="x".repeat(1801);},
    (input:KnowledgeEvaluationDataset)=>{input.cases[0].attempts[0].costMicros=-1;},
  ]) { const input=dataset(); mutate(input); assert.throws(()=>parseKnowledgeEvaluationDataset(input),/Invalid evaluation dataset/); }
  assert.throws(()=>parseKnowledgeEvaluationDataset({...dataset(),token:"PRIVATE"}));
});
test("evaluation handles the 500-attempt boundary and rejects larger manifests before scoring", () => {
  const input=dataset();
  input.cases=Array.from({length:25},(_,index)=>({...fixture(),id:`case-${index}`,attempts:Array.from({length:20},(_,attempt)=>({...fixture().attempts[0],id:`attempt-${attempt}`}))}));
  const result=evaluateKnowledgeDataset(input);
  assert.equal(result.attemptCount,500); assert.equal(result.concepts.tp,1000); assert.equal(result.relations.tp,500);
  input.cases.push({...fixture(),id:"one-too-many"});
  assert.throws(()=>evaluateKnowledgeDataset(input),/Invalid evaluation dataset/);
});
