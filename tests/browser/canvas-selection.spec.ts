import { expect, test } from "@playwright/test";

test("course settings remember selected courses and normal refresh does not send select-all", async ({ page }) => {
  await page.route("**/api/canvas/test", route => route.fulfill({ json: { success: true, user: { name: "Fixture Student" } } }));
  await page.route("**/api/settings", async route => {
    if (route.request().method() === "POST") return route.fulfill({ json: { success: true } });
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...await response.json(), has_token: true } });
  });
  await page.route("**/api/canvas/courses", route => route.fulfill({ json: {
    courses: [{ id: 7, course_code: "TEST 101", name: "My selected class" }, { id: 8, course_code: "TRAINING", name: "Optional training class" }],
    selectedCourseIds: [7],
  } }));
  const selections: (number[] | undefined)[] = [];
  await page.route("**/api/canvas/sync", async route => {
    selections.push(route.request().postDataJSON().selectedCourseIds);
    await route.fulfill({ json: { success: true, syncedCoursesCount: 1, errors: [] } });
  });
  await page.goto("/");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
  await page.getByRole("button", { name: "Open settings" }).click();
  await page.locator('input[type="password"]').fill("fixture-token");
  await page.getByRole("button", { name: "Test Connection", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: /My selected class/ })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: /Optional training class/ })).not.toBeChecked();
  await page.getByRole("button", { name: "Sync 1 Courses to App", exact: true }).click();
  await expect.poll(() => selections.length).toBe(1);
  expect(selections[0]).toEqual([7]);
  await page.getByRole("button", { name: "Sync Canvas", exact: true }).click();
  await expect.poll(() => selections.length).toBe(2);
  expect(selections[1]).toBeUndefined();
  await expect(page.getByRole("button", { name: "Sync Canvas", exact: true })).toBeEnabled();
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
});
