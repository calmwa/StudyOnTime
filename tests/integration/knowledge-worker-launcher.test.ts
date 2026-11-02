import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
const exec = promisify(execFile);
test("local knowledge worker rejects missing/relative CLI and unknown arguments before starting services", async () => {
  for (const [binary,args] of [["",[]],["relative-inngest",[]],["/nonexistent-inngest",["--live"]]] as [string,string[]][]) {
    await assert.rejects(exec(process.execPath,["--import",path.resolve("node_modules/tsx/dist/loader.mjs"),path.resolve("scripts/check-knowledge-worker.ts"),...args],{env:{NODE_ENV:"test",PATH:process.env.PATH,STUDY_INNGEST_CLI:binary,OPENAI_API_KEY:"PRIVATE-CANARY",DATABASE_URL:"PRIVATE-DATABASE"},timeout:5000}),error=>{
      const result=error as Error & {code:number;stdout:string;stderr:string};
      assert.equal(result.code,1);assert.doesNotMatch(result.stdout+result.stderr,/PRIVATE-CANARY|PRIVATE-DATABASE/);return true;
    });
  }
});
