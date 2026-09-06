import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Minimal, provider-neutral session boundary.
 *
 * An identity provider (Clerk/Auth.js/etc.) can be plugged in by translating
 * its verified session into this contract. Until then, routes fail closed and
 * accept only a signed session cookie or Bearer token. Never use a client
 * supplied user_id as a tenant selector.
 */
export type Session = { userId: string; email?: string; expiresAt?: number };

export class AuthenticationError extends Error {
  readonly status = 401;
  constructor(message = "Authentication required") {
    super(message);
    this.name = "AuthenticationError";
  }
}

function secret(): string {
  const value = process.env.AUTH_SESSION_SECRET;
  if (value && value.length >= 32) return value;
  if (process.env.NODE_ENV === "production") {
    throw new AuthenticationError("AUTH_SESSION_SECRET is not configured");
  }
  // Local development must opt in to a user explicitly; no hard-coded tenant.
  return value || "local-development-session-secret-change-me-32chars";
}

function encode(value: string): string {
  return Buffer.from(value, "utf8").toString("base64url");
}

function decode(value: string): string {
  return Buffer.from(value, "base64url").toString("utf8");
}

export function createSessionToken(session: Session): string {
  if (!session.userId || !/^[A-Za-z0-9._:-]{1,200}$/.test(session.userId)) {
    throw new Error("Invalid session user ID");
  }
  const payload = encode(JSON.stringify(session));
  const signature = createHmac("sha256", secret()).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function verifySessionToken(token: string): Session | null {
  try {
    const [payload, signature, extra] = token.split(".");
    if (extra !== undefined) return null;
    if (!payload || !signature) return null;
    const expected = createHmac("sha256", secret()).update(payload).digest("base64url");
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(decode(payload)) as Session;
    if (!parsed || typeof parsed.userId !== "string" || !/^[A-Za-z0-9._:-]{1,200}$/.test(parsed.userId)) return null;
    if (parsed.expiresAt && parsed.expiresAt <= Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getSession(request: Request): Session | null {
  const verified = verifySessionToken(request.headers.get("x-ac-verified-session") || "");
  if (verified) return verified;
  const cookieHeader = request.headers.get("cookie") || "";
  const cookie = cookieHeader.split(";").map((part) => part.trim()).find((part) => part.startsWith("ac_session="));
  let cookieToken = "";
  try { cookieToken = cookie ? decodeURIComponent(cookie.slice("ac_session=".length)) : ""; } catch { return null; }
  const authorization = request.headers.get("authorization") || "";
  const bearer = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  const session = verifySessionToken(cookieToken || bearer);
  if (session) return session;

  // Explicit opt-in is useful for local smoke tests and never applies in prod.
  const devUser = process.env.NODE_ENV !== "production" ? process.env.AUTH_DEV_USER_ID : undefined;
  return devUser ? { userId: devUser } : null;
}

export function requireTenantUserId(request: Request): string {
  const session = getSession(request);
  if (!session) throw new AuthenticationError();
  return session.userId;
}

export function authErrorResponse(error: unknown): Response | null {
  return error instanceof AuthenticationError
    ? Response.json({ error: error.message }, { status: 401, headers: { "Cache-Control": "no-store" } })
    : null;
}
