import assert from "node:assert/strict";
import test from "node:test";

import { calculateCourseGrades, calculateRequiredScoreOnRemaining, type CategoryWithAssignments } from "../lib/grades.ts";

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

test("infers points mode for all-zero weights and includes earned extra credit", () => {
  const categories = [{ id: "work", name: "Work", weight: 0, assignments: [
    assignment("graded", 100, 80, true),
    assignment("bonus", 0, 5, true),
    assignment("remaining", 100, null, false),
  ] }];
  const result = calculateCourseGrades(categories);
  assert.equal(result.gradingMode, "points");
  assert.equal(result.currentGradePercent, 85);
  assert.equal(result.gradedWeightSum, 50);
  assert.deepEqual(calculateRequiredScoreOnRemaining(categories, 90), { requiredAveragePercent: 95, isAchievable: true });
});

test("explicit weighted mode with zero weights remains undefined", () => {
  const categories = [{ id: "work", name: "Work", weight: 0, assignments: [assignment("graded", 100, 90, true)] }];
  const result = calculateCourseGrades(categories, undefined, { weighted: true });
  assert.equal(result.gradingMode, "weighted");
  assert.equal(result.currentGradePercent, null);
  assert.deepEqual(calculateRequiredScoreOnRemaining(categories, 90, { weighted: true }), { requiredAveragePercent: null, isAchievable: false });
});

test("Canvas current grade is authoritative, including unavailable status", () => {
  const categories = [{ id: "work", name: "Work", weight: 100, assignments: [assignment("graded", 100, 70, true)] }];
  const available = calculateCourseGrades(categories, undefined, { canvas: { status: "available", currentScore: 89.5, currentGrade: "B+" } });
  assert.equal(available.currentGradePercent, 89.5);
  assert.equal(available.currentLetterGrade, "B+");
  assert.equal(available.gradeSource, "canvas");
  const hidden = calculateCourseGrades(categories, undefined, { canvas: { status: "hidden", currentScore: null, currentGrade: null } });
  assert.equal(hidden.currentGradePercent, null);
  assert.equal(hidden.currentLetterGrade, "N/A");
  assert.equal(hidden.gradeSource, "unavailable");
});

test("excludes excused and omitted assignments from grades and targets", () => {
  const excused = { ...assignment("excused", 100, 0, true), is_excused: true };
  const omitted = { ...assignment("omitted", 100, 0, true), omit_from_final_grade: true };
  const categories = [{ id: "work", name: "Work", weight: 0, assignments: [assignment("kept", 100, 90, true), excused, omitted] }];
  assert.equal(calculateCourseGrades(categories).currentGradePercent, 90);
  assert.deepEqual(calculateRequiredScoreOnRemaining(categories, 90), { requiredAveragePercent: null, isAchievable: true });
});

test("weighted projections do not invent zero grades for empty or unscored groups", () => {
  const categories = [
    { id: "work", name: "Work", weight: 30, assignments: [assignment("graded", 100, 85, true)] },
    { id: "exam", name: "Exam", weight: 70, assignments: [assignment("future", 100, null, false)] },
  ];
  const current = calculateCourseGrades(categories);
  assert.equal(current.projectedGradePercent, 85);
  assert.equal(current.currentGradePercent, 85);
  assert.equal(calculateCourseGrades([categories[1]]).projectedGradePercent, null);
  assert.equal(calculateCourseGrades([{ ...categories[0], assignments: [] }]).projectedGradePercent, null);
  const simulated = calculateCourseGrades([categories[0], { ...categories[1], assignments: [{ ...categories[1].assignments[0], simulated_score: 90 }] }]);
  assert.equal(simulated.projectedGradePercent, 88.5);
});
