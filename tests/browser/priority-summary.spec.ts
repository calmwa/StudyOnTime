import { expect, test } from "@playwright/test";

for (const width of [1440, 390]) {
  test(`top study priority opens the assignment summary without starting focus at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    let createdTasks = 0;
    page.on("request", request => {
      if (request.url().endsWith("/api/tasks") && request.method() === "POST") createdTasks++;
    });
    await page.goto("/");
    const card = page.getByRole("button", { name: /^View assignment summary:/ });
    await expect(card).toBeVisible();
    const name = (await card.getAttribute("aria-label"))!.replace("View assignment summary: ", "");
    // The heading area of the card is clickable, not just the assignment title.
    await card.click({ position: { x: 20, y: 20 } });
    const dialog = page.getByRole("dialog", { name, exact: true });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Assignment overview");
    await expect(dialog).toContainText("Percentage of your grade");
    await expect(dialog).toContainText("Due date");
    await expect(page.getByText("Focus Session", { exact: true })).toHaveCount(0);
    expect(createdTasks).toBe(0);
    await page.keyboard.press("Escape");
    await expect(card).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    await page.getByRole("button", { name: "Close assignment overview", exact: true }).click();
    await expect(card).toBeFocused();
    await page.getByRole("button", { name: "Start Focus (50m)", exact: true }).click();
    await expect(page.getByText("Focus Session", { exact: true })).toBeVisible();
    await expect(dialog).not.toBeVisible();
  });
}
