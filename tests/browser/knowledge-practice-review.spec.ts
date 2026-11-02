import {test,expect} from "@playwright/test";
import {packageFixture} from "../fixtures/knowledge-practice";
test("configured owner inspects and previews before explicit approval or withdrawal",async({page})=>{
 test.skip(process.env.KNOWLEDGE_MIRROR_ENABLED!=="true"||process.env.KNOWLEDGE_PRACTICE_OWNER_ID!=="local-browser-student","Use the isolated browser fixture owner");
 const actions:string[]=[];const id="c".repeat(64);
 await page.route("**/api/knowledge-mirror/practice/review",route=>{
  const body=route.request().postDataJSON();actions.push(body.action);
  if(body.action==="preview")return route.fulfill({json:{status:"preview",previewToken:"d".repeat(64),rubricId:id,assignmentId:"fictional-assignment",courseId:"fictional-course",criteriaCount:2,source:{documentName:"Fictional.pdf",page:2,quote:"Fictional reviewed source quote."}}});
  if(body.action==="approve")expect(body.previewToken).toBe("d".repeat(64));
  return route.fulfill({json:{status:body.action==="approve"?"approved":"withdrawn"}});
 });
 await page.goto("/knowledge-mirror/review");
 await expect(page.getByRole("heading",{name:"Owner practice review"})).toBeVisible();
 await page.getByLabel("Private practice package").setInputFiles({name:"fixture.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(packageFixture()))});
 expect(actions).toEqual([]);await expect(page.getByRole("button",{name:"Approve this exact package"})).toHaveCount(0);
 await page.getByText("Inspect private rubric and answer key",{exact:true}).click();
 await expect(page.locator("pre")).toContainText('"correct": "method-b"');
 await page.getByRole("button",{name:"Preview approval"}).click();
 await expect(page.getByRole("region",{name:"Approval preview"})).toContainText("fictional-assignment");expect(actions).toEqual(["preview"]);
 await page.getByRole("button",{name:"Approve this exact package"}).click();await expect(page.getByRole("status")).toContainText("Package approved");
 await page.getByRole("button",{name:"Withdraw review",exact:true}).click();await expect(page.getByRole("status")).toContainText("Review withdrawn");
 expect(actions).toEqual(["preview","approve","withdraw"]);
});
