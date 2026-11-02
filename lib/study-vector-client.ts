import { AIResponseError, reportedAITokens } from "./ai";
import { createHash } from "node:crypto";
import { readBoundedResponse } from "./bounded-response";
import { studyBuddyEnabled } from "./study-buddy-release";

export const EMBEDDING_MODEL = "text-embedding-3-small";
export const EMBEDDING_DIMENSIONS = 1536;
export const VECTOR_PIPELINE = "study-small-1536-v1";
export function vectorCredentialsAvailable() {
  return Boolean(process.env.UPSTASH_VECTOR_REST_URL?.trim() && process.env.UPSTASH_VECTOR_REST_TOKEN?.trim());
}
export function studySemanticEnabled() {
  return studyBuddyEnabled() && process.env.STUDY_SEMANTIC_ENABLED === "true" && vectorCredentialsAvailable() && Boolean(process.env.OPENAI_API_KEY?.trim());
}
export function vectorKey(...parts: string[]) { return createHash("sha256").update(JSON.stringify(parts)).digest("hex"); }
export function studyNamespace(userId: string) { return `sb-v1-${vectorKey(userId)}`; }

/** Keep credentials out of URLs/errors and never follow a redirect with a token. */
export async function vectorRequest<T>(endpoint: string, body?: unknown, method = "POST"): Promise<T> {
  const base = new URL(process.env.UPSTASH_VECTOR_REST_URL || "");
  if (base.protocol !== "https:" || !base.hostname.endsWith(".upstash.io") || base.username || base.password || base.port || base.pathname !== "/" || base.search || base.hash) throw new Error("Invalid Vector endpoint");
  const response = await fetch(new URL(endpoint,base), { method, headers: { Authorization:`Bearer ${process.env.UPSTASH_VECTOR_REST_TOKEN}`, "Content-Type":"application/json" }, ...(body === undefined ? {} : { body:JSON.stringify(body) }), redirect:"error", signal:AbortSignal.timeout(8000) });
  if (!response.ok) { await response.body?.cancel(); throw new Error(`Vector request failed (${response.status})`); }
  const payload = JSON.parse((await readBoundedResponse(response,2*1024*1024)).toString("utf8"));
  if (payload.error || !("result" in payload)) throw new Error("Invalid Vector response");
  return payload.result as T;
}
export async function embedStudyText(input: string[]) {
  if (!input.length || input.length > 32 || input.some(text => !text.trim() || text.length > 2000)) throw new Error("Embedding batch exceeds preview bounds");
  const key = process.env.OPENAI_API_KEY?.trim(); if (!key) throw new Error("Embedding credentials missing");
  const response = await fetch("https://api.openai.com/v1/embeddings", { method:"POST", headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},body:JSON.stringify({model:EMBEDDING_MODEL,dimensions:EMBEDDING_DIMENSIONS,encoding_format:"float",input}),redirect:"error",signal:AbortSignal.timeout(12000) });
  if (!response.ok) { await response.body?.cancel(); throw new Error(`Embedding request failed (${response.status})`); }
  const payload = JSON.parse((await readBoundedResponse(response,4*1024*1024)).toString("utf8"));
  const usage = { inputTokens: reportedAITokens(payload.usage?.total_tokens), outputTokens: 0 };
  if (!Array.isArray(payload.data) || payload.data.length !== input.length) throw new AIResponseError("Incomplete embeddings", EMBEDDING_MODEL, usage);
  const vectors: number[][] = Array(input.length);
  for (const item of payload.data) {
    if (!Number.isInteger(item.index) || item.index < 0 || item.index >= input.length || vectors[item.index] || !Array.isArray(item.embedding) || item.embedding.length !== EMBEDDING_DIMENSIONS || item.embedding.some((v: unknown)=> typeof v !== "number" || !Number.isFinite(v)) || !item.embedding.some((v:number)=>v!==0)) throw new AIResponseError("Invalid embedding dimensions or data", EMBEDDING_MODEL, usage);
    vectors[item.index]=item.embedding;
  }
  const reportedInputTokens = Number.isSafeInteger(payload.usage?.total_tokens) && payload.usage.total_tokens >= 0 ? payload.usage.total_tokens as number : null;
  return { vectors, inputTokens: reportedInputTokens ?? 0, reportedInputTokens };
}
export async function deleteStudyNamespace(userId: string) {
  try { return await vectorRequest(`/delete-namespace/${studyNamespace(userId)}`,undefined,"DELETE"); }
  catch (error) { if (error instanceof Error && error.message === "Vector request failed (404)") return; throw error; }
}
export interface VectorMatch { id: string; score: number; }
export async function queryStudyVectors(userId: string, courseId: string, versions: string[], vector: number[]) {
  if (!versions.length || versions.length > 10 || versions.some(v=>!/^[a-f0-9]{64}$/.test(v))) throw new Error("Invalid source versions");
  const filter = `course = '${vectorKey(courseId)}' AND version IN (${versions.map(v=>`'${v}'`).join(",")})`;
  const result = await vectorRequest<VectorMatch[]>(`/query/${studyNamespace(userId)}`,{vector,topK:20,includeMetadata:false,includeData:false,filter});
  if (!Array.isArray(result) || result.length > 20 || result.some(r=>typeof r.id!=="string" || typeof r.score!=="number" || !Number.isFinite(r.score))) throw new Error("Invalid Vector matches");
  return result;
}
