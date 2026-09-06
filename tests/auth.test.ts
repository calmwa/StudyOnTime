import test from "node:test";
import assert from "node:assert/strict";
import { createSessionToken, getSession, verifySessionToken } from "../lib/auth.ts";

test("signed sessions round-trip and bind the tenant to the subject", () => {
  process.env.AUTH_SESSION_SECRET = "test-session-secret-that-is-at-least-32-chars";
  const token = createSessionToken({ userId: "clerk-user-123", expiresAt: Math.floor(Date.now() / 1000) + 60 });
  assert.equal(verifySessionToken(token)?.userId, "clerk-user-123");
  const request = new Request("http://localhost/api/courses", { headers: { cookie: `ac_session=${token}` } });
  assert.equal(getSession(request)?.userId, "clerk-user-123");
});

test("tampered and expired sessions are rejected", () => {
  process.env.AUTH_SESSION_SECRET = "test-session-secret-that-is-at-least-32-chars";
  const token = createSessionToken({ userId: "user-a", expiresAt: Math.floor(Date.now() / 1000) - 1 });
  assert.equal(verifySessionToken(token), null);
  const valid = createSessionToken({ userId: "user-a" });
  assert.equal(verifySessionToken(`${valid.slice(0, -1)}x`), null);
});

test("no credentials means no implicit tenant", () => {
  delete process.env.AUTH_DEV_USER_ID;
  const request = new Request("http://localhost/api/courses");
  assert.equal(getSession(request), null);
});


test("client identity headers and malformed cookies cannot authenticate", () => {
  delete process.env.AUTH_DEV_USER_ID;
  assert.equal(getSession(new Request("http://localhost/api/courses", { headers: { "x-clerk-user-id": "victim", "x-ac-verified-session": "victim" } })), null);
  assert.equal(getSession(new Request("http://localhost/api/courses", { headers: { cookie: "ac_session=%invalid" } })), null);
  assert.equal(verifySessionToken(createSessionToken({ userId: "user-a" }) + ".extra"), null);
});
