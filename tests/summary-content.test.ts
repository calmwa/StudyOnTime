import test from "node:test";
import assert from "node:assert/strict";
import { parseBrief } from "../lib/summary-content.ts";
const sources = [{ title: "Assignment", text: "Submit code and a PDF report. Late work requires approval.", url: null }];
const brief = { summary: "Submit your code and report.", checklist: ["Code", "PDF report"], evidence: [{ source: 1, quote: "Submit code and a PDF report." }] };

test("briefs validate source evidence and preserve deliverable checklists", () => {
  assert.deepEqual(parseBrief(JSON.stringify(brief),sources,"assignment"),brief);
  for (const invalid of [
    { ...brief, evidence: [{ source: 2, quote: sources[0].text }] },
    { ...brief, evidence: [{ source: 1, quote: "Late work always receives full credit." }] },
    { ...brief, evidence: [null] },
    { ...brief, summary: "x".repeat(651) },
    { ...brief, checklist: [null] },
    { ...brief, evidence: [] },
  ]) assert.throws(() => parseBrief(JSON.stringify(invalid),sources,"assignment"));
  assert.throws(() => parseBrief(JSON.stringify(brief),sources,"policy"));
});
