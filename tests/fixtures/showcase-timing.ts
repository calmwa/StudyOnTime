import { performance } from "node:perf_hooks";

const stages = ["imports", "fixture_init", "database_init", "canvas_sync", "upload_pdf", "tutoring", "follow_up", "source_access", "extraction", "practice_profile", "handoff", "planner", "withdrawal", "cleanup"] as const;
type Stage = typeof stages[number];
type Scenario = "coursework" | "practice";
type Status = "passed" | "failed";
const sample = () => ({ elapsed: performance.now(), cpu: process.cpuUsage() });
const round = (value: number) => Math.round(Math.max(0, value) * 1000) / 1000;
function delta(start: ReturnType<typeof sample>) {
  const cpu = process.cpuUsage(start.cpu);
  return { elapsedMs: round(performance.now() - start.elapsed), cpuUserMs: round(cpu.user / 1000), cpuSystemMs: round(cpu.system / 1000) };
}

/** Test-only diagnostic. Labels are static; no IDs, source/question text, keys,
 * error messages or provider metadata can enter this report. CPU covers this
 * process, not loader child processes. Elapsed/CPU gaps do not prove suspension. */
export function createShowcaseTimings(scenario: Scenario, emit: (line: string) => void) {
  if (!["coursework", "practice"].includes(scenario)) throw new Error("Unknown showcase timing scenario");
  const started = sample();
  const records: ({ stage: Stage; status: Status } & ReturnType<typeof delta>)[] = [];
  let active: { stage: Stage; started: ReturnType<typeof sample> } | undefined, finished = false;
  const end = (status: Status) => {
    if (!["passed", "failed"].includes(status)) throw new Error("Unknown showcase timing status");
    if (!active) return;
    records.push({ stage: active.stage, status, ...delta(active.started) });
    active = undefined;
  };
  return {
    begin(stage: Stage) {
      if (!stages.includes(stage)) throw new Error("Unknown showcase timing stage");
      if (finished) throw new Error("Showcase timing already finished");
      end("passed"); active = { stage, started: sample() };
    },
    end,
    async measure<T>(stage: Stage, operation: () => Promise<T>): Promise<T> {
      this.begin(stage);
      let passed = false;
      try { const value = await operation(); passed = true; return value; }
      finally { end(passed ? "passed" : "failed"); }
    },
    finish() {
      if (finished) return;
      // A phase still active when the test's after hook runs did not complete.
      end("failed"); finished = true;
      emit("SHOWCASE_TIMING " + JSON.stringify({ format: "showcase-timing-v1", scenario, total: delta(started), stages: records }));
    },
  };
}
