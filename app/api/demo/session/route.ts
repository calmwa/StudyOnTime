import { NextResponse } from "next/server";
import { assertSameOrigin, authErrorResponse } from "@/lib/auth";
import { createDemoSession, DEMO_COOKIE, DEMO_PASSWORD, DEMO_SESSION_SECONDS, DEMO_USERNAME } from "@/lib/public-demo-session";

const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/demo" };

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    if (!request.headers.get("content-type")?.startsWith("application/json")) return NextResponse.json({ error: "Use a JSON request." }, { status: 415 });
    // Bound the body even when Content-Length is missing or dishonest.
    const reader = request.body?.getReader();
    if (!reader) return NextResponse.json({ error: "Enter the demo credentials." }, { status: 400 });
    let length = 0;
    const chunks: Uint8Array[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 1024) { await reader.cancel(); return NextResponse.json({ error: "Request is too large." }, { status: 413 }); }
      chunks.push(value);
    }
    let body;
    try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return NextResponse.json({ error: "Enter the demo credentials." }, { status: 400 }); }
    if (body?.username !== DEMO_USERNAME || body?.password !== DEMO_PASSWORD) return NextResponse.json({ error: "The demo username or password is incorrect." }, { status: 401 });
    const response = NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(DEMO_COOKIE, createDemoSession(), { ...cookieOptions, maxAge: DEMO_SESSION_SECONDS });
    return response;
  } catch (error) {
    return authErrorResponse(error) || NextResponse.json({ error: "The preview is temporarily unavailable. Please try again." }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  try {
    assertSameOrigin(request);
    const response = NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(DEMO_COOKIE, "", { ...cookieOptions, maxAge: 0 });
    return response;
  } catch (error) { return authErrorResponse(error) || NextResponse.json({ error: "Unable to exit preview." }, { status: 500 }); }
}
