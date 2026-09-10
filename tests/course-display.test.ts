import test from "node:test";
import assert from "node:assert/strict";
import { courseCodeLabel, dueDateLabel } from "../lib/course-display.ts";

test("cross-listed SIS codes remain readable without truncating unfamiliar course codes", () => {
  assert.equal(courseCodeLabel("202680-ITAI-4160-001:ITAI-5160-001-XLSTN202680_Combined"), "ITAI 4160 / ITAI 5160");
  assert.equal(courseCodeLabel("202680-ITCS-5122-U01-12577"), "ITCS 5122");
  assert.equal(courseCodeLabel("Independent research seminar"), "Independent research seminar");
});

test("deadline labels use local calendar dates, including midnight boundaries", () => {
  const now = new Date(2026, 8, 10, 23, 30);
  assert.equal(dueDateLabel(new Date(2026, 8, 10, 23, 59).toISOString(), now), "Due today");
  assert.equal(dueDateLabel(new Date(2026, 8, 11, 0, 1).toISOString(), now), "Due tomorrow");
  assert.equal(dueDateLabel(new Date(2026, 8, 10, 22).toISOString(), now), "Overdue");
  assert.equal(dueDateLabel("invalid", now), "No due date");
});
