import { test, expect } from "@playwright/test";
import { engineeringPdf, beamLecture } from "../fixtures/engineering-pdf";

test("dashboard class citations open the exact authorized PDF version and page", async ({ page, request }) => {
  const courses = (await (await request.get("/api/courses")).json()).courses;
  const course = courses.find((item: { assignments: unknown[] }) => item.assignments.length);
  const upload = await request.post("/api/rag/ingest-file", { multipart: {
    course_id: course.id,
    file: { name: "Panel lecture.pdf", mimeType: "application/pdf", buffer: engineeringPdf(beamLecture) },
  } });
  expect(upload.status()).toBe(200);
  const { document_id: id } = await upload.json();
  const workspace = await (await request.get(`/api/study/workspace?assignment=${course.assignments[0].id}`)).json();
  const document = workspace.sources.find((source: { id: string }) => source.id === id);
  expect(document).toBeTruthy();
  // Only the generated answer is controlled. Upload, ownership/version checks
  // and PDF delivery execute against the running application and local storage.
  await page.route("**/api/study/research", route => {
    if (route.request().method() === "GET") return route.fulfill({ json: { enabled: true, webAvailable: false } });
    expect(route.request().postDataJSON()).toMatchObject({ courseId: course.id, research: "class" });
    return route.fulfill({ json: { message: { role: "assistant", content: "Use the flexure equation [Class 1].", status: "supported", researchMode: "class", citations: [{ documentId: id, hash: document.hash, name: document.name, page: 2 }] } } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Open Study Buddy", exact: true }).click();
  await page.getByLabel("Research sources", { exact: true }).selectOption("class");
  await page.getByLabel("Study course", { exact: true }).selectOption(course.id);
  await page.getByLabel("Study question", { exact: true }).fill("Which equation gives bending stress?");
  await page.getByRole("button", { name: "Ask Study Buddy", exact: true }).click();
  await page.getByText("Class references · 1", { exact: true }).click();
  const citation = page.getByRole("link", { name: "Source 1 · Panel lecture.pdf · p. 2", exact: true });
  const query = new URLSearchParams({ id, hash: document.hash, page: "2" });
  await expect(citation).toHaveAttribute("href", `/api/study/source?${query}#page=2`);
  const pdf = await request.get((await citation.getAttribute("href"))!);
  expect(pdf.status()).toBe(200); expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");
  expect((await request.get(`/api/study/source?${new URLSearchParams({ id, hash: "stale-version", page: "2" })}`)).status()).toBe(404);
  expect((await request.get(`/api/study/source?${new URLSearchParams({ id, hash: document.hash, page: "999" })}`)).status()).toBe(404);
});
