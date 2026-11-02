import test from "node:test";
import assert from "node:assert/strict";
import { evaluatePracticeDataset } from "../lib/knowledge-mirror-practice-evaluation.ts";
import { practiceEvaluationFixture } from "./fixtures/knowledge-practice-evaluation.ts";
test("practice evaluation separates label agreement from release and human review authority",()=>{
 const result=evaluatePracticeDataset(practiceEvaluationFixture);
 assert.equal(result.cases,3);assert.equal(result.matched,3);assert.equal(result.scored,2);assert.equal(result.deferred,1);assert.equal(result.twoCourseCoverage,true);assert.equal(result.caseAgreement,1);assert.equal(result.meanAbsoluteScoreError,0);
 assert.equal(result.humanReviewClaimed,false);assert.equal(result.releaseApproved,false);assert.equal(result.masteryUpdates,0);
 assert.doesNotMatch(JSON.stringify(result),/method-b|fictional-a|fixture-review|"expected"/);
 const human=evaluatePracticeDataset({...practiceEvaluationFixture,provenance:"human_reviewed"});assert.equal(human.humanReviewClaimed,true);assert.equal(human.reviewAuthorityVerified,false);assert.equal(human.authorizationVerified,false);
});
test("wrong human labels remain visible and score disagreement is measured",()=>{
 const copy=structuredClone(practiceEvaluationFixture);copy.cases[0].expectedCriterionPoints={method:0,value:0};
 const result=evaluatePracticeDataset(copy);assert.equal(result.matched,2);assert.equal(result.failures.length,1);assert.equal(result.failures[0].kind,"score_disagreement");assert.equal(result.meanAbsoluteScoreError,0.5);assert.ok(result.criterionAgreement!<1);
});
test("evaluation rejects invalid labels, duplicate cases and excessive input",()=>{
 const entry=practiceEvaluationFixture.cases[0];
 for(const cases of [[],Array(201).fill(entry),[entry,entry],[{...entry,expectedCriterionPoints:{method:5,value:3}}],[{...entry,expectedCriterionPoints:{method:1}}]])assert.throws(()=>evaluatePracticeDataset({...practiceEvaluationFixture,cases}));
 const one=evaluatePracticeDataset({...practiceEvaluationFixture,cases:[entry]});assert.equal(one.twoCourseCoverage,false);
});
test("unexpected deferral stays in criterion denominator and invalidates score error coverage",()=>{
 const copy=structuredClone(practiceEvaluationFixture);copy.cases[0].response={...copy.cases[0].response,rubricVersion:"old"};
 const result=evaluatePracticeDataset(copy);assert.equal(result.matched,2);assert.equal(result.failures[0].kind,"unexpected_deferral");assert.equal(result.criterionAgreement,0.5);assert.equal(result.meanAbsoluteScoreError,null);
});

test("different aliases for one actual course do not establish two-course coverage",()=>{
 const source=practiceEvaluationFixture.cases[0];
 const result=evaluatePracticeDataset({...practiceEvaluationFixture,cases:[source,{...source,id:"other-id",courseKey:"other-alias"}]});
 assert.equal(result.courseCount,1);assert.equal(result.twoCourseCoverage,false);
});
