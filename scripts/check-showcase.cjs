/** Disposable controlled rehearsal. Never loads an app env or accepts a target. */
const { spawnSync } = require("node:child_process");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");
const [major, minor] = process.versions.node.split(".").map(Number);
if (process.argv.length !== 2 || major !== 22 || minor < 13) {
  console.error("Use supported Node >=22.13 <23 and no arguments. This command accepts no database, account or hosted target.");
  process.exit(1);
}
const root = path.resolve(__dirname, ".."), sandbox = mkdtempSync(path.join(tmpdir(), "studyontime-showcase-"));
const env = Object.fromEntries(["HOME", "PATH"].filter(key => process.env[key]).map(key => [key, process.env[key]]));
// The PDF worker uses createRequire from cwd; give that resolver only this
// checkout's dependencies while storage and temporary data remain in sandbox.
Object.assign(env, { NODE_ENV: "test", DATABASE_URL: "", TMPDIR: sandbox, NODE_PATH: path.join(root, "node_modules"), TSX_TSCONFIG_PATH: path.join(root, "tsconfig.json") });
try {
  console.log("Controlled showcase: temporary SQLite/storage; fictional content and synthetic attempts; no live Canvas or paid AI.");
  const result = spawnSync(process.execPath, ["--import", require.resolve("tsx"), "--test", "--test-concurrency=1", path.join(root, "tests/integration/showcase-workflow.test.ts"), path.join(root, "tests/integration/showcase-practice.test.ts")], { cwd: sandbox, env, stdio: "inherit", timeout: 120000 });
  process.exitCode = result.status === 0 && !result.error ? 0 : 1;
  if (process.exitCode) console.error("Controlled showcase failed. Review the retained test output; no hosted target was selected.");
} finally { rmSync(sandbox, { recursive: true, force: true }); }
