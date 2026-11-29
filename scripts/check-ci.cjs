/** Local/CI verification in a fresh source/dependency copy, without app env files. */
const fs = require("node:fs");
const path = require("node:path");
const { tmpdir } = require("node:os");
const { spawn } = require("node:child_process");
const { performance } = require("node:perf_hooks");

const MODES = ["--checks", "--build", "--browser-active", "--browser-off"];
const INPUTS = ["app", "components", "lib", "tests", "scripts", "prisma", "public", "tooling", "package.json", "package-lock.json", "tsconfig.json", "next-env.d.ts", "next.config.js", "proxy.ts", "postcss.config.js", "postcss.config.mjs", "tailwind.config.js", "tailwind.config.ts", "eslint.config.mjs", "playwright.local.config.ts", ".nvmrc"];
function assertMode(mode) { if (!MODES.includes(mode)) throw new Error("Choose exactly one verification mode"); }

function copyInputs(root, destination) {
  const privateNames = new Set([".git", ".local-test", ".vercel", ".cache", ".mysql-data", "uploads", "test-results", "playwright-report", "node_modules"]);
  const allowed = source => {
    const name = path.basename(source);
    return !name.startsWith(".env") && !name.startsWith(".next") && !privateNames.has(name) && !fs.lstatSync(source).isSymbolicLink();
  };
  for (const name of INPUTS) {
    const source = path.join(root, name);
    if (fs.existsSync(source)) fs.cpSync(source, path.join(destination, name), { recursive: true, filter: allowed, mode: fs.constants.COPYFILE_FICLONE });
  }
}

function preserveFailures(root, directory, mode) {
  assertMode(mode);
  const names = ["test-results", "playwright-report"].filter(name => fs.existsSync(path.join(directory, name)) && !fs.lstatSync(path.join(directory, name)).isSymbolicLink());
  if (!names.length) return;
  const local = path.join(root, ".local-test");
  fs.mkdirSync(local, { recursive: true });
  if (fs.realpathSync(local) !== path.join(fs.realpathSync(root), ".local-test")) throw new Error("Private artifact directory must not escape the project");
  const output = fs.mkdtempSync(path.join(local, `ci-${mode.slice(2)}-failure-`));
  try {
    for (const name of names) fs.cpSync(path.join(directory, name), path.join(output, name), { recursive: true,
      filter: source => !fs.lstatSync(source).isSymbolicLink(), mode: fs.constants.COPYFILE_FICLONE });
    return output;
  } catch (error) { fs.rmSync(output, { recursive: true, force: true }); throw error; }
}

function ciEnvironment(mode, directory, inherited = process.env) {
  assertMode(mode);
  const env = Object.fromEntries(["HOME", "PATH"].filter(key => inherited[key]).map(key => [key, inherited[key]]));
  env.PATH = [path.dirname(process.execPath), env.PATH].filter(Boolean).join(path.delimiter);
  const active = mode !== "--browser-off";
  return { ...env, CI: "true", NODE_ENV: mode === "--build" ? "production" : "test", TMPDIR: directory,
    DATABASE_URL: mode === "--build" ? "mysql://compile:compile@127.0.0.1:1/compile_only" : "", DIRECT_URL: "", SHADOW_DATABASE_URL: "",
    SQLITE_PATH: path.join(directory, "fixture.sqlite"), AUTH_DEV_USER_ID: "", AUTH_SESSION_SECRET: "ci-fixture-session-secret-longer-than-thirty-two-characters",
    ENCRYPTION_SECRET: "ci-fixture-encryption-secret-longer-than-thirty-two-characters", STORAGE_PROVIDER: "local",
    AI_PROVIDER: "ollama", OLLAMA_BASE_URL: "http://127.0.0.1:1", OLLAMA_MODEL: "fixture-offline",
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "", CLERK_SECRET_KEY: "", CLERK_JWT_KEY: "",
    NEXT_PUBLIC_STUDY_BUDDY_ENABLED: String(active), KNOWLEDGE_MIRROR_ENABLED: String(active),
    KNOWLEDGE_PRACTICE_OWNER_ID: active ? "local-browser-student" : "", STUDY_WEB_RESEARCH_ENABLED: "false",
    STUDY_IMPORTS_ENABLED: "false", STUDY_SEMANTIC_ENABLED: "false", BACKGROUND_SYNC_ENABLED: "false",
    INNGEST_EVENT_KEY: "", INNGEST_SIGNING_KEY: "", NEXT_TELEMETRY_DISABLED: "1", CHECKPOINT_DISABLE: "1", PRISMA_HIDE_UPDATE_MESSAGE: "1",
    LOCAL_BROWSER_PORT: mode === "--browser-off" ? "3203" : "3202" };
}

function stagesForMode(mode, directory) {
  assertMode(mode);
  const next = path.join(directory, "node_modules/next/dist/bin/next");
  const tests = folder => fs.readdirSync(path.join(directory, folder)).filter(file => file.endsWith(".test.ts")).sort().map(file => path.join(folder, file));
  if (mode === "--checks") return [
    { name: "route-types", args: [next, "typegen"], timeout: 120000 },
    { name: "types", args: [path.join(directory, "node_modules/typescript/bin/tsc"), "--noEmit", "--incremental", "false"], timeout: 120000 },
    { name: "lint", args: [path.join(directory, "node_modules/eslint/bin/eslint.js"), "."], timeout: 120000 },
    { name: "unit", args: ["--experimental-strip-types", "--test", "--test-concurrency=2", ...tests("tests")], timeout: 120000 },
    { name: "sqlite-integration", args: ["--import", path.join(directory, "node_modules/tsx/dist/loader.mjs"), "--test", "--test-concurrency=2", ...tests("tests/integration")], timeout: 300000 },
  ];
  if (mode === "--build") return [
    { name: "client-generation", args: [path.join(directory, "node_modules/prisma/build/index.js"), "generate", "--schema", "prisma/schema.prisma"], timeout: 120000 },
    { name: "compile", args: [next, "build", "--webpack"], timeout: 300000 },
  ];
  const files = mode === "--browser-off" ? ["ai-release.spec.ts"] : fs.readdirSync(path.join(directory, "tests/browser")).filter(file => file.endsWith(".spec.ts") && file !== "ai-release.spec.ts").sort();
  return [{ name: mode.slice(2), args: [path.join(directory, "node_modules/@playwright/test/cli.js"), "test", "--config=playwright.local.config.ts", ...files], timeout: 600000 }];
}

async function runStage(stage, directory, env, runtime = {}) {
  // Hooks are internal verification seams, never CLI/application options. Stage
  // diagnostics accept only static labels and numbers, not commands or content.
  const labels = ["route-types", "types", "lint", "unit", "sqlite-integration", "client-generation", "compile", "browser-active", "browser-off"];
  if (!labels.includes(stage.name) || !Number.isFinite(stage.timeout) || stage.timeout <= 0) throw new Error("Invalid verification stage");
  const now = runtime.now || (() => performance.now()), startChild = runtime.spawn || spawn;
  const schedule = runtime.setTimeout || setTimeout, cancel = runtime.clearTimeout || clearTimeout;
  const every = runtime.setInterval || setInterval, cancelEvery = runtime.clearInterval || clearInterval;
  const report = runtime.log || (line => console.log(line));
  const started = now(), cpuStarted = process.cpuUsage(), grouped = process.platform !== "win32";
  await new Promise((resolve, reject) => {
    let child, timer, force, heartbeat, timerFired = false, finished = false, lastTick = started, maxTimerDelayMs = 0;
    const stop = signal => { try { if (grouped && child?.pid) process.kill(-child.pid, signal); else child?.kill(signal); } catch { /* Owned child group already exited. */ } };
    const finish = (code, spawnError = false) => {
      if (finished) return;
      finished = true;
      cancel(timer); cancel(force); cancelEvery(heartbeat); stop("SIGKILL");
      const elapsed = Math.max(0, now() - started), deadlineExceeded = elapsed >= stage.timeout;
      // A suspended host or delayed event loop may deliver close before the
      // watchdog callback. Successful exit alone cannot waive the deadline.
      const timedOut = timerFired || deadlineExceeded;
      maxTimerDelayMs = Math.max(maxTimerDelayMs, now() - lastTick - 1000, 0);
      const cpu = process.cpuUsage(cpuStarted), status = code === 0 && !spawnError && !timedOut ? "passed" : "failed";
      report("CI_CHECK " + JSON.stringify({ stage: stage.name, status, elapsedMs: Math.round(elapsed), timeoutMs: stage.timeout,
        timedOut, timerFired, deadlineExceeded, overrunMs: Math.max(0, Math.round(elapsed - stage.timeout)),
        maxTimerDelayMs: Math.round(maxTimerDelayMs), cpuUserMs: Math.round(cpu.user / 1000), cpuSystemMs: Math.round(cpu.system / 1000) }));
      if (status === "passed") resolve();
      else reject(new Error(`${stage.name} failed${timedOut ? " (time limit)" : spawnError ? " (could not start)" : ""}`));
    };
    try { child = startChild(process.execPath, stage.args, { cwd: directory, env, stdio: runtime.stdio || "inherit", detached: grouped }); }
    catch { finish(null, true); return; }
    child.once("error", () => finish(null, true));
    child.once("close", code => finish(code));
    timer = schedule(() => {
      if (finished) return;
      timerFired = true; stop("SIGTERM"); force = schedule(() => stop("SIGKILL"), 1000);
    }, stage.timeout);
    heartbeat = every(() => { const tick = now(); maxTimerDelayMs = Math.max(maxTimerDelayMs, tick - lastTick - 1000, 0); lastTick = tick; }, 1000);
    heartbeat?.unref?.();
  });
}

async function main() {
  const args = process.argv.slice(2), [major, minor] = process.versions.node.split(".").map(Number);
  if (args.length !== 1 || !MODES.includes(args[0]) || major !== 22 || minor < 13) throw new Error("Use Node >=22.13 <23 and one of --checks, --build, --browser-active, --browser-off. No account, service or target arguments are accepted.");
  const mode = args[0], root = path.resolve(__dirname, ".."), directory = fs.mkdtempSync(path.join(tmpdir(), "studyontime-ci-"));
  const started = performance.now();
  try {
    copyInputs(root, directory);
    fs.cpSync(path.join(root, "node_modules"), path.join(directory, "node_modules"), { recursive: true, verbatimSymlinks: true, mode: fs.constants.COPYFILE_FICLONE });
    console.log("CI_CHECK " + JSON.stringify({ stage: "isolated-copy", mode, status: "passed", elapsedMs: Math.round(performance.now() - started) }));
    const env = ciEnvironment(mode, directory);
    for (const stage of stagesForMode(mode, directory)) await runStage(stage, directory, env);
  } catch (error) {
    try {
      const output = preserveFailures(root, directory, mode);
      if (output) console.log("CI_CHECK " + JSON.stringify({ stage: "failure-artifacts", directory: path.relative(root, output) }));
    } catch { console.error("Failure artifacts could not be preserved; the original test failure is reported below."); }
    throw error;
  } finally { fs.rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}

module.exports = { ciEnvironment, copyInputs, stagesForMode, preserveFailures, runStage };
if (require.main === module) main().catch(error => { console.error(`Isolated verification failed: ${error.message}`); process.exitCode = 1; });
