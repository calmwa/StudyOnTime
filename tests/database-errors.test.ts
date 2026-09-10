import test from "node:test";
import assert from "node:assert/strict";
import { databaseErrorResponse } from "../lib/database-errors.ts";

test("database connection errors return a safe, retryable response", async () => {
  for (const error of [
    { code: "P2010", meta: { code: "45028", message: "pool failed; mysql://secret:password@private-host/db" } },
    { code: "P2010", meta: { code: 45028 } },
    { code: "P1001", message: "private database host" },
    { code: "P2024" },
  ]) {
    const response = databaseErrorResponse(error)!;
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("Retry-After"), "5");
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    const body = await response.json();
    assert.equal(body.success, false);
    assert.equal(body.code, "DATABASE_UNAVAILABLE");
    assert.doesNotMatch(JSON.stringify(body), /Prisma|mysql:|secret|password|private-host|45028/);
  }
});

test("SQL constraints, invalid queries, and unrelated failures are not connection outages", () => {
  for (const error of [null, "45028", new Error("Canvas is unavailable"), { code: "P2002" },
    { code: "P2010", meta: { code: "1062" } }, { code: "P2010", meta: { code: "1064" } }]) {
    assert.equal(databaseErrorResponse(error), null);
  }
});
