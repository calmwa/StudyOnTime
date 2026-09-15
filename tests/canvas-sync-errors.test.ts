import test from "node:test";
import assert from "node:assert/strict";
import { logCanvasSyncFailure, canvasPersistenceMessage } from "../lib/canvas-sync-errors.ts";
import { databaseErrorResponse } from "../lib/database-errors.ts";

test("sync diagnostics retain actionable Prisma fields without raw exceptions or credentials", async (t) => {
  const logs: string[] = [];
  t.mock.method(console, "error", (...args: unknown[]) => logs.push(args.join(" ")));
  const error = { name: "PrismaClientKnownRequestError", code: "P2022", message: "mysql://user:private-password@host/db and Bearer private-token", meta: { column: "assignments.points_possible_known", modelName: "Assignment", token: "private-token", query: "private-password", driverAdapterError: { message: "private-token" } } };
  logCanvasSyncFailure(error, { userId: "user-fixture", courseId: 12345, operation: "assignment.upsert", resourceId: 34567, fields: { descriptionBytes: 70000 } });
  assert.match(logs[0], /P2022/); assert.match(logs[0], /points_possible_known/);
  assert.match(logs[0], /assignment.upsert/); assert.match(logs[0], /70000/);
  assert.doesNotMatch(logs[0], /private-password|private-token|mysql:\/\//);
  assert.match(canvasPersistenceMessage(error), /database needs an update/);
  assert.match(canvasPersistenceMessage({ code: "P2010", meta: { code: "1406" } }), /field limit/);
  assert.match(canvasPersistenceMessage({ code: "P2010", meta: { code: "1062" } }), /conflicts/);
  const response = databaseErrorResponse(error)!;
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, "DATABASE_SCHEMA_MISMATCH");
});
