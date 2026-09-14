import { requestBudgetResponse } from "@/lib/request-budget";
import { NextResponse } from "next/server";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensureTenantUser } from "@/lib/db";
import { ensurePrismaTenantUser, isMysqlConfigured } from "@/lib/prisma";
import { generateAIResponse, AIMessage, AIConfigurationError, AIProviderError } from "@/lib/ai";

// Allow the bounded provider call plus authentication and course-context queries.
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    if (isMysqlConfigured()) await ensurePrismaTenantUser(userId); else ensureTenantUser(userId);
    const limited = await requestBudgetResponse(userId, "ai"); if (limited) return limited;
    const body = await request.json();
    const result = await generateAIResponse(body.messages as AIMessage[], body.provider);
    return NextResponse.json({ success: true, ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const authResponse = authErrorResponse(error);
    if (authResponse) return authResponse;
    if (error instanceof AIProviderError) return NextResponse.json({ error: error.status === 429 ? "AI usage is temporarily limited. Try again later or contact support." : "The AI service is temporarily unavailable. Please try again later." }, { status: error.status === 429 ? 429 : 503, headers: { "Cache-Control": "no-store" } });
    const message = error instanceof AIConfigurationError ? error.message : "AI request failed. Check your message and try again.";
    const status = message.includes("not configured") ? 503 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
