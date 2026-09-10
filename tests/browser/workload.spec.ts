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

test("semester workload keeps its heatmap grid and scrolls fixed assignment cards", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");

  const heatmap = page.getByTestId("semester-workload-heatmap");
  await expect(heatmap).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  await expect.poll(() => page.locator("#workload").evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
  await expect(heatmap.locator("button")).toHaveCount(16);
  const heatmapRows = await heatmap.locator("button").evaluateAll((buttons) => buttons.slice(0, 9).map((button) => (button as HTMLElement).offsetTop));
  expect(heatmapRows[0]).toBe(heatmapRows[7]);
  expect(heatmapRows[8]).toBeGreaterThan(heatmapRows[0]);

  const populatedWeekIndex = await heatmap.locator("button").evaluateAll((buttons) => {
    const counts = buttons.map(button => Number(button.querySelector("div > span")?.textContent));
    return counts.indexOf(Math.max(...counts));
  });
  expect(populatedWeekIndex).toBeGreaterThanOrEqual(0);
  await heatmap.locator("button").nth(populatedWeekIndex).click();

  const assignmentStrip = page.getByTestId("semester-workload-assignment-strip");
  const assignmentCard = assignmentStrip.getByTestId("semester-workload-assignment-card").first();
  await expect(assignmentCard).toBeVisible();
  await expect(assignmentCard).toHaveCSS("width", "272px");
  expect(await assignmentStrip.getByTestId("semester-workload-assignment-card").count()).toBeGreaterThan(1);
  const tops = await assignmentStrip.getByTestId("semester-workload-assignment-card").evaluateAll(cards => cards.map(card => card.getBoundingClientRect().top));
  expect(new Set(tops).size).toBe(1);
  await expect.poll(() => assignmentStrip.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeGreaterThan(0);

  await assignmentStrip.focus();
  await page.keyboard.press("End");
  await expect.poll(() => assignmentStrip.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
});
