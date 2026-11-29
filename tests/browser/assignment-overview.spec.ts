import { test, expect } from "@playwright/test";

test("timeline opens overdue zero-point work and shows source requirements", async ({ page }) => {
  await page.route("**/api/courses", async route => {
    const response = await route.fetch();
    const body = await response.json();
    const course = body.courses[0];
    const assignment = { id: "overview-test", name: "Overdue practice", points_possible: 0, due_at: "2020-01-01T12:00:00Z", description: "<p>Complete the practice questions.</p><p>Submit your answers as a PDF.</p>", assignment_type: "assignment", is_graded: false, is_submitted: false };
    course.assignments.push(assignment);
    course.categories[0].assignments.push(assignment);
    await route.fulfill({ response, json: body });
  });
  await page.goto("/");
  const button = page.locator("#deadlines").getByRole("button", { name: "View assignment: Overdue practice", exact: true });
  await expect(button).toContainText("Overdue");
  await expect(button).toContainText("0 pts");
  await button.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Complete the practice questions. Submit your answers as a PDF.");
  await expect(dialog).toContainText("0 points");
  await expect(dialog).toContainText("0 base points");
  await expect(dialog).toContainText("1–2 hours");
  await expect(dialog).toContainText("2020");
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(button).toBeFocused();
});


test("semester workload cards open the same assignment overview", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-29T12:00:00Z"));
  await page.route("**/api/courses", async route => {
    const response = await route.fetch();
    const body = await response.json();
    for (const course of body.courses) {
      for (const assignment of course.assignments) assignment.due_at = "2026-12-01T12:00:00Z";
      for (const category of course.categories || []) for (const assignment of category.assignments) assignment.due_at = "2026-12-01T12:00:00Z";
    }
    await route.fulfill({ response, json: body });
  });
  await page.goto("/");
  const heatmap = page.getByTestId("semester-workload-heatmap");
  await expect(heatmap.locator('button[aria-current="date"]')).toHaveAccessibleName(/0 scheduled deliverables/);
  await heatmap.getByRole("button", { name: /^Week \d+, (?:passed|current|upcoming), [1-9]\d* scheduled deliverable/ }).first().click();
  const card = page.getByTestId("semester-workload-assignment-card").first().getByRole("button");
  await expect(card).toBeVisible();
  await card.click();
  await expect(page.getByRole("dialog")).toContainText("Assignment overview");
  await expect(page.getByRole("dialog")).toContainText("Percentage of your grade");
  await page.getByRole("button", { name: "Close assignment overview" }).click();
  await expect(card).toBeFocused();
});


test("assignment overview shows source-linked late policy and distinguishes missing points", async ({ page }) => {
  await page.route("**/api/courses", async route => {
    const response=await route.fetch();const data=await response.json();
    const course=data.courses[0];
    course.assignments.push({id:"unspecified",name:"Reading without points",points_possible:0,points_possible_known:false,due_at:new Date().toISOString(),is_graded:false,is_submitted:false});
    await route.fulfill({response,json:data});
  });
  await page.route("**/api/courses/*/policies", route => route.fulfill({json:{sources:[{title:"Current syllabus",url:"https://school.instructure.com/courses/1/assignments/syllabus",excerpts:["Late Submission: Up to 3 days with a 20% daily penalty."]}],note:"Check assignment-specific exceptions."}}));
  await page.goto("/");
  const item=page.locator("#deadlines").getByRole("button",{name:"View assignment: Reading without points",exact:true});
  await expect(item).toContainText("Points not specified");await item.click();
  const dialog=page.getByRole("dialog");
  await expect(dialog).toContainText("Up to 3 days with a 20% daily penalty");
  await expect(dialog.getByRole("link",{name:"Source: Current syllabus"})).toHaveAttribute("href","https://school.instructure.com/courses/1/assignments/syllabus");
  await expect(dialog).toContainText("Canvas has not specified points");
});

test("deadline filters separate upcoming, overdue, and undated work without completed items", async ({page}) => {
  await page.route("**/api/courses", async route => {
    const response=await route.fetch(); const data=await response.json();
    data.courses.forEach((c:any)=>{c.assignments=[];});
    const base={points_possible:10,is_graded:false,is_submitted:false};
    data.courses[0].assignments=[
      {...base,id:"filter-upcoming",name:"Upcoming fixture",due_at:new Date(Date.now()+86400000).toISOString()},
      {...base,id:"filter-overdue",name:"Overdue fixture",due_at:"2020-01-01"},
      {...base,id:"filter-undated",name:"Undated fixture",due_at:null},
      {...base,id:"filter-submitted",name:"Submitted fixture",due_at:"2020-01-01",is_submitted:true},
    ];
    await route.fulfill({response,json:data});
  });
  await page.goto("/"); const timeline=page.locator("#deadlines");
  const assignments=timeline.getByRole("button",{name:/View assignment:/});
  await expect(assignments).toHaveCount(3);
  await expect(assignments.first()).toHaveAccessibleName("View assignment: Upcoming fixture");
  await timeline.getByRole("button",{name:"Overdue (1)",exact:true}).click();
  await expect(assignments).toHaveCount(1);
  await expect(assignments).toHaveAccessibleName("View assignment: Overdue fixture");
  await timeline.getByRole("button",{name:"Undated (1)",exact:true}).click();
  await expect(assignments).toHaveAccessibleName("View assignment: Undated fixture");
  await timeline.getByRole("button",{name:"Next 14 days (1)",exact:true}).click();
  await expect(assignments).toHaveAccessibleName("View assignment: Upcoming fixture");
});
