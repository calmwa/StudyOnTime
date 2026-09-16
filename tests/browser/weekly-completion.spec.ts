import { test, expect } from "@playwright/test";

test.use({ timezoneId: "America/New_York" });
for (const width of [1440, 390]) {
  test(`weekly deliverables expand on demand, save completion and collapse at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.clock.setFixedTime(new Date("2026-09-16T12:00:00-04:00"));
    await page.route("**/api/courses", async route => {
      const response = await route.fetch(); const data = await response.json();
      const course = data.courses[0];
      const target = course.assignments.find((a: any) => !a.is_graded && !a.is_submitted);
      data.courses.forEach((c: any) => { c.assignments = []; });
      course.assignments = [
        { ...target, name: "Finish worksheet", due_at: "2026-09-17T18:00:00-04:00" },
        { ...target, id: "upcoming-other", name: "Next task", due_at: "2026-09-18T18:00:00-04:00", is_completed_locally: false },
        { ...target, id: "already-submitted", name: "Submitted task", due_at: "2026-09-19T18:00:00-04:00", is_submitted: true, is_completed_locally: false },
        { ...target, id: "recent-overdue", name: "Recent overdue", due_at: "2026-09-15T18:00:00-04:00", is_completed_locally: false },
      ];
      await route.fulfill({ response, json: data });
    });
    await page.goto("/");
    const heatmap = page.getByTestId("semester-workload-heatmap");
    const week = heatmap.getByRole("button", { name: /^Week 5,/ });
    const list = page.getByTestId("semester-workload-assignment-strip");
    await expect(week).toBeVisible();
    await expect(list).toHaveCount(0);
    await week.focus(); await page.keyboard.press("Enter");
    const cards = list.getByTestId("semester-workload-assignment-card");
    await expect(week).toHaveAttribute("aria-expanded", "true");
    await expect(cards.getByRole("button")).toHaveText([/Finish worksheet/, /Next task/, /Recent overdue/, /Submitted task/]);
    await expect(cards.last()).toHaveAttribute("data-completed", "true");
    await expect(cards.last().getByRole("checkbox")).toBeChecked();
    await expect(cards.last().getByRole("checkbox")).toBeDisabled();
    await page.route("**/api/assignments/completion", route => route.fulfill({ status: 503, json: { error: "Completion service unavailable" } }));
    await list.getByRole("checkbox", { name: "Mark complete: Finish worksheet", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Completion service unavailable" })).toBeVisible();
    await expect(list.getByRole("checkbox", { name: "Mark complete: Finish worksheet", exact: true })).not.toBeChecked();
    await page.unroute("**/api/assignments/completion");
    await list.getByRole("checkbox", { name: "Mark complete: Finish worksheet", exact: true }).click();
    await expect(cards.getByRole("button")).toHaveText([/Next task/, /Recent overdue/, /Finish worksheet/, /Submitted task/]);
    await expect(cards.nth(2)).toHaveAttribute("data-completed", "true");
    await cards.nth(2).getByRole("button").click();
    await expect(page.getByRole("dialog", { name: "Finish worksheet" })).toContainText("Marked done");
    await page.keyboard.press("Escape");
    await page.reload();
    await expect(list).toHaveCount(0);
    await week.click();
    await expect(list.getByRole("checkbox", { name: "Mark incomplete: Finish worksheet", exact: true })).toBeChecked();
    await list.getByRole("checkbox", { name: "Mark incomplete: Finish worksheet", exact: true }).click();
    await expect(cards.first()).toContainText("Finish worksheet");
    await page.getByRole("button", { name: "Collapse deliverables", exact: true }).click();
    await expect(list).toHaveCount(0); await expect(week).toBeFocused();
    await week.click(); await expect(list).toBeVisible();
    await week.click(); await expect(list).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
