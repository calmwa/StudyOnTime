import test from "node:test";
import assert from "node:assert/strict";
import { parsePracticeWork, parsePracticeWorkMutation } from "../lib/knowledge-practice-work-contract.ts";
const work = { steps: [{ criterionId: "force", text: " I multiplied mass by acceleration. " }], assistance: "assisted", helpKinds: ["materials", "ai"], previousAttemptId: null };
test("authored work is bounded, explicit and never a scoring or authority payload", () => {
  assert.deepEqual(parsePracticeWork(work), { ...work, steps: [{ criterionId: "force", text: "I multiplied mass by acceleration." }], helpKinds: ["ai", "materials"] });
  for (const input of [null, [], { ...work, assistance: ["unknown"], helpKinds: [] }, { ...work, verified: true }, { ...work, steps: Array(9).fill(work.steps[0]) }, { ...work, steps: [{ criterionId: "force", text: "x".repeat(601) }] }, { ...work, steps: [{ criterionId: "force", text: "\u0000text" }] }, { ...work, steps: [{ criterionId: "force", text: " " }] }, { ...work, assistance: "independent" }, { ...work, helpKinds: [] }, { ...work, helpKinds: ["ai", "ai"] }, { ...work, previousAttemptId: "foreign-path" }]) assert.equal(parsePracticeWork(input), null);
  assert.ok(parsePracticeWork({ steps: [], assistance: "unknown", helpKinds: [], previousAttemptId: null }));
});
test("work mutation identities and optimistic revisions exclude client-supplied provenance", () => {
  const base = { attemptId: "a".repeat(64), requestId: "9a57fbec-a025-4bf0-a71a-3583442c6755", revision: 0 };
  assert.ok(parsePracticeWorkMutation({ ...base, action: "save", work }));
  assert.ok(parsePracticeWorkMutation({ ...base, action: "delete" }));
  for (const input of [{ ...base, action: "save", work, author: "instructor" }, { ...base, action: "delete", work }, { ...base, action: "save", work, revision: -1 }, { ...base, action: "save", work, revision: 0.5 }, { ...base, action: "save", work, requestId: "reused" }, { ...base, action: "clear" }]) assert.equal(parsePracticeWorkMutation(input), null);
});
