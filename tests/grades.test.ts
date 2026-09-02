import assert from "node:assert/strict";
import test from "node:test";

import { calculateRequiredScoreOnRemaining, type CategoryWithAssignments } from "../lib/grades.ts";

const assignment = (
  id: string,
  points: number,
  score: number | null,
  graded: boolean
): CategoryWithAssignments["assignments"][number] => ({
  id,
  name: id,
  points_possible: points,
  score_received: score,
  is_graded: graded,
});

test("weights remaining work by points within its category", () => {
  const result = calculateRequiredScoreOnRemaining([
    {
      id: "exams",
      name: "Exams",
      weight: 100,
      assignments: [assignment("midterm", 20, 20, true), assignment("final", 80, null, false)],
    },
  ], 90);

  assert.deepEqual(result, { requiredAveragePercent: 87.5, isAchievable: true });
});

test("combines differently weighted categories and normalizes non-100 weights", () => {
  const result = calculateRequiredScoreOnRemaining([
    {
      id: "work",
      name: "Work",
      weight: 30,
      assignments: [assignment("done", 50, 40, true), assignment("left", 50, null, false)],
    },
    {
      id: "exam",
      name: "Exam",
      weight: 20,
      assignments: [assignment("final", 100, null, false)],
    },
  ], 80);

  assert.equal(result.requiredAveragePercent, 80);
  assert.equal(result.isAchievable, true);
});

test("earned extra credit reduces the required average", () => {
  const result = calculateRequiredScoreOnRemaining([
    {
      id: "course",
      name: "Course",
      weight: 100,
      assignments: [
        assignment("graded", 50, 40, true),
        assignment("bonus", 0, 5, true),
        assignment("remaining", 50, null, false),
      ],
    },
  ], 90);

  assert.deepEqual(result, { requiredAveragePercent: 90, isAchievable: true });
});

test("reports impossible, already-secured, and undefined cases", () => {
  const impossible = calculateRequiredScoreOnRemaining([
    {
      id: "course",
      name: "Course",
      weight: 100,
      assignments: [assignment("graded", 90, 0, true), assignment("remaining", 10, null, false)],
    },
  ], 90);
  assert.equal(impossible.isAchievable, false);
  assert.equal(impossible.requiredAveragePercent, 900);

  const securedWithWorkLeft = calculateRequiredScoreOnRemaining([
    {
      id: "course",
      name: "Course",
      weight: 100,
      assignments: [
        assignment("graded", 90, 100, true),
        assignment("remaining", 10, null, false),
      ],
    },
  ], 90);
  assert.equal(securedWithWorkLeft.isAchievable, true);
  assert.equal(securedWithWorkLeft.requiredAveragePercent, -100);

  const secured = calculateRequiredScoreOnRemaining([
    {
      id: "course",
      name: "Course",
      weight: 100,
      assignments: [assignment("graded", 100, 95, true)],
    },
  ], 90);
  assert.deepEqual(secured, { requiredAveragePercent: null, isAchievable: true });

  assert.deepEqual(calculateRequiredScoreOnRemaining([], 90), {
    requiredAveragePercent: null,
    isAchievable: false,
  });
});

test("ignores zero-weight, zero-denominator, and non-finite category inputs", () => {
  const result = calculateRequiredScoreOnRemaining([
    { id: "bonus", name: "Bonus", weight: 50, assignments: [assignment("bonus", 0, 10, true)] },
    { id: "ignored", name: "Ignored", weight: 0, assignments: [assignment("work", 100, null, false)] },
    { id: "bad", name: "Bad", weight: Number.NaN, assignments: [assignment("work", 100, null, false)] },
  ]);

  assert.deepEqual(result, { requiredAveragePercent: null, isAchievable: false });
});
