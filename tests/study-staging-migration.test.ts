import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

test("staging migration rejects conflicting targets before invoking Docker", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "staging-migration-guard-"));
  const script = path.resolve("scripts/db-migrate.cjs");
  const run = (...flags: string[]) => spawnSync(process.execPath, [script,"--study-staging",...flags], {cwd:directory,env:{PATH:process.env.PATH,NODE_ENV:"test",DOCKER_BINARY:"must-not-run"},encoding:"utf8"});
  try {
    writeFileSync(path.join(directory,".env.study-staging.local"),'STUDY_STAGING=true\nDATABASE_URL="mysql://test:fixture@db.example:3306/live?sslaccept=strict"\n');
    writeFileSync(path.join(directory,".env.production.local"),'DATABASE_URL="mysql://different:fixture@db.example/live?sslaccept=strict"\n');
    let result = run(); assert.notEqual(result.status,0);assert.match(result.stderr,/matches an existing environment/);assert.doesNotMatch(result.stdout,/Docker/);
    result = run("--production");assert.notEqual(result.status,0);assert.match(result.stderr,/not both/);
    writeFileSync(path.join(directory,".env.study-staging.local"),'DATABASE_URL="mysql://test:fixture@staging.example/test"\n');
    result = run();assert.notEqual(result.status,0);assert.match(result.stderr,/marker\/database missing/);
  } finally {rmSync(directory,{recursive:true,force:true});}
});
