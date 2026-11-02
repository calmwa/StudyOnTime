import test from "node:test";
import assert from "node:assert/strict";
import { inspectStagingTopology } from "../lib/study-staging-preflight.ts";
const staging={STUDY_STAGING:"true",DATABASE_URL:"mysql://u:secret@staging.example/test?sslaccept=strict",STUDY_STAGING_URL:"https://preview.example",KNOWLEDGE_PRACTICE_OWNER_ID:"owner"};
const production=[{DATABASE_URL:"mysql://u:secret@production.example/live",NEXT_PUBLIC_APP_URL:"https://production.example"}];
test("explicit reachable staging metadata passes without leaking credentials",async()=>{
 const checks=await inspectStagingTopology(staging,production,async()=>true);assert.ok(checks.every(item=>item.ok));assert.doesNotMatch(JSON.stringify(checks),/secret|mysql:\/\/|owner"/);
});
test("missing or unresolvable staging never inherits production readiness",async()=>{
 const checks=await inspectStagingTopology({STUDY_STAGING:"true",DATABASE_URL:staging.DATABASE_URL},production,async()=>false);
 assert.equal(checks.find(item=>item.name==="Staging database DNS")?.ok,false);
 assert.equal(checks.find(item=>item.name==="Explicit HTTPS staging app URL")?.ok,false);
 assert.equal(checks.find(item=>item.name==="Explicit owner review identity")?.ok,false);
});
test("matching database, insecure TLS and production URL are rejected",async()=>{
 const checks=await inspectStagingTopology({...staging,DATABASE_URL:production[0].DATABASE_URL,STUDY_STAGING_URL:production[0].NEXT_PUBLIC_APP_URL},production,async()=>true);
 assert.equal(checks.find(item=>item.name==="Distinct explicitly configured MySQL database")?.ok,false);
 assert.equal(checks.find(item=>item.name==="Verified staging database TLS")?.ok,false);
 assert.equal(checks.find(item=>item.name==="Staging URL differs from known production app")?.ok,false);
});
test("unknown isolation and credentialed URL fail closed; resolver exceptions are redacted",async()=>{
 const checks=await inspectStagingTopology({...staging,STUDY_STAGING_URL:"https://user:password@preview.example"},[],async()=>{throw Error("private-host-detail");});assert.ok(checks.some(item=>!item.ok));assert.doesNotMatch(JSON.stringify(checks),/password|private-host-detail/);
 assert.equal(checks.find(item=>item.name==="Distinct explicitly configured MySQL database")?.ok,false);
});
