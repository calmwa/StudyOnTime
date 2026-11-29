import { test, expect } from "@playwright/test";
import { engineeringPdf } from "../fixtures/engineering-pdf";

const firstPage = "The first fictional source explains how a tensile force acts on a uniform cross section.";

test("course citation replacement cannot leave the previous source text under an unavailable citation", async ({ page, request }) => {
  const courses = (await (await request.get("/api/courses")).json()).courses;
  const course = courses.find((row: { assignments: unknown[] }) => row.assignments.length);
  expect((await request.post("/api/rag/ingest-file", { multipart: { course_id: course.id, file: { name: "First preview.pdf", mimeType: "application/pdf", buffer: engineeringPdf([firstPage]) } } })).status()).toBe(200);
  const context = await (await request.get(`/api/study/course?course=${course.id}`)).json();
  const source = context.sources.find((row: { name: string }) => row.name === "First preview.pdf");
  const first = { documentId: source.id, hash: source.hash, name: source.name, page: 1 };
  const second = { documentId: "unavailable-preview", hash: "unavailable-version", name: "Unavailable preview.pdf", page: 1 };
  await page.route("**/api/study/course?*", route => route.fulfill({ json: { ...context, state: { ...context.state, messages: [{ role: "assistant", status: "supported", content: "Compare the two fictional sources.", citations: [first, second] }] } } }));
  await page.route("**/api/study/source?*", route => new URL(route.request().url()).searchParams.get("id") === second.documentId ? route.fulfill({ status: 403, body: "Source unavailable" }) : route.continue());
  await page.goto(`/study?course=${course.id}`);
  await page.getByRole("button", { name: "Source 1 · Open page 1", exact: true }).click();
  await expect(page.getByRole("img", { name: "First preview.pdf, page 1", exact: true })).toBeVisible();
  await page.getByText("Page text", { exact: true }).click();
  await expect(page.getByText(firstPage, { exact: true })).toBeVisible();
  const replace = page.getByRole("button", { name: "Source 2 · Open page 1", exact: true });
  await replace.focus(); await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "This source is unavailable" })).toBeVisible();
  await expect(page.getByText(firstPage, { exact: true })).toHaveCount(0);
  await expect(page.getByText("Page text", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Source preview", exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Source 1 · Open page 1", exact: true }).click();
  await expect(page.getByRole("img", { name: "First preview.pdf, page 1", exact: true })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "This source is unavailable" })).toHaveCount(0);
  await page.getByText("Page text", { exact: true }).click();
  await expect(page.getByText(firstPage, { exact: true })).toBeVisible();
});

test("opening an assignment citation with the keyboard moves mobile focus to its visible preview", async ({ page, request }) => {
  const courses = (await (await request.get("/api/courses")).json()).courses;
  const course = courses.find((row: { assignments: unknown[] }) => row.assignments.length), assignment = course.assignments[0];
  expect((await request.post("/api/rag/ingest-file", { multipart: { course_id: course.id, file: { name: "Mobile preview.pdf", mimeType: "application/pdf", buffer: engineeringPdf([firstPage]) } } })).status()).toBe(200);
  const context = await (await request.get(`/api/study/workspace?assignment=${assignment.id}`)).json();
  const source = context.sources.find((row: { name: string }) => row.name === "Mobile preview.pdf");
  await page.route("**/api/study/workspace?*", route => route.fulfill({ json: { ...context, state: { ...context.state, messages: [{ role: "assistant", content: "Review the class example [Source 1].", assignmentEvidence: [{ quote: "The original assignment requirements remain available.", revision: context.assignment.revision }], citations: [{ documentId: source.id, hash: source.hash, name: source.name, page: 1 }] }] } } }));
  let sourceReads = 0;
  page.on("request", request => { const url = new URL(request.url()); if (url.pathname === "/api/study/source" && url.searchParams.get("id") === source.id) sourceReads++; });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/study?assignment=${assignment.id}`);
  const assignmentContext = page.locator("summary").filter({ hasText: /^Assignment context$/ });
  await assignmentContext.focus(); await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "View assignment instructions", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#study-assignment-instructions summary")).toBeFocused();
  await expect(page.getByRole("region", { name: "Assignment instructions", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  const citation = page.getByRole("button", { name: "Source 1 · Open page 1", exact: true });
  await citation.focus(); await page.keyboard.press("Enter");
  await expect(page.getByRole("img", { name: "Mobile preview.pdf, page 1", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Study conversation", exact: true })).not.toBeVisible();
  await expect(page.getByRole("region", { name: "Source preview", exact: true })).toBeFocused();
  const initialReads = sourceReads; // Development Strict Mode can start and cancel an initial read.
  expect(initialReads).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await citation.focus(); await page.keyboard.press("Enter");
  await expect(page.getByRole("region", { name: "Source preview", exact: true })).toBeFocused();
  expect(sourceReads).toBe(initialReads); // Refocusing the rendered page adds no read.
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await page.getByRole("button", { name: "Add review step", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("New study step", { exact: true })).toBeFocused();
  await expect(page.getByLabel("New study step", { exact: true })).toHaveValue(/^Review:/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("the mobile starting action moves keyboard focus into Sources without saving a selection", async ({ page, request }) => {
  const courses = (await (await request.get("/api/courses")).json()).courses;
  const assignment = courses.flatMap((row: { assignments: { id: string }[] }) => row.assignments)[0];
  const context = await (await request.get(`/api/study/workspace?assignment=${assignment.id}`)).json();
  await page.route("**/api/study/workspace?*", route => route.fulfill({ json: { ...context, state: { revision: 1, sourceIds: [], messages: [] } } }));
  let writes = 0;
  page.on("request", request => { if (request.method() === "POST" && new URL(request.url()).pathname.startsWith("/api/")) writes++; });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/study?assignment=${assignment.id}`);
  await page.getByRole("button", { name: "Open Sources", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("region", { name: "Study sources", exact: true })).toBeFocused();
  await expect(page.getByRole("region", { name: "Study conversation", exact: true })).not.toBeVisible();
  expect(writes).toBe(0);
});
