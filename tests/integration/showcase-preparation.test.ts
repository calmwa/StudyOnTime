import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, readdir, rm, stat, symlink, writeFile, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractDocumentText } from "../../lib/document-extract";
import { showcasePractice } from "../fixtures/showcase-practice";

const root = fileURLToPath(new URL("../../", import.meta.url));
const prepare = path.join(root, "scripts/prepare-showcase.ts"), launcher = path.join(root, "scripts/check-showcase.cjs");
const loader = path.join(root, "node_modules/tsx/dist/loader.mjs"), config = path.join(root, "tsconfig.json");
const files = ["REHEARSAL.md", "answer-review.md", "assignment.md", "drafts.json", "questions.md", "review.json", "source.pdf"];
const normalize = (text: string) => text.replace(/\s+/g, " ").trim();
const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
async function exists(file: string) { try { await access(file); return true; } catch { return false; } }

/** Fail if an offline child attempts service access. The CJS launcher can also
 * block spawning; preparation's tsx compiler may legitimately start esbuild.
 * The marker catches attempted calls even if their exceptions get swallowed. */
async function guard(directory: string, blockProcesses = false) {
  const marker = path.join(directory, "unexpected-service-or-process.txt"), file = path.join(directory, "offline-guard.cjs");
  await writeFile(file, `const fs = require("node:fs"), path = require("node:path");
const blocked = label => () => { fs.appendFileSync(${JSON.stringify(marker)}, label + "\\n"); throw new Error("Offline CLI attempted a service or child process"); };
globalThis.fetch = blocked("fetch");
for (const [name, methods] of [["net", ["connect", "createConnection"]], ["tls", ["connect"]], ["http", ["request", "get"]], ["https", ["request", "get"]], ...${blockProcesses ? '[["child_process", ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"]]]' : "[]"}]) {
  const module = require("node:" + name); for (const method of methods) {
    const original = module[method];
    module[method] = function (...args) {
      const ipc = typeof args[0] === "string" ? args[0] : args[0]?.path;
      if (name === "net" && typeof ipc === "string" && ipc.startsWith(${JSON.stringify(directory + path.sep)})) return original.apply(this, args);
      return blocked(name + "." + method)();
    };
  }
}
`, { mode: 0o600 });
  return { file, marker };
}

function run(cwd: string, script: string, args: string[], guardFile: string, temporary: string) {
  return new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(process.execPath, ["--require", guardFile, ...(script.endsWith(".ts") ? ["--import", loader] : []), script, ...args], {
      cwd,
      env: { PATH: process.env.PATH, NODE_ENV: "test", DATABASE_URL: "", TMPDIR: temporary, TSX_TSCONFIG_PATH: config },
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 15000,
    });
    let stdout = "", stderr = "";
    child.stdout.on("data", chunk => { stdout += chunk; }); child.stderr.on("data", chunk => { stderr += chunk; });
    child.on("error", reject); child.on("close", code => resolve({ code, stdout, stderr }));
  });
}

test("offline showcase preparation exports protected pending-review material with accurate physical PDF references", async t => {
  const directory = await mkdtemp(path.join(tmpdir(), "showcase-preparation-"));
  const offline = await guard(directory);
  t.mock.method(globalThis, "fetch", async () => { throw new Error("PDF extraction must remain offline"); });
  try {
    // This is a dummy trap, never a real connection. The CLI must not load it.
    const envText = "DATABASE_URL=mysql://fixture:fixture@127.0.0.1:1/not_a_live_database\nOPENAI_API_KEY=PRIVATE_ENV_SENTINEL\n";
    await writeFile(path.join(directory, ".env"), envText, { mode: 0o600 });
    const result = await run(directory, prepare, ["--out-dir", ".local-test/review-bundle"], offline.file, directory);
    assert.equal(result.code, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), { synthetic: true, draftItems: 6, sourcePages: 5, humanReviewed: 0, approval: "pending", applicationWrites: 0, providerCalls: 0 });
    assert.doesNotMatch(result.stdout + result.stderr, /PRIVATE_ENV_SENTINEL|expectedEarnedPoints|expectedOptionId|workedSolution/);
    const bundle = path.join(directory, ".local-test/review-bundle");
    assert.deepEqual((await readdir(bundle)).sort(), files);
    assert.equal((await stat(bundle)).mode & 0o777, 0o700);
    for (const file of files) assert.equal((await stat(path.join(bundle, file))).mode & 0o777, 0o600);

    const pdf = await readFile(path.join(bundle, "source.pdf")); assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
    const review = JSON.parse(await readFile(path.join(bundle, "review.json"), "utf8"));
    assert.equal(review.synthetic, true); assert.equal(review.approval, "pending"); assert.equal(review.humanReviewed, 0);
    assert.equal(review.applicationWrites, 0); assert.equal(review.providerCalls, 0); assert.equal(review.releaseApproved, false);
    assert.deepEqual(review.source, { file: "source.pdf", sha256: sha256(pdf), physicalPages: 5 });
    assert.equal(review.items.length, showcasePractice.items.length);
    for (const item of review.items) { assert.equal(item.status, "pending_human_review"); assert.equal(item.reviewer, null); assert.equal(item.decision, null); }
    const extracted = await extractDocumentText(pdf, "source.pdf", "application/pdf");
    assert.equal(extracted.pages?.length, 5);
    assert.deepEqual(extracted.pages?.map(page => page.pageNumber), [1, 2, 3, 4, 5]);
    for (const concept of showcasePractice.concepts) assert.ok(normalize(extracted.pages![concept.page - 1].text).includes(normalize(concept.quote)), `concept evidence belongs on physical page ${concept.page}`);
    for (const item of showcasePractice.items) assert.ok(normalize(extracted.pages![item.page - 1].text).includes(normalize(item.quote)), `item ${item.id} quote belongs on its declared physical page`);

    const questions = await readFile(path.join(bundle, "questions.md"), "utf8"), answers = await readFile(path.join(bundle, "answer-review.md"), "utf8");
    assert.match(questions, /Human review and target approval are pending/);
    assert.doesNotMatch(questions, /expectedEarnedPoints|expectedPossiblePoints|expectedOptionId|absoluteTolerance|workedSolution|Proposed mechanical expectations|"criterionId"/);
    assert.match(answers, /Proposed mechanical expectations/); assert.match(answers, /Reviewer: \[pending\]/);
    for (const item of showcasePractice.items) {
      assert.ok(questions.includes(item.title));
      for (const criterion of item.criteria) assert.ok(questions.includes(criterion.prompt));
      for (const step of item.workedSolution) assert.ok(answers.includes(step));
      for (const vector of item.vectors) assert.ok(answers.includes(`${vector.expectedEarnedPoints}/${vector.expectedPossiblePoints} points for ${JSON.stringify(vector.answers)}`));
    }
    const drafts = JSON.parse(await readFile(path.join(bundle, "drafts.json"), "utf8"));
    assert.equal(drafts.synthetic, true); assert.equal(drafts.reviewStatus, "pending_human_review");
    assert.equal(drafts.items.length, 6); assert.equal(drafts.rubric, undefined); assert.equal(drafts.approvalId, undefined);
    assert.equal(await readFile(path.join(directory, ".env"), "utf8"), envText);
    assert.equal(await exists(offline.marker), false, `preparation cannot contact services${await exists(offline.marker) ? ": " + await readFile(offline.marker, "utf8") : ""}`);
    assert.equal(await exists(path.join(directory, "uploads")), false);
    assert.ok((await readdir(directory)).every(file => !/\.(?:sqlite|db)(?:-|$)/.test(file)), "no application database was created");

    const before = await Promise.all(files.map(file => readFile(path.join(bundle, file))));
    assert.equal((await run(directory, prepare, ["--out-dir", ".local-test/review-bundle"], offline.file, directory)).code, 1, "an existing review bundle must not be overwritten");
    assert.deepEqual(await Promise.all(files.map(file => readFile(path.join(bundle, file)))), before);
    for (const target of ["outside", ".local-test/../outside", ".local-test", ".local-test/missing-parent/bundle"]) {
      assert.equal((await run(directory, prepare, ["--out-dir", target], offline.file, directory)).code, 1, `reject ${target}`);
    }
    assert.equal(await exists(path.join(directory, "outside")), false);
    assert.equal(await exists(path.join(directory, ".local-test/missing-parent")), false);

    const external = path.join(directory, "external"); await mkdir(external); await writeFile(path.join(external, "keep.txt"), "unchanged");
    await symlink(external, path.join(directory, ".local-test/escape"));
    assert.equal((await run(directory, prepare, ["--out-dir", ".local-test/escape/bundle"], offline.file, directory)).code, 1);
    assert.deepEqual(await readdir(external), ["keep.txt"]); assert.equal(await readFile(path.join(external, "keep.txt"), "utf8"), "unchanged");
    const rootLink = path.join(directory, "root-link-fixture"); await mkdir(rootLink); await symlink(external, path.join(rootLink, ".local-test"));
    assert.equal((await run(rootLink, prepare, ["--out-dir", ".local-test/bundle"], offline.file, directory)).code, 1, "the private root itself cannot be a symlink");
    assert.deepEqual(await readdir(external), ["keep.txt"]);
    assert.equal(await exists(offline.marker), false);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("controlled showcase launcher rejects target arguments before starting its sandbox or child rehearsal", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "showcase-launcher-"));
  try {
    const offline = await guard(directory, true), temporary = path.join(directory, "temporary"); await mkdir(temporary);
    await writeFile(path.join(temporary, "keep.txt"), "unchanged");
    const result = await run(directory, launcher, ["--target", "https://fixture.invalid"], offline.file, temporary);
    assert.equal(result.code, 1);
    assert.match(result.stderr, /no arguments/); assert.doesNotMatch(result.stdout, /Controlled showcase:/);
    assert.equal(await exists(offline.marker), false, "invalid arguments cannot spawn the rehearsal");
    assert.deepEqual(await readdir(temporary), ["keep.txt"], "invalid arguments cannot create a sandbox");
    assert.equal(await readFile(path.join(temporary, "keep.txt"), "utf8"), "unchanged");
  } finally { await rm(directory, { recursive: true, force: true }); }
});
