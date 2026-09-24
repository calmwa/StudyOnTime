import test from "node:test";
import assert from "node:assert/strict";
import { validatedStudyAnswer } from "../lib/study-answer.ts";

test("study answers separate verified source quotations from general teaching", () => {
  const passages = ["Bending stress uses sigma = M y / I.\nUse consistent units for moment and inertia."];
  const answer = { explanation: "For example, SI units yield stress in pascals.", evidence: [{ source: 1, quote: "Bending stress uses sigma = M y / I." }] };
  const text = validatedStudyAnswer(JSON.stringify(answer), passages);
  assert.match(text, /“Bending stress uses sigma = M y \/ I\.” \[Source 1\]/);
  assert.match(text, /General explanation:\nFor example/);
  assert.throws(() => validatedStudyAnswer(JSON.stringify({ ...answer, evidence: [{ source: 1, quote: "The lecture requires SI units and a grade of 100%." }] }), passages));
  assert.throws(() => validatedStudyAnswer(JSON.stringify({ ...answer, evidence: [{ source: 2, quote: passages[0] }] }), passages));
  assert.throws(() => validatedStudyAnswer(JSON.stringify({ ...answer, explanation: "Invented requirement [Source 1]" }), passages));
  assert.throws(() => validatedStudyAnswer(JSON.stringify({ ...answer, evidence: [] }), passages));
  assert.throws(() => validatedStudyAnswer("not json", passages));
});
