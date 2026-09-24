import { test, expect } from "@playwright/test";
import { engineeringPdf, beamLecture } from "../fixtures/engineering-pdf";

test("assignment workspace saves source selection and opens an exact PDF citation on desktop and mobile", async ({ page, request }) => {
  const courses = (await (await request.get("/api/courses")).json()).courses;
  const assignments = courses.flatMap((c: { assignments?: { id: string }[]; categories?: { assignments?: { id: string }[] }[] }) => [...(c.assignments || []), ...(c.categories || []).flatMap(category => category.assignments || [])]);
  expect(assignments.length).toBeGreaterThan(0);
  const assignment = assignments[0].id;
  await page.goto(`/study?assignment=${encodeURIComponent(assignment)}`);
  await expect(page.getByRole("heading", { name: "Study Buddy", exact: true })).toBeVisible();
  await page.getByLabel("Upload a lecture PDF", { exact: true }).setInputFiles({ name: "Engineering lecture.pdf", mimeType: "application/pdf", buffer: engineeringPdf(beamLecture) });
  const source = page.getByRole("checkbox", { name: "Engineering lecture.pdf" });
  await expect(source).toBeChecked();
  const saved = page.waitForResponse(r => r.url().includes("/api/study/workspace") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Save source selection" }).click();
  expect((await saved).status()).toBe(200);
  await page.reload();
  await expect(source).toBeChecked();
  const context = await (await request.get(`/api/study/workspace?assignment=${encodeURIComponent(assignment)}`)).json();
  const document = context.sources.find((s: { name: string }) => s.name === "Engineering lecture.pdf");
  // The live provider is intentionally offline in browser smoke tests. Only answer
  // generation is controlled here; upload, persistence, PDF fetch and render are real.
  await page.route("**/api/study/workspace", async route => {
    const body = route.request().postDataJSON();
    if (!body.query) return route.continue();
    await route.fulfill({ json: { ...context, state: { ...context.state, messages: [{ role: "assistant", content: "Use the flexure equation with consistent units [Source 1].", citations: [{ documentId: document.id, hash: document.hash, name: document.name, page: 2 }] }] } } });
  });
  await page.getByLabel("Ask about this assignment").fill("Which equation gives bending stress?");
  await page.getByRole("button", { name: "Ask Study Buddy", exact: true }).click();
  await page.getByRole("button", { name: "Source 1 · Open page 2" }).click();
  const canvas = page.getByRole("img", { name: "Engineering lecture.pdf, page 2" });
  await expect(canvas).toBeVisible();
  expect(await canvas.evaluate((element: HTMLCanvasElement) => element.width)).toBeGreaterThan(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(canvas).toBeVisible();
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await expect(page.getByLabel("Ask about this assignment")).toBeVisible();
  await page.getByRole("button", { name: "Source 1 · Open page 2" }).click();
  await expect(canvas).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await page.unroute("**/api/study/workspace");
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await page.getByLabel("Ask about this assignment").fill("bending stress");
  await page.getByRole("button", { name: "Ask Study Buddy", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("couldn't answer right now");
});
