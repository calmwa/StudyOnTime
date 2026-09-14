import test from "node:test";
import assert from "node:assert/strict";
import { generateAIResponse } from "../lib/ai.ts";

test("AI uses only the configured provider, limits aggregate input, and keeps the key out of URLs", async (t) => {
  const oldProvider = process.env.AI_PROVIDER, oldKey = process.env.GEMINI_API_KEY;
  process.env.AI_PROVIDER = "gemini"; process.env.GEMINI_API_KEY = "fixture-secret";
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    calls++;
    assert.equal(new URL(url).search, "");
    assert.equal(new Headers(init.headers).get("x-goog-api-key"), "fixture-secret");
    return Response.json({ candidates: [{ content: { parts: [{ text: "A fixture response" }] } }] });
  });
  try {
    await assert.rejects(generateAIResponse([{ role: "user", content: "Hello" }], "ollama"), /not enabled/);
    await assert.rejects(generateAIResponse(Array.from({ length: 6 }, () => ({ role: "user", content: "x".repeat(20_000) }))), /100,000/);
    assert.equal(calls, 0);
    assert.equal((await generateAIResponse([{ role: "user", content: "Hello" }])).text, "A fixture response");
    assert.equal(calls, 1);
  } finally {
    if (oldProvider === undefined) delete process.env.AI_PROVIDER; else process.env.AI_PROVIDER = oldProvider;
    if (oldKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = oldKey;
  }
});
