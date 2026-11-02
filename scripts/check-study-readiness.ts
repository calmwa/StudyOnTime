import { loadEnvConfig } from "@next/env";
import { lookup } from "node:dns/promises";
import { inspectStagingTopology } from "../lib/study-staging-preflight";
import { readFileSync, existsSync } from "node:fs";
import { parseEnv } from "node:util";

/** Read-only metadata checks. No events, migrations, provider calls or secrets printed. */
async function main() {
  const production = process.argv.includes("--production-config");
  const staging = process.argv.includes("--staging-config");
  if (production && staging) throw new Error("Choose one configuration");
  if (production) Object.assign(process.env, { NODE_ENV: "production" });
  let stagingValues: Record<string,string | undefined> = {};
  if (staging) {
    stagingValues = parseEnv(readFileSync(".env.study-staging.local", "utf8"));
    if (stagingValues.STUDY_STAGING !== "true") throw new Error("Staging marker missing");
    // Use only the explicit file, never silently fill blanks with production settings.
    for (const key of ["INNGEST_EVENT_KEY","INNGEST_SIGNING_KEY","OPENAI_API_KEY","OPENAI_MODEL","AI_PROVIDER","UPSTASH_VECTOR_REST_URL","UPSTASH_VECTOR_REST_TOKEN","STUDY_USER_DAILY_USD","STUDY_SITE_DAILY_USD","STUDY_MODEL_RATES_JSON","NEXT_PUBLIC_STUDY_BUDDY_ENABLED"]) process.env[key] = stagingValues[key] || "";
    Object.assign(process.env, { NODE_ENV: "production" });
  } else loadEnvConfig(process.cwd(), !production);
  let blocked = false;
  const report = (label: string, ok: boolean) => { console.log(`${label}: ${ok ? "configured" : "MISSING"}`); if (!ok) blocked = true; };
  if(staging) {
    const known=[".env.production.local",".env.local.production",".env.local"].filter(file=>existsSync(file)).map(file=>parseEnv(readFileSync(file,"utf8")));
    const topology=await inspectStagingTopology(stagingValues,known,async host=>{
      let timer:ReturnType<typeof setTimeout>|undefined;
      try{return await Promise.race([lookup(host).then(()=>true),new Promise<boolean>(resolve=>{timer=setTimeout(()=>resolve(false),3000);})]);}catch{return false;}finally{if(timer)clearTimeout(timer);}
    });
    for(const check of topology)report(check.name,check.ok);
  }
  for (const name of ["INNGEST_EVENT_KEY", "INNGEST_SIGNING_KEY", "OPENAI_API_KEY", "UPSTASH_VECTOR_REST_URL", "UPSTASH_VECTOR_REST_TOKEN", "STUDY_USER_DAILY_USD", "STUDY_SITE_DAILY_USD", "STUDY_MODEL_RATES_JSON"]) report(name, Boolean(process.env[name]?.trim()));
  if (staging) {
    for (const name of ["DATABASE_URL","NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY","CLERK_SECRET_KEY","AUTH_SESSION_SECRET","ENCRYPTION_SECRET","S3_ENDPOINT","S3_BUCKET","S3_ACCESS_KEY_ID","S3_SECRET_ACCESS_KEY"]) report(name, Boolean(stagingValues[name]?.trim()));
  }
  try {
    const { quoteStudyCost } = await import("../lib/study-cost");
    const { configuredAIModel } = await import("../lib/ai");
    process.env.STUDY_COST_CONTROLS_ENABLED = "true";
    quoteStudyCost("openai", configuredAIModel("openai"), { texts: ["Read-only configuration check"], maxOutputTokens: 1600 });
    quoteStudyCost("openai", "text-embedding-3-small", { texts: ["Read-only configuration check"], maxOutputTokens: 0 });
    console.log("Operating budgets and exact-model rates: valid");
  } catch { console.log("Operating budgets or model rates: missing/invalid"); blocked = true; }
  console.log(`Study Buddy release flag: ${process.env.NEXT_PUBLIC_STUDY_BUDDY_ENABLED === "true" ? "enabled in inspected config" : "off in inspected config"}`);
  if (process.env.INNGEST_SIGNING_KEY) {
    try {
      const response = await fetch("https://api.inngest.com/v2/apps", { headers: { Authorization: `Bearer ${process.env.INNGEST_SIGNING_KEY}` }, redirect: "error", signal: AbortSignal.timeout(15000) });
      console.log(`Inngest app-list authentication: HTTP ${response.status}`);
      if (!response.ok) blocked = true;
      else {
        const payload = await response.json();
        if (payload.data === undefined && payload.metadata && payload.page) payload.data = [];
        if (!Array.isArray(payload.data)) throw new Error("Unexpected app-list format");
        console.log(`Inngest registered apps in returned page: ${payload.data.length}`);
        const app = payload.data.find((entry: { external_id?: string; id?: string }) => entry.external_id === "academic-copilot-study" || entry.id === "academic-copilot-study");
        console.log(`Expected Study Buddy app in returned page: ${app ? "found; execution still requires staging validation" : "not found"}`);
        if (!app) blocked = true;
      }
    } catch { console.log("Inngest metadata check unavailable; no app registration was attempted."); blocked = true; }
  }
  if (process.env.UPSTASH_VECTOR_REST_URL && process.env.UPSTASH_VECTOR_REST_TOKEN) {
    try {
      const { vectorRequest } = await import("../lib/study-vector-client");
      const info = await vectorRequest<{ dimension?: number; similarityFunction?: string }>("/info", undefined, "GET");
      const valid = info.dimension === 1536 && info.similarityFunction?.toUpperCase() === "COSINE";
      console.log(`Vector 1536-dimensional cosine index: ${valid ? "verified" : "not verified"}`);
      if (!valid) blocked = true;
    } catch { console.log("Vector metadata check failed; check endpoint/token."); blocked = true; }
  }
  console.log("Hosted execution, Canvas permissions and answer quality are not established by metadata checks.");
  process.exitCode = blocked ? 1 : 0;
}
main().catch(() => { console.error("Readiness check could not load configuration."); process.exitCode = 1; });
