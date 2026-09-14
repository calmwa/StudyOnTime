import { expect, test } from "@playwright/test";

test("welcome page offers account creation and sign-in; normal workspace has no mode switch", async ({ page }) => {
  await page.goto("/welcome");
  await expect(page.getByRole("heading", { name: /Know what’s due/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Create account", exact: true })).toHaveAttribute("href", "/sign-up");
  await expect(page.getByRole("link", { name: "Log in", exact: true })).toHaveAttribute("href", "/sign-in");
  await page.goto("/");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
  await expect(page.getByRole("group", { name: "Data mode" })).toHaveCount(0);
  await expect(page.getByText("Demo Mode", { exact: true })).toHaveCount(0);
});

for (const mobile of [false, true]) {
  test(`demo login and isolated assignment exploration (${mobile ? "mobile" : "desktop"})`, async ({ page }) => {
    if (mobile) await page.setViewportSize({ width: 390, height: 844 });
    const errors: string[] = [];
    const privateCalls: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("request", request => { if (new URL(request.url()).pathname.startsWith("/api/") && !request.url().includes("/api/demo/session")) privateCalls.push(request.url()); });
    await page.goto("/demo/preview");
    await expect(page).toHaveURL(/\/demo$/);
    await page.getByLabel("Demo username").fill("demo");
    await page.getByLabel("Demo password").fill("wrong");
    await page.getByRole("button", { name: "Log in to demo" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "incorrect" })).toBeVisible();
    await page.getByLabel("Demo password").fill("CoursePilotDemo!");
    await page.getByRole("button", { name: "Log in to demo" }).click();
    await expect(page.getByRole("heading", { name: "Your sample workspace" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Upcoming deadlines" }).getByRole("button", { name: "View assignment: Build a search index", exact: true })).toBeVisible();
    await page.getByRole("region", { name: "Upcoming deadlines" }).getByRole("button", { name: "View assignment: Build a search index", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Build a search index" });
    await expect(dialog).toContainText("Implement a search index");
    await expect(dialog).toContainText("estimated course weight");
    await expect(dialog).toContainText("4–8 hours");
    await page.getByRole("button", { name: "Close assignment overview" }).click();
    await page.getByRole("region", { name: "Upcoming deadlines" }).getByRole("button", { name: "View assignment: CS 201 optional practice", exact: true }).click();
    await expect(page.getByRole("dialog")).toContainText("0 points");
    await expect(page.getByRole("dialog")).toContainText("Not counted toward grade");
    await page.getByRole("button", { name: "Close assignment overview" }).click();
    await expect(page.getByRole("button", { name: "Connect school" })).toHaveCount(0);
    await page.getByRole("button", { name: "View study plan: Work on: Build a search index", exact: true }).click();
    await expect(page.getByRole("dialog")).toContainText("Planned session: 30 minutes");
    await expect(page.getByRole("dialog")).toContainText("Implement a search index");
    await page.getByRole("button", { name: "Close study overview" }).click();
    await page.getByRole("button", { name: "Mark Work on: Build a search index complete", exact: true }).click();
    await expect(page.getByRole("button", { name: "Mark Work on: Build a search index incomplete", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await page.getByLabel("Task title", { exact: true }).fill("Practice in the preview");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("button", { name: "View study plan: Practice in the preview", exact: true })).toBeVisible();
    await page.getByRole("region", { name: "Sample courses" }).getByText("Data Structures", { exact: true }).click();
    await expect(page.getByRole("region", { name: "Late work policy" })).toContainText("Fictional syllabus example");
    await page.getByRole("slider").first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("Could not save that simulated score. Please try again.")).toHaveCount(0);
    await page.getByRole("button", { name: "Close course details" }).click();
    await page.screenshot({ path: `.local-test/screenshots/public-demo-${mobile ? "mobile" : "desktop"}.png`, fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole("button", { name: "Exit preview" }).click();
    await expect(page).toHaveURL(/\/welcome$/);
    await page.goto("/demo/preview");
    await expect(page).toHaveURL(/\/demo$/);
    expect(privateCalls).toEqual([]);
    expect(errors).toEqual([]);
  });
}
