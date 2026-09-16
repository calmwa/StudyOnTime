import { test, expect, type Page } from "@playwright/test";

async function setup(page: Page, many = false) {
  let courseId = "";
  await page.route("**/api/courses", async route => {
    const response = await route.fetch(); const data = await response.json();
    const course = data.courses[0]; courseId = course.id;
    data.courses.forEach((c: any) => { c.assignments = []; });
    course.canvas_url = "https://school.instructure.com/courses/123";
    const a = (id: string, name: string, hours: number, extras = {}) => ({ id, name, due_at: new Date(Date.now() + hours * 3_600_000).toISOString(), points_possible: 0, is_graded: false, is_submitted: false, description: '<p>Complete the practice questions. Submit a PDF explaining your answers.</p><a href="/courses/123/modules/items/789">Module 2 practice</a>', canvas_url: `https://school.instructure.com/courses/123/assignments/${id}`, ...extras });
    course.assignments = [a("11", "Old overdue", -72), a("12", "Due later", 40), a("13", "Recent overdue", -2), a("14", "Due first", 2), a("15", "Outside window", 60), a("16", "Already submitted", 2, { is_submitted: true }), a("17", "Excused work", -3, { is_excused: true }), a("18", "Without a date", 1, { due_at: null })];
    if (many) for (let i = 0; i < 25; i++) course.assignments.push(a(`extra-${i}`, `Additional overdue ${i}`, -100 - i));
    course.categories[0].assignments = course.assignments;
    await route.fulfill({ response, json: data });
  });
  await page.route("**/api/tasks", async route => {
    if (route.request().method() !== "GET") return route.fallback();
    const d = new Date(); const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    await route.fulfill({ json: { tasks: [{ id: "linked-task", course_id: courseId, assignment_id: "14", title: "Study: Due first", scheduled_date: date, planned_minutes: 30, actual_minutes: 0, is_completed: 0, task_type: "ai_scheduled" }, { id: "general-task", course_id: courseId, title: "Review graph traversal", scheduled_date: date, planned_minutes: 20, actual_minutes: 0, is_completed: 0, task_type: "study" }] } });
  });
  await page.route("**/api/courses/*/policies", route => route.fulfill({ json: { sources: [], note: "No verified policy" } }));
  await page.goto("/"); await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
}

test("urgent deliverables list matches the count, sorts upcoming before overdue, and opens details", async ({ page }) => {
  await setup(page);
  const trigger = page.getByRole("button", { name: "Urgent Deliverables: 4 assignments" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Urgent Deliverables", exact: true });
  await expect(dialog.getByTestId("urgent-assignment").getByRole("button")).toHaveText([/Due first/, /Due later/, /Recent overdue/, /Old overdue/]);
  await expect(dialog.getByTestId("urgent-assignment").nth(2)).toContainText("Overdue");
  await expect(dialog.getByTestId("urgent-assignment").nth(0)).toContainText("0 pts");
  await dialog.getByRole("button", { name: "View assignment: Due first", exact: true }).click();
  const overview = page.getByRole("dialog", { name: "Due first", exact: true });
  await expect(overview).toContainText("Complete the practice questions");
  await expect(dialog).not.toBeVisible();
  await expect(overview.getByRole("link", { name: "Open assignment in Canvas" })).toHaveAttribute("href", "https://school.instructure.com/courses/123/assignments/14");
  await expect(overview.getByRole("link", { name: "Module 2 practice" })).toHaveAttribute("href", "https://school.instructure.com/courses/123/modules/items/789");
  await page.keyboard.press("Escape"); await trigger.click(); await page.keyboard.press("Escape"); await expect(trigger).toBeFocused();
  const timeline = page.locator("#deadlines");
  await expect(timeline.getByRole("button", { name: /^View assignment:/ })).toHaveText([/Due first/, /Due later/, /Outside window/, /Recent overdue/, /Old overdue/, /Without a date/]);
  await timeline.getByRole("button", { name: "Overdue (2)", exact: true }).click();
  await expect(timeline.getByRole("button", { name: /^View assignment:/ })).toHaveText([/Recent overdue/, /Old overdue/]);
});

test("study plan cards open linked instructions or a general study outline without starting the timer", async ({ page }) => {
  await setup(page);
  const button = page.getByRole("button", { name: "View study plan: Study: Due first", exact: true });
  await button.focus(); await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Study: Due first", exact: true });
  await expect(dialog).toContainText("Planned session: 30 minutes");
  await expect(dialog).toContainText("Submit a PDF explaining your answers");
  await expect(dialog).toContainText("Percentage of your grade");
  await expect(dialog).toContainText("Due date (your local time)");
  await expect(dialog.getByRole("link", { name: "Module 2 practice" })).toBeVisible();
  await page.keyboard.press("Escape"); await expect(button).toBeFocused();
  await page.getByRole("button", { name: "View study plan: Review graph traversal" }).click();
  const general = page.getByRole("dialog", { name: "Review graph traversal", exact: true });
  await expect(general).toContainText("Suggested session outline");
  await expect(general).toContainText("not linked to a specific assignment");
  await expect(general.getByRole("link", { name: "Browse course modules in Canvas" })).toHaveAttribute("href", "https://school.instructure.com/courses/123/modules");
});

test("urgent list scrolls on mobile and includes every qualifying assignment", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 }); await setup(page, true);
  await page.getByRole("button", { name: "Urgent Deliverables: 29 assignments" }).click();
  const list = page.getByRole("region", { name: "Urgent assignment list" });
  await expect(list.getByTestId("urgent-assignment")).toHaveCount(29);
  expect(await list.evaluate(node => node.scrollHeight > node.clientHeight)).toBe(true);
  await expect(list.getByTestId("urgent-assignment").last()).toContainText("Additional overdue 24");
  await list.getByRole("button", { name: "View assignment: Additional overdue 24", exact: true }).scrollIntoViewIfNeeded();
  expect(await list.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
