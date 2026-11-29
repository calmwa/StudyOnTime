import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const execute = promisify(execFile);
const root = fileURLToPath(new URL("../../", import.meta.url));
const loader = path.join(root, "node_modules/tsx/dist/loader.mjs"), fixture = path.join(root, "tests/integration/workflows.test.ts");

test("legacy MySQL fixture does not read account env files while skipped or before rejecting an unsafe target", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "legacy-mysql-guard-"));
  const envText = "DATABASE_URL=mysql://PRIVATE_ACCOUNT_SECRET@db.example.com/production\n";
  const guard = path.join(directory, "env-guard.cjs"), marker = path.join(directory, "blocked-action.log");
  try {
    await writeFile(path.join(directory, ".env"), envText, { mode: 0o600 });
    await writeFile(guard, `const fs=require("node:fs"),path=require("node:path");
const block=label=>{fs.appendFileSync(${JSON.stringify(marker)},label+"\\n");throw Error("Forbidden fixture action");};
const read=fs.readFileSync;fs.readFileSync=function(file,...args){if(typeof file==="string"&&path.basename(file).startsWith(".env"))return block("env read");return read.call(this,file,...args);};
globalThis.fetch=()=>block("provider request");
for(const name of ["net","tls"]){const mod=require("node:"+name);for(const key of name==="net"?["connect","createConnection"]:["connect"]){const original=mod[key];mod[key]=function(...args){const ipc=typeof args[0]==="string"?args[0]:args[0]?.path;if(name==="net"&&typeof ipc==="string"&&ipc.startsWith(${JSON.stringify(directory + path.sep)}))return original.apply(this,args);return block("network connection");};}}
`, { mode: 0o600 });
    const run = (extra: Record<string, string>) => execute(process.execPath, ["--require", guard, "--import", loader, "--test", fixture], {
      cwd: directory, timeout: 20000,
      env: { PATH: process.env.PATH, NODE_ENV: "test", DATABASE_URL: "", TMPDIR: directory, TSX_TSCONFIG_PATH: path.join(root, "tsconfig.json"), ...extra },
    });
    const skipped = await run({}); assert.match(skipped.stdout, /# skipped 1/);
    for (const database of ["mysql://fixture:PRIVATE_CONNECTION_SECRET@db.example.com/production", "mysql://fixture:PRIVATE_CONNECTION_SECRET@127.0.0.1/working_account", "not-a-database-url"]) {
      await assert.rejects(run({ RUN_MYSQL_TESTS: "1", DATABASE_URL: database }), error => {
        const result = error as Error & { stdout?: string; stderr?: string; code?: number };
        assert.equal(result.code, 1);
        const output = `${result.stdout || ""}${result.stderr || ""}`;
        assert.match(output, /Legacy MySQL checks require the disposable loopback/);
        assert.doesNotMatch(output, /PRIVATE_ACCOUNT_SECRET|PRIVATE_CONNECTION_SECRET|Forbidden fixture action/);
        return true;
      });
    }
    await assert.rejects(readFile(marker), { code: "ENOENT" });
    assert.equal(await readFile(path.join(directory, ".env"), "utf8"), envText);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("MySQL harness rejects combined or unknown suite selectors before provisioning", async () => {
  const script = path.join(root, "scripts/check-study-mysql.cjs");
  for (const args of [["--legacy", "--canvas"], ["--target", "mysql://PRIVATE_CONNECTION_SECRET@db.example.com/production"]]) {
    await assert.rejects(execute(process.execPath, [script, ...args], { cwd: root, timeout: 5000, env: { PATH: process.env.PATH, NODE_ENV: "test" } }), error => {
      const result = error as Error & { stdout?: string; stderr?: string; code?: number };
      assert.equal(result.code, 1); assert.match(result.stderr || "", /Usage: check-study-mysql.cjs/);
      assert.doesNotMatch(`${result.stdout}${result.stderr}`, /PRIVATE_CONNECTION_SECRET|Starting disposable/);
      return true;
    });
  }
});
