import test from "node:test";
import assert from "node:assert/strict";
import { recommendStudyAssignments, type RecommendationAssignment } from "../lib/study-recommendations.ts";

const now = new Date(2026, 9, 9, 12);
const day = 86_400_000;
const due = (days: number) => new Date(now.getTime() + days * day).toISOString();
const assignment = (id: string, days: number | null, extra: Partial<RecommendationAssignment> = {}): RecommendationAssignment => ({ id, name: id, due_at: days === null ? null : due(days), ...extra });
const course = (assignments: RecommendationAssignment[]) => [{ id: "course", code: "CS", assignments }];
const today = "2026-10-09";

test("near deadlines precede planned work; old overdue and distant work do not crowd out current work", () => {
  const tasks = [{ course_id: "course", assignment_id: "planned", scheduled_date: today, is_completed: false, actual_minutes: 0 }];
  const result = recommendStudyAssignments(course([assignment("old", -40), assignment("far", 30), assignment("planned", 10), assignment("urgent", 1), assignment("overdue", -1), assignment("undated", null)]), tasks, now);
  assert.deepEqual(result.map(item => item.assignmentId), ["overdue", "urgent", "planned"]);
  assert.match(result[2].reason, /plan today/);
});

test("submitted, graded, locally completed and excused work is excluded even when planned today", () => {
  const assignments = [assignment("submitted", 1, { is_submitted: 1 }), assignment("graded", 1, { is_graded: true }), assignment("done", 1, { is_completed_locally: true }), assignment("excused", 1, { is_excused: 1 }), assignment("remaining", 3)];
  const tasks = assignments.map(item => ({ course_id: "course", assignment_id: item.id, scheduled_date: today, is_completed: false, actual_minutes: 0 }));
  assert.deepEqual(recommendStudyAssignments(course(assignments), tasks, now).map(item => item.assignmentId), ["remaining"]);
});

test("progress uses matching assignment and course tasks; task completion does not imply assignment completion or mastery", () => {
  const tasks = [
    { course_id: "course", assignment_id: "active", scheduled_date: today, is_completed: true, actual_minutes: 25 },
    { course_id: "other", assignment_id: "active", scheduled_date: today, is_completed: true, actual_minutes: 900 },
    { course_id: "course", assignment_id: "other", scheduled_date: today, is_completed: true, actual_minutes: 900 },
  ];
  const [result] = recommendStudyAssignments(course([assignment("active", 1)]), tasks, now);
  assert.equal(result.action, "Continue studying");
  assert.equal(result.progress, "1 study task completed · 25 study minutes logged");
  assert.doesNotMatch(result.progress, /master|understand|ready/i);
});

test("undated work is available, invalid dates are excluded, duplicates collapse, and inputs stay unchanged", () => {
  const courses = course([assignment("undated", null), assignment("invalid", null, { due_at: "invalid" }), assignment("undated", null)]);
  const before = JSON.stringify(courses);
  const [result] = recommendStudyAssignments(courses, [], now);
  assert.equal(result.assignmentId, "undated");
  assert.equal(result.action, "Start studying");
  assert.match(result.reason, /No due date/);
  assert.equal(JSON.stringify(courses), before);
  assert.deepEqual(recommendStudyAssignments([], [], now), []);
});

test("an explicit unfinished plan today can surface work beyond the usual deadline window", () => {
  const [result] = recommendStudyAssignments(course([assignment("far", 30)]), [{ course_id: "course", assignment_id: "far", scheduled_date: today, is_completed: false, actual_minutes: 10 }], now);
  assert.match(result.reason, /plan today/);
  assert.equal(result.action, "Continue studying");
});

test("hidden courses are omitted even when their assignments are planned today", () => {
  const courses = [{ ...course([assignment("hidden", 1)])[0], is_hidden: 1 }, { id: "visible", code: "V", assignments: [assignment("visible", 1)] }];
  const tasks = [{ course_id: "course", assignment_id: "hidden", scheduled_date: today, is_completed: false, actual_minutes: 0 }];
  assert.deepEqual(recommendStudyAssignments(courses, tasks, now).map(item => item.assignmentId), ["visible"]);
});
