import { expect, test } from "@playwright/test";

test("realistic gradebook handles long codes, excused work, zero-point items and failed keyboard saves", async ({ page }) => {
  await page.route("**/*", async route => {
    if (!["127.0.0.1", "localhost"].includes(new URL(route.request().url()).hostname)) return route.abort();
    return route.continue();
  });
  await page.route("**/api/courses", async route => {
    const response = await route.fetch();
    const body = await response.json();
    const course = body.courses[0];
    course.code = "202680-TEST-4000-001:TEST-5000-001-CROSSLISTED_COURSE_WITH_A_LONG_CODE";
    course.name = "Realistic gradebook fixture";
    course.apply_assignment_group_weights = false;
    course.grades = { ...course.grades, currentGradePercent: 0, currentLetterGrade: "F", gradeSource: "canvas", gradingMode: "points" };
    const base = { score_received: null, simulated_score: null, is_graded: false };
    course.categories = [{ id: "fixture-group", name: "Available work", weight: 0, assignments: [
      { ...base, id: "fixture-excused", name: "Excused practice", points_possible: 100, is_excused: true },
      { ...base, id: "fixture-zero", name: "Zero point task", points_possible: 0 },
      { ...base, id: "fixture-submitted", name: "Submitted work", points_possible: 10, is_submitted: true },
      { ...base, id: "fixture-pending", name: "Upcoming work", points_possible: 20 },
    ] }];
    body.courses = [course];
    await route.fulfill({ response, json: body });
  });
  await page.route("**/api/announcements", async route => {
    if (route.request().method() === "PATCH") return route.fulfill({ status: 503, json: { error: "Announcement saving is temporarily unavailable" } });
    return route.fulfill({ json: { announcements: [{ id: "announcement-fixture", course_id: "course-fixture", course_code: "202680-TEST-4000-001:TEST-5000-001-CROSSLISTED_COURSE_WITH_A_LONG_CODE", course_name: "Fixture", course_color: "#10B981", title: "Fixture announcement", message: "A short update", posted_at: new Date().toISOString(), author_name: "Instructor", is_read: 0 }] } });
  });
  await page.goto("/");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
  await expect(page.getByText("Current Canvas grade", { exact: true })).toBeVisible();
  await expect(page.locator("#courses")).toContainText("0%");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await page.getByText("Realistic gradebook fixture", { exact: true }).click();
  const simulator = page.getByRole("button", { name: /Grade Simulator/ });
  await simulator.click();
  await expect(simulator).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("slider", { name: "Simulated score for Excused practice" })).toHaveCount(0);
  await expect(page.getByRole("slider", { name: "Simulated score for Zero point task" })).toHaveCount(0);
  await expect(page.getByText("Excused", { exact: true })).toBeVisible();
  await expect(page.getByText("Submitted — awaiting grade", { exact: true })).toBeVisible();
  let writes = 0;
  await page.route("**/api/assignments/simulate", async route => {
    writes++;
    await route.fulfill({ status: 503, json: { error: "Temporarily unavailable" } });
  });
  const slider = page.getByRole("slider", { name: "Simulated score for Upcoming work" });
  await slider.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("alert").filter({ hasText: "Could not save" })).toBeVisible();
  await expect(slider).toBeEnabled();
  expect(writes).toBe(1);
  await page.getByRole("button", { name: "Reset Simulation" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Could not reset" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reset Simulation" })).toBeEnabled();
  await page.getByRole("button", { name: "Close course details" }).click();
  const announcements = page.locator("#announcements");
  await announcements.getByRole("button", { name: "Mark as read" }).click();
  await expect(announcements.getByRole("alert")).toContainText("Announcement saving is temporarily unavailable");
  await expect(announcements.getByRole("button", { name: "Mark as read" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});
