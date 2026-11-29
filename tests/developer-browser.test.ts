import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
const { browserPlan }=createRequire(import.meta.url)("../scripts/dev-browser-mcp.cjs");
test("developer browser isolates profile, paths and environment without loading account configuration",()=>{
 const root=mkdtempSync(path.join(tmpdir(),'developer-browser-'));
 try{
  const file=(name:string,content:string)=>{mkdirSync(path.dirname(path.join(root,name)),{recursive:true});writeFileSync(path.join(root,name),content);};
  file('.codex/developer-tools.json',JSON.stringify({browser:{version:'0.0.86'}}));
  file('.local-test/developer-tools/playwright-mcp/node_modules/@playwright/mcp/package.json',JSON.stringify({version:'0.0.86'}));
  file('fixture-browser','');file('node_modules/@playwright/test/index.js',`exports.chromium={executablePath:()=>${JSON.stringify(path.join(root,'fixture-browser'))}};`);
  const plan=browserPlan(root,{HOME:root,PATH:'/usr/bin',OPENAI_API_KEY:'PRIVATE_KEY',DATABASE_URL:'PRIVATE_DB',NODE_OPTIONS:'PRIVATE_PRELOAD',AUTH_SESSION_SECRET:'PRIVATE_SESSION'});
  assert.deepEqual(plan.env,{HOME:root,PATH:'/usr/bin'});assert.ok(plan.args.includes('--isolated'));assert.ok(plan.args.includes('--ignore-roots'));
  assert.ok(!plan.args.includes('--allow-unrestricted-file-access'));assert.equal(plan.cwd,path.join(root,'.local-test/browser-mcp'));
  assert.doesNotMatch(JSON.stringify(plan),/PRIVATE_/);
  rmSync(plan.cwd,{recursive:true});symlinkSync(tmpdir(),plan.cwd);assert.throws(()=>browserPlan(root),/private directory/);
 }finally{rmSync(root,{recursive:true,force:true});}
});
