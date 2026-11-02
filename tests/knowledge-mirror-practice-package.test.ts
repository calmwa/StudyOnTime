import test from "node:test";
import assert from "node:assert/strict";
import { preparePracticePackage,publicPracticePresentation } from "../lib/knowledge-mirror-practice-package.ts";
import { packageFixture } from "./fixtures/knowledge-practice.ts";
test("prepared practice separates complete prompts from private scoring rules",()=>{
 const packet=packageFixture(),before=structuredClone(packet);
 assert.deepEqual(preparePracticePackage(packet),packet);
 const visible=publicPracticePresentation(packet);
 assert.equal(visible.questions.length,2);assert.equal(visible.questions[0].options?.[1].label,"Second method");
 assert.doesNotMatch(JSON.stringify(visible),/"correct"|"expected"|absoluteTolerance|fixture-review|fixture-student/);
 assert.deepEqual(packet,before);
});
test("authoring rejects incomplete, injected, unreviewed or mismatched presentations",()=>{
 const packet=packageFixture();
 for(const value of [{...packet,rubric:{...packet.rubric,reviewStatus:"unreviewed"}},{...packet,presentation:{...packet.presentation,prompts:[]}},{...packet,presentation:{...packet.presentation,prompts:[packet.presentation.prompts[0],packet.presentation.prompts[0]]}},{...packet,presentation:{...packet.presentation,prompts:[{...packet.presentation.prompts[0],correct:"method-b"},packet.presentation.prompts[1]]}},{...packet,review:{...packet.review,reviewedAt:"2026-02-30T00:00:00.000Z"}}])assert.throws(()=>preparePracticePackage(value));
 const bad=packageFixture();bad.presentation.prompts[0].options![0].id="foreign";assert.throws(()=>preparePracticePackage(bad));
});
