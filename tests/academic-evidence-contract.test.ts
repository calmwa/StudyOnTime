import test from "node:test";
import assert from "node:assert/strict";
import { parseCanvasAcademicEvidence, validAcademicSnapshot } from "../lib/academic-evidence-contract.ts";

const scope = { courseId:41,assignmentId:71,domain:"https://canvas.example.edu" };
const assignment = { id:71,course_id:41,name:"Fictional chain rule",points_possible:10,rubric:[{id:"method",description:"Explain the method",points:2}] };
const submission = () => ({ assignment_id:71,user_id:501,attempt:2,assignment_visible:true,workflow_state:"graded",grade_matches_current_submission:true,score:8,
  posted_at:"2026-11-20T12:00:00Z",graded_at:"2026-11-20T11:00:00Z",grader_id:99,body:"PRIVATE_SUBMISSION_BODY",attachments:[{url:"PRIVATE_ATTACHMENT"}],quiz_answers:"PRIVATE_QUIZ_KEY",
  submission_comments:[{id:1,author_id:99,author_name:"Fictional grader",comment:"Check the inner derivative.",created_at:"2026-11-20T10:00:00Z",edited_at:"2026-11-20T11:00:00Z"}],rubric_assessment:{method:{points:1,comments:"Show the inner step."}} });
test("academic parser keeps own visible original provenance while omitting submission/quiz/attachment data",()=>{
  const parsed=parseCanvasAcademicEvidence({id:501},assignment,submission(),scope)!;
  assert.equal(parsed.grade.score,8);assert.equal(parsed.grade.state,"posted_current");assert.equal(parsed.comments[0].authorRelation,"grader");
  assert.equal(parsed.comments[0].editedAt,"2026-11-20T11:00:00.000Z");assert.equal(parsed.rubric[0].label,"Explain the method");
  assert.equal(validAcademicSnapshot(parsed),true);assert.doesNotMatch(JSON.stringify(parsed),/PRIVATE_|attachments|quiz_answers|"body"/);
  for(const changes of [{user_id:777},{assignment_id:99},{assignment_visible:false}])assert.equal(parseCanvasAcademicEvidence({id:501},assignment,{...submission(),...changes},scope),null);
});
test("unposted, resubmitted and excused grades never become numeric learning results",()=>{
  const zero=parseCanvasAcademicEvidence({id:501},{...assignment,points_possible:null},{...submission(),score:0},scope)!;
  assert.equal(zero.grade.score,0);assert.equal(zero.grade.possible,null);
  for(const changes of [{posted_at:null},{grade_matches_current_submission:false},{excused:true}]){
    const parsed=parseCanvasAcademicEvidence({id:501},assignment,{...submission(),...changes},scope)!;
    assert.equal(parsed.grade.score,null);assert.deepEqual(parsed.rubric,[]);
  }
  const own=submission();own.submission_comments[0].author_id=501;
  assert.equal(parseCanvasAcademicEvidence({id:501},assignment,own,scope)!.comments[0].authorRelation,"self");
  own.submission_comments[0].author_id=123;assert.equal(parseCanvasAcademicEvidence({id:501},assignment,own,scope)!.comments[0].authorRelation,"unconfirmed");
});
test("missing feedback remains unknown; long original excerpts report their bounds",()=>{
  const missing={...submission(),submission_comments:undefined,rubric_assessment:undefined};
  const parsed=parseCanvasAcademicEvidence({id:501},assignment,missing,scope)!;assert.equal(parsed.commentsReturned,false);assert.equal(parsed.rubricReturned,false);
  const long=submission();long.submission_comments=Array.from({length:15},(_,index)=>({...long.submission_comments[0],id:index+1,comment:"x".repeat(2000)}));
  const bounded=parseCanvasAcademicEvidence({id:501},assignment,long,scope)!;assert.equal(bounded.comments.length,10);assert.equal(bounded.comments[0].text.length,1200);assert.equal(bounded.truncated,true);
  assert.equal(parseCanvasAcademicEvidence({id:501},assignment,{...submission(),score:Infinity},scope),null);
  const duplicate=submission();duplicate.submission_comments.push({...duplicate.submission_comments[0]});
  assert.equal(parseCanvasAcademicEvidence({id:501},assignment,duplicate,scope),null);
});
