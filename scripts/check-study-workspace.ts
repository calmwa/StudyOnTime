import { loadEnvConfig } from "@next/env";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { engineeringPdf, beamLecture, thermalLecture } from "../tests/fixtures/engineering-pdf";

/** Uses real AI with synthetic fixtures only. Never connects to the hosted database/storage. */
async function main() {
  const productionConfig = process.argv.includes("--production-config");
  if (productionConfig) Object.assign(process.env, { NODE_ENV: "production" });
  loadEnvConfig(process.cwd(), !productionConfig);
  const { configuredAIProvider } = await import("../lib/ai");
  const provider = configuredAIProvider();
  let lastProviderText = "";
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (...args: Parameters<typeof fetch>) => {
    let response: Response;
    try { response = await originalFetch(...args); }
    catch (error) { console.error(`Provider transport failed: ${error instanceof Error ? error.name : "unknown"}`); throw error; }
    if (response.url.startsWith("https://api.openai.com/")) {
      const body = await response.clone().json();
      if (!response.ok) console.error(`Provider HTTP status: ${response.status}`);
      lastProviderText = (body.output || []).filter((item: { type: string }) => item.type === "message").flatMap((item: { content: { type: string; text?: string }[] }) => item.content).filter((part: { type: string }) => part.type === "output_text").map((part: { text: string }) => part.text).join("\n");
      if (body.status === "incomplete") console.error(`Provider response incomplete: ${body.incomplete_details?.reason}; input/output tokens ${body.usage?.input_tokens ?? "unknown"}/${body.usage?.output_tokens ?? "unknown"}.`);
    }
    return response;
  };
  const directory = await mkdtemp(path.join(tmpdir(), "study-live-check-"));
  const userId = `study-check-${randomUUID()}`;
  Object.assign(process.env, {
    AI_PROVIDER: provider, NODE_ENV: "test", DATABASE_URL: "", AUTH_DEV_USER_ID: "", SQLITE_PATH: path.join(directory, "check.sqlite"),
    STORAGE_PROVIDER: "local", NEXT_PUBLIC_STUDY_BUDDY_ENABLED: "true", AUTH_SESSION_SECRET: randomUUID() + randomUUID(),
  });
  const { getDb, ensureTenantUser } = await import("../lib/db");
  const { createSessionToken } = await import("../lib/auth");
  const workspace = await import("../app/api/study/workspace/route");
  const ingest = await import("../app/api/rag/ingest-file/route");
  const source = await import("../app/api/study/source/route");
  const deletion = await import("../app/api/account/data/route");
  const db = getDb();
  const request = (method: string, body?: unknown, suffix = "workspace?assignment=beam") => new Request(`http://localhost/api/study/${suffix}`, { method, headers: { authorization: `Bearer ${createSessionToken({ userId })}`, "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  try {
    ensureTenantUser(userId);
    db.prepare("INSERT INTO courses(id,user_id,code,name) VALUES ('mechanics',?,'MECH','Synthetic mechanics course')").run(userId);
    db.prepare("INSERT INTO assignments(id,user_id,course_id,name,description) VALUES ('beam',?,'mechanics','Synthetic beam assignment','Calculate the maximum bending stress. Explain your units.')").run(userId);
    const sourceIds: string[] = [];
    for (const [name, pages] of [["Beam.pdf", beamLecture], ["Thermal.pdf", thermalLecture]] as const) {
      const form = new FormData(); form.set("course_id", "mechanics"); form.set("file", new File([engineeringPdf([...pages])], name, { type: "application/pdf" }));
      const response = await ingest.POST(new Request("http://localhost/api/rag/ingest-file", { method: "POST", headers: { authorization: `Bearer ${createSessionToken({ userId })}` }, body: form }));
      assert.equal(response.status, 200, "Synthetic PDF ingestion failed"); sourceIds.push((await response.json()).document_id);
    }
    let revision = 0;
    for (const query of ["Which equation gives bending stress?", "What does the lecture say about units for that equation?"]) {
      const started = Date.now();
      const response = await workspace.POST(request("POST", { assignment: "beam", revision, sourceIds: [sourceIds[0]], query }));
      if (response.status !== 200) console.error(`Study check: ${provider}; ${(await response.clone().json()).error}\nSynthetic provider output: ${lastProviderText.slice(0, 3000)}`);
      assert.equal(response.status, 200, `Live study answer failed with HTTP ${response.status}`);
      const context = await response.json(); revision = context.state.revision;
      const answer = context.state.messages.at(-1);
      assert.ok(answer.citations.some((citation: { documentId: string; page: number }) => citation.documentId === sourceIds[0] && citation.page === 2));
      assert.match(answer.content, /\[Source \d+\]/);
      const citation = answer.citations[0];
      const preview = await source.GET(request("GET", undefined, `source?${new URLSearchParams({ id: citation.documentId, hash: citation.hash, page: String(citation.page) })}`));
      assert.equal(preview.status, 200);
      console.log(`Question ${revision}: ${answer.provider} answered in ${Date.now() - started} ms; page reference resolved; input/output tokens ${answer.usage?.inputTokens ?? "unknown"}/${answer.usage?.outputTokens ?? "unknown"}.`);
      console.log(`Synthetic answer: ${answer.content}`);
    }
    if (process.argv.includes("--tutoring")) {
      for (const action of ["explain","example"] as const) {
        const response=await workspace.POST(request("POST",{assignment:"beam",revision,sourceIds:[sourceIds[0]],action,messageIndex:revision*2-1}));
        if (response.status !== 200) console.error(`Follow-up error: ${(await response.clone().json()).error}\nSynthetic provider output: ${lastProviderText.slice(0,3000)}`);
        assert.equal(response.status,200,`${action} follow-up failed`);
        const context=await response.json(); revision=context.state.revision;
        const answer=context.state.messages.at(-1);
        assert.equal(answer.status,"supported"); assert.ok(answer.citations.length);
        if (action === "example") {
          const explanation=answer.content.split("General explanation:")[1] || "";
          assert.match(explanation,/hypothetical/i,"Example must be explicitly hypothetical");
          assert.match(explanation,/\d/,"Engineering worked example must contain sample values");
        }
        console.log(`${action}: ${answer.status}; input/output tokens ${answer.usage?.inputTokens}/${answer.usage?.outputTokens}.`);
        console.log(`Synthetic answer: ${answer.content}`);
      }
      let response=await workspace.POST(request("POST",{assignment:"beam",revision,sourceIds:[sourceIds[0]],query:"What exact numerical value of bending moment does my instructor require for this beam?"}));
      assert.equal(response.status,200,"Missing-evidence question failed");
      let context=await response.json(); revision=context.state.revision;
      console.log(`Missing-value response: ${context.state.messages.at(-1).status}; ${context.state.messages.at(-1).content}`);
      assert.equal(context.state.messages.at(-1).status,"insufficient"); assert.deepEqual(context.state.messages.at(-1).citations,[]);
      console.log("Missing numerical requirement: correctly abstained.");
      const form=new FormData(); form.set("course_id","mechanics"); form.set("file",new File([engineeringPdf(["For the beam report, submit exactly two pages.","For the beam report, submit exactly five pages."])],"Conflicting instructions.pdf",{type:"application/pdf"}));
      const upload=await ingest.POST(new Request("http://localhost/api/rag/ingest-file",{method:"POST",headers:{authorization:`Bearer ${createSessionToken({userId})}`},body:form}));
      assert.equal(upload.status,200);
      const conflictId=(await upload.json()).document_id;
      response=await workspace.POST(request("POST",{assignment:"beam",revision,sourceIds:[conflictId],query:"How many pages must I submit for the beam report?"}));
      assert.equal(response.status,200,"Conflicting-evidence question failed"); context=await response.json(); revision=context.state.revision;
      assert.equal(context.state.messages.at(-1).status,"conflicting"); assert.equal(context.state.messages.at(-1).citations.length,2);
      console.log(`Conflicting instructions: identified both source pages.\nSynthetic answer: ${context.state.messages.at(-1).content}`);
    }
    const restored = await (await workspace.GET(request("GET"))).json();
    assert.equal(restored.state.messages.length, process.argv.includes("--tutoring") ? 12 : 4);
    console.log("Study workflow: requested synthetic real-provider checks, PDF source access and conversation persistence passed.");
  } finally {
    globalThis.fetch = originalFetch;
    await deletion.DELETE(request("DELETE", { confirm: "DELETE" }));
    db.close(); await rm(directory, { recursive: true, force: true });
  }
}
main().catch(error => {
  console.error(error instanceof assert.AssertionError ? error.message : "Study workflow check failed; inspect local configuration. No student data was used.");
  process.exitCode = 1;
});
