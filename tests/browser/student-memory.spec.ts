import { mkdtempSync, chmodSync } from "node:fs";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import type { StudentMemoryView } from "../../lib/study-memory-contract";

const concept = "a".repeat(64);
const fixture = (): StudentMemoryView => ({ controls: { revision: 0, integrity: "ready", goal: null, excludedConceptIds: [], usePracticeWork: false, useAcademicEvidence: false }, preferences: { revision: 0, preferences: null, provenance: "not_set" }, observedAt: "2026-11-27T12:00:00Z", learningStatus: "ready", omissions: [], truncated: false, concepts: [{ id: concept, name: "Chain rule", usedForTeaching: true, category: "review", basis: "self_report", reason: "The latest fully answered practice item lost points. Review it, then try another item.", distinctItems: 1, incompleteItems: 0, latestPracticeAt: "2026-11-27T12:00:00Z", difficulty: { active: true, occurredAt: "2026-11-27T12:00:00Z" }, practice: [{ occurredAt: "2026-11-27T12:00:00Z", earnedPoints: 0, possiblePoints: 2, assignmentRelation: "current_assignment", work: { revision: 2, recordedAt: "2026-11-27T12:00:00Z", authorship: "student_report_after_submission", assistance: "assisted", helpKinds: ["materials"], followUp: "not_reported", steps: [{ text: "I differentiated the outer function first.", truncated: false }], truncated: false } }], sources: [] }] });

test("memory preview is opt-in, correctable, source-scoped and clean on desktop and mobile", async ({ page, request }) => {
  const courses = (await (await request.get("/api/courses")).json()).courses, course = courses[0], assignment = course.assignments[0];
  const screenshots = mkdtempSync("/tmp/studyontime-memory-"); let reads = 0, writes = 0, errors = 0;
  page.on("pageerror", () => errors++); const consoleErrors: string[] = []; page.on("console", message => { if (message.type() === "error") consoleErrors.push(message.text()); });
  let view = fixture(); const inspectedQueries: string[] = [];
  await page.route("**/api/study/memory", route => {
    const body = route.request().postDataJSON(); expect(body.courseId).toBe(course.id);
    if (body.action === "inspect") { reads++; inspectedQueries.push(body.query); return route.fulfill({ json: view }); }
    writes++; expect(body.revision).toBe(view.controls.revision);
    view = { ...view, controls: { ...view.controls, revision: view.controls.revision + 1, goal: body.action === "goal" ? body.goal : body.action === "reset" ? null : view.controls.goal, excludedConceptIds: body.action === "exclude" ? [concept] : body.action === "include" || body.action === "reset" ? [] : view.controls.excludedConceptIds } };
    return route.fulfill({ json: view.controls });
  });
  await page.goto(`/study?assignment=${assignment.id}`); await expect(page.getByRole("heading", { name: "Study Buddy", exact: true })).toBeVisible();
  const panel = page.getByText("What Study Buddy remembers", { exact: true }).locator("..");
  await expect(panel.getByLabel("Study goal for this course")).not.toBeVisible(); expect(reads).toBe(0); expect(writes).toBe(0);
  await page.getByLabel("Ask about this assignment", { exact: true }).fill("Explain the chain rule");
  await panel.locator("summary").first().focus(); await page.keyboard.press("Enter");
  await expect(panel.getByLabel("Study goal for this course")).toHaveValue(""); expect(inspectedQueries.at(-1)).toBe("Explain the chain rule");
  await panel.getByLabel("Study goal for this course").selectOption("practice_problem_solving"); await panel.getByRole("button", { name: "Save study goal", exact: true }).click();
  await expect(panel.getByRole("status")).toContainText("Study goal saved for this course");
  const card = panel.locator("details").filter({ has: page.locator("summary", { hasText: "Chain rule" }) }).first(); await card.locator("summary").first().click();
  await expect(card).toContainText("Based on your difficulty report, separate from practice"); await expect(card).toContainText("0/2 provisional concept points");
  await card.getByRole("button", { name: "Exclude from teaching", exact: true }).click(); await expect(card.locator("summary").first()).toContainText("Excluded from teaching");
  await card.getByRole("button", { name: "Restore for teaching", exact: true }).click(); await expect(card.locator("summary").first()).toContainText("May guide teaching");
  await expect(page).toHaveTitle(/Study On Time|StudyOnTime/i); await expect(page.locator("[data-nextjs-dialog-overlay]")).toHaveCount(0);
  await page.screenshot({ path: screenshots + "/desktop.png", fullPage: true }); chmodSync(screenshots + "/desktop.png", 0o600);
  await page.getByLabel("Ask about this assignment", { exact: true }).fill("A different academic question");
  await expect(panel.getByText("Question or sources changed.", { exact: false })).toBeVisible(); await expect(card).toHaveCount(0);
  await panel.getByRole("button", { name: "Refresh memory preview", exact: true }).click(); await expect(panel.getByText("Question or sources changed.", { exact: false })).toHaveCount(0);
  await panel.getByText("Choices and their sources", { exact: true }).click(); await panel.getByRole("button", { name: "Reset course memory choices", exact: true }).click();
  await expect(panel.getByLabel("Study goal for this course")).toHaveValue(""); expect(writes).toBe(4);
  await page.setViewportSize({ width: 320, height: 844 }); await page.getByRole("button", { name: "Chat", exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: screenshots + "/mobile.png", fullPage: true }); chmodSync(screenshots + "/mobile.png", 0o600);
  expect(errors).toBe(0); expect(consoleErrors).toEqual([]); console.log(JSON.stringify({ memoryScreenshots: screenshots }));
});

test("failed memory saves keep the goal draft; changed scope discards a delayed preview", async ({ page, request }) => {
  const courses = (await (await request.get("/api/courses")).json()).courses, course = courses[0]; let release!: () => void, reads = 0;
  const delayed = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/study/memory", async route => {
    const body = route.request().postDataJSON();
    if (body.action !== "inspect") return route.fulfill({ status: 409, json: { error: "Memory changed in another tab. Reload the preview before saving again." } });
    reads++; if (reads === 1) await delayed; return route.fulfill({ json: fixture() });
  });
  await page.goto(`/study?course=${course.id}`); await page.getByText("What Study Buddy remembers", { exact: true }).click();
  await expect.poll(() => reads).toBe(1); await page.getByLabel("Ask about this course", { exact: true }).fill("A changed question"); release();
  const panel = page.getByText("What Study Buddy remembers", { exact: true }).locator("..");
  await expect(panel.getByText("Updating memory preview…", { exact: true })).toHaveCount(0); await expect(panel.getByLabel("Study goal for this course")).toHaveCount(0);
  await panel.getByRole("button", { name: "Refresh memory preview", exact: true }).click(); await expect(panel.getByLabel("Study goal for this course")).toHaveValue("");
  await panel.getByLabel("Study goal for this course").selectOption("review"); await panel.getByRole("button", { name: "Save study goal", exact: true }).click();
  await expect(panel.getByRole("alert")).toContainText("Memory changed in another tab"); await expect(panel.getByLabel("Study goal for this course")).toHaveValue("review");
  const consent = panel.getByRole("checkbox", { name: "Use saved practice notes for tutoring in this course", exact: true });
  await consent.click(); await expect(panel.getByRole("alert")).toContainText("Memory changed in another tab");
  await expect(consent).not.toBeChecked(); await expect(panel.getByLabel("Study goal for this course")).toHaveValue("review");
});

test("long memory names wrap and native controls remain usable on small screens", async ({ page, request }) => {
  const courses = (await (await request.get("/api/courses")).json()).courses, course = courses[0], view = fixture();
  view.concepts[0].name = "Concept".repeat(25); view.truncated = true;
  await page.route("**/api/study/memory", route => route.fulfill({ json: view }));
  await page.setViewportSize({ width: 320, height: 844 }); await page.goto(`/study?course=${course.id}`); await page.getByText("What Study Buddy remembers", { exact: true }).click();
  const panel = page.getByText("What Study Buddy remembers", { exact: true }).locator(".."); await expect(panel.getByText("This is a limited evidence window.", { exact: false })).toBeVisible();
  await panel.getByText(view.concepts[0].name, { exact: false }).click();
  await expect(panel.getByRole("button", { name: "Exclude from teaching", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("saved work notes stay collapsed, escape authored text and wrap at desktop and phone widths", async ({ page, request }) => {
  const courses = (await (await request.get("/api/courses")).json()).courses, course = courses[0], view = fixture();
  const work = view.concepts[0].practice[0].work!;
  work.steps = [{ text: '<img src=x onerror="throw new Error()">' + "x".repeat(120), truncated: true }]; work.truncated = true;
  const screenshots = mkdtempSync("/tmp/studyontime-work-preview-"); let pageErrors = 0, writes = 0; const consoleErrors: string[] = [];
  page.on("pageerror", () => pageErrors++); page.on("console", message => { if (message.type() === "error") consoleErrors.push(message.text()); });
  await page.route("**/api/study/memory", route => {
    const body = route.request().postDataJSON();
    if (body.action === "inspect") return route.fulfill({ json: view });
    expect(body.action).toBe("practice_work"); expect(body.revision).toBe(view.controls.revision); writes++;
    view.controls = { ...view.controls, revision: view.controls.revision + 1, usePracticeWork: body.enabled };
    return route.fulfill({ json: view.controls });
  });
  await page.goto(`/study?course=${course.id}`); await expect(page.getByRole("heading", { name: "Course study", exact: true })).toBeVisible();
  await expect(page).toHaveTitle(/Study On Time|StudyOnTime/i); await expect(page).toHaveURL(new RegExp(`course=${course.id}`));
  await page.getByText("What Study Buddy remembers", { exact: true }).click();
  const panel = page.getByText("What Study Buddy remembers", { exact: true }).locator("..");
  const consent = panel.getByRole("checkbox", { name: "Use saved practice notes for tutoring in this course", exact: true });
  await expect(consent).not.toBeChecked();
  await panel.getByText("Chain rule", { exact: false }).first().click();
  const notes = panel.getByText("Saved practice notes", { exact: true });
  await expect(notes).toBeVisible(); await expect(panel.getByText(work.steps[0].text, { exact: false })).not.toBeVisible();
  await notes.focus(); await page.keyboard.press("Enter");
  await expect(panel.getByText("Saved notes are off for tutoring.", { exact: false })).toBeVisible();
  await panel.getByLabel("Study goal for this course").selectOption("review");
  await consent.check(); await expect(consent).toBeChecked(); await expect(panel.getByRole("status")).toContainText("Saved practice notes enabled");
  await expect(panel.getByLabel("Study goal for this course")).toHaveValue("review"); expect(view.controls.goal).toBeNull();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect(panel.getByText(work.steps[0].text, { exact: false })).toBeVisible();
    await expect(panel.getByText("You reported help from: study materials.", { exact: true })).toBeVisible();
    await expect(panel.getByText("Only a bounded excerpt of these notes is available to tutoring.", { exact: true })).toBeVisible();
    await expect(panel.locator("img")).toHaveCount(0); await expect(page.locator("[data-nextjs-dialog-overlay]")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const accessibility = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(accessibility.violations.map(row => row.id)).toEqual([]);
    const path = `${screenshots}/${width}.png`; await page.screenshot({ path, fullPage: true }); chmodSync(path, 0o600);
  }
  await consent.uncheck(); await expect(consent).not.toBeChecked(); expect(writes).toBe(2);
  expect(pageErrors).toBe(0); expect(consoleErrors).toEqual([]); console.log(JSON.stringify({ workPreviewScreenshots: screenshots }));
});

test("course dropdown labels leave space for the theme arrow at desktop and phone widths", async ({ page, request }) => {
  const courses = (await (await request.get("/api/courses")).json()).courses;
  await page.goto(`/study?course=${courses[0].id}`);
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const label of ["Answer depth", "Research sources"]) {
      const control = page.getByLabel(label, { exact: true }); await expect(control).toBeVisible();
      const space = await control.evaluate(element => {
        const select = element as HTMLSelectElement, style = getComputedStyle(select), canvas = document.createElement("canvas"), context = canvas.getContext("2d")!;
        context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        // The visible theme arrow is 16px, inset 12px, with an 8px text gap.
        const available = select.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth) - 36;
        return { available, text: context.measureText(select.selectedOptions[0].text).width };
      });
      expect(space.available).toBeGreaterThanOrEqual(space.text - 1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});
