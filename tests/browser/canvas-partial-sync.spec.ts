import { test, expect } from "@playwright/test";

test("a partial Canvas sync refreshes saved courses and shows the failure", async ({ page }) => {
  let syncAttempts = 0;
  await page.route("**/api/settings", async route => {
    const response = await route.fetch();
    await route.fulfill({ json: { ...await response.json(), has_token: true, app_mode: "live" } });
  });
  await page.route("**/api/courses", async route => {
    const response = await route.fetch(); const data = await response.json();
    if (syncAttempts) data.courses[0].name = syncAttempts === 1 ? "Recovered course after partial sync" : "Recovered course after retry";
    await route.fulfill({ json: data });
  });
  await page.route("**/api/canvas/sync", route => {
    syncAttempts++;
    if (syncAttempts > 1) return route.fulfill({ json: { success: true, partial: false, syncedCoursesCount: 1, savedCoursesCount: 1, errors: [] } });
    return route.fulfill({ status: 207, json: { success: false, partial: true, syncedCoursesCount: 0, savedCoursesCount: 1, errors: ["Assignment sync needs a retry"], error: "The course was saved, but assignments need a retry." } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Sync Canvas", exact: true }).click();
  await expect(page.locator("#courses")).toContainText("Recovered course after partial sync");
  await expect(page.getByRole("alert").filter({ hasText: "assignments need a retry" })).toBeVisible();
  await page.getByRole("button", { name: "Sync Canvas", exact: true }).click();
  await expect(page.locator("#courses")).toContainText("Recovered course after retry");
  await expect(page.getByRole("alert").filter({ hasText: "assignments need a retry" })).toHaveCount(0);
  expect(syncAttempts).toBe(2);
});

for (const width of [390, 1366]) {
  test(`winter break keeps unverified and concluded courses outside active cards at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.route("**/api/courses", async route => {
      const response = await route.fetch();
      const data = await response.json();
      if (route.request().headers()["x-course-view"] === "active") {
        data.otherCourses = data.courses.slice(0, 2).map((c: object, i: number) => ({ ...c, lifecycle: i ? "unknown" : "concluded" }));
        data.courses = [];
        data.overall = { totalCourses: 0, estimatedGPA: null, averageGradePercent: null };
      }
      await route.fulfill({ json: data });
    });
    await page.goto("/");
    await expect(page.getByText("No verified active courses right now.")).toBeVisible();
    const summary = page.getByText("Other Canvas courses (2)");
    await expect(page.getByText(/Some Canvas courses have unverified dates/)).toBeVisible();
    await summary.click();
    await expect(page.getByText(/Participation dates unverified/)).toBeVisible();
    await expect(page.getByRole("button", { name: /— concluded/ })).toBeVisible();
    expect(await page.locator("#courses").evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  });
}
