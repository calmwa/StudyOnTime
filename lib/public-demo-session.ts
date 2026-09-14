import { createHmac, timingSafeEqual } from "node:crypto";

// Intentionally public credentials for a fictional preview, never a Clerk user.
export const DEMO_USERNAME = "demo";
export const DEMO_PASSWORD = "CoursePilotDemo!";
export const DEMO_COOKIE = "ac_demo_preview";
export const DEMO_SESSION_SECONDS = 60 * 60 * 2;

function signature(expiry: string): string {
  const secret = process.env.AUTH_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("Preview session signing is not configured");
  // Domain separation: preview tokens cannot be used as real tenant sessions.
  return createHmac("sha256", secret).update(`public-demo:v1:${expiry}`).digest("base64url");
}

export function createDemoSession(now = Date.now()): string {
  const expiry = String(Math.floor(now / 1000) + DEMO_SESSION_SECONDS);
  return `demo.${expiry}.${signature(expiry)}`;
}

export function verifyDemoSession(token: string | undefined, now = Date.now()): boolean {
  if (!token || token.length > 200) return false;
  const [kind, expiry, supplied, extra] = token.split(".");
  if (kind !== "demo" || extra !== undefined || !/^\d{10,12}$/.test(expiry || "") || !supplied) return false;
  const remaining = Number(expiry) - Math.floor(now / 1000);
  if (remaining <= 0 || remaining > DEMO_SESSION_SECONDS) return false;
  try {
    const a = Buffer.from(supplied);
    const b = Buffer.from(signature(expiry));
    return a.length === b.length && timingSafeEqual(a, b);
  } catch { return false; }
}
