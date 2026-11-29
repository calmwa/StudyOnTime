import test from "node:test";
import assert from "node:assert/strict";
import { projectStudentPracticeWork, STUDENT_WORK_CONTEXT_LIMITS } from "../lib/student-practice-context.ts";
import type { PracticeWorkView } from "../lib/knowledge-practice-work-contract.ts";

const criteria = [{ criterionId: "method", conceptId: "concept", evidenceId: "evidence" }];
const view = (): PracticeWorkView => ({ revision: 4, revisions: [{ revision: 3, recordedAt: "2026-11-26T12:00:00Z" }], current: {
  steps: [{ criterionId: "method", text: "I used the outer derivative." }], assistance: "assisted", helpKinds: ["materials"],
  previousAttemptId: "a".repeat(64), previousAttemptUnavailable: false,
  authorship: "student_report_after_submission", recordedAt: "2026-11-27T12:00:00Z",
} });

test("work projection retains current report provenance without recovering old or linked work", () => {
  const input = view(), before = structuredClone(input), result = projectStudentPracticeWork(input, criteria)!;
  assert.equal(result.revision, 4); assert.equal(result.authorship, "student_report_after_submission");
  assert.equal(result.assistance, "assisted"); assert.deepEqual(result.helpKinds, ["materials"]);
  assert.equal(result.followUp, "reported_earlier_same_course");
  assert.equal(result.steps[0].conceptId, "concept"); assert.equal(result.steps[0].evidenceId, "evidence");
  assert.doesNotMatch(JSON.stringify(result), /aaaaaaaa|2026-11-26|revisions/);
  assert.deepEqual(input, before);
  input.current!.previousAttemptId = null; input.current!.previousAttemptUnavailable = true;
  assert.equal(projectStudentPracticeWork(input, criteria)!.followUp, "unavailable");
  assert.equal(projectStudentPracticeWork({ ...input, current: null }, criteria), null);
  assert.equal(projectStudentPracticeWork(undefined, criteria), null);
});

test("work projection filters unknown criteria and bounds normalized excerpts with explicit truncation", () => {
  const input = view(); input.current!.steps = [
    { criterionId: "foreign", text: "EXCLUDED_STEP" },
    ...Array.from({ length: 8 }, () => ({ criterionId: "method", text: `First\n\t${"x".repeat(400)}` })),
  ];
  const result = projectStudentPracticeWork(input, criteria)!;
  assert.equal(result.steps.length, STUDENT_WORK_CONTEXT_LIMITS.steps);
  assert.ok(result.steps.every(step => step.text.length === STUDENT_WORK_CONTEXT_LIMITS.stepCharacters && step.truncated && !step.text.includes("\n")));
  assert.equal(result.truncated, true); assert.doesNotMatch(JSON.stringify(result), /EXCLUDED_STEP/);
});
