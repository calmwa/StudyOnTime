import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm, stat, symlink, readdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { bindingFixture } from "../fixtures/knowledge-practice-binding";
const script = path.resolve("scripts/prepare-bound-knowledge-practice.ts"), tsx = path.resolve("node_modules/tsx/dist/loader.mjs");
function run(cwd: string, args: string[]) {
  return new Promise<{ code: number | null; stdout: string; stderr: string }>(resolve => {
    const child = spawn(process.execPath, ["--import", tsx, script, ...args], { cwd, env: { PATH: process.env.PATH, NODE_ENV: "test" } });
    let stdout = "", stderr = "";
    child.stdout.on("data", data => { stdout += data; }); child.stderr.on("data", data => { stderr += data; });
    child.on("close", code => resolve({ code, stdout, stderr }));
  });
}
test("offline binding CLI creates separate protected packages and retains blocked entries", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "practice-bindings-"));
  try {
    const fixture = bindingFixture(), missing = structuredClone(fixture); missing.snapshot.evidence = [];
    const input = { format: "practice-binding-batch-v1", entries: [fixture, missing] };
    await writeFile(path.join(directory, "input.json"), JSON.stringify(input));
    const args = ["--input", "input.json", "--out-dir", ".local-test/bundle"];
    const result = await run(directory, args); assert.equal(result.code, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), { ready: 1, blocked: 1, applicationWrites: 0, providerCalls: 0, approval: "pending" });
    assert.doesNotMatch(result.stdout + result.stderr, /Force|fixture-student|fictional-key-review|"correct"/);
    const bundle = path.join(directory, ".local-test/bundle");
    assert.equal((await stat(bundle)).mode & 0o777, 0o700);
    const manifest = JSON.parse(await readFile(path.join(bundle, "manifest.json"), "utf8"));
    assert.equal(manifest.entries[1].reason, "supporting_evidence_missing"); assert.equal(manifest.reviewAuthorityVerified, false); assert.equal(manifest.releaseApproved, false);
    for (const file of await readdir(bundle)) assert.equal((await stat(path.join(bundle, file))).mode & 0o777, 0o600);
    const packet = await readFile(path.join(bundle, "package-1.json"), "utf8");
    assert.equal(JSON.parse(packet).review.approvalId, undefined);
    assert.equal((await run(directory, args)).code, 1, "existing bundle must never be overwritten");
    assert.equal(await readFile(path.join(bundle, "package-1.json"), "utf8"), packet);
    assert.equal((await run(directory, ["--input", "input.json", "--out-dir", "outside"])).code, 1);
    await mkdir(path.join(directory, "external")); await symlink(path.join(directory, "external"), path.join(directory, ".local-test/escape"));
    assert.equal((await run(directory, ["--input", "input.json", "--out-dir", ".local-test/escape/bundle"])).code, 1);
    assert.deepEqual(await readdir(path.join(directory, "external")), []);
    await writeFile(path.join(directory, "bad.json"), '{"PRIVATE INPUT":"PRIVATE KEY"');
    const invalid = await run(directory, ["--input", "bad.json", "--out-dir", ".local-test/invalid"]);
    assert.equal(invalid.code, 1); assert.doesNotMatch(invalid.stdout + invalid.stderr, /PRIVATE/);
    await writeFile(path.join(directory, "large.json"), "x".repeat(2000001));
    assert.equal((await run(directory, ["--input", "large.json", "--out-dir", ".local-test/large"])).code, 1);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
