import { test, expect } from "@playwright/test";
import { engineeringPdf, beamLecture } from "../fixtures/engineering-pdf";

test("uploading another lecture preserves unsaved source choices and saved scope resumes after reload", async ({ page, request }) => {
  const courses = (await (await request.get("/api/courses")).json()).courses;
  const course = courses.filter((item: { assignments: unknown[] }) => item.assignments.length).at(-1), assignment = course.assignments[0];
  const first = await request.post("/api/rag/ingest-file", { multipart: { course_id: course.id, file: { name: "Keep selected.pdf", mimeType: "application/pdf", buffer: engineeringPdf(beamLecture) } } });
  expect(first.status()).toBe(200);
  const before = await (await request.get(`/api/study/workspace?assignment=${assignment.id}`)).json();
  expect((await request.post("/api/study/workspace", { data: { assignment: assignment.id, revision: before.state.revision, sourceIds: [] } })).status()).toBe(200);
  await page.goto(`/study?assignment=${assignment.id}`);
  const original = page.getByRole("checkbox", { name: "Keep selected.pdf", exact: true });
  await original.check();
  const upload = page.waitForResponse(response => response.url().endsWith("/api/rag/ingest-file") && response.request().method() === "POST");
  await page.getByLabel("Upload a lecture PDF", { exact: true }).setInputFiles({ name: "Added lecture.pdf", mimeType: "application/pdf", buffer: engineeringPdf(["A second fictional lecture with enough text to extract."]) });
  expect((await upload).status()).toBe(200);
  const added = page.getByRole("checkbox", { name: "Added lecture.pdf", exact: true });
  await expect(added).toBeChecked(); await expect(original).toBeChecked();
  const saved = page.waitForResponse(response => response.url().endsWith("/api/study/workspace") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Save source selection", exact: true }).click();
  expect((await saved).status()).toBe(200);
  await page.reload(); await expect(original).toBeChecked(); await expect(added).toBeChecked();
});

test("minimal workspace collapses long text with keyboard controls and preserves drafts", async ({page,request}) => {
  const courses=(await(await request.get("/api/courses")).json()).courses;
  const assignment=courses.flatMap((course:{assignments:{id:string}[]})=>course.assignments)[0];
  const original=await(await request.get(`/api/study/workspace?assignment=${assignment.id}`)).json();
  const instructions="Read the complete assignment requirements before choosing a method. ".repeat(30)+"Final instructor requirement.";
  const response="A long source-grounded explanation with the reasoning kept intact. ".repeat(7)+"Final explanation detail.";
  let writes=0;
  await page.route("**/api/study/workspace?*",route=>route.fulfill({json:{...original,assignment:{...original.assignment,description:instructions,courseName:"Fictional course with a very long instructor-provided name ".repeat(8)},state:{...original.state,messages:[{role:"assistant",content:response}],sourceIds:[]}}}));
  page.on("request",request=>{if(request.method()==="POST"&&new URL(request.url()).pathname.startsWith("/api/"))writes++;});
  await page.goto(`/study?assignment=${assignment.id}`);
  const full=page.locator("summary").filter({hasText:/^Read full response$/});
  await expect(page.getByText(response,{exact:true})).not.toBeVisible();
  await page.getByLabel("Ask about this assignment",{exact:true}).fill("Keep my unsent question");
  await full.focus();await page.keyboard.press("Enter");
  await expect(page.getByText(response,{exact:true})).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByText(response,{exact:true})).not.toBeVisible();
  await expect(page.getByLabel("Ask about this assignment",{exact:true})).toHaveValue("Keep my unsent question");
  const instructionToggle=page.locator("summary").filter({hasText:/^Full assignment instructions$/});
  await instructionToggle.click();await expect(page.getByText(instructions,{exact:true})).toBeVisible();await instructionToggle.click();
  for(const width of [1440,390]){
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:`.local-test/study-minimal-${width}.png`,fullPage:true});
  }
  expect(writes).toBe(0);
});

test("assignment workspace saves source selection and opens an exact PDF citation on desktop and mobile", async ({ page, request }) => {
  const courses = (await (await request.get("/api/courses")).json()).courses;
  const assignments = courses.flatMap((c: { assignments?: { id: string }[]; categories?: { assignments?: { id: string }[] }[] }) => [...(c.assignments || []), ...(c.categories || []).flatMap(category => category.assignments || [])]);
  expect(assignments.length).toBeGreaterThan(0);
  const assignment = assignments[0].id;
  await page.goto(`/study?assignment=${encodeURIComponent(assignment)}`);
  await expect(page.getByRole("heading", { name: "Study Buddy", exact: true })).toBeVisible();
  // Definition lists do not have a consistent implicit role across browsers.
  await expect(page.locator('dl[aria-label="Assignment context"]')).toContainText("Last successful sync:");
  await expect(page.locator('dl[aria-label="Assignment context"]')).toContainText("minutes planned");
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
  let indexFailed = true;
  let retryRequests = 0;
  await page.route("**/api/study/indexing**", async route => {
    if (route.request().method() === "POST") {
      expect(route.request().postDataJSON()).toEqual({ courseId: context.assignment.courseId, documentId: document.id, action: "retry" });
      retryRequests++; indexFailed = false;
      return route.fulfill({ status: 202, json: { status: "preparing", message: "Retry requested. You can keep studying while preparation runs." } });
    }
    return route.fulfill({ json: { configured: true, documents: [{ id: document.id, name: document.name, status: indexFailed ? "failed" : "preparing" }] } });
  });
  await page.route("**/api/study/workspace?assignment=*", route => route.fulfill({ json: { ...context, suggestions: [{ documentId: document.id, hash: document.hash, name: document.name, page: 2, excerpt: "Bending stress uses sigma = M y / I." }] } }));
  await page.reload();
  await expect(page.getByText("Suggested for this assignment", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Your study starting point" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Help me get started", exact: true })).toBeVisible();
  await page.getByText("PDF search preparation · 1 failed", { exact: true }).click();
  await page.getByRole("button", { name: "Retry preparation for Engineering lecture.pdf", exact: true }).click();
  await expect(page.getByText("Preparation requested or running", { exact: true })).toBeVisible();
  expect(retryRequests).toBe(1);
  await expect(source).toBeChecked();
  await source.uncheck();
  await page.getByRole("button", { name: "Add to selected sources", exact: true }).click();
  await expect(source).toBeChecked();
  await page.getByRole("button", { name: "Preview page 2", exact: true }).click();
  await expect(page.getByRole("img", { name: "Engineering lecture.pdf, page 2" })).toBeVisible();
  await expect(page.getByText("This preview reads extracted text", { exact: false })).toBeVisible();
  // The live provider is intentionally offline in browser smoke tests. Only answer
  // generation is controlled here; upload, persistence, PDF fetch and render are real.
  await page.route("**/api/study/workspace", async route => {
    const body = route.request().postDataJSON();
    if (!body.query && !body.action) return route.continue();
    if (body.action) {
      expect(["explain","example","save_note"]).toContain(body.action);
      expect(body.messageIndex).toBe(0);
    }
    await route.fulfill({ json: { ...context, state: { ...context.state, messages: [{ role: "assistant", content: "Use the flexure equation with consistent units [Source 1].", saved: body.action === "save_note", citations: [{ documentId: document.id, hash: document.hash, name: document.name, page: 2 }] }] } } });
  });
  const started = page.waitForRequest(r => r.url().endsWith("/api/study/workspace") && r.method() === "POST");
  await page.getByRole("button", { name: "Help me get started", exact: true }).click();
  expect((await started).postDataJSON().sourceIds).toContain(document.id);
  await page.getByRole("button", { name: "Explain more", exact: true }).click();
  await expect(page.getByRole("button", { name: "Explain more", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Give an example", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save note", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Save note", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saved to notes", exact: true })).toBeDisabled();
  await page.getByText("Saved notes", {exact:true}).click();
  await expect(page.locator("details").filter({ has: page.getByText("Saved notes", { exact: true }) })).toContainText("flexure equation");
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

test("course automation requires a click and supports stopping", async ({ page, request }) => {
  const courses = (await (await request.get("/api/courses")).json()).courses;
  const assignments = courses.flatMap((c: { assignments?: { id: string }[]; categories?: { assignments?: { id: string }[] }[] }) => [...(c.assignments || []), ...(c.categories || []).flatMap(category => category.assignments || [])]);
  let enabled = false, mutations = 0;
  await page.route("**/api/knowledge-mirror/automation**", async route => {
    const url = new URL(route.request().url());
    const body = route.request().method() === "POST" ? route.request().postDataJSON() : null;
    if (body) { mutations++; enabled = body.enabled; }
    await route.fulfill({ json: { courseId: body?.courseId || url.searchParams.get("courseId"), enabled, configured: true, coverage: "Uses your shared AI allowance. Up to eight text chunks per document." } });
  });
  await page.goto(`/study?assignment=${encodeURIComponent(assignments[0].id)}`);
  const enable = page.getByRole("button", { name: "Enable automatic extraction", exact: true });
  await expect(enable).toBeVisible(); expect(mutations).toBe(0);
  await enable.click();
  await page.getByRole("button", { name: "Stop automatic extraction", exact: true }).click();
  await expect(enable).toBeVisible(); expect(mutations).toBe(2);
});
