import { clerkMiddleware } from "@clerk/nextjs/server";
import { createSessionToken } from "./lib/auth";
import { NextResponse, type NextRequest, type NextFetchEvent } from "next/server";
import { resumeSameUrlRewrite } from "./lib/clerk-response";

const clerkEnabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

const authenticate = clerkMiddleware(async (auth, request) => {
      const { userId } = await auth();
      const headers = new Headers(request.headers);
      headers.delete("x-clerk-user-id");
      headers.delete("x-ac-verified-session");
      if (userId) headers.set("x-ac-verified-session", createSessionToken({ userId, expiresAt: Math.floor(Date.now() / 1000) + 60 }));
      return NextResponse.next({ request: { headers } });
    });

export default async function proxy(request: NextRequest, event: NextFetchEvent) {
  if (!clerkEnabled) {
    const headers = new Headers(request.headers);
    headers.delete("x-clerk-user-id");
    headers.delete("x-ac-verified-session");
    return NextResponse.next({ request: { headers } });
  }
  const response = await authenticate(request, event);
  // Clerk 7 decorates a continuation as a rewrite to the current URL. Next 16.3
  // can repeatedly route that rewrite. Retain all verified auth/request headers.
  if (response instanceof Response) resumeSameUrlRewrite(request.url, response);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
    "/__clerk/(.*)",
  ],
};
