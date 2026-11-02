import type { AssessmentScope } from "../../lib/knowledge-mirror-assessment";
/** Fictional rubric; never seeded into a student account. */
export const assessmentScope: AssessmentScope = { userId: "fixture-student", courseId: "fixture-course", assignmentId: "fixture-assignment", itemId: "fixture-item", itemVersion: "item-v1", evidence: [{ id: "evidence-a", conceptId: "concept-a" },{ id: "evidence-b", conceptId: "concept-b" }] };
export const assessmentRubric = {
  id: "fixture-rubric", version: "rubric-v1", itemId: "fixture-item", itemVersion: "item-v1", userId: "fixture-student", courseId: "fixture-course", assignmentId: "fixture-assignment", reviewStatus: "reviewed",
  criteria: [
    { id: "method", outcomeId: "reasoning", conceptId: "concept-a", evidenceId: "evidence-a", points: 1, rule: { kind: "choice", options: ["method-a","method-b"], correct: "method-b" } },
    { id: "value", outcomeId: "calculation", conceptId: "concept-b", evidenceId: "evidence-b", points: 3, rule: { kind: "numeric", expected: 8, absoluteTolerance: 0.125, unit: "N" } },
  ],
};
export const assessmentResponse = {
  requestId: "73c95144-43af-4cc9-989f-d35a7ea00b82", rubricVersion: "rubric-v1", itemVersion: "item-v1",
  answers: [{ criterionId: "method", value: "method-b" },{ criterionId: "value", value: 8, unit: "N" }],
};
export function assessmentCases() {
  return [
    {name:"full credit",rubric:assessmentRubric,response:assessmentResponse,scope:assessmentScope,score:1},
    {name:"partial credit",rubric:assessmentRubric,response:{...assessmentResponse,answers:[{criterionId:"method",value:"method-b"},{criterionId:"value",value:4,unit:"N"}]},scope:assessmentScope,score:0.25},
    {name:"all incorrect",rubric:assessmentRubric,response:{...assessmentResponse,answers:[{criterionId:"method",value:"method-a"},{criterionId:"value",value:4,unit:"N"}]},scope:assessmentScope,score:0},
    {name:"wrong units",rubric:assessmentRubric,response:{...assessmentResponse,answers:[{criterionId:"value",value:8,unit:"n"}]},scope:assessmentScope,score:0},
    {name:"tolerance boundary",rubric:assessmentRubric,response:{...assessmentResponse,answers:[{criterionId:"method",value:"method-b"},{criterionId:"value",value:8.125,unit:" N "}]},scope:assessmentScope,score:1},
    {name:"unanswered criterion",rubric:assessmentRubric,response:{...assessmentResponse,answers:[{criterionId:"value",value:8,unit:"N"}]},scope:assessmentScope,score:0.75},
    {name:"unreviewed key",rubric:{...assessmentRubric,reviewStatus:"unreviewed"},response:assessmentResponse,scope:assessmentScope,reason:"unreviewed_rubric"},
    {name:"stale item",rubric:assessmentRubric,response:{...assessmentResponse,itemVersion:"old"},scope:assessmentScope,reason:"stale_version"},
    {name:"stale rubric",rubric:assessmentRubric,response:{...assessmentResponse,rubricVersion:"old"},scope:assessmentScope,reason:"stale_version"},
    {name:"withdrawn source",rubric:assessmentRubric,response:assessmentResponse,scope:{...assessmentScope,evidence:[]},reason:"scope_unavailable"},
    {name:"foreign actor",rubric:assessmentRubric,response:assessmentResponse,scope:{...assessmentScope,userId:"other"},reason:"scope_unavailable"},
    {name:"fabricated score",rubric:assessmentRubric,response:{...assessmentResponse,score:1,verified:true},scope:assessmentScope,reason:"invalid_response"},
    {name:"duplicate response",rubric:assessmentRubric,response:{...assessmentResponse,answers:[assessmentResponse.answers[0],assessmentResponse.answers[0]]},scope:assessmentScope,reason:"invalid_response"},
    {name:"unknown criterion",rubric:assessmentRubric,response:{...assessmentResponse,answers:[{criterionId:"foreign",value:"method-b"}]},scope:assessmentScope,reason:"invalid_response"},
    {name:"unsupported free text",rubric:{...assessmentRubric,criteria:[{...assessmentRubric.criteria[0],rule:{kind:"llm",answer:"anything"}}]},response:assessmentResponse,scope:assessmentScope,reason:"invalid_rubric"},
  ];
}
