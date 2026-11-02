import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, mkdir, rm, stat, symlink } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
const script = path.resolve("scripts/check-knowledge-mirror.ts");
const tsx = path.resolve("node_modules/tsx/dist/loader.mjs");
function run(cwd: string, args: string[]) {
  return new Promise<{code: number | null; stdout: string; stderr: string}>(resolve => {
    // No inherited keys, account settings, provider URLs or database credentials.
    const child = spawn(process.execPath, ["--import", tsx, script, ...args], {cwd,env:{PATH:process.env.PATH,NODE_ENV:"test"}});
    let stdout="",stderr="";
    child.stdout.on("data",data=>{stdout+=data;}); child.stderr.on("data",data=>{stderr+=data;});
    child.on("close",code=>resolve({code,stdout,stderr}));
  });
}
test("offline evaluator writes private aggregate reports, retains failed attempts and rejects unsafe input/output", async () => {
  const directory = await mkdtemp(path.join(tmpdir(),"km-eval-"));
  try {
    const reportPath = path.join(directory,".local-test","report.json");
    const result=await run(directory,["--out",".local-test/report.json"]); assert.equal(result.code,0,result.stderr);
    const report=JSON.parse(await readFile(reportPath,"utf8"));
    assert.equal(report.caseCount,10); assert.equal(report.attemptCount,11); assert.equal(report.courseCount,2);
    assert.equal(report.relationErrors.direction,1); assert.equal(report.relationErrors.type,1); assert.equal(report.identity.merges,1);
    assert.equal(report.statuses.invalid_output,1); assert.equal(report.statuses.stale_source,1); assert.equal(report.statuses.provider_failed,1);
    assert.equal(report.recordedCost.totalMicros,null); assert.equal(report.releaseDecision,"not_evaluated");
    assert.doesNotMatch(result.stdout,/Chain rule|Backpropagation|Force|Mass|fictional-calculus/);
    assert.equal((await stat(reportPath)).mode & 0o777,0o600);
    const outside=await run(directory,["--out",path.join(directory,"outside.json")]); assert.equal(outside.code,1);
    await writeFile(path.join(directory,"bad.json"),'{"PRIVATE DOCUMENT TEXT":"PRIVATE TOKEN"');
    const bad=await run(directory,["--input",path.join(directory,"bad.json")]); assert.equal(bad.code,1); assert.doesNotMatch(bad.stdout+bad.stderr,/PRIVATE/);
    await writeFile(path.join(directory,"large.json"),"x".repeat(5_000_001));
    assert.equal((await run(directory,["--input",path.join(directory,"large.json")])).code,1);
    assert.equal((await run(directory,["--live","true"])).code,1);
    // A symlink inside the report directory must not overwrite another file.
    const original=path.join(directory,"original.json"); await writeFile(original,"preserve");
    await symlink(original,path.join(directory,".local-test","linked.json"));
    assert.equal((await run(directory,["--out",".local-test/linked.json"])).code,1);
    assert.equal(await readFile(original,"utf8"),"preserve");
    await mkdir(path.join(directory,"external")); await symlink(path.join(directory,"external"),path.join(directory,".local-test","escape"));
    assert.equal((await run(directory,["--out",".local-test/escape/report.json"])).code,1);
    // External labels are parsed locally; an empty academic case is a valid abstention.
    const input={version:1,labeling:"human_reviewed_claim",cases:[{id:"PRIVATE-ID",courseKey:"PRIVATE-COURSE",sourceVersion:"PRIVATE-VERSION",passages:[{id:"PRIVATE-PAGE",page:1,content:"PRIVATE SOURCE MATERIAL"}],expected:{concepts:[],relations:[]},attempts:[{id:"PRIVATE-ATTEMPT",sourceVersion:"PRIVATE-VERSION",outcome:"completed",output:'{"concepts":[],"relations":[]}',latencyMs:null,costMicros:null}]}]};
    await writeFile(path.join(directory,"labels.json"),JSON.stringify(input));
    const local=await run(directory,["--input",path.join(directory,"labels.json")]); assert.equal(local.code,0,local.stderr);
    assert.equal(JSON.parse(local.stdout).abstention.useful,1); assert.doesNotMatch(local.stdout,/PRIVATE/);
  } finally { await rm(directory,{recursive:true,force:true}); }
});
