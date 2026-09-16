import { expect, test } from "@playwright/test";

test.use({ timezoneId: "America/New_York" });

test("today's budget includes completed sessions and excludes other dates", async ({ page }) => {
  // It is still September 15 in the student's timezone, despite the UTC date.
  await page.clock.setFixedTime(new Date("2026-09-16T02:00:00Z"));
  let completed = false;
  await page.route("**/api/tasks", async route => {
    if (route.request().method() === "PATCH") {
      completed = route.request().postDataJSON().is_completed;
      return route.fulfill({ json: { success: true } });
    }
    const task = (id: string, minutes: number, date: string, done: boolean) => ({
      id, title: id, course_id: "fixture-course", course_code: "TEST 101", scheduled_date: date,
      planned_minutes: minutes, actual_minutes: 0, is_completed: Number(done), task_type: "study",
    });
    await route.fulfill({ json: { tasks: [
      task("Current session", 30, "2026-09-15", completed),
      task("Finished session", 90, "2026-09-15", true),
      task("Tomorrow session", 60, "2026-09-16", false),
      task("Yesterday session", 60, "2026-09-14", false),
    ] } });
  });
  await page.goto("/");
  const budget = page.getByRole("region", { name: "Today's Study Budget" });
  await expect(budget.getByTestId("total-study-budget")).toHaveText("2h 0m");
  await expect(budget).toContainText("1 of 2 tasks done");
  await page.getByRole("button", { name: "Mark Current session complete", exact: true }).click();
  await expect(budget).toContainText("2 of 2 tasks done");
  await expect(budget.getByTestId("total-study-budget")).toHaveText("2h 0m");
  await page.reload();
  await expect(budget.getByTestId("total-study-budget")).toHaveText("2h 0m");
});

test("empty budgets explain how to schedule time and sub-hour budgets show hours on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date("2026-09-15T12:00:00Z"));
  let hasTask = false;
  await page.route("**/api/tasks", route => route.fulfill({ json: { tasks: hasTask ? [{
    id: "short-session", title: "Short session", course_id: "fixture-course", scheduled_date: "2026-09-15",
    planned_minutes: 30, actual_minutes: 0, is_completed: 0, task_type: "study",
  }] : [] } }));
  await page.goto("/");
  const budget = page.getByRole("region", { name: "Today's Study Budget" });
  await expect(budget.getByTestId("total-study-budget")).toHaveText("0h 0m");
  await expect(budget).toContainText("No study sessions scheduled today.");
  await budget.getByRole("link", { name: "Plan study time" }).click();
  await expect(page).toHaveURL(/#tasks$/);
  hasTask = true;
  await page.goto("/");
  await expect(budget.getByTestId("total-study-budget")).toHaveText("0h 30m");
  await expect(budget.getByRole("link", { name: "Plan study time" })).toHaveCount(0);
  expect(await budget.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
});
