import { test, expect } from "@playwright/test";
import type { PracticeWorkView } from "../../lib/knowledge-practice-work-contract";

test("optional practice work preserves retries, supersedes corrections and confirms removal", async ({ page, request }) => {
  test.skip(process.env.KNOWLEDGE_MIRROR_ENABLED !== "true", "Run with Knowledge Mirror enabled");
  const courses = (await (await request.get("/api/courses")).json()).courses;
  const assignment = courses.flatMap((course: { assignments: { id: string }[] }) => course.assignments || [])[0];
  const item = { rubricId: "c".repeat(64), rubricVersion: "v1", itemVersion: "item-v1", title: "Fictional force practice", questions: [{ criterionId: "force", prompt: "Enter the force", kind: "numeric" }], source: { documentName: "Fictional lecture.pdf", page: 2, quote: "Use force equals mass times acceleration.", url: "/api/study/source?id=fixture&hash=v1&page=2" } };
  const target = "a".repeat(64), prior = "b".repeat(64), result = { earnedPoints: 3, possiblePoints: 4, score: 0.75, criteria: [{ criterionId: "force" }] };
  const attempts = [{ id: target, rubricId: item.rubricId, result, createdAt: "2026-11-27T12:01:00.000Z" }, { id: prior, rubricId: item.rubricId, result, createdAt: "2026-11-27T12:00:00.000Z" }];
  let work: PracticeWorkView = { revision: 0, current: null, revisions: [] }, writes = 0, reads = 0, deletions = 0;
  const identities: string[] = [];
  await page.route(/\/api\/knowledge-mirror\/practice\/items\?/, route => route.fulfill({ json: { items: [item], truncated: false } }));
  await page.route(/\/api\/knowledge-mirror\/practice\?/, route => route.fulfill({ json: { attempts, truncated: false } }));
  await page.route(/\/api\/knowledge-mirror\/practice\/work(?:\?|$)/, route => {
    if (route.request().method() === "GET") { reads++; return route.fulfill({ json: { work } }); }
    writes++; const body = route.request().postDataJSON(); identities.push(body.requestId);
    expect(body.attemptId).toBe(target); expect(body.revision).toBe(work.revision);
    if (writes === 1) return route.fulfill({ status: 503, json: { error: "Controlled work failure" } });
    const revision = work.revision + 1, recordedAt = "2026-11-27T13:00:00.000Z";
    if (body.action === "delete") {
      deletions++;
      work = { revision, current: null, revisions: [{ revision, recordedAt }] };
      // Another tab saves after this removal commits but before its reload.
      if (deletions === 1) work = { revision: revision + 1, current: { steps: [], assistance: "unknown", helpKinds: [], previousAttemptId: null, recordedAt, authorship: "student_report_after_submission", previousAttemptUnavailable: false }, revisions: [{ revision, recordedAt }, { revision: revision + 1, recordedAt }] };
    }
    else {
      expect(body.work.assistance).toBe("assisted"); expect(body.work.helpKinds).toEqual(["ai"]); expect(body.work.previousAttemptId).toBe(prior);
      work = { revision, current: { ...body.work, recordedAt, authorship: "student_report_after_submission", previousAttemptUnavailable: false }, revisions: [...work.revisions, { revision, recordedAt }] };
    }
    return route.fulfill({ status: 201, json: { status: "recorded", revision } });
  });
  await page.goto(`/study?assignment=${assignment.id}`);
  const panel = page.getByRole("region", { name: "Assignment practice" });
  await panel.getByRole("button", { name: "Open practice" }).click();
  await panel.getByText("Saved practice attempts · 2", { exact: true }).click();
  const editor = panel.getByText("My reasoning and help", { exact: true }).first().locator("..");
  await expect(editor.getByLabel("Help used on this attempt")).not.toBeVisible(); expect(writes).toBe(0); expect(reads).toBe(0);
  await editor.locator("summary").first().focus(); await page.keyboard.press("Enter");
  await expect(editor.getByLabel("Help used on this attempt")).toHaveValue("unknown"); expect(writes).toBe(0);
  await editor.getByLabel("Help used on this attempt").selectOption("assisted");
  await editor.getByLabel("AI explanation or hint", { exact: true }).check();
  await editor.getByRole("button", { name: "Add reasoning step", exact: true }).click();
  await editor.getByRole("textbox", { name: "Reasoning step 1", exact: true }).fill("I multiplied mass by acceleration after asking for a hint.");
  await editor.getByLabel("Follow-up to an earlier practice attempt").selectOption(prior);
  await editor.getByRole("button", { name: "Save my work", exact: true }).click();
  await expect(editor.getByRole("alert")).toContainText("Controlled work failure");
  await editor.getByRole("button", { name: "Save my work", exact: true }).click();
  await expect(editor.getByText("Work saved. Your score is unchanged.", { exact: true })).toBeVisible(); expect(identities[0]).toBe(identities[1]);
  await editor.getByRole("textbox", { name: "Reasoning step 1", exact: true }).fill("I corrected the acceleration before multiplying.");
  await editor.getByRole("button", { name: "Save my work", exact: true }).click();
  await expect(editor.getByText(/Revision 2 · Earlier text/)).toBeVisible(); expect(identities[2]).not.toBe(identities[1]);
  await expect(editor.getByRole("textbox", { name: "Reasoning step 1", exact: true })).toHaveValue("I corrected the acceleration before multiplying.");
  await editor.getByRole("button", { name: "Remove saved work", exact: true }).click(); expect(writes).toBe(3);
  await expect(editor.getByRole("button", { name: "Confirm removal", exact: true })).toBeVisible();
  await editor.getByRole("button", { name: "Keep work", exact: true }).click(); expect(writes).toBe(3);
  await editor.getByRole("button", { name: "Remove saved work", exact: true }).click();
  await editor.getByRole("button", { name: "Confirm removal", exact: true }).click();
  await expect(editor.getByText("Newer work is saved. Review it before removing again.", { exact: true })).toBeVisible();
  await expect(editor.getByText("Saved work removed. Your score is unchanged.", { exact: true })).toHaveCount(0);
  await editor.getByRole("button", { name: "Remove saved work", exact: true }).click();
  await editor.getByRole("button", { name: "Confirm removal", exact: true }).click();
  await expect(editor.getByText("Saved work removed. Your score is unchanged.", { exact: true })).toBeVisible();
  await expect(editor.getByRole("textbox", { name: "Reasoning step 1", exact: true })).toHaveCount(0);
  await expect(editor.getByLabel("Help used on this attempt")).toHaveValue("unknown");
  await expect(panel.getByText(/3\/4 points/)).toHaveCount(2); expect(writes).toBe(5);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});
