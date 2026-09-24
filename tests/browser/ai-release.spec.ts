import { test, expect } from "@playwright/test";

test("Study Buddy is hidden while unavailable AI preserves original policies and announcements", async ({ page, request }) => {
  test.skip(process.env.NEXT_PUBLIC_STUDY_BUDDY_ENABLED !== "false", "Run with Study Buddy disabled");
  await page.route("**/api/ai/summary", route => route.fulfill({status:503,json:{error:"AI unavailable"}}));
  await page.route("**/api/courses/*/policies", route => route.fulfill({json:{sources:[{title:"Syllabus",url:null,excerpts:["Late work requires instructor approval."]}],note:"Assignment exceptions may apply."}}));
  await page.route("**/api/announcements", route => route.fulfill({json:{announcements:[{id:"a",course_id:"c",course_code:"CS",course_color:"#10B981",title:"Reminder",message:"Bring your calculator on Friday.",posted_at:new Date().toISOString(),author_name:"Professor",is_read:0}]}}));
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Open weekly planner" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Study Buddy/ })).toHaveCount(0);
  await expect(page.locator("#announcements")).toContainText("Bring your calculator on Friday.");
  await page.getByTestId("semester-workload-heatmap").locator('button[aria-current="date"]').click();
  await page.getByTestId("semester-workload-assignment-card").first().getByRole("button").click();
  await expect(page.getByRole("dialog")).toContainText("Assignment overview");
  await expect(page.getByRole("dialog")).toContainText("Late work requires instructor approval.");
  await expect(page.getByText("AI unavailable",{exact:true})).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Study this assignment" })).toHaveCount(0);
  expect((await request.get("/study?assignment=example")).status()).toBe(404);
  expect((await request.get("/api/study/workspace?assignment=example")).status()).toBe(404);
  expect((await request.get("/api/study/source?id=example&hash=example&page=1")).status()).toBe(404);
  expect((await request.post("/api/rag/query", {data:{query:"test question"}})).status()).toBe(404);
});
