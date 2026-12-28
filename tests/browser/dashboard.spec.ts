import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const sectionIds = ["overview", "workload", "tasks", "courses", "announcements", "deadlines", "study-tools"];

async function openDashboard(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
  await expect(page.locator("#courses")).toContainText("ITCS 6114");
}

test.beforeEach(async ({ page }) => {
  // Fail before a browser ever sends a request to Clerk or another remote host.
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
      await route.abort();
      throw new Error(`Local browser test attempted an external request to ${url.hostname}`);
    }
    await route.continue();
  });
});

test("desktop sidebar scrolls on hover, click, and keyboard activation", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/api/tasks", route => route.request().method() === "GET" ?
    route.fulfill({ json: { tasks: [] } }) : route.fallback());
  await openDashboard(page);
  const navigation = page.getByRole("navigation", { name: "Dashboard sections", exact: true });
  const taskLink = navigation.getByRole("link", { name: "Today's tasks", exact: true });
  const planLink = page.getByRole("region", { name: "Today's Study Budget", exact: true })
    .getByRole("link", { name: "Plan study time", exact: true });

  for (const id of sectionIds) {
    await expect(page.locator(`#${id}`)).toHaveCount(1);
    await expect(navigation.locator(`a[href="#${id}"]:visible`)).toHaveCount(1);
  }

  await expect(planLink).toBeVisible();
  await expect(planLink).toHaveAttribute("href", "#tasks");
  await expect(page.locator('a[href="#tasks"]:visible')).toHaveCount(2);
  await planLink.click();
  await expect(page).toHaveURL(/#tasks$/);
  await expect(page.locator("#tasks")).toBeInViewport();
  await expect(taskLink).toHaveAttribute("aria-current", "location");

  await navigation.locator('a[href="#courses"]:visible').hover();
  await expect.poll(() => page.locator("#courses").evaluate((element) => element.getBoundingClientRect().top)).toBeLessThan(200);
  await navigation.locator('a[href="#overview"]:visible').click();
  await expect(page).toHaveURL(/#overview$/);
  await expect(navigation.locator('a[href="#overview"]:visible')).toHaveAttribute("aria-current", "location");

  const studyTools = navigation.locator('a[href="#study-tools"]:visible');
  await studyTools.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#study-tools")).toBeFocused();
  await expect(page.getByRole("button", { name: "Open weekly planner", exact: true })).toBeInViewport();

  await navigation.locator('a[href="#overview"]:visible').click();
  await expect.poll(() => page.locator("#overview").evaluate((element) => element.getBoundingClientRect().top)).toBeLessThan(200);
  await page.mouse.move(700, 0);
  await page.evaluate(() => { window.scrollTo({ top: 0, behavior: "instant" }); (document.activeElement as HTMLElement)?.blur(); });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await mkdir(".local-test/screenshots", { recursive: true });
  await page.screenshot({ path: ".local-test/screenshots/dashboard-desktop.png", fullPage: false });
  expect(errors).toEqual([]);
});

test("new study tasks persist and failed completion is rolled back", async ({ page }) => {
  await openDashboard(page);
  const title = `Browser practice ${Date.now()}`;
  const tasks = page.locator("#tasks");
  await tasks.getByRole("button", { name: "Add", exact: true }).click();
  await tasks.getByLabel("Task title", { exact: true }).fill(title);
  await tasks.getByLabel("Planned minutes", { exact: true }).fill("30");
  const created = page.waitForResponse((response) => response.url().endsWith("/api/tasks") && response.request().method() === "POST");
  await tasks.getByRole("button", { name: "Save", exact: true }).click();
  expect((await created).ok()).toBeTruthy();
  await expect(tasks.getByText(title, { exact: true })).toBeVisible();
  await page.reload();
  await expect(tasks.getByText(title, { exact: true })).toBeVisible();

  await page.route("**/api/tasks", async (route) => {
    if (route.request().method() === "PATCH") {
      await route.fulfill({ status: 503, json: { error: "Study tasks are temporarily unavailable. Try again." } });
    } else await route.fallback();
  });
  const complete = tasks.getByRole("button", { name: `Mark ${title} complete`, exact: true });
  await complete.click();
  await expect(page.getByRole("alert").filter({ hasText: "Study tasks are temporarily unavailable" }).first()).toBeVisible();
  await expect(complete).toBeVisible();

  await page.unroute("**/api/tasks");
  await complete.click();
  await expect(tasks.getByRole("button", { name: `Mark ${title} incomplete`, exact: true })).toBeVisible();
  await page.reload();
  await expect(tasks.getByRole("button", { name: `Mark ${title} incomplete`, exact: true })).toBeVisible();
});

test("a failed dashboard load shows a recoverable error", async ({ page }) => {
  let fail = true;
  await page.route("**/api/courses", async (route) => {
    if (fail) await route.fulfill({ status: 503, json: { error: "Course service is unavailable. Please retry." } });
    else await route.fallback();
  });
  await page.goto("/");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Course service is unavailable");
  await expect(page.locator("#courses")).toHaveCount(0);
  fail = false;
  await page.getByRole("button", { name: "Retry loading dashboard" }).click();
  await expect(page.locator("#courses")).toContainText("ITCS 6114");
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
});

test("Canvas setup preserves an entered PAT and allows retry after failed saving or discovery", async ({ page }) => {
  await openDashboard(page);
  const message = "The app cannot reach its database right now. Please try again shortly. If this continues, contact support.";
  let phase: "save-failed" | "courses-failed" | "recovered" = "save-failed";
  let courseRequests = 0;
  await page.route("**/api/canvas/test", route => route.fulfill({ json: { success: true, user: { name: "Fixture Student" } } }));
  await page.route("**/api/settings", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    await route.fulfill({ status: phase === "save-failed" ? 503 : 200,
      json: phase === "save-failed" ? { success: false, error: message } : { success: true } });
  });
  await page.route("**/api/canvas/courses", async route => {
    courseRequests++;
    await route.fulfill({ status: phase === "courses-failed" ? 503 : 200,
      json: phase === "courses-failed" ? { error: message } : { courses: [{ id: 7, course_code: "TEST 101", name: "Fixture course" }] } });
  });
  await page.getByRole("button", { name: "Open settings" }).click();
  const input = page.locator('input[type="password"]');
  await input.fill("fixture-pat-for-local-browser-only");
  const verify = page.getByRole("button", { name: "Test Connection", exact: true });
  await verify.click();
  await expect(page.getByRole("alert").filter({ hasText: message })).toBeVisible();
  await expect(page.getByText("Connected as Fixture Student")).toHaveCount(0);
  await expect(input).toHaveValue("fixture-pat-for-local-browser-only");
  await expect(verify).toBeEnabled();
  expect(courseRequests).toBe(0);
  phase = "courses-failed";
  await verify.click();
  await expect(page.getByRole("alert").filter({ hasText: message })).toBeVisible();
  await expect(page.getByText("Connected as Fixture Student")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sync 1 Courses to App" })).toHaveCount(0);
  phase = "recovered";
  await verify.click();
  await expect(page.getByText("Connected as Fixture Student")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sync 1 Courses to App" })).toBeEnabled();
});

test("recommended focus sessions are saved as real study tasks", async ({ page, request }) => {
  await openDashboard(page);
  await page.getByRole("button", { name: "Start Focus (50m)", exact: true }).click();
  await expect(page.getByText("Focus Session", { exact: true })).toBeVisible();
  const title = await page.getByRole("heading", { level: 3 }).filter({ hasText: "Work on:" }).innerText();
  const response = await request.get("/api/tasks");
  expect(response.ok()).toBeTruthy();
  const data = await response.json();
  const saved = data.tasks.find((task: { title: string }) => task.title === title);
  expect(saved.id).not.toMatch(/^task-focus-/);
  expect(saved.assignment_id).toBeTruthy();
});

test("study tools generate an offline quiz grounded in demo material", async ({ page }) => {
  await openDashboard(page);
  await page.getByRole("button", { name: "Open Study Buddy", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Study Buddy", exact: true })).toBeVisible();
  await page.getByLabel("Study course", { exact: true }).selectOption({ index: 1 });
  await page.getByRole("button", { name: "Generate practice quiz", exact: true }).click();
  await expect(page.getByText("AI is unavailable. Practice with these source passages.", { exact: true })).toBeVisible();
  await page.getByText("Reveal answer", { exact: true }).first().click();
  await expect(page.getByRole("link", { name: /^Source 1:/ }).first()).toBeVisible();
});

test("mobile navigation supports touch without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openDashboard(page);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  await page.locator('a[href="#study-tools"]:visible').click();
  await expect(page).toHaveURL(/#study-tools$/);
  await expect(page.getByRole("button", { name: "Open weekly planner", exact: true })).toBeInViewport();
  await page.locator('a[href="#overview"]:visible').click();
  await page.mouse.move(700, 0);
  await page.evaluate(() => { window.scrollTo({ top: 0, behavior: "instant" }); (document.activeElement as HTMLElement)?.blur(); });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await mkdir(".local-test/screenshots", { recursive: true });
  await page.screenshot({ path: ".local-test/screenshots/dashboard-mobile.png", fullPage: false });
});

test("token verification is acknowledged before slow course discovery finishes", async ({ page }) => {
  await openDashboard(page);
  await page.route("**/api/canvas/test", route => route.fulfill({ json: { success: true, user: { name: "Fixture Student" } } }));
  await page.route("**/api/settings", route => route.request().method() === "POST" ? route.fulfill({ json: { success: true } }) : route.fallback());
  let releaseCourses!: () => void;
  const pending = new Promise<void>(resolve => { releaseCourses = resolve; });
  await page.route("**/api/canvas/courses", async route => {
    await pending;
    await route.fulfill({ json: { courses: [{ id: 7, course_code: "TEST 101", name: "Fixture course" }] } });
  });
  await page.getByRole("button", { name: "Open settings" }).click();
  await page.locator('input[type="password"]').fill("fixture-pat");
  await page.getByRole("button", { name: "Test Connection", exact: true }).click();
  try {
    await expect(page.getByRole("status").filter({ hasText: "Token verified and saved. Loading courses" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Loading courses…", exact: true })).toBeDisabled();
  } finally { releaseCourses(); }
  await expect(page.getByText("Connected as Fixture Student")).toBeVisible();
});
