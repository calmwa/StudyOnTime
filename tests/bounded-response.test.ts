import test from "node:test";
import assert from "node:assert/strict";
import { readBoundedResponse } from "../lib/bounded-response.ts";

test("remote downloads enforce limits with and without content-length", async () => {
  assert.equal((await readBoundedResponse(new Response("hello"), 5)).toString(), "hello");
  await assert.rejects(readBoundedResponse(new Response("hello", { headers: { "content-length": "50" } }), 5), /size limit/);
  let cancelled = false;
  const body = new ReadableStream({ pull(controller) { controller.enqueue(new Uint8Array(6)); }, cancel() { cancelled = true; } });
  await assert.rejects(readBoundedResponse(new Response(body), 5), /size limit/);
  assert.equal(cancelled, true);
});
