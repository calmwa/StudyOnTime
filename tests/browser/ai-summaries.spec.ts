import { test, expect } from "@playwright/test";

test("assignment and late policy briefs preserve source details on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/courses", async route => {
    const response = await route.fetch(); const body = await response.json();
    for (const course of body.courses) {
      for (const item of [...(course.assignments || []), ...(course.categories || []).flatMap((c: { assignments?: unknown[] }) => c.assignments || [])]) item.description = "Submit your implementation and a PDF report. Include test results.";
    }
    await route.fulfill({ response, json: body });
  });
  await page.route("**/api/ai/summary", async route => {
    const { kind } = route.request().postDataJSON();
    await route.fulfill({ json: { brief: { summary: kind === "policy" ? "Late work requires approval; the penalty is not specified." : "Submit your implementation and a PDF report.", checklist: kind === "assignment" ? ["Implementation files", "PDF report"] : [], evidence: [{ source: 1, quote: "Submit your implementation and a PDF report." }] }, sources: [{ title: "Assignment instructions", url: null }] } });
  });
  await page.goto("/");
  await page.getByTestId("semester-workload-heatmap").locator('button[aria-current="date"]').click();
  await page.getByTestId("semester-workload-assignment-card").first().getByRole("button").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Submission checklist")).toContainText("Implementation files");
  await expect(dialog.getByLabel("Late policy brief")).toContainText("Late work requires approval");
  await dialog.getByText("AI summary · View supporting source").first().click();
  await expect(dialog.getByRole("blockquote").first()).toBeVisible();
  await dialog.getByText("Full assignment instructions", { exact: true }).click();
  await expect(dialog.locator("details[open]")).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
});

test("announcement briefs expand to originals and failures keep originals available", async ({ page }) => {
  await page.route("**/api/announcements", route => route.fulfill({ json: { announcements: [{ id: "brief-announcement", course_id: "course", course_code: "CS101", course_name: "Algorithms", course_color: "#10B981", title: "Exam update", message: "<p>Bring a calculator on Friday. The exam starts at 10 AM.</p>", posted_at: new Date().toISOString(), author_name: "Professor", is_read: 0 }] } }));
  let fail = false;
  await page.route("**/api/ai/summary", route => fail ? route.fulfill({ status: 503, json: { error: "Brief unavailable; read the original." } }) : route.fulfill({ json: { brief: { summary: "Bring a calculator to Friday’s 10 AM exam.", checklist: [], evidence: [{ source: 1, quote: "Bring a calculator on Friday." }] }, sources: [{ title: "Exam update", url: null }] } }));
  await page.goto("/");
  const feed = page.locator("#announcements");
  await expect(feed).toContainText("Bring a calculator to Friday’s 10 AM exam.");
  await feed.getByText("Full announcement", { exact: true }).click();
  await expect(feed.getByText("Bring a calculator on Friday. The exam starts at 10 AM.", { exact: true })).toBeVisible();
  fail = true;
  await page.reload();
  await expect(feed.getByText("Brief unavailable; read the original.")).toHaveCount(0);
  await expect(feed.getByText("Bring a calculator on Friday. The exam starts at 10 AM.", { exact: true })).toBeVisible();
});
