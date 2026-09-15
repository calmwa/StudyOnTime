import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

test("only production Vercel builds migrate and a failed migration blocks the build", () => {
  const run = (environment: string, status: number) => spawnSync(process.execPath, ["-e", `
    require('node:child_process').spawnSync = (_command, args) => {
      if (!args.includes('migrate') || !args.includes('deploy')) throw new Error('Unexpected migration action');
      console.log('MIGRATION_ATTEMPT');
      return {status:${status},stderr:'P3009 fixture failure with private connection detail'};
    };
    require('./scripts/deploy-production-db.cjs');
  `], { encoding: "utf8", env: { ...process.env, VERCEL_ENV: environment } });
  for (const environment of ["", "preview", "development"]) {
    const result = run(environment, 1);
    assert.equal(result.status, 0); assert.doesNotMatch(result.stdout, /MIGRATION_ATTEMPT/);
  }
  assert.equal(run("production", 0).status, 0);
  const failed = run("production", 1);
  assert.equal(failed.status, 1); assert.match(failed.stderr, /P3009/);
  assert.doesNotMatch(failed.stderr, /private connection detail/);
});
