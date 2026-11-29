import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync, readdirSync, symlinkSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
type Stage = { name: string; args: string[]; timeout: number };
const { ciEnvironment, copyInputs, stagesForMode, preserveFailures } = require("../scripts/check-ci.cjs") as {
  ciEnvironment: (mode: string, directory: string, inherited?: Record<string, string | undefined>) => NodeJS.ProcessEnv;
  copyInputs: (root: string, destination: string) => void;
  stagesForMode: (mode: string, directory: string) => Stage[];
  preserveFailures: (root: string, snapshot: string, mode: string) => string | undefined;
};
const modes = ["--checks", "--build", "--browser-active", "--browser-off"];

test("isolated CI modes replace inherited account, provider, worker and preload configuration", () => {
  const inherited = { HOME: "/fixture/home", PATH: "/fixture/bin", DATABASE_URL: "mysql://PRIVATE_DB@host.example/production", DIRECT_URL: "PRIVATE_DIRECT", SHADOW_DATABASE_URL: "PRIVATE_SHADOW",
    OPENAI_API_KEY: "PRIVATE_AI", GEMINI_API_KEY: "PRIVATE_GEMINI", S3_ACCESS_KEY_ID: "PRIVATE_S3", S3_SECRET_ACCESS_KEY: "PRIVATE_STORAGE", UPSTASH_VECTOR_REST_TOKEN: "PRIVATE_VECTOR",
    AUTH_DEV_USER_ID: "actual-student", AUTH_SESSION_SECRET: "PRIVATE_SESSION", ENCRYPTION_SECRET: "PRIVATE_ENCRYPTION", CLERK_SECRET_KEY: "PRIVATE_CLERK",
    JOB_WORKER_SECRET: "PRIVATE_WORKER", CRON_SECRET: "PRIVATE_CRON", INNGEST_EVENT_KEY: "PRIVATE_EVENT", INNGEST_SIGNING_KEY: "PRIVATE_SIGNATURE", VERCEL_ENV: "production",
    NODE_OPTIONS: "--require /private/preload.cjs", NODE_PATH: "/private/modules", TSX_TSCONFIG_PATH: "/private/tsconfig.json", HTTP_PROXY: "https://private.proxy", HTTPS_PROXY: "https://private.proxy", ALL_PROXY: "https://private.proxy",
    RUN_MYSQL_TESTS: "1", RUN_STUDY_MYSQL_TESTS: "1", RUN_MYSQL_SYNC_TESTS: "1", BACKGROUND_SYNC_ENABLED: "true", STUDY_IMPORTS_ENABLED: "true", STUDY_SEMANTIC_ENABLED: "true", LOCAL_DEV_MODE: "actual-account" };
  for (const mode of modes) {
    const env = ciEnvironment(mode, "/fixture/sandbox", inherited);
    assert.equal(env.HOME, inherited.HOME); assert.equal(env.PATH, [path.dirname(process.execPath), inherited.PATH].join(path.delimiter));
    assert.doesNotMatch(JSON.stringify(env), /PRIVATE_|actual-student|actual-account|private\.proxy|private\/preload|private\/modules|private\/tsconfig/);
    for (const key of ["VERCEL_ENV", "NODE_OPTIONS", "NODE_PATH", "TSX_TSCONFIG_PATH", "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "RUN_MYSQL_TESTS", "RUN_STUDY_MYSQL_TESTS", "RUN_MYSQL_SYNC_TESTS", "JOB_WORKER_SECRET", "CRON_SECRET", "OPENAI_API_KEY", "GEMINI_API_KEY", "UPSTASH_VECTOR_REST_TOKEN", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY", "LOCAL_DEV_MODE"]) assert.equal(env[key], undefined, `${mode}: ${key}`);
    assert.equal(env.STORAGE_PROVIDER, "local"); assert.equal(env.AI_PROVIDER, "ollama"); assert.equal(env.OLLAMA_BASE_URL, "http://127.0.0.1:1");
    assert.equal(env.DIRECT_URL, ""); assert.equal(env.SHADOW_DATABASE_URL, ""); assert.equal(env.CLERK_SECRET_KEY, ""); assert.equal(env.AUTH_DEV_USER_ID, "");
    assert.equal(env.INNGEST_EVENT_KEY, ""); assert.equal(env.INNGEST_SIGNING_KEY, "");
    for (const key of ["STUDY_IMPORTS_ENABLED", "STUDY_SEMANTIC_ENABLED", "STUDY_WEB_RESEARCH_ENABLED", "BACKGROUND_SYNC_ENABLED"]) assert.equal(env[key], "false");
    assert.equal(env.NEXT_PUBLIC_STUDY_BUDDY_ENABLED, String(mode !== "--browser-off"));
    assert.equal(env.KNOWLEDGE_MIRROR_ENABLED, String(mode !== "--browser-off"));
    assert.equal(env.KNOWLEDGE_PRACTICE_OWNER_ID, mode === "--browser-off" ? "" : "local-browser-student");
    assert.equal(env.TMPDIR, "/fixture/sandbox"); assert.equal(env.SQLITE_PATH, path.join("/fixture/sandbox", "fixture.sqlite"));
    if (mode === "--build") {
      const database = new URL(env.DATABASE_URL!);
      assert.equal(database.protocol, "mysql:"); assert.equal(database.hostname, "127.0.0.1"); assert.equal(database.port, "1"); assert.equal(database.pathname, "/compile_only");
      assert.equal(env.NODE_ENV, "production");
    } else { assert.equal(env.DATABASE_URL, ""); assert.equal(env.NODE_ENV, "test"); }
  }
  assert.throws(() => ciEnvironment("--target", "/fixture/sandbox", inherited), /Choose exactly one/);
});

test("CI subcommands resolve node to the supported runner even when inherited PATH selects another runtime", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "ci-node-runtime-")), hostile = path.join(directory, "host-node");
  try {
    mkdirSync(hostile);
    writeFileSync(path.join(hostile, "node"), "#!/bin/sh\nprintf '%s\\n' 'UNSUPPORTED_INHERITED_NODE'\n", { mode: 0o755 });
    const inherited = { PATH: [hostile, process.env.PATH].filter(Boolean).join(path.delimiter), NODE_OPTIONS: "--require /private/preload.cjs" };
    for (const mode of modes) {
      const env = ciEnvironment(mode, directory, inherited);
      const child = execFileSync("/bin/sh", ["-c", "node -p 'process.execPath'"], { cwd: directory, env, encoding: "utf8", timeout: 5000 }).trim();
      assert.equal(child, process.execPath, `${mode}: nested commands must use the runner's exact Node executable`);
    }
    assert.equal(ciEnvironment("--checks", directory, {}).PATH, path.dirname(process.execPath), "missing inherited PATH still allows the supported Node runtime");
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test("CI copies bounded source inputs while excluding private files, caches, generated output and symlinks", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "ci-copy-")), source = path.join(directory, "source"), destination = path.join(directory, "copy");
  const put = (relative: string, value = "fixture") => { const target = path.join(source, relative); mkdirSync(path.dirname(target), { recursive: true }); writeFileSync(target, value); };
  try {
    mkdirSync(destination);
    const allowed = ["app/page.tsx", "components/Panel.tsx", "lib/context.ts", "scripts/check.cjs", "tests/one.test.ts", "tests/integration/two.test.ts", "tests/browser/active.spec.ts", "tests/browser/other.spec.ts", "tests/browser/ai-release.spec.ts", "prisma/schema.prisma", "public/logo.svg", "package.json", "tsconfig.json", ".nvmrc"];
    const excluded = [".env", ".env.production.local", "docs/private-review.md", ".agents/private.md", ".vercel/project.json", "uploads/private.pdf", ".local-test/private.json", "node_modules/private.js", "lib/.env.local", "app/.next-generated/types.ts", "tests/.cache/private.json", "lib/.mysql-data/private.db", "scripts/uploads/private.pdf", "components/.vercel/private.json", "public/.local-test/private.pdf", "prisma/.git/private.txt", "tests/test-results/private.json", "public/playwright-report/private.html"];
    for (const file of allowed) put(file, file);
    for (const file of excluded) put(file, "PRIVATE_CANARY");
    const outside = path.join(directory, "outside"); mkdirSync(outside); writeFileSync(path.join(outside, "secret.txt"), "PRIVATE_CANARY");
    symlinkSync(path.join(outside, "secret.txt"), path.join(source, "lib/link-file.ts"));
    symlinkSync(outside, path.join(source, "components/link-directory"));
    copyInputs(source, destination);
    for (const file of allowed) assert.equal(readFileSync(path.join(destination, file), "utf8"), file);
    for (const file of [...excluded, "lib/link-file.ts", "components/link-directory"]) assert.equal(existsSync(path.join(destination, file)), false, file);
    assert.deepEqual(readdirSync(outside), ["secret.txt"]);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test("CI stage plans compile directly, preserve controlled coverage and separate active and release-off browsers", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "ci-stages-"));
  try {
    for (const folder of ["tests", "tests/integration", "tests/browser"]) mkdirSync(path.join(directory, folder), { recursive: true });
    for (const file of ["tests/unit.test.ts", "tests/ignore.txt", "tests/integration/scoped.test.ts", "tests/browser/active.spec.ts", "tests/browser/other.spec.ts", "tests/browser/ai-release.spec.ts"]) writeFileSync(path.join(directory, file), "fixture");
    const checks = stagesForMode("--checks", directory), build = stagesForMode("--build", directory);
    assert.deepEqual(checks.map(stage => stage.name), ["route-types", "types", "lint", "unit", "sqlite-integration"]);
    for (const stage of [...checks, ...build]) {
      assert.ok(Number.isFinite(stage.timeout) && stage.timeout > 0);
      assert.ok(stage.args.every(argument => !["npm", "npx", "migrate", "db:deploy"].includes(argument) && !/deploy-production-db|check-hosted-build/.test(argument)), stage.name);
    }
    const compile = build.find(stage => stage.name === "compile")!;
    assert.deepEqual(compile.args, [path.join(directory, "node_modules/next/dist/bin/next"), "build", "--webpack"]);
    assert.ok(build.some(stage => stage.args.includes("generate")));
    assert.ok(checks.find(stage => stage.name === "unit")!.args.includes(path.join("tests", "unit.test.ts")));
    const integration = checks.find(stage => stage.name === "sqlite-integration")!;
    assert.ok(integration.args.includes(path.join("tests/integration", "scoped.test.ts"))); assert.ok(integration.args.includes("--test-concurrency=2"));
    const active = stagesForMode("--browser-active", directory)[0], off = stagesForMode("--browser-off", directory)[0];
    assert.deepEqual(active.args.slice(3), ["active.spec.ts", "other.spec.ts"]);
    assert.deepEqual(off.args.slice(3), ["ai-release.spec.ts"]);
    assert.throws(() => stagesForMode("--unknown", directory), /Choose exactly one/);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test("invalid CI selectors fail before copying inputs, making a sandbox or spawning tools", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "ci-arguments-"));
  try {
    const marker = path.join(directory, "action.log"), guard = path.join(directory, "guard.cjs");
    writeFileSync(guard, `const fs=require("node:fs"),cp=require("node:child_process");const blocked=()=>{fs.appendFileSync(${JSON.stringify(marker)},"unexpected action\\n");throw Error("Unexpected CI mutation or spawn");};fs.mkdtempSync=blocked;fs.cpSync=blocked;cp.spawn=blocked;globalThis.fetch=blocked;`);
    const script = fileURLToPath(new URL("../scripts/check-ci.cjs", import.meta.url));
    for (const args of [[], ["--unknown"], ["--checks", "--build"], ["--target", "PRIVATE_TARGET"]]) {
      assert.throws(() => execFileSync(process.execPath, ["--require", guard, script, ...args], { cwd: directory, env: { PATH: process.env.PATH, NODE_ENV: "test" }, encoding: "utf8", timeout: 5000, stdio: ["ignore", "pipe", "pipe"] }), error => {
        const failure = error as Error & { status?: number; stderr?: string; stdout?: string };
        assert.equal(failure.status, 1); assert.match(failure.stderr || "", /one of --checks, --build, --browser-active, --browser-off/);
        assert.doesNotMatch(`${failure.stdout}${failure.stderr}`, /PRIVATE_TARGET|Unexpected CI mutation/); return true;
      });
    }
    assert.equal(existsSync(marker), false);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test("failed browser diagnostics retain only report inputs in private unique directories without following symlinks", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "ci-failure-artifacts-"));
  const project = path.join(directory, "project"), snapshot = path.join(directory, "snapshot"), outside = path.join(directory, "outside");
  try {
    for (const folder of [project, snapshot, outside, path.join(snapshot, "test-results"), path.join(snapshot, "playwright-report")]) mkdirSync(folder);
    writeFileSync(path.join(snapshot, "test-results/trace.zip"), "original diagnostic", { mode: 0o600 });
    writeFileSync(path.join(snapshot, "playwright-report/index.html"), "fictional browser report", { mode: 0o600 });
    writeFileSync(path.join(snapshot, ".env"), "PRIVATE_ACCOUNT_CANARY");
    writeFileSync(path.join(snapshot, "unrelated.txt"), "PRIVATE_UNRELATED_CANARY");
    writeFileSync(path.join(outside, "private.txt"), "PRIVATE_SYMLINK_CANARY");
    symlinkSync(path.join(outside, "private.txt"), path.join(snapshot, "test-results/linked-secret.txt"));
    symlinkSync(outside, path.join(snapshot, "playwright-report/linked-directory"));

    const first = preserveFailures(project, snapshot, "--browser-active")!;
    assert.equal(path.dirname(first), path.join(project, ".local-test"));
    assert.match(path.basename(first), /^ci-browser-active-failure-/);
    assert.equal(statSync(first).mode & 0o777, 0o700);
    assert.deepEqual(readdirSync(first).sort(), ["playwright-report", "test-results"]);
    assert.equal(readFileSync(path.join(first, "test-results/trace.zip"), "utf8"), "original diagnostic");
    assert.equal(statSync(path.join(first, "test-results/trace.zip")).mode & 0o777, 0o600);
    assert.equal(readFileSync(path.join(first, "playwright-report/index.html"), "utf8"), "fictional browser report");
    for (const relative of [".env", "unrelated.txt", "test-results/linked-secret.txt", "playwright-report/linked-directory"]) assert.equal(existsSync(path.join(first, relative)), false, relative);

    writeFileSync(path.join(snapshot, "test-results/trace.zip"), "later diagnostic");
    const second = preserveFailures(project, snapshot, "--browser-active")!;
    assert.notEqual(first, second);
    assert.equal(readFileSync(path.join(first, "test-results/trace.zip"), "utf8"), "original diagnostic", "existing failure evidence stays unchanged");
    assert.equal(readFileSync(path.join(second, "test-results/trace.zip"), "utf8"), "later diagnostic");
    const off = preserveFailures(project, snapshot, "--browser-off")!;
    assert.match(path.basename(off), /^ci-browser-off-failure-/);
    assert.equal(statSync(off).mode & 0o777, 0o700);

    const escaped = path.join(directory, "escaped-project"); mkdirSync(escaped);
    symlinkSync(outside, path.join(escaped, ".local-test"));
    assert.throws(() => preserveFailures(escaped, snapshot, "--browser-active"), /must not escape/);
    assert.deepEqual(readdirSync(outside), ["private.txt"]);
    assert.equal(readFileSync(path.join(outside, "private.txt"), "utf8"), "PRIVATE_SYMLINK_CANARY");
    assert.throws(() => preserveFailures(project, snapshot, "--unknown"), /Choose exactly one/);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
