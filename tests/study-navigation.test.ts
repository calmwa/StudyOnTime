import test from "node:test";
import assert from "node:assert/strict";
import { urgentAssignments, studyAssignment, assignmentResources, courseModulesUrl } from "../lib/study-navigation.ts";

test("urgent count and order include all overdue and 48-hour work, including zero points", () => {
  const now = Date.parse("2026-09-14T12:00:00Z");
  const a = (id: string, hours: number, flags = {}) => ({ id, name: id, points_possible: 0, due_at: new Date(now + hours * 3_600_000).toISOString(), ...flags });
  const rows = [a("old", -72), a("later", 48), a("recent", -1), a("soon", 1), a("now", 0), a("future", 48.01), a("submitted", 1, { is_submitted: true }), a("graded", -1, { is_graded: true }), a("excused", -1, { is_excused: true }), a("undated", 1, { due_at: null }), a("invalid", 1, { due_at: "bad" })];
  assert.deepEqual(urgentAssignments(rows, now).map(a => a.id), ["now", "soon", "later", "recent", "old"]);
  assert.equal(rows[0].id, "old", "Sorting must not mutate dashboard data");
  assert.deepEqual(urgentAssignments([], now), []);
});

test("study tasks resolve by ID and never guess between duplicate or missing assignments", () => {
  const assignments = [{ id: "one", name: "Project", points_possible: 10 }, { id: "two", name: "Project", points_possible: 20 }, { id: "three", name: "Reading", points_possible: 0 }];
  assert.equal(studyAssignment({ assignment_id: "two", title: "Renamed task" }, assignments)?.id, "two");
  assert.equal(studyAssignment({ assignment_id: "deleted", title: "Reading" }, assignments), undefined);
  assert.equal(studyAssignment({ title: "Study: Project" }, assignments), undefined);
  assert.equal(studyAssignment({ title: "Work on: Reading" }, assignments)?.id, "three");
  assert.equal(studyAssignment({ title: "Study: Read" }, assignments), undefined);
});

test("resources preserve exact Canvas module links and reject hostile or unrelated URLs", () => {
  const base = "https://school.instructure.com/courses/123/assignments/456";
  const html = `<a href="/courses/123/modules/items/789">Module 2 &amp; examples</a>
    <a href='/courses/123/pages/review?module_item_id=789&amp;view=student'>Review</a>
    <a href="/courses/123/modules/items/789">Duplicate</a>
    <a href="javascript:alert(1)">Unsafe</a><a href="&#106;avascript:alert(1)">Encoded</a>
    <a href="https://evil.example/courses/123/modules/1">External</a>
    <a href="/courses/999/modules/1">Another course</a>
    <a href="//school.instructure.com.evil.example/courses/123/modules/1">Bad host</a>
    <a href="${base}">Self</a>`;
  const result = assignmentResources(html, base);
  assert.equal(result.length, 2);
  assert.equal(result[0].url, "https://school.instructure.com/courses/123/modules/items/789");
  assert.equal(result[1].url, "https://school.instructure.com/courses/123/pages/review?module_item_id=789&view=student");
  assert.equal(assignmentResources(html, null).length, 0);
  assert.equal(courseModulesUrl("https://school.instructure.com/courses/123"), "https://school.instructure.com/courses/123/modules");
  assert.equal(courseModulesUrl("javascript:alert(1)"), null);
});
