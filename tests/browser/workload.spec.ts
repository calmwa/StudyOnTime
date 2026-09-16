import { expect, test } from "@playwright/test";

test.use({ timezoneId: "America/New_York" });

test.beforeEach(async ({ page }) => {
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
      await route.abort();
      throw new Error(`Local browser test attempted an external request to ${url.hostname}`);
    }
    await route.continue();
  });
});

test("past weeks stay selectable and advance automatically at the next local week", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-09-13T23:59:00-04:00") });
  await page.clock.pauseAt(new Date("2026-09-13T23:59:58-04:00"));
  await page.route("**/api/courses", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    for (const course of body.courses) {
      for (const assignment of course.assignments) assignment.due_at = "2026-09-13T12:00:00-04:00";
    }
    await route.fulfill({ response, json: body });
  });
  await page.goto("/");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
  const heatmap = page.getByTestId("semester-workload-heatmap");
  const week4 = heatmap.getByRole("button", { name: /^Week 4,/ });
  const week5 = heatmap.getByRole("button", { name: /^Week 5,/ });
  await expect(week4).toHaveAttribute("data-week-state", "current");
  await expect(week4).toHaveAttribute("aria-current", "date");
  await expect(week5).toHaveAttribute("data-week-state", "upcoming");
  await expect(heatmap.locator('[data-week-state="past"]')).toHaveCount(3);

  await page.clock.runFor(3_000);
  await expect(week4).toHaveAttribute("data-week-state", "past");
  await expect(week4).toHaveAccessibleName(/passed/);
  await expect(week4).toHaveClass(/bg-gray-800/);
  await expect(week5).toHaveAttribute("aria-current", "date");
  await expect(heatmap.locator('[data-week-state="past"]')).toHaveCount(4);
  await week4.click();
  await expect(week4).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Past week", { exact: true })).toBeVisible();
  await expect(page.getByTestId("semester-workload-assignment-strip")).toHaveAccessibleName("Week 4 scheduled deliverables");
  await expect(page.getByTestId("semester-workload-assignment-card").first()).toBeVisible();
});

test("weekly deliverables stack upcoming first and overdue newest first on mobile and desktop", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-09-16T12:00:00-04:00") });
  await page.route("**/api/courses", async route => {
    const response = await route.fetch(); const data = await response.json();
    data.courses.forEach((course: any) => { course.assignments = []; });
    data.courses[0].assignments = [19, 15, 17, 14, 18, 16].map(day => ({
      id: `stack-${day}`, name: `Deliverable ${day}: ${"Assignment requirements ".repeat(6)}`,
      due_at: `2026-09-${day}T18:00:00-04:00`, points_possible: 10,
      is_graded: false, is_submitted: false, assignment_type: "assignment",
    }));
    await route.fulfill({ response, json: data });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
  const heatmap = page.getByTestId("semester-workload-heatmap");
  await expect(heatmap.locator("button")).toHaveCount(16);
  const heatmapRows = await heatmap.locator("button").evaluateAll(buttons => buttons.slice(0, 9).map(button => (button as HTMLElement).offsetTop));
  expect(heatmapRows[0]).toBe(heatmapRows[7]);
  expect(heatmapRows[8]).toBeGreaterThan(heatmapRows[0]);
  await expect(page.getByTestId("semester-workload-assignment-strip")).toHaveCount(0);
  await heatmap.getByRole("button", { name: /^Week 5,/ }).click();
  const list = page.getByTestId("semester-workload-assignment-strip");
  const cards = list.getByTestId("semester-workload-assignment-card");
  await expect(list).toHaveAccessibleName("Week 5 scheduled deliverables");
  await expect(cards).toHaveCount(6);
  expect(await cards.locator("time").evaluateAll(items => items.map(item => item.getAttribute("datetime")))).toEqual([16, 17, 18, 19, 15, 14].map(day => `2026-09-${day}T18:00:00-04:00`));
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const bounds = await cards.evaluateAll(items => items.map(item => { const rect = item.getBoundingClientRect(); return { top: rect.top, bottom: rect.bottom, left: rect.left, width: rect.width, clipped: item.scrollHeight > item.clientHeight }; }));
    for (let i = 0; i < bounds.length; i++) {
      expect(bounds[i].clipped).toBe(false);
      expect(bounds[i].left).toBe(bounds[0].left);
      expect(bounds[i].width).toBe(bounds[0].width);
      if (i > 0) expect(bounds[i].top).toBeGreaterThanOrEqual(bounds[i - 1].bottom);
    }
    expect(await list.evaluate(element => element.scrollHeight <= element.clientHeight && element.scrollWidth <= element.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await cards.last().getByRole("button").click();
  await expect(page.getByRole("dialog")).toContainText("Deliverable 14:");
});
