import test from "node:test";
import assert from "node:assert/strict";
import { APIRequestError, requestJSON } from "../lib/client-api.ts";

test("failed requests preserve actionable errors and reject unreadable responses", async (t) => {
  const response = t.mock.method(globalThis, "fetch", async () => Response.json({ error: "Unable to save task" }, { status: 503 }));
  await assert.rejects(requestJSON("/api/tasks"), /Unable to save task/);
  response.mock.mockImplementation(async () => Response.json({ error: "Authentication required" }, { status: 401 }));
  await assert.rejects(requestJSON("/api/tasks"), (error: unknown) => error instanceof APIRequestError && error.status === 401 && /Sign in/.test(error.message));
  response.mock.mockImplementation(async () => new Response("<html>Unavailable</html>"));
  await assert.rejects(requestJSON("/api/tasks"), /unreadable response/);
  response.mock.mockImplementation(async () => Response.json({ success: false, error: "Partial sync failed" }));
  await assert.rejects(requestJSON("/api/canvas/sync"), /Partial sync failed/);
});
