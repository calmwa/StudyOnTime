import test from "node:test";
import assert from "node:assert/strict";
import { createShowcaseTimings } from "./fixtures/showcase-timing.ts";

test("showcase timing preserves failures without leaking their content and emits a final report once", async () => {
  const lines: string[] = [], timings = createShowcaseTimings("coursework", line => lines.push(line));
  const failure = new Error("PRIVATE_QUESTION_AND_KEY_SENTINEL");
  await assert.rejects(timings.measure("tutoring", async () => { throw failure; }), error => error === failure);
  assert.equal(await timings.measure("cleanup", async () => 42), 42);
  timings.finish(); timings.finish();
  assert.equal(lines.length, 1); assert.match(lines[0], /^SHOWCASE_TIMING /);
  assert.doesNotMatch(lines[0], /PRIVATE_QUESTION_AND_KEY_SENTINEL|error|stack|question|key/);
  const report = JSON.parse(lines[0].slice("SHOWCASE_TIMING ".length));
  assert.equal(report.format, "showcase-timing-v1"); assert.equal(report.scenario, "coursework");
  assert.deepEqual(report.stages.map((row: { stage: string; status: string }) => [row.stage, row.status]), [["tutoring", "failed"], ["cleanup", "passed"]]);
  for (const row of [report.total, ...report.stages]) for (const metric of ["elapsedMs", "cpuUserMs", "cpuSystemMs"]) assert.ok(Number.isFinite(row[metric]) && row[metric] >= 0);
});

test("showcase timing rejects untrusted labels and marks unfinished phases failed", () => {
  const lines: string[] = [], timings = createShowcaseTimings("practice", line => lines.push(line));
  timings.begin("imports");
  assert.throws(() => timings.begin("PRIVATE_SOURCE_ID" as never), /Unknown showcase timing stage/);
  timings.finish();
  assert.doesNotMatch(lines[0], /PRIVATE_SOURCE_ID/);
  const report = JSON.parse(lines[0].slice("SHOWCASE_TIMING ".length));
  assert.equal(report.stages[0].stage, "imports"); assert.equal(report.stages[0].status, "failed");
  assert.throws(() => createShowcaseTimings("PRIVATE_STUDENT_ID" as never, () => {}), /Unknown showcase timing scenario/);
});
