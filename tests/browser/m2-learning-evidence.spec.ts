import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdtempSync, chmodSync } from "node:fs";
import type { AcademicEvidenceSnapshot, AcademicEvidenceView } from "../../lib/academic-evidence-contract";

const original: AcademicEvidenceSnapshot = {version:"canvas-academic-v1",assignmentName:"Fictional task",sourceUrl:"https://canvas.example.edu/courses/41/assignments/71",canvasUserId:501,attempt:2,
 grade:{state:"posted_current",score:8,possible:10,gradedAt:"2026-11-20T10:00:00Z",postedAt:"2026-11-20T12:00:00Z"},commentsReturned:true,
 comments:[{id:1,authorId:99,authorName:"Fictional grader",authorRelation:"grader",createdAt:"2026-11-20T09:00:00Z",editedAt:"2026-11-20T11:00:00Z",text:'<img src=x onerror="throw new Error()"> '+"Checktheinnerderivative".repeat(15),truncated:false}],
 rubricReturned:true,rubric:[{id:"method",label:"Explain the method",points:1,possible:2,comment:"Show the intermediate step.",truncated:false}],truncated:false};

test("academic evidence is deliberate, retry-safe, inspectable and removable with a separate tutor choice",async({page,request})=>{
 const courses=(await(await request.get("/api/courses")).json()).courses,course=courses[0],assignment=course.assignments[0];
 let view:AcademicEvidenceView={assignmentId:assignment.id,availability:"ready",revision:0,status:"not_refreshed",observedAt:null,snapshot:null},reads=0,writes=0;
 const identities:string[]=[],errors:{text:string;url:string}[]=[];let pageErrors=0;
 page.on("pageerror",()=>pageErrors++);page.on("console",m=>{if(m.type()==="error")errors.push({text:m.text(),url:m.location().url});});
 await page.route(/\/api\/study\/academic-evidence(?:\?|$)/,route=>{
  if(route.request().method()==="GET"){reads++;return route.fulfill({json:view});}
  const body=route.request().postDataJSON();identities.push(body.requestId);writes++;expect(body.assignmentId).toBe(assignment.id);expect(body.revision).toBe(view.revision);
  if(writes===1)return route.fulfill({status:503,json:{error:"Controlled evidence failure"}});
  view=body.action==="remove"?{...view,revision:view.revision+1,status:"removed",snapshot:null,observedAt:null}:{...view,revision:view.revision+1,status:"ready",snapshot:original,observedAt:"2026-11-27T12:00:00Z"};
  return route.fulfill({json:view});
 });
 await page.goto(`/study?assignment=${assignment.id}`);await expect(page.getByRole("heading",{name:"Study Buddy",exact:true})).toBeVisible();
 expect(reads).toBe(0);expect(writes).toBe(0);await page.getByText("Canvas grade and feedback",{exact:true}).click();
 const panel=page.getByText("Canvas grade and feedback",{exact:true}).locator("..");await expect(panel).toContainText("No feedback has been retrieved");expect(reads).toBe(1);expect(writes).toBe(0);
 await panel.getByRole("button",{name:"Refresh from Canvas",exact:true}).click();await expect(panel.getByRole("alert")).toContainText("Controlled evidence failure");
 await panel.getByRole("button",{name:"Refresh from Canvas",exact:true}).click();await expect(panel).toContainText("Canvas posted score: 8 / 10");expect(identities[0]).toBe(identities[1]);
 await panel.getByText("Fictional grader · Grader",{exact:true}).click();await expect(panel.getByText(original.comments[0].text,{exact:true})).toBeVisible();await expect(panel.locator("img")).toHaveCount(0);
 await panel.getByText("Returned rubric feedback",{exact:true}).click();await expect(panel).toContainText("Show the intermediate step");
 await page.getByText("What Study Buddy remembers",{exact:true}).click();
 const memory=page.getByText("What Study Buddy remembers",{exact:true}).locator(".."),choice=memory.getByRole("checkbox",{name:"Use Canvas grade and feedback for opened-assignment tutoring",exact:true});
 await expect(choice).not.toBeChecked();await choice.check();await expect(memory.getByRole("status")).toContainText("Canvas grade and feedback enabled");await expect(choice).toBeChecked();
 const screenshots=mkdtempSync("/tmp/studyontime-academic-evidence-");
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:1000});await expect(panel.getByText(original.comments[0].text,{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const axe=await new AxeBuilder({page}).include("main").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();expect(axe.violations.map(row=>row.id)).toEqual([]);
  const file=`${screenshots}/${width}.png`;await page.screenshot({path:file,fullPage:true});chmodSync(file,0o600);
 }
 await choice.uncheck();await expect(choice).not.toBeChecked();
 await panel.getByRole("button",{name:"Remove cached feedback",exact:true}).click();expect(writes).toBe(2);await panel.getByRole("button",{name:"Cancel removal",exact:true}).click();expect(writes).toBe(2);
 await panel.getByRole("button",{name:"Remove cached feedback",exact:true}).click();await panel.getByRole("button",{name:"Confirm removal of cached feedback",exact:true}).click();
 await expect(panel).toContainText("cached observation was removed");await expect(panel.getByText(original.comments[0].text,{exact:true})).toHaveCount(0);
 await expect(page).toHaveTitle(/Study On Time|StudyOnTime/i);await expect(page.locator("[data-nextjs-dialog-overlay]")).toHaveCount(0);expect(pageErrors).toBe(0);
 expect(errors.filter(row=>!(row.text.includes("503")&&row.url.includes("/api/study/academic-evidence")))).toEqual([]);console.log(JSON.stringify({academicEvidenceScreenshots:screenshots}));
});

test("practice correction reuses the reviewed form, preserves retry identity and confirms payload removal",async({page,request})=>{
 const courses=(await(await request.get("/api/courses")).json()).courses,assignment=courses[0].assignments[0],oldId="a".repeat(64),newId="b".repeat(64),rubricId="c".repeat(64);
 const item={rubricId,rubricVersion:"v1",itemVersion:"v1",title:"Fictional method",questions:[{criterionId:"method",prompt:"Choose the method",kind:"choice",options:[{id:"a",label:"First method"},{id:"b",label:"Second method"}]}],source:{documentName:"Fictional lecture.pdf",page:2,quote:"Use the outer and inner derivatives.",url:"/api/study/source?id=fixture&hash=v1&page=2"}};
 let attempts=[{id:oldId,rubricId,correctionOf:null as string|null,response:{answers:[{criterionId:"method",value:"a"}]},result:{earnedPoints:0,possiblePoints:1,score:0,criteria:[{criterionId:"method"}]},createdAt:"2026-11-27T12:00:00Z"}],writes=0,reads=0;
 const originalAttempt=structuredClone(attempts[0]);let oldRetained=true,originalVisible=true,corrected=false;
 const identities:string[]=[];let pageErrors=0;page.on("pageerror",()=>pageErrors++);
 await page.route(/\/api\/knowledge-mirror\/practice\/items\?/,route=>route.fulfill({json:{items:[item],truncated:false}}));
 await page.route(/\/api\/knowledge-mirror\/practice\?/,route=>route.fulfill({json:{attempts,truncated:false}}));
 await page.route(/\/api\/knowledge-mirror\/practice\/attempt(?:\?|$)/,route=>{
  if(route.request().method()==="GET"){
   reads++;const params=new URL(route.request().url()).searchParams;
   if(params.has("assignmentId"))return route.fulfill({json:{changes:[{id:oldId,revision:oldRetained?1:2,state:oldRetained?"superseded":"removed",replacement_id:newId}],originals:oldRetained&&originalVisible?[originalAttempt]:[],truncated:false}});
   return route.fulfill({json:params.get("attemptId")===oldId&&corrected?{revision:1,state:"superseded"}:{revision:0,state:"active"}});
  }
  const body=route.request().postDataJSON();writes++;
  if(body.action==="correct"){
   identities.push(body.response.requestId);expect(body.attemptId).toBe(oldId);expect(body.response.answers[0].value).toBe("b");
   if(writes===1)return route.fulfill({status:503,json:{error:"Controlled correction failure"}});
   attempts=[{...attempts[0],id:newId,correctionOf:oldId,response:{answers:body.response.answers},result:{...attempts[0].result,earnedPoints:1,score:1}}];
   corrected=true;
   return route.fulfill({status:201,json:{status:"recorded"}});
  }
  expect(body.action).toBe("remove");
  if(body.attemptId===oldId){expect(body.revision).toBe(1);oldRetained=false;}else{expect(body.attemptId).toBe(newId);attempts=[];}
  return route.fulfill({status:201,json:{status:"removed"}});
 });
 await page.goto(`/study?assignment=${assignment.id}`);const panel=page.getByRole("region",{name:"Assignment practice"});
 await panel.getByRole("button",{name:"Open practice",exact:true}).click();await panel.getByText("Saved practice attempts · 1",{exact:true}).click();expect(reads).toBe(0);
 await panel.getByText("Correct or remove this attempt",{exact:true}).click();await panel.getByRole("button",{name:"Correct recorded response",exact:true}).click();
 const form=panel.getByRole("form",{name:"Correct saved practice response",exact:true});await expect(form.getByLabel("Choose the method",{exact:true})).toHaveValue("a");
 await form.getByLabel("Choose the method",{exact:true}).selectOption("b");
 const screenshots=mkdtempSync("/tmp/studyontime-practice-correction-");
 for(const width of [1440,390]){await page.setViewportSize({width,height:1000});await expect(form).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);const axe=await new AxeBuilder({page}).include("main").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();expect(axe.violations.map(row=>row.id)).toEqual([]);const file=`${screenshots}/${width}.png`;await page.screenshot({path:file,fullPage:true});chmodSync(file,0o600);}
 await form.getByRole("button",{name:"Save corrected response",exact:true}).click();await expect(form.getByRole("alert")).toContainText("Controlled correction failure");
 await form.getByRole("button",{name:"Save corrected response",exact:true}).click();await expect(panel).toContainText("Corrected student entry");expect(identities[0]).toBe(identities[1]);
 await panel.getByText("Earlier corrected or removed entries",{exact:true}).click();
 let archive=panel.getByText("Earlier corrected or removed entries",{exact:true}).locator("..");await expect(archive).toContainText("0/1 original provisional points");
 originalVisible=false;await archive.getByRole("button",{name:"Reload changed entries",exact:true}).click();await expect(archive).toContainText("Original content is not currently available");
 await archive.getByText("Correct or remove this attempt",{exact:true}).click();await archive.getByRole("button",{name:"Remove this attempt",exact:true}).click();await archive.getByRole("button",{name:"Confirm removal of attempt",exact:true}).click();
 await expect(panel).toContainText("1/1 points");expect(attempts[0].id).toBe(newId);
 await panel.getByText("Earlier corrected or removed entries",{exact:true}).click();archive=panel.getByText("Earlier corrected or removed entries",{exact:true}).locator("..");await expect(archive).toContainText("Removed response and work");
 await expect(archive.getByText("0/1 original provisional points",{exact:false})).toHaveCount(0);
 await panel.getByText("Correct or remove this attempt",{exact:true}).click();await panel.getByRole("button",{name:"Remove this attempt",exact:true}).click();expect(writes).toBe(3);
 await panel.getByRole("button",{name:"Confirm removal of attempt",exact:true}).click();await expect(panel).toContainText("Your submitted practice will appear here");expect(writes).toBe(4);expect(pageErrors).toBe(0);console.log(JSON.stringify({practiceCorrectionScreenshots:screenshots}));
});
