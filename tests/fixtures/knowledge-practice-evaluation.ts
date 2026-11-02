import { packageFixture } from "./knowledge-practice.ts";
const packet=packageFixture();
const response={requestId:"73c95144-43af-4cc9-989f-d35a7ea00b82",rubricVersion:"rubric-v1",itemVersion:"item-v1",answers:[{criterionId:"method",value:"method-b"},{criterionId:"value",value:8,unit:"N"}]};
export const practiceEvaluationFixture={format:"practice-evaluation-v1",provenance:"synthetic",reviewReference:"fictional-review-only",authorizationReference:"fictional-no-real-course-data",cases:[
 {id:"full-credit",courseKey:"fictional-a",packet,response,expectedCriterionPoints:{method:1,value:3}},
 {id:"partial-credit",courseKey:"fictional-b",packet:{...packet,rubric:{...packet.rubric,courseId:"fixture-course-b"}},response:{...response,answers:[{criterionId:"method",value:"method-b"}]},expectedCriterionPoints:{method:1,value:0}},
 {id:"stale-version",courseKey:"fictional-b",packet:{...packet,rubric:{...packet.rubric,courseId:"fixture-course-b"}},response:{...response,rubricVersion:"old"},expectedDeferredReason:"stale_version"},
]};
