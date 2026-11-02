import { test, expect } from "@playwright/test";

test("study recommendations explain priority and open a contextual assignment on mobile", async ({ page, request }) => {
  test.skip(process.env.NEXT_PUBLIC_STUDY_BUDDY_ENABLED === "false", "Requires local Study Buddy preview");
  const data = await (await request.get("/api/courses")).json();
  const course = data.courses.find((item: { assignments?: unknown[] }) => item.assignments?.length);
  const assignment = course.assignments[0];
  const due = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  await page.route("**/api/courses", route => route.fulfill({ json: { ...data, courses: [{ ...course, assignments: [{ ...assignment, name: "Next study assignment", due_at: due, is_submitted: false, is_graded: false, is_completed_locally: false, is_excused: false }] }] } }));
  await page.route("**/api/tasks", route => route.fulfill({ json: { tasks: [{ id: "progress", course_id: course.id, assignment_id: assignment.id, title: "Earlier review", scheduled_date: "2026-01-01", is_completed: true, actual_minutes: 20, planned_minutes: 20, task_type: "study" }] } }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const recommendations = page.getByRole("region", { name: "Suggested study sessions" });
  await expect(recommendations).toContainText("Due within 48 hours");
  await expect(recommendations).toContainText("1 study task completed · 20 study minutes logged");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await recommendations.getByRole("link", { name: "Continue studying: Next study assignment" }).click();
  await expect(page).toHaveURL(new RegExp(`assignment=${encodeURIComponent(assignment.id)}`));
  await expect(page.getByRole("heading", { name: "Study Buddy", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Your study starting point" })).toBeVisible();
});
