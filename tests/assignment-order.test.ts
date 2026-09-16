import test from "node:test";
import assert from "node:assert/strict";
import { compareAssignmentDeadlines } from "../lib/assignment-order.ts";

test("deadlines put upcoming first, recent overdue before weeks-old work, and undated last", () => {
  const now = Date.parse("2026-09-16T12:00:00Z");
  const item = (id: string, hours: number) => ({ id, name: id, due_at: new Date(now + hours * 3_600_000).toISOString() });
  const rows = [item("weeks-old", -720), item("soon", 1), item("recent", -1), item("later", 24), item("now", 0), item("yesterday", -24), { id: "undated", name: "Undated", due_at: null }, { id: "invalid", name: "Invalid", due_at: "bad" }];
  const sorted = [...rows].sort((a, b) => compareAssignmentDeadlines(a, b, now));
  assert.deepEqual(sorted.map(a => a.id), ["now", "soon", "later", "recent", "yesterday", "weeks-old", "invalid", "undated"]);
  assert.equal(rows[0].id, "weeks-old");
  assert.deepEqual(rows.slice(0, 6).sort((a, b) => compareAssignmentDeadlines(a, b, now + 48 * 3_600_000)).map(a => a.id), ["later", "soon", "now", "recent", "yesterday", "weeks-old"]);
});

test("deadline ties use name then ID consistently across equivalent timezone offsets", () => {
  const now = Date.parse("2026-09-16T12:00:00Z");
  const a = { id: "a", name: "Same", due_at: "2026-09-15T20:00:00-04:00" };
  const b = { id: "b", name: "Same", due_at: "2026-09-16T00:00:00Z" };
  assert.ok(compareAssignmentDeadlines(a, b, now) < 0);
  assert.equal(compareAssignmentDeadlines(a, a, now), 0);
  assert.ok(compareAssignmentDeadlines({ ...b, name: "Earlier alphabetically" }, a, now) < 0);
});
