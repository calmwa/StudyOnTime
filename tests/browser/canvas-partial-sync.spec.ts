import { test, expect } from "@playwright/test";

test("a partial Canvas sync refreshes saved courses and shows the failure", async ({ page }) => {
  let synced = false;
  await page.route("**/api/settings", async route => {
    const response = await route.fetch();
    await route.fulfill({ json: { ...await response.json(), has_token: true, app_mode: "live" } });
  });
  await page.route("**/api/courses", async route => {
    const response = await route.fetch(); const data = await response.json();
    if (synced) data.courses[0].name = "Recovered course after partial sync";
    await route.fulfill({ json: data });
  });
  await page.route("**/api/canvas/sync", route => {
    synced = true;
    return route.fulfill({ status: 207, json: { success: false, partial: true, syncedCoursesCount: 0, savedCoursesCount: 1, errors: ["Assignment sync needs a retry"], error: "The course was saved, but assignments need a retry." } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Sync Canvas", exact: true }).click();
  await expect(page.locator("#courses")).toContainText("Recovered course after partial sync");
  await expect(page.getByRole("alert").filter({ hasText: "assignments need a retry" })).toBeVisible();
});
