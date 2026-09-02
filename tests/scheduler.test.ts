import assert from "node:assert/strict";
import test from "node:test";
import { generateStudyPlan, redistributeMissedSessions } from "../lib/scheduler.ts";

const today = new Date("2026-09-02T12:00:00-04:00");

const assignment = (overrides: Record<string, unknown> = {}) => ({
  id: "a1",
  course_id: "c1",
  course_code: "ITCS 6150",
  course_color: "#10B981",
  name: "Exam",
  due_at: "2026-09-05T23:59:00-04:00",
  points_possible: 100,
  category_weight: 30,
  assignment_type: "exam",
  is_graded: false,
  is_submitted: false,
  ...overrides,
});

test("generates actionable sessions within the daily cap", () => {
  const blocks = generateStudyPlan(
    [assignment(), assignment({ id: "a2", name: "Project", category_weight: 40 })],
    { today, planDays: 5, maxMinutesPerDay: 90 },
  );
  assert.ok(blocks.length > 0);
  const totals = new Map<string, number>();
  for (const block of blocks) totals.set(block.scheduled_date, (totals.get(block.scheduled_date) ?? 0) + block.planned_minutes);
  for (const total of totals.values()) assert.ok(total <= 90);
});

test("ignores graded, submitted, undated, and overdue work", () => {
  const blocks = generateStudyPlan([
    assignment({ id: "graded", is_graded: true }),
    assignment({ id: "submitted", is_submitted: true }),
    assignment({ id: "undated", due_at: null }),
    assignment({ id: "overdue", due_at: "2026-09-01T12:00:00-04:00" }),
  ], { today, planDays: 5, maxMinutesPerDay: 240 });
  assert.equal(blocks.length, 0);
});

test("redistribution accounts for existing scheduled workload", () => {
  const updates = redistributeMissedSessions([
    { id: "missed", course_id: "c1", title: "Missed", planned_minutes: 60, scheduled_date: "2026-09-01" },
  ], {
    today, planDays: 2, maxMinutesPerDay: 90,
    existingMinutesByDate: { "2026-09-02": 60 },
  });
  assert.deepEqual(updates, [{ id: "missed", new_scheduled_date: "2026-09-03" }]);
});
