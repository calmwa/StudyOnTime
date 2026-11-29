import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { EventEmitter } from "node:events";

type Stage = { name: string; args: string[]; timeout: number };
type Runtime = {
  now?: () => number;
  spawn?: (...args: unknown[]) => EventEmitter & { kill: (signal: string) => boolean };
  setTimeout?: (callback: () => void, milliseconds: number) => number;
  clearTimeout?: (id: number | undefined) => void;
  setInterval?: (callback: () => void, milliseconds: number) => number;
  clearInterval?: (id: number | undefined) => void;
  log?: (line: string) => void;
};
type Report = { status: string; elapsedMs: number; timeoutMs: number; timedOut: boolean; timerFired: boolean;
  deadlineExceeded: boolean; overrunMs: number; maxTimerDelayMs: number; cpuUserMs: number; cpuSystemMs: number };
const require = createRequire(import.meta.url);
const { runStage } = require("../scripts/check-ci.cjs") as {
  runStage: (stage: Stage, directory: string, env: Record<string, string>, runtime?: Runtime) => Promise<void>;
};

function fixture() {
  let clock = 0, nextId = 1;
  const signals: string[] = [], lines: string[] = [];
  const timers = new Map<number, { callback: () => void; milliseconds: number }>();
  const intervals = new Map<number, () => void>();
  const child = Object.assign(new EventEmitter(), { kill: (signal: string) => { signals.push(signal); return true; } });
  const runtime: Runtime = {
    now: () => clock, spawn: () => child, log: line => lines.push(line),
    setTimeout: (callback, milliseconds) => { const id = nextId++; timers.set(id, { callback, milliseconds }); return id; },
    clearTimeout: id => { if (id !== undefined) timers.delete(id); },
    setInterval: callback => { const id = nextId++; intervals.set(id, callback); return id; },
    clearInterval: id => { if (id !== undefined) intervals.delete(id); },
  };
  return { child, runtime, signals, lines, timers, intervals, advance: (value: number) => { clock = value; },
    start: () => runStage({ name: "unit", args: ["PRIVATE_COMMAND"], timeout: 1000 }, "/PRIVATE_DIRECTORY", { SECRET: "PRIVATE_ENV" }, runtime),
    report: () => { assert.equal(lines.length, 1); assert.doesNotMatch(lines[0], /PRIVATE_|SECRET/); return JSON.parse(lines[0].slice("CI_CHECK ".length)) as Report; },
  };
}

test("CI rejects a late zero exit even when the deadline callback has not been dispatched", async () => {
  const f = fixture(), result = f.start();
  f.advance(1250); f.child.emit("close", 0);
  await assert.rejects(result, /unit failed \(time limit\)/);
  const report = f.report();
  assert.equal(report.status, "failed"); assert.equal(report.timedOut, true);
  assert.equal(report.timerFired, false); assert.equal(report.deadlineExceeded, true);
  assert.equal(report.elapsedMs, 1250); assert.equal(report.timeoutMs, 1000); assert.equal(report.overrunMs, 250);
  assert.equal(report.maxTimerDelayMs, 250);
  assert.equal(f.timers.size, 0); assert.equal(f.intervals.size, 0);
});

test("CI preserves timely success and treats the exact deadline as expired", async () => {
  for (const elapsed of [999, 1000]) {
    const f = fixture(), result = f.start(); f.advance(elapsed); f.child.emit("close", 0);
    if (elapsed < 1000) await result; else await assert.rejects(result, /time limit/);
    const report = f.report();
    assert.equal(report.status, elapsed < 1000 ? "passed" : "failed");
    assert.equal(report.deadlineExceeded, elapsed >= 1000); assert.equal(report.timerFired, false);
    assert.ok(f.signals.includes("SIGKILL"), "owned descendants are cleaned after child close");
  }
});

test("CI dispatches TERM then forced cleanup and never converts timed out work into success", async () => {
  const f = fixture(), result = f.start();
  f.advance(1000); f.timers.get(1)!.callback();
  assert.equal(f.signals[0], "SIGTERM");
  const force = [...f.timers.values()].find(timer => timer !== f.timers.get(1))!;
  f.advance(2000); force.callback(); assert.equal(f.signals[1], "SIGKILL");
  f.child.emit("close", 0); await assert.rejects(result, /time limit/);
  const report = f.report(); assert.equal(report.timerFired, true); assert.equal(report.timedOut, true);
  assert.equal(f.timers.size, 0); assert.equal(f.intervals.size, 0);
});

test("CI preserves failed exits and reports an error-close race only once without private error details", async () => {
  const exit = fixture(), failed = exit.start(); exit.advance(10); exit.child.emit("close", 2);
  await assert.rejects(failed, /^Error: unit failed$/);
  assert.equal(exit.report().timedOut, false);
  const spawn = fixture(), errored = spawn.start();
  spawn.child.emit("error", new Error("PRIVATE_PROVIDER_AND_COMMAND_ERROR")); spawn.child.emit("close", 0);
  await assert.rejects(errored, /unit failed \(could not start\)/);
  const report = spawn.report(); assert.equal(report.status, "failed"); assert.equal(report.timedOut, false);
  for (const metric of [report.cpuUserMs, report.cpuSystemMs, report.maxTimerDelayMs]) assert.ok(Number.isFinite(metric) && metric >= 0);
  assert.equal(spawn.timers.size, 0); assert.equal(spawn.intervals.size, 0);
});

test("CI refuses untrusted diagnostic labels or invalid deadlines before spawning", async () => {
  for (const stage of [{ name: "PRIVATE_SOURCE_ID", args: [], timeout: 1000 }, { name: "unit", args: [], timeout: 0 }]) {
    const f = fixture(); let spawned = false; f.runtime.spawn = () => { spawned = true; return f.child; };
    await assert.rejects(runStage(stage, "/fixture", {}, f.runtime), /Invalid verification stage/);
    assert.equal(spawned, false); assert.deepEqual(f.lines, []);
  }
});

test("CI stage completion works with a real disposable offline child", async () => {
  const lines: string[] = [];
  await runStage({ name: "unit", args: ["-e", "process.exit(0)"], timeout: 5000 }, process.cwd(), {}, { log: line => lines.push(line) });
  assert.equal(lines.length, 1);
  const report = JSON.parse(lines[0].slice("CI_CHECK ".length)) as Report;
  assert.equal(report.status, "passed"); assert.equal(report.timedOut, false); assert.equal(report.deadlineExceeded, false);
  assert.ok(report.elapsedMs < report.timeoutMs);
});
