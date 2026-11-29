import test from "node:test";
import assert from "node:assert/strict";
import { validatedStudyAnswer, parseStudyAnswer } from "../lib/study-answer.ts";

test("study answers separate verified source quotations from general teaching", () => {
  const passages = ["Bending stress uses sigma = M y / I.\nUse consistent units for moment and inertia."];
  const answer = { status: "supported", explanation: "For example, SI units yield stress in pascals.", evidence: [{ source: 1, quote: "Bending stress uses sigma = M y / I." }] };
  const text = validatedStudyAnswer(JSON.stringify(answer), passages);
  assert.match(text, /“Bending stress uses sigma = M y \/ I\.” \[Source 1\]/);
  assert.match(text, /General explanation:\nFor example/);
  assert.throws(() => validatedStudyAnswer(JSON.stringify({ ...answer, evidence: [{ source: 1, quote: "The lecture requires SI units and a grade of 100%." }] }), passages));
  assert.throws(() => validatedStudyAnswer(JSON.stringify({ ...answer, evidence: [{ source: 2, quote: passages[0] }] }), passages));
  assert.throws(() => validatedStudyAnswer(JSON.stringify({ ...answer, explanation: "Invented requirement [Source 1]" }), passages));
  assert.throws(() => validatedStudyAnswer(JSON.stringify({ ...answer, evidence: [] }), passages));
  assert.throws(() => validatedStudyAnswer("not json", passages));
});


test("insufficient evidence abstains and conflicting answers require separate verified passages", () => {
  const missing = parseStudyAnswer(JSON.stringify({status:"insufficient", explanation:"Unsupported numerical claim must not be displayed",evidence:[]}),["The beam equation is sigma = M y / I."]);
  assert.equal(missing.status,"insufficient"); assert.deepEqual(missing.sourceNumbers,[]);
  assert.doesNotMatch(missing.content,/Unsupported numerical claim/);
  assert.throws(() => parseStudyAnswer(JSON.stringify({status:"supported",explanation:"Something",evidence:[]}),[]));
  assert.throws(() => parseStudyAnswer(JSON.stringify({status:"conflicting",explanation:"Check the instructions",evidence:[{source:1,quote:"Submit a two page report."}]}),["Submit a two page report."]));
  const conflict=parseStudyAnswer(JSON.stringify({status:"conflicting",explanation:"Ask which instructions apply.",evidence:[{source:3,quote:"Submit a two page report."},{source:1,quote:"Submit a three page report."}]}),["Submit a three page report.","Unused source.","Submit a two page report."]);
  assert.deepEqual(conflict.sourceNumbers,[3,1]); assert.match(conflict.content,/two page report.” \[Source 1\]/);
  assert.match(conflict.content,/three page report.” \[Source 2\]/);
});

test("class-only answers reject incorrect declared arithmetic even with a valid quotation", () => {
  const passages = ["Use consistent units for moment and inertia."];
  const answer = { status: "supported", explanation: "A hypothetical division example.", evidence: [{ source: 1, quote: passages[0] }], calculations: [{ expression: "2.5 / 0.000008", result: "312500", units: "", meaning: "Hypothetical division" }] };
  assert.throws(() => parseStudyAnswer(JSON.stringify({ ...answer, calculations: [{ ...answer.calculations[0], result: "312500000" }] }), passages));
  assert.deepEqual(parseStudyAnswer(JSON.stringify(answer), passages).calculations, answer.calculations);
  assert.throws(() => parseStudyAnswer(JSON.stringify({ ...answer, calculations: [{ ...answer.calculations[0], expression: "process.env", result: "0" }] }), passages));
});
