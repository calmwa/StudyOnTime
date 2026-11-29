import { test, expect } from "@playwright/test";
import { researchAnswer, researchUrl } from "../fixtures/study-research";

test("web answers work without PDFs and detailed lessons stay optional and collapsible", async ({ page, request }) => {
  const courses = (await (await request.get("/api/courses")).json()).courses;
  const assignment = courses.flatMap((course: { assignments: { id: string }[] }) => course.assignments)[0];
  const original = await (await request.get(`/api/study/workspace?assignment=${assignment.id}`)).json();
  let context = { ...original, research: { enabled: true, webAvailable: true }, sources: [], state: { ...original.state, sourceIds: [], messages: [] as unknown[] } };
  await page.route("**/api/study/workspace?*", route => route.fulfill({ json: context }));
  const sent: Record<string, unknown>[] = [];
  await page.route("**/api/study/workspace", route => {
    const body = route.request().postDataJSON(); sent.push(body);
    const detailed = body.depth === "lesson" || body.action === "lesson";
    const result = researchAnswer(detailed);
    context = { ...context, state: { ...context.state, revision: context.state.revision + 1, messages: [...context.state.messages, { role: "assistant", content: result.answer, lesson: result.lesson || undefined, calculations: result.calculations, answerDepth: detailed ? "lesson" : "quick", webCitations: [{ url: researchUrl, title: "Fictional university notes", retrievedAt: new Date().toISOString() }], citations: [], researchMode: "web", sourceIds: [], status: "supported" }] } };
    return route.fulfill({ json: context });
  });
  await page.goto(`/study?assignment=${assignment.id}`);
  await expect(page.getByLabel("Answer depth")).toHaveValue("quick");
  expect(sent).toHaveLength(0);
  await page.getByLabel("Ask about this assignment", { exact: true }).fill("Explain gradient descent");
  await page.getByRole("button", { name: "Ask Study Buddy", exact: true }).click();
  await expect(page.getByRole("link", { name: "Web source 1: Fictional university notes", exact: true }).first()).toHaveAttribute("href", researchUrl);
  await expect(page.getByRole("region", { name: "Detailed lesson", exact: true })).toHaveCount(0);
  expect(sent[0]).toMatchObject({ depth: "quick", research: "web", sourceIds: [] });
  await page.getByRole("button", { name: "Detailed lesson", exact: true }).click();
  const lesson = page.getByRole("region", { name: "Detailed lesson", exact: true });
  await expect(lesson).toBeVisible();
  await expect(lesson.getByText("Imagine following the downhill slope.", { exact: false })).not.toBeVisible();
  await lesson.getByText("Intuition", { exact: true }).click();
  await expect(lesson.getByText("Imagine following the downhill slope.", { exact: false })).toBeVisible();
  await expect(lesson.getByText("Hypothetical example:", { exact: false })).not.toBeVisible();
  await lesson.getByText("Worked hypothetical example", { exact: true }).click();
  await expect(lesson.getByText("Hypothetical example:", { exact: false })).toBeVisible();
  expect(sent[1].action).toBe("lesson");
  await page.getByText("Checked arithmetic · 1", {exact:true}).click();
  await expect(page.getByText("These arithmetic operations were checked.", {exact:false})).toBeVisible();
  await page.getByLabel("Research sources").selectOption("class");
  await expect(page.getByLabel("Research sources")).toHaveValue("class");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("dashboard research exposes optional lesson and explicit general study scope", async ({ page }) => {
  const sent: unknown[] = [];
  await page.route("**/api/study/research", route => {
    if (route.request().method() === "GET") return route.fulfill({ json: { enabled: true, webAvailable: true } });
    sent.push(route.request().postDataJSON());
    const answer = researchAnswer(true);
    return route.fulfill({ json: { message: { role: "assistant", content: answer.answer, lesson: answer.lesson, citations: [], webCitations: [{ url: researchUrl, title: "Fictional teaching notes", retrievedAt: new Date().toISOString() }], researchMode: "web" } } });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Study Buddy", exact: true }).click();
  await page.getByLabel("Study course").selectOption("");
  await expect(page.getByText("General study", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Answer depth")).toHaveValue("quick");
  await page.getByLabel("Answer depth").selectOption("lesson");
  await page.getByLabel("Study question").fill("Explain gradient descent");
  await page.getByRole("button", { name: "Ask Study Buddy", exact: true }).click();
  await expect(page.getByRole("region", { name: "Detailed lesson", exact: true })).toBeVisible();
  expect(sent).toEqual([{ query: "Explain gradient descent", depth: "lesson", research: "web" }]);
});
