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
    const navigation = page.getByRole("navigation", { name: "Dashboard sections" });
    for (const id of ["overview", "workload", "tasks", "courses", "announcements", "deadlines", "study-tools"]) {
      await expect(page.locator(`#${id}`)).toHaveCount(1);
      const link = navigation.locator(`a[href="#${id}"]`);
      await link.focus();
      await page.keyboard.press("Enter");
      await expect(page.locator(`#${id}`)).toBeFocused();
    }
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
    const simulator = page.getByRole("button", { name: /Grade Simulator/ });
    await simulator.click();
    await expect(simulator).toHaveAttribute("aria-expanded", "true");
    await page.getByRole("slider").first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("Could not save that simulated score. Please try again.")).toHaveCount(0);
    await page.getByRole("button", { name: "Close course details" }).click();
    const weekly = page.getByTestId("semester-workload-assignment-strip");
    const completion = weekly.getByRole("checkbox", { name: "Mark complete: Build a search index", exact: true });
    const weeks = page.getByTestId("semester-workload-heatmap").getByRole("button");
    // Relative demo deadlines must remain reachable even between academic terms.
    await expect(weeks).toHaveCount(16);
    await expect(weeks.and(page.locator('[aria-current="date"]'))).toHaveCount(1);
    await expect(page.getByRole("button", { name: /^Week \d+, upcoming, [1-9]\d* scheduled/ }).first()).toBeVisible();
    // The upcoming sample assignment may be in the next week, especially on
    // Sunday. Navigate the actual calendar rather than assuming today's week.
    for (const week of await weeks.all()) {
      await week.click();
      await expect(week).toHaveAttribute("aria-expanded", "true");
      if (await completion.count()) break;
    }
    await expect(completion).toBeVisible();
    await completion.click();
    await expect(weekly.getByRole("checkbox", { name: "Mark incomplete: Build a search index", exact: true })).toBeChecked();
    await weekly.getByRole("checkbox", { name: "Mark incomplete: Build a search index", exact: true }).click();
    await page.getByRole("button", { name: "Collapse deliverables", exact: true }).click();
    const announcements = page.getByRole("region", { name: "Announcements", exact: true });
    await expect(announcements).toContainText("Project submission checklist");
    await announcements.getByTitle("Mark as read", { exact: true }).first().click();
    await expect(announcements.getByTitle("Mark as read", { exact: true })).toHaveCount(2);
    await page.getByRole("button", { name: "Open weekly planner", exact: true }).click();
    const planner = page.getByRole("dialog", { name: "Weekly study plan", exact: true });
    await planner.getByLabel("Daily study budget").selectOption("1");
    await planner.getByRole("button", { name: "Generate sample plan" }).click();
    await expect(planner.getByRole("status")).toContainText("sample sessions");
    await expect(planner.getByRole("heading", { level: 3 })).toHaveCount(7);
    await planner.getByRole("button", { name: "Close preview panel" }).click();
    await page.getByRole("button", { name: "Sync Canvas", exact: true }).click();
    const connection = page.getByRole("dialog", { name: "Connect your own Canvas account", exact: true });
    await expect(connection).toContainText("fictional Canvas-style courses");
    await expect(connection.getByRole("link", { name: "Create your account" })).toHaveAttribute("href", "/sign-up");
    await page.keyboard.press("Escape");
    await page.mouse.move(700, 0);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({ path: `.local-test/screenshots/public-demo-overview-${mobile ? "mobile" : "desktop"}.png` });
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
