import { createHash } from "node:crypto";
import { assessKnowledgePractice } from "./knowledge-mirror-assessment.ts";
import { preparePracticePackage } from "./knowledge-mirror-practice-package.ts";
interface EvaluationCase {id:string;courseKey:string;packet:unknown;response:unknown;expectedCriterionPoints?:Record<string,number>;expectedDeferredReason?:string}
interface Dataset {format:"practice-evaluation-v1";provenance:"synthetic"|"human_reviewed";reviewReference:string;authorizationReference:string;cases:EvaluationCase[]}
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==="object"&&!Array.isArray(value);
const identifier=(value:unknown):value is string=>typeof value==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,190}$/.test(value);
const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
export function evaluatePracticeDataset(input:unknown) {
 if(!object(input)||Object.keys(input).sort().join()!=="authorizationReference,cases,format,provenance,reviewReference"||input.format!=="practice-evaluation-v1"||!["synthetic","human_reviewed"].includes(String(input.provenance))||!identifier(input.reviewReference)||!identifier(input.authorizationReference)||!Array.isArray(input.cases)||input.cases.length<1||input.cases.length>200)throw new Error("Invalid evaluation dataset");
 const dataset=input as unknown as Dataset,seen=new Set<string>(),courses=new Set<string>(),failures:{caseHash:string;kind:string}[]=[];
 let matched=0,scored=0,deferred=0,criterionCount=0,criterionMatched=0,scoreError=0,numericScored=0;
 for(const entry of dataset.cases) {
  if(!object(entry)||!identifier(entry.id)||!identifier(entry.courseKey)||seen.has(entry.id))throw new Error("Invalid evaluation case");
  const keys=Object.keys(entry).sort().join();
  if(keys!=="courseKey,expectedCriterionPoints,id,packet,response"&&keys!=="courseKey,expectedDeferredReason,id,packet,response")throw new Error("Invalid evaluation labels");
  seen.add(entry.id);
  const packet=preparePracticePackage(entry.packet),rubric=packet.rubric,criteria=rubric.criteria as {id:string;points:number;evidenceId:string;conceptId:string}[];
  courses.add(String(rubric.courseId));
  if(entry.expectedCriterionPoints) {
   const labels=entry.expectedCriterionPoints;
   if(!object(labels)||Object.keys(labels).sort().join()!==criteria.map(item=>item.id).sort().join()||criteria.some(item=>typeof labels[item.id]!=="number"||!Number.isFinite(labels[item.id])||labels[item.id]<0||labels[item.id]>item.points))throw new Error("Invalid criterion labels");
   criterionCount+=criteria.length;
  }else if(!["invalid_rubric","unreviewed_rubric","scope_unavailable","stale_version","invalid_response"].includes(String(entry.expectedDeferredReason)))throw new Error("Invalid deferral label");
  const result=assessKnowledgePractice(rubric,entry.response,{userId:String(rubric.userId),courseId:String(rubric.courseId),assignmentId:String(rubric.assignmentId),itemId:String(rubric.itemId),itemVersion:String(rubric.itemVersion),evidence:criteria.map(item=>({id:item.evidenceId,conceptId:item.conceptId}))});
  let agree=false;
  if(result.status==="deferred") {deferred++;agree=result.reason===entry.expectedDeferredReason;}
  else {
   scored++;
   if(entry.expectedCriterionPoints) {
    const labels=entry.expectedCriterionPoints;
    const agreements=result.criteria.map(item=>item.earnedPoints===labels[item.criterionId]);
    numericScored++;criterionMatched+=agreements.filter(Boolean).length;
    agree=agreements.every(Boolean);
    const expected=Object.values(labels).reduce((sum,value)=>sum+value,0)/result.possiblePoints;scoreError+=Math.abs(result.score-expected);
   }
  }
  if(agree)matched++;else failures.push({caseHash:hash(entry.id),kind:result.status==="deferred"?"unexpected_deferral":entry.expectedDeferredReason?"unexpected_score":"score_disagreement"});
 }
 const numericCases=dataset.cases.filter(entry=>entry.expectedCriterionPoints).length;
 return {format:"practice-evaluation-report-v1",datasetFingerprint:hash(input),provenance:dataset.provenance,humanReviewClaimed:dataset.provenance==="human_reviewed",reviewAuthorityVerified:false,authorizationVerified:false,cases:dataset.cases.length,courseCount:courses.size,twoCourseCoverage:courses.size>=2,matched,scored,deferred,caseAgreement:matched/dataset.cases.length,criterionAgreement:criterionCount?criterionMatched/criterionCount:null,meanAbsoluteScoreError:numericCases&&numericScored===numericCases?scoreError/numericCases:null,failures,providerCalls:0,masteryUpdates:0,releaseApproved:false};
}
