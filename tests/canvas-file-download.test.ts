import test from "node:test";
import assert from "node:assert/strict";
import { downloadCanvasFile } from "../lib/canvas-file-download.ts";
const domain="https://school.instructure.com";
test("Canvas redirect chain sends bearer only to the school and returns bounded bytes",async t=>{
 const seen:{url:string;auth:string|null;redirect:RequestRedirect|undefined}[]=[];
 const locations=["https://a123.cluster23.canvas-user-content.com/file?signature=private","https://inst-fs-iad-prod.inscloudgate.net/file?signature=private","https://cdn.inst-fs-iad-prod.inscloudgate.net/file?signature=private"];
 t.mock.method(globalThis,"fetch",async(input:string|URL|Request,init?:RequestInit)=>{seen.push({url:String(input),auth:new Headers(init?.headers).get("authorization"),redirect:init?.redirect});return seen.length<=locations.length?new Response(null,{status:302,headers:{location:locations[seen.length-1]}}):new Response("%PDF-fixture");});
 assert.equal((await downloadCanvasFile(domain+"/files/1/download","secret-fixture",domain,100)).toString(),"%PDF-fixture");
 assert.equal(seen[0].auth,"Bearer secret-fixture");assert.ok(seen.slice(1).every(item=>item.auth===null));assert.ok(seen.every(item=>item.redirect==="manual"));
});
test("arbitrary, credentialed, insecure and lookalike redirects stop before fetch",async t=>{
 const targets=["http://school.instructure.com/file","https://evil.example/file","https://school.instructure.com.evil.example/file","https://evilcanvas-user-content.com/file","https://u:p@a.canvas-user-content.com/file","https://a.canvas-user-content.com:444/file","http://127.0.0.1/file"];
 for(const target of targets){let calls=0;const mocked=t.mock.method(globalThis,"fetch",async()=>{calls++;return new Response(null,{status:302,headers:{location:target}});});await assert.rejects(downloadCanvasFile(domain+"/files/1","secret",domain,100),/Unsupported/);assert.equal(calls,1);mocked.mock.restore();}
});
test("redirect loops, missing locations, denied responses and oversized bodies fail closed",async t=>{
 let calls=0;let mode="loop";
 t.mock.method(globalThis,"fetch",async()=>{calls++;if(mode==="loop")return new Response(null,{status:302,headers:{location:"/files/1"}});if(mode==="missing")return new Response(null,{status:302});if(mode==="denied")return new Response("private denial",{status:403});if(mode==="length")return new Response("x",{headers:{"content-length":"1000"}});return new Response("0123456789");});
 await assert.rejects(downloadCanvasFile(domain+"/files/1","secret",domain,5),/limit/);assert.equal(calls,5);
 for(const value of ["missing","denied","length","stream"]){mode=value;await assert.rejects(downloadCanvasFile(domain+"/files/1","secret",domain,5));}
});
test("configuration and starting origins are checked before network work",async t=>{
 let calls=0;t.mock.method(globalThis,"fetch",async()=>{calls++;throw Error("unexpected");});
 for(const limit of [0,-1,4*1024*1024+1,NaN])await assert.rejects(downloadCanvasFile(domain+"/files/1","secret",domain,limit));
 await assert.rejects(downloadCanvasFile("https://a.canvas-user-content.com/file","secret",domain,100));
 await assert.rejects(downloadCanvasFile(domain+"/file","secret","http://school.instructure.com",100));assert.equal(calls,0);
});
