import test from "node:test";
import assert from "node:assert/strict";
import { resumeSameUrlRewrite } from "../lib/clerk-response.ts";

test("Clerk continuation does not reroute the same URL and preserves auth headers", () => {
  const url = "http://localhost:3000/api/courses?test=1";
  const response = new Response(null, { headers: { "x-middleware-rewrite": url, "x-middleware-override-headers": "x-ac-verified-session", "x-middleware-request-x-ac-verified-session": "signed-fixture" } });
  resumeSameUrlRewrite(url, response);
  assert.equal(response.headers.has("x-middleware-rewrite"), false);
  assert.equal(response.headers.get("x-middleware-next"), "1");
  assert.equal(response.headers.get("x-middleware-request-x-ac-verified-session"), "signed-fixture");
});

test("Clerk redirects and rewrites to different resources are preserved", () => {
  const cases: Record<string, string>[] = [{ "x-middleware-rewrite": "http://localhost:3000/sign-in" }, { location: "https://clerk.example.com/handshake" }];
  for (const headers of cases) {
    const response = new Response(null, { headers });
    resumeSameUrlRewrite("http://localhost:3000/api/courses", response);
    assert.equal(response.headers.has("x-middleware-next"), false);
  }
});
