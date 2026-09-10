import { expect, test } from "@playwright/test";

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

test("semester workload keeps week blocks readable in a keyboard-scrollable timeline", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");

  const timeline = page.getByTestId("semester-workload-timeline");
  await expect(timeline).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  await expect.poll(() => page.locator("#workload").evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
  await expect(timeline.locator("button")).toHaveCount(16);
  await expect(timeline.locator("button").first()).toHaveCSS("width", "76px");

  await timeline.focus();
  await page.keyboard.press("End");
  await expect.poll(() => timeline.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
});
