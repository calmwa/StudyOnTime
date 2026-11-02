import test from "node:test";
import assert from "node:assert/strict";
import { assessKnowledgePractice } from "../lib/knowledge-mirror-assessment.ts";
import { deriveKnowledgeProgress } from "../lib/knowledge-mirror-progress.ts";
import { assessmentCases, assessmentRubric, assessmentResponse, assessmentScope } from "./fixtures/knowledge-assessment.ts";

test("reviewed practice fixtures score partial credit or defer without fabricating verification",()=>{
  for (const fixture of assessmentCases()) {
    const result = assessKnowledgePractice(fixture.rubric,fixture.response,fixture.scope);
    assert.equal(result.verified,false,fixture.name);
    if (fixture.reason) { assert.equal(result.status,"deferred",fixture.name); if(result.status==="deferred") assert.equal(result.reason,fixture.reason,fixture.name); }
    else { assert.equal(result.status,"scored",fixture.name); if(result.status==="scored") assert.equal(result.score,fixture.score,fixture.name); }
  }
});
test("scores retain outcome evidence and possible points, without a mastery event or answer key",()=>{
  const result=assessKnowledgePractice(assessmentRubric,{...assessmentResponse,answers:[assessmentResponse.answers[0]]},assessmentScope);
  assert.equal(result.status,"scored");if(result.status!=="scored") return;
  assert.deepEqual(result.outcomes,[{outcomeId:"calculation",earnedPoints:0,possiblePoints:3,score:0},{outcomeId:"reasoning",earnedPoints:1,possiblePoints:1,score:1}]);
  assert.equal(result.criteria.find(item=>item.criterionId==="value")?.answered,false);
  assert.equal(result.criteria.find(item=>item.criterionId==="method")?.evidenceId,"evidence-a");
  assert.doesNotMatch(JSON.stringify(result),/method-b|absoluteTolerance|"expected"/);
  assert.equal(deriveKnowledgeProgress([]).status,"not_assessed");
});
test("canonical retries preserve identity; changed answers/rubric produce conflicting fingerprints",()=>{
  const prior=structuredClone(assessmentRubric);
  const first=assessKnowledgePractice(prior,assessmentResponse,assessmentScope);
  const reordered=assessKnowledgePractice({...prior,criteria:[...prior.criteria].reverse()},{answers:[...assessmentResponse.answers].reverse().map(answer=>Object.fromEntries(Object.entries(answer).reverse())),itemVersion:"item-v1",rubricVersion:"rubric-v1",requestId:assessmentResponse.requestId.toUpperCase()},assessmentScope);
  assert.deepEqual(reordered,first);
  const changed=assessKnowledgePractice(prior,{...assessmentResponse,answers:[{criterionId:"method",value:"method-a"}]},assessmentScope);
  assert.equal(first.status,"scored");assert.equal(changed.status,"scored");
  if(first.status==="scored" && changed.status==="scored") {assert.equal(first.attemptId,changed.attemptId);assert.notEqual(first.inputFingerprint,changed.inputFingerprint);}
  const regraded=assessKnowledgePractice({...prior,criteria:prior.criteria.map(item=>({...item,points:2}))},assessmentResponse,assessmentScope);
  if(first.status==="scored" && regraded.status==="scored") assert.notEqual(first.inputFingerprint,regraded.inputFingerprint);
  assert.deepEqual(prior,assessmentRubric);
});
test("malformed answers and rubric bounds abstain rather than silently scoring",()=>{
  for(const value of [NaN,Infinity,"8",null,{},1e13]) {
    const result=assessKnowledgePractice(assessmentRubric,{...assessmentResponse,answers:[{criterionId:"value",value,unit:"N"}]},assessmentScope);
    assert.equal(result.status,"deferred");
  }
  for(const change of [{points:0},{points:1.5},{points:101},{id:"method",outcomeId:""}]) assert.equal(assessKnowledgePractice({...assessmentRubric,criteria:[{...assessmentRubric.criteria[0],...change}]},assessmentResponse,assessmentScope).status,"deferred");
  for(const criteria of [[],Array(21).fill(assessmentRubric.criteria[0]),[assessmentRubric.criteria[0],assessmentRubric.criteria[0]]]) assert.equal(assessKnowledgePractice({...assessmentRubric,criteria},assessmentResponse,assessmentScope).status,"deferred");
  assert.equal(assessKnowledgePractice(assessmentRubric,{...assessmentResponse,answers:[]},assessmentScope).status,"deferred");
  assert.equal(assessKnowledgePractice(assessmentRubric,assessmentResponse,{...assessmentScope,evidence:[{id:"evidence-a",conceptId:"wrong"}]}).status,"deferred");
  assert.equal(assessKnowledgePractice(assessmentRubric,assessmentResponse,{...assessmentScope,courseId:"other"}).status,"deferred");
  assert.equal(assessKnowledgePractice(assessmentRubric,assessmentResponse,{...assessmentScope,assignmentId:"other"}).status,"deferred");
});
