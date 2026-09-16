import { createHash } from "node:crypto";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { configuredAIProvider, generateAIResponse, type AIResult } from "@/lib/ai";
import { briefPrompt, parseBrief, type SummaryKind } from "@/lib/summary-content";
import { summarySources } from "@/lib/summary-sources";
import { claimSummary, finishSummary } from "@/lib/summary-cache";
import { requestBudgetResponse } from "@/lib/request-budget";

export const maxDuration = 60;
const headers = { "Cache-Control": "no-store" };
const unavailable = () => Response.json({ error: "A concise brief is unavailable. Read the original source below." }, { status: 503, headers });

export async function POST(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    const body = await request.json().catch(() => null);
    if (!body || !["assignment", "announcement", "policy"].includes(body.kind) || typeof body.id !== "string" || !body.id || body.id.length > 191) return Response.json({ error: "Valid kind and id are required" }, { status: 400, headers });
    const kind = body.kind as SummaryKind;
    // Only server-loaded, tenant-owned material is eligible. No arbitrary prompts.
    const material = await summarySources(userId, kind, body.id);
    if (!material) return Response.json({ error: "Source not found" }, { status: 404, headers });
    if (!material.sources.some(s => s.text.trim())) return Response.json({ error: "No source text available to summarize." }, { status: 422, headers });
    const content = JSON.stringify(material.sources.map((s, i) => ({ source: i + 1, title: s.title, text: s.text })));
    // Never silently truncate requirements or exceptions.
    if (content.length > 48_000) return Response.json({ error: "These instructions need the full source view; they exceed the brief size limit." }, { status: 422, headers });
    const provider = configuredAIProvider();
    const model = provider === "openai" ? process.env.OPENAI_MODEL || "gpt-4.1-mini" : provider === "gemini" ? process.env.GEMINI_MODEL || "gemini-2.5-flash" : process.env.OLLAMA_MODEL || "llama3.2";
    const id = createHash("sha256").update(JSON.stringify(["brief-v1",userId,kind,body.id,provider,model,content])).digest("hex");
    const claim = await claimSummary(id,userId,material.courseId);
    const sources = material.sources.map(({ title, url }) => ({ title, url }));
    if (claim.payload) return Response.json({ brief: parseBrief(claim.payload,material.sources,kind), sources, cached: true }, { headers });
    if (!claim.token) return Response.json({ error: "Brief is being prepared or temporarily unavailable. Try again shortly." }, { status: 503, headers: { ...headers, "Retry-After": String(claim.retryAfter || 90) } });
    let result: AIResult | undefined;
    try {
      const limited = await requestBudgetResponse(userId,"ai");
      if (limited) { await finishSummary(id,claim.token,null); return limited; }
      const parts = content.match(/[\s\S]{1,12000}/g) || [];
      result = await generateAIResponse([{ role: "system", content: briefPrompt(kind) }, ...parts.map((part, i) => ({ role: "user" as const, content: `Source data part ${i+1}/${parts.length}:\n${part}` }))], undefined, { maxOutputTokens: kind === "assignment" ? 1600 : 900 });
      const brief = parseBrief(result.text,material.sources,kind);
      await finishSummary(id,claim.token,JSON.stringify(brief),result);
      return Response.json({ brief, sources, cached: false }, { headers });
    } catch {
      await finishSummary(id,claim.token,null,result);
      return unavailable();
    }
  } catch (error) { return authErrorResponse(error) || unavailable(); }
}
