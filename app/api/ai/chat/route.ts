import { requestBudgetResponse } from "@/lib/request-budget";
import { NextResponse } from "next/server";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensureTenantUser } from "@/lib/db";
import { ensurePrismaTenantUser, isMysqlConfigured } from "@/lib/prisma";
import { generateAIResponse, AIMessage, AIConfigurationError } from "@/lib/ai";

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
    const message = error instanceof AIConfigurationError ? error.message : "AI request failed. Check your message and try again.";
    const status = message.includes("not configured") ? 503 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
