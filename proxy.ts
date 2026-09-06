import { clerkMiddleware } from "@clerk/nextjs/server";
import { createSessionToken } from "./lib/auth";
import { NextResponse } from "next/server";

const clerkEnabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

export default clerkEnabled
  ? clerkMiddleware(async (auth, request) => {
      const { userId } = await auth();
      const headers = new Headers(request.headers);
      headers.delete("x-clerk-user-id");
      headers.delete("x-ac-verified-session");
      if (userId) headers.set("x-ac-verified-session", createSessionToken({ userId, expiresAt: Math.floor(Date.now() / 1000) + 60 }));
      return NextResponse.next({ request: { headers } });
    })
  : () => NextResponse.next();

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
    "/__clerk/(.*)",
  ],
};
