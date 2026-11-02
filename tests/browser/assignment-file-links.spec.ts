import { test, expect } from "@playwright/test";
import { engineeringPdf, beamLecture, thermalLecture } from "../fixtures/engineering-pdf";
import { prepareStudyAssignment } from "../../lib/study-preparation";

test("assignment links are distinguished from text matches and saved empty scope wins on mobile", async ({ page, request }) => {
  const courses = (await (await request.get("/api/courses")).json()).courses;
  const assignment = courses.flatMap((course: { assignments?: { id: string }[] }) => course.assignments || [])[0].id;
  const initial = await (await request.get(`/api/study/workspace?assignment=${assignment}`)).json();
  const ids: string[] = [];
  for (const [name, pages] of [["Linked thermal.pdf", thermalLecture], ["Text match beam.pdf", beamLecture]] as const) {
    const response = await request.post("/api/rag/ingest-file", { multipart: { course_id: initial.assignment.courseId,
      file: { name, mimeType: "application/pdf", buffer: engineeringPdf([...pages]) } } });
    expect(response.status()).toBe(200); ids.push((await response.json()).document_id);
  }
  // Imported relationship origin is controlled here; the integration fixture
  // separately proves actual Canvas sync, persistence and source authorization.
  await page.route("**/api/study/workspace?assignment=*", async route => {
    const response = await route.fetch(); const context = await response.json();
    context.suggestions = ids.map((id, index) => {
      const source = context.sources.find((item: { id: string }) => item.id === id);
      return { documentId: id, name: source.name, hash: source.hash, page: 2,
        excerpt: index ? "Maximum bending stress." : "Thermal expansion.", origin: index ? "text_match" : "assignment_link" };
    });
    context.preparation = prepareStudyAssignment(context);
    await route.fulfill({ json: context });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/study?assignment=${assignment}`);
  await page.getByRole("button", { name: "Sources", exact: true }).click();
  const suggestions = page.getByRole("region", { name: "Suggested assignment sources" });
  await expect(suggestions.locator("article").first()).toContainText("Linked thermal.pdf");
  await expect(suggestions.locator("article").first()).toContainText("Linked from assignment instructions");
  await expect(suggestions.locator("article").nth(1)).toContainText("Suggested by text match");
  for (const name of ["Linked thermal.pdf", "Text match beam.pdf"]) {
    await expect(page.getByRole("checkbox", { name, exact: true })).toBeChecked();
    await page.getByRole("checkbox", { name, exact: true }).uncheck();
  }
  const saved = page.waitForResponse(response => response.url().endsWith("/api/study/workspace") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Save source selection", exact: true }).click();
  expect((await saved).status()).toBe(200);
  await page.reload();
  await page.getByRole("button", { name: "Sources", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Linked thermal.pdf", exact: true })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Text match beam.pdf", exact: true })).not.toBeChecked();
  await expect(suggestions).toContainText("Linked from assignment instructions");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
});
