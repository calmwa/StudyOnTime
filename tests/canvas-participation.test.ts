import test from "node:test";
import assert from "node:assert/strict";
import { participationEvidence, participationStatus, type Participation } from "../lib/canvas-participation.ts";

const now = Date.parse("2026-12-26T12:00:00Z");
const past = { start_at: "2026-09-01T08:00:00-04:00", end_at: "2026-12-26T07:00:00-05:00" };
const next = { start_at: "2027-01-01T00:00:00Z", end_at: "2027-04-01T00:00:00Z" };
const current = { start_at: past.end_at, end_at: next.start_at };
const student = { type: "student", enrollment_state: "active" };
const status = (data: Participation) => participationStatus(participationEvidence({ term: past, enrollments: [student], ...data }), now);

test("institution boundaries, overrides and multiple enrollments", () => {
  assert.equal(status({}), "concluded");
  assert.equal(status({ term: next }), "upcoming");
  assert.equal(status({ term: current }), "active");
  assert.equal(status({ term: { ...past, overrides: { StudentEnrollment: current } } }), "active");
  assert.equal(status({ ...current, restrict_enrollments_to_course_dates: false }), "concluded");
  const course = { ...current, restrict_enrollments_to_course_dates: true };
  assert.equal(status(course), "active");
  const section = { ...course, sections: [{ id: 2, ...next, restrict_enrollments_to_section_dates: true }] };
  assert.equal(status(section), "upcoming");
  assert.equal(status({ ...section, enrollments: [{ ...student, ...past }] }), "concluded");
  assert.equal(status({ enrollments: [{ ...student, ...past }, { ...student, ...current }] }), "active");
  assert.equal(status({ term: current, workflow_state: "completed" }), "concluded");
});

test("missing, malformed and conflicting evidence stays unverified", () => {
  assert.equal(participationStatus(null, now), "unknown");
  assert.equal(status({ term: undefined }), "unknown");
  assert.equal(status({ term: { start_at: past.start_at } }), "unknown");
  assert.equal(status({ term: { start_at: past.start_at, end_at: null } }), "active");
  assert.equal(status({ enrollments: [{ ...student, course_section_id: 8 }], sections: [] }), "unknown");
  assert.equal(participationStatus("[[0,null],[null,null]]", now), "unknown");
  assert.equal(status({ term: { ...past, end_at: "bad" } }), "unknown");
  assert.equal(status({ sections: [{ id: 2, ...next }] }), "unknown");
});
