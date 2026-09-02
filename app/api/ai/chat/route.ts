import { NextResponse } from "next/server";
import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { ensureTenantUser } from "@/lib/db";
import { generateAIResponse, AIMessage } from "@/lib/ai";

export async function POST(request: Request) {
  try {
    const userId = requireTenantUserId(request);
    ensureTenantUser(userId);
    const body = await request.json();
    const result = await generateAIResponse(body.messages as AIMessage[], body.provider);
    return NextResponse.json({ success: true, ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const authResponse = authErrorResponse(error);
    if (authResponse) return authResponse;
    const message = error instanceof Error ? error.message : "AI request failed";
    const status = message.includes("not configured") ? 503 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
