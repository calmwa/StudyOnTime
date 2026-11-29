import { test, expect } from "@playwright/test";

test("course workspace resumes source choices without creating an assignment", async ({ page, request }) => {
  const courses = (await (await request.get("/api/courses")).json()).courses;
  const course = courses[0];
  const before = await (await request.get(`/api/study/course?course=${course.id}`)).json();
  await page.goto(`/study?course=${encodeURIComponent(course.id)}`);
  await expect(page.getByRole("heading", { name: "Course study", exact: true })).toBeVisible();
  await page.getByText(/Class PDFs ·/).click();
  await page.getByRole("button", { name: "Save source selection", exact: true }).click();
  await expect.poll(async () => (await (await request.get(`/api/study/course?course=${course.id}`)).json()).state.revision).toBe(before.state.revision + 1);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Course study", exact: true })).toBeVisible();
  await expect(page.getByLabel("Answer depth")).toHaveValue("quick");
  expect((await (await request.get(`/api/study/course?course=${course.id}`)).json()).state.sourceIds).toEqual([]);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("editable checklist previews real tasks and requires explicit confirmation", async ({ page, request }) => {
  const courses = (await (await request.get("/api/courses")).json()).courses;
  const assignment = courses.flatMap((course: { assignments: { id: string }[] }) => course.assignments)[0];
  const before = (await (await request.get("/api/tasks")).json()).tasks.length;
  await page.goto(`/study?assignment=${assignment.id}`);
  // Mobile-visible assignment panel keeps the test independent of viewport layout.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Assignment", exact: true }).click();
  await page.locator("#study-checklist > summary").click();
  await page.getByLabel("New study step", { exact: true }).fill("Review the recurrence method");
  await page.getByRole("button", { name: "Add step", exact: true }).click();
  await expect(page.getByText("Review the recurrence method", { exact: true })).toBeVisible();
  await page.getByLabel("Schedule Review the recurrence method", { exact: true }).check();
  const date = new Date(Date.now() + 100 * 86400000).toISOString().slice(0, 10);
  await page.getByLabel("Study date", { exact: true }).fill(date);
  await page.getByRole("button", { name: "Preview study plan", exact: true }).click();
  await expect(page.getByRole("region", { name: "Study plan preview" })).toBeVisible();
  expect((await (await request.get("/api/tasks")).json()).tasks.length).toBe(before);
  await page.getByRole("button", { name: "Confirm and add to planner", exact: true }).click();
  await expect(page.getByRole("link", { name: "Open Keep Up to view tasks and start a focus session" })).toBeVisible();
  const tasks = (await (await request.get("/api/tasks")).json()).tasks;
  expect(tasks.length).toBe(before + 1);
  expect(tasks.find((task: { title: string }) => task.title === "Review the recurrence method").assignment_id).toBe(assignment.id);
  await page.getByLabel("Complete Review the recurrence method", { exact: true }).click();
  await expect(page.locator("#study-checklist > summary")).toContainText("1/1 complete");
  await page.reload();
  await page.getByRole("button", { name: "Assignment", exact: true }).click();
  await page.locator("#study-checklist > summary").click();
  await expect(page.getByLabel("Complete Review the recurrence method", { exact: true })).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
