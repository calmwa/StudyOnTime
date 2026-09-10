import test from "node:test";
import assert from "node:assert/strict";
import { nextLocalMidnight, semesterWeekDates } from "../lib/semester-weeks.ts";

test("semester weeks stay at local midnight through both daylight-saving transitions", () => {
  const previousTimezone = process.env.TZ;
  process.env.TZ = "America/New_York";
  try {
    const spring = semesterWeekDates(new Date(2026, 2, 2), 0);
    assert.equal(spring.end.getDate(), 9);
    assert.equal(spring.end.getHours(), 0);
    assert.equal((spring.end.getTime() - spring.start.getTime()) / 3_600_000, 167);
    const fall = semesterWeekDates(new Date(2026, 9, 26), 0);
    assert.equal(fall.end.getMonth(), 10);
    assert.equal(fall.end.getDate(), 2);
    assert.equal(fall.end.getHours(), 0);
    assert.equal((fall.end.getTime() - fall.start.getTime()) / 3_600_000, 169);
    assert.equal(semesterWeekDates(new Date(2026, 9, 26), 1).start.getTime(), fall.end.getTime());
  } finally {
    if (previousTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimezone;
  }
});

test("the next refresh follows local midnight across a short and a long day", () => {
  const previousTimezone = process.env.TZ;
  process.env.TZ = "America/New_York";
  try {
    for (const [date, hours] of [[new Date(2026, 2, 8), 23], [new Date(2026, 10, 1), 25]] as const) {
      const next = nextLocalMidnight(date);
      assert.equal(next.getHours(), 0);
      assert.equal((next.getTime() - date.getTime()) / 3_600_000, hours);
    }
    assert.equal(nextLocalMidnight(new Date(2026, 11, 31, 23, 59)).getFullYear(), 2027);
  } finally {
    if (previousTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimezone;
  }
});
