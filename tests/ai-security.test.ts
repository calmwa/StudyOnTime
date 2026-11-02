import test from "node:test";
import assert from "node:assert/strict";
import { AIResponseError, generateAIResponse } from "../lib/ai.ts";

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

test("OpenAI uses Responses API, preserves messages, and keeps credentials and storage private", async (t) => {
  const previous = { ...process.env };
  Object.assign(process.env, { AI_PROVIDER: "openai", OPENAI_API_KEY: "fixture-openai-key", OPENAI_MODEL: "gpt-4.1-mini" });
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    calls++;
    assert.equal(url, "https://api.openai.com/v1/responses");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer fixture-openai-key");
    assert.equal(init.redirect, "error"); assert.ok(init.signal);
    const body = JSON.parse(String(init.body));
    assert.equal(body.model, "gpt-4.1-mini"); assert.equal(body.store, false); assert.equal(body.max_output_tokens, 4096);
    assert.deepEqual(body.input.map((m: any) => m.role), ["system", "user", "assistant", "user"]);
    assert.ok(!JSON.stringify(body).includes("fixture-openai-key")); assert.equal(body.tools, undefined);
    return Response.json({ status: "completed", output: [{ type: "reasoning", summary: [] }, { type: "message", content: [{ type: "output_text", text: "First paragraph." }, { type: "output_text", text: "Second paragraph." }] }] });
  });
  try {
    const result = await generateAIResponse([{ role: "system", content: "Use only course facts." }, { role: "user", content: "Explain this topic." }, { role: "assistant", content: "A previous answer." }, { role: "user", content: "Give an example." }], "openai");
    assert.deepEqual(result, { provider: "openai", text: "First paragraph.\nSecond paragraph.", model: "gpt-4.1-mini", usage: undefined });
    await assert.rejects(generateAIResponse([{ role: "user", content: "Hello" }], "ollama"), /not enabled/);
    assert.equal(calls, 1);
  } finally { for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key]; Object.assign(process.env, previous); }
});

test("OpenAI fails closed on missing keys, provider errors, incomplete responses and refusals", async (t) => {
  const previous = { ...process.env }; const messages = [{ role: "user" as const, content: "Hello" }];
  Object.assign(process.env, { NODE_ENV: "production", OPENAI_API_KEY: "", AI_PROVIDER: "" });
  let mode = "error", calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    if (mode === "error") return Response.json({ error: { message: "SENSITIVE_PROVIDER_DETAILS" } }, { status: 429 });
    if (mode === "incomplete") return Response.json({ status: "incomplete", incomplete_details: { reason: "max_output_tokens" }, usage: { input_tokens: 20, output_tokens: 1800 }, output: [{ type: "message", content: [{ type: "output_text", text: "Partial JSON" }] }] });
    return Response.json({ status: "completed", output: [{ type: "message", content: [{ type: "refusal", refusal: "Cannot help" }] }] });
  });
  try {
    await assert.rejects(generateAIResponse(messages), /OPENAI_API_KEY is not configured/); assert.equal(calls, 0);
    process.env.OPENAI_API_KEY = "fixture-key";
    await assert.rejects(generateAIResponse(messages), error => error instanceof Error && /429/.test(error.message) && !error.message.includes("SENSITIVE"));
    mode = "incomplete"; await assert.rejects(generateAIResponse(messages), error => {
      assert.ok(error instanceof AIResponseError);
      assert.equal(error.reason, "output_limit");
      assert.deepEqual(error.usage, { inputTokens: 20, outputTokens: 1800 });
      assert.doesNotMatch(error.message, /Partial JSON/);
      return true;
    });
    mode = "refusal"; await assert.rejects(generateAIResponse(messages), /no response text/);
    assert.equal(calls, 3);
  } finally { for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key]; Object.assign(process.env, previous); }
});

test("Study Buddy can lower GPT-5 reasoning without changing other feature or model defaults", async t => {
  const previous = { ...process.env };
  Object.assign(process.env, { AI_PROVIDER: "openai", OPENAI_API_KEY: "fixture", OPENAI_MODEL: "gpt-5-nano" });
  const bodies: { reasoning?: { effort: string }; max_output_tokens: number }[] = [];
  t.mock.method(globalThis, "fetch", async (_url: unknown, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    return Response.json({ status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: "Use the lecture equation [Source 1]." }] }] });
  });
  try {
    const messages = [{ role: "user" as const, content: "Explain bending stress" }];
    await generateAIResponse(messages, undefined, { maxOutputTokens: 1600, reasoningEffort: "low" });
    await generateAIResponse(messages);
    process.env.OPENAI_MODEL = "gpt-4.1-mini";
    await generateAIResponse(messages, undefined, { maxOutputTokens: 1600, reasoningEffort: "low" });
    process.env.OPENAI_MODEL = "gpt-5-nano";
    await generateAIResponse(messages, undefined, { maxOutputTokens: 1800, reasoningEffort: "minimal" });
    assert.deepEqual(bodies[3].reasoning, { effort: "minimal" });
    assert.equal(bodies[3].max_output_tokens, 1800);
    assert.deepEqual(bodies[0].reasoning, { effort: "low" });
    assert.equal(bodies[0].max_output_tokens, 1600);
    assert.equal(bodies[1].reasoning, undefined); assert.equal(bodies[1].max_output_tokens, 4096);
    assert.equal(bodies[2].reasoning, undefined);
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  }
});


test("OpenAI long-running extraction timeouts are explicit, bounded, and do not alter defaults", async t => {
  const previous = { ...process.env };
  Object.assign(process.env, { AI_PROVIDER: "openai", OPENAI_API_KEY: "fixture", OPENAI_MODEL: "gpt-5-nano" });
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => { calls++; return Response.json({ status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: "{}" }] }] }); });
  try {
    await assert.rejects(generateAIResponse([{ role: "user", content: "extract" }], undefined, { timeoutMs: 90001 }), /timeout/);
    assert.equal(calls, 0);
    await generateAIResponse([{ role: "user", content: "extract" }], undefined, { timeoutMs: 90000, maxOutputTokens: 4096, reasoningEffort: "low" });
    await generateAIResponse([{ role: "user", content: "ordinary" }]);
    assert.equal(calls, 2);
  } finally { for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key]; Object.assign(process.env, previous); }
});
