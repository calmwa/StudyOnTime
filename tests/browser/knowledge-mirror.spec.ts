import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { assessKnowledgePractice } from "../../lib/knowledge-mirror-assessment";
import { deriveKnowledgeProfile } from "../../lib/knowledge-mirror-profile";
const concept = "a".repeat(64), other = "b".repeat(64);
const graph = (courseId: string, count = 2) => ({ courseId, nodes: Array.from({ length: count }, (_, index) => ({ id: index === 0 ? concept : index === 1 ? other : String(index).padStart(64, "0"), name: index === 0 ? "Chain rule" : index === 1 ? "Backpropagation" : `Concept ${index}`, progress: { status: "introduced", reason: "Recorded student interaction; understanding has not been assessed" } })), edges: [{ id: "edge", from: concept, to: other, type: "prerequisite_of", reviewStatus: "unreviewed" }], evidence: [{ id: "evidence", conceptId: concept, relationId: null, documentId: "fictional-source", documentName: "Fictional lecture.pdf", hash: "fictional-version", page: 2, quote: "The Chain rule is a prerequisite of Backpropagation.", confidence: "high", sourceUrl: "/api/study/source?id=fictional-source&hash=fictional-version&page=2" }, { id: "relation-evidence", conceptId: null, relationId: "edge", page: 2, quote: "The Chain rule is a prerequisite of Backpropagation.", sourceUrl: "/api/study/source?id=fictional-source&hash=fictional-version&page=2" }], events: [{ id: "event", conceptId: concept, kind: "asked", occurredAt: "2026-10-21T12:00:00.000Z", verified: false }], truncated: count > 100, coverage: "Up to eight text chunks; diagrams are not assessed", version: "fictional" });

test("profile explains strengths, review signals and limited evidence with accessible source and study actions", async ({ page, request }) => {
  test.skip(process.env.KNOWLEDGE_MIRROR_ENABLED !== "true", "Run with KNOWLEDGE_MIRROR_ENABLED=true");
  const courses = (await (await request.get("/api/courses")).json()).courses;
  const course = courses.find((item: { assignments: unknown[] }) => item.assignments.length), assignment = course.assignments[0];
  const base = graph(course.id, 5);
  const snapshot = { ...base, evidence: base.nodes.map((node, index) => ({ ...base.evidence[0], id: `profile-evidence-${index}`, conceptId: node.id })),
    events: [{ id: "difficulty", conceptId: base.nodes[4].id, kind: "self_report_struggling" as const, occurredAt: "2026-11-04T12:00:00Z", verified: false }] };
  let clock = 0;
  const attempt = (index: number, value: string) => {
    const itemId = `profile-item-${clock++}`, node = snapshot.nodes[index], evidenceId = snapshot.evidence[index].id;
    const result = assessKnowledgePractice({ id: itemId, version: "v1", itemId, itemVersion: "v1", userId: "fixture", courseId: course.id, assignmentId: assignment.id, reviewStatus: "reviewed", criteria: [{ id: "method", outcomeId: "application", conceptId: node.id, evidenceId, points: 1, rule: { kind: "choice", options: ["a", "b"], correct: "b" } }] },
      { requestId: randomUUID(), rubricVersion: "v1", itemVersion: "v1", answers: [{ criterionId: "method", value }] },
      { userId: "fixture", courseId: course.id, assignmentId: assignment.id, itemId, itemVersion: "v1", evidence: [{ id: evidenceId, conceptId: node.id }] });
    if (result.status !== "scored") throw new Error("Invalid browser fixture");
    return { id: result.attemptId, result, createdAt: `2026-11-0${clock}T12:00:00Z` };
  };
  const profile = deriveKnowledgeProfile(snapshot, { attempts: [attempt(0, "b"), attempt(0, "b"), attempt(0, "b"), attempt(1, "a"), attempt(2, "b")], truncated: false });
  let withdrawn = false, failed = false, posts = 0;
  page.on("request", request => { if (request.method() === "POST") posts++; });
  await page.route("**/api/knowledge-mirror/graph?*", route => failed ? route.fulfill({ status: 503, json: { error: "Controlled graph outage" } }) : route.fulfill({ json: withdrawn ? { ...snapshot, nodes: [], edges: [], evidence: [], events: [], profile: deriveKnowledgeProfile({ nodes: [], evidence: [], events: [], truncated: false }, { attempts: [], truncated: false }) } : { ...snapshot, profile } }));
  await page.goto(`/knowledge-mirror?courseId=${course.id}&assignment=${assignment.id}`);
  const panel = page.getByRole("region", { name: "Strengths and areas to review", exact: true });
  await expect(panel).toContainText("Provisional signals");
  await expect(panel.getByRole("region", { name: "Strengths in practice", exact: true })).toContainText("Chain rule");
  await expect(panel.getByRole("region", { name: "Areas to review", exact: true })).toContainText("Backpropagation");
  await expect(panel.getByRole("region", { name: "Areas to review", exact: true })).toContainText("You reported difficulty");
  await expect(panel.getByRole("region", { name: "Building evidence", exact: true })).toContainText("Concept 2");
  await expect(panel.getByRole("region", { name: "Not yet assessed", exact: true })).toContainText("Concept 3");
  await panel.locator("summary").click(); await expect(panel).toContainText("Skipped parts and repeated attempts");
  const inspect = panel.getByRole("button", { name: "Inspect practice evidence for Chain rule", exact: true });
  await inspect.focus(); await page.keyboard.press("Enter");
  const details = page.getByRole("region", { name: "Concept details", exact: true });
  await expect(details).toBeFocused();
  await expect(details.getByRole("link", { name: "Study this concept", exact: true })).toHaveAttribute("href", new RegExp(`assignment=${assignment.id}.*concept=${concept}`));
  await expect(panel.getByRole("region", { name: "Strengths in practice", exact: true }).getByRole("link")).toHaveAttribute("href", /hash=fictional-version.*#page=2/);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: ".local-test/knowledge-mirror/profile-mobile.png", fullPage: true });
  failed = true; await page.getByRole("button", { name: "Refresh graph", exact: true }).click();
  await expect(panel).toHaveCount(0); await expect(page.getByRole("alert").filter({ hasText: "Controlled graph outage" })).toBeVisible();
  failed = false; withdrawn = true; await page.getByRole("button", { name: "Refresh graph", exact: true }).click();
  await expect(panel).toContainText("No provisional strengths yet");
  await expect(panel.getByRole("button", { name: "Inspect practice evidence for Chain rule", exact: true })).toHaveCount(0);
  await expect(details).toHaveCount(0); expect(posts).toBe(0);
});

test("course graph supports keyboard inspection, bounded views, withdrawal and explicit assignment handoff", async ({ page, request }) => {
  test.skip(process.env.KNOWLEDGE_MIRROR_ENABLED !== "true", "Run with KNOWLEDGE_MIRROR_ENABLED=true; default release stays off");
  const courses = (await (await request.get("/api/courses")).json()).courses;
  const course = courses.find((item: {assignments: unknown[]}) => item.assignments.length);
  const assignment = course.assignments[0];
  let state = "large", mutations = 0;
  page.on("request", request => { if (request.method() === "POST") mutations++; });
  await page.route("**/api/knowledge-mirror/graph?*", route => state === "failed" ? route.fulfill({ status: 503, json: { error: "Graph unavailable" } }) : route.fulfill({ json: state === "empty" ? { ...graph(course.id), nodes: [], edges: [], evidence: [], events: [] } : graph(course.id, 200) }));
  await page.goto(`/knowledge-mirror?courseId=${course.id}&assignment=${assignment.id}`);
  await expect(page.getByRole("heading", { name: "Knowledge Mirror", exact: true })).toBeVisible();
  await expect(page.getByText("Partial graph:", { exact: false })).toBeVisible();
  await expect(page.getByRole("list", { name: "Course concepts" }).getByRole("button")).toHaveCount(40);
  await page.getByRole("button", { name: "Graph view", exact: true }).click();
  const node = page.getByRole("button", { name: "Inspect Chain rule", exact: true });
  await node.focus(); await page.keyboard.press("Enter");
  const details = page.getByRole("region", { name: "Concept details" });
  await expect(details).toContainText("Question asked");
  await expect(details).toContainText("Relationships · unreviewed");
  await expect(details.getByRole("link", { name: "Open PDF page 2", exact: true })).toHaveAttribute("href", /hash=fictional-version.*#page=2/);
  await expect(details.getByRole("link", { name: "Study this concept", exact: true })).toHaveAttribute("href", /concept=aaaa/);
  await page.getByRole("button", { name: "Next concepts", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Showing 41–80" })).toBeVisible();
  await page.getByLabel("Find a concept", { exact: true }).fill("no-match");
  await expect(page.getByText("No concepts match your search.")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("Find a concept", { exact: true }).fill("Chain");
  await page.getByRole("button", { name: "Chain rule Interaction recorded", exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: ".local-test/knowledge-mirror/inspector-mobile.png", fullPage: true });
  // Course switches remount the inspector and cannot retain another course's evidence.
  const nextCourse = courses.find((item: { id: string }) => item.id !== course.id);
  if (nextCourse) {
    await page.getByRole("combobox", { name: "Course", exact: true }).selectOption(nextCourse.id);
    await expect(details).toHaveCount(0);
    await page.getByRole("combobox", { name: "Course", exact: true }).selectOption(course.id);
    await page.getByRole("button", { name: "Chain rule Interaction recorded", exact: true }).click();
  }
  state = "failed"; await page.getByRole("button", { name: "Refresh graph" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Graph unavailable" })).toBeVisible(); await expect(details).toHaveCount(0);
  state = "empty"; await page.getByRole("button", { name: "Refresh graph" }).click();
  await expect(page.getByText("No source-backed concepts are available yet.", { exact: false })).toBeVisible();
  expect(mutations).toBe(0);
});

test("concept handoff keeps saved empty sources and never sends a question automatically", async ({ page, request }) => {
  test.skip(process.env.KNOWLEDGE_MIRROR_ENABLED !== "true", "Run with KNOWLEDGE_MIRROR_ENABLED=true");
  const courses = (await (await request.get("/api/courses")).json()).courses;
  const course = courses.find((item: {assignments: unknown[]}) => item.assignments.length), assignment = course.assignments[0];
  const context = await (await request.get(`/api/study/workspace?assignment=${assignment.id}`)).json();
  let mutations = 0;
  await page.route("**/api/study/workspace**", route => {
    if (route.request().method() === "POST") { mutations++; return route.fulfill({ status: 500, json: { error: "Unexpected mutation" } }); }
    return route.fulfill({ json: { ...context, sources: [{ id: "fictional-source", hash: "fictional-version", name: "Fictional.pdf" }], state: { revision: 1, messages: [], sourceIds: [] } } });
  });
  await page.route("**/api/knowledge-mirror/handoff?*", route => route.fulfill({ json: { assignmentId: assignment.id, conceptId: concept, name: "Chain rule", question: "Explain Chain rule for this assignment.", sources: [{ id: "fictional-source", hash: "fictional-version", name: "Fictional.pdf" }] } }));
  await page.goto(`/study?assignment=${assignment.id}&concept=${concept}`);
  await expect(page.getByRole("region", { name: "Study this concept" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Fictional.pdf", exact: true })).not.toBeChecked();
  await expect(page.getByLabel("Ask about this assignment", { exact: true })).toHaveValue("");
  await page.getByRole("button", { name: "Use concept question", exact: true }).click();
  await expect(page.getByLabel("Ask about this assignment", { exact: true })).toHaveValue("Explain Chain rule for this assignment.");
  await page.getByRole("button", { name: "Add concept source: Fictional.pdf", exact: true }).click();
  await page.getByRole("button", { name: "Review selected sources", exact: true }).click();
  await expect(page.getByRole("checkbox", { name: "Fictional.pdf", exact: true })).toBeChecked();
  expect(mutations).toBe(0);
});

test("difficulty reports are explicit, retries keep identity and review suggestions explain their evidence", async ({ page, request }) => {
  test.skip(process.env.KNOWLEDGE_MIRROR_ENABLED !== "true", "Run with KNOWLEDGE_MIRROR_ENABLED=true");
  const courses = (await (await request.get("/api/courses")).json()).courses;
  const course = courses.find((item: {assignments: unknown[]}) => item.assignments.length), assignment = course.assignments[0];
  const submitted: {requestId:string;action:string;conceptId:string;courseId:string}[] = [];
  let failed = false, cleared = false;
  await page.route("**/api/knowledge-mirror/graph?*", route => route.fulfill({ json: graph(course.id) }));
  await page.route("**/api/knowledge-mirror/review-signals", route => {
    const body = route.request().postDataJSON(); submitted.push(body);
    expect(Object.keys(body).sort()).toEqual(["action","conceptId","courseId","requestId"]);
    if (!failed) { failed = true; return route.fulfill({ status: 503, json: {error:"Controlled report outage"} }); }
    if (body.action === "clear") cleared = true;
    return route.fulfill({ json: {status:"recorded"} });
  });
  await page.goto(`/knowledge-mirror?courseId=${course.id}&assignment=${assignment.id}`);
  await page.getByRole("button", {name:"Chain rule Interaction recorded",exact:true}).click();
  expect(submitted.length).toBe(0);
  const report = page.getByRole("button", {name:"I’m finding this difficult",exact:true});
  await report.click(); await expect(page.getByRole("alert").filter({hasText:"Controlled report outage"})).toBeVisible();
  await report.click(); await expect(report).toBeVisible();
  expect(submitted[0].requestId).toBe(submitted[1].requestId);
  await page.getByRole("button", {name:"Clear my difficulty report",exact:true}).click();
  await expect(report).toBeVisible(); expect(cleared).toBe(true); expect(submitted[2].requestId).not.toBe(submitted[0].requestId);
  await page.route("**/api/knowledge-mirror/recommendations?*", route => route.fulfill({json:{assignmentId:assignment.id,courseId:course.id,dueAt:null,deadlineReason:"No due date provided; choose when to review.",truncated:false,suggestions:cleared?[]:[{conceptId:concept,name:"Chain rule",reason:"You reported difficulty with this concept. This is your self-report, not an assessment of understanding.",association:"The concept is explicitly mentioned in this assignment's instructions.",signalEventId:"self-report",signalOccurredAt:"2026-10-21T12:00:00Z",basis:"self_report",evidence:graph(course.id).evidence[0]}]}}));
  cleared = false;
  await page.goto(`/study?assignment=${assignment.id}`);
  await page.locator("summary").filter({hasText:/^Concepts to review$/}).click();
  const reviews = page.getByRole("region", {name:"Suggested concept review"});
  await expect(reviews).toContainText("You reported difficulty");
  await expect(reviews).toContainText("explicitly mentioned");
  await expect(reviews.getByRole("link", {name:"Review Chain rule with this assignment",exact:true})).toHaveAttribute("href", /concept=aaaa/);
  expect(submitted.length).toBe(3);
  cleared=true; await reviews.getByRole("button", {name:"Refresh review suggestions",exact:true}).click();
  await expect(reviews).toContainText("No evidence-backed concept review");
});

test("extraction recovery reads bounded status pages and retries only after an explicit click", async ({ page, request }) => {
  const keyWarnings:string[]=[];page.on("console",message=>{if(message.text().includes("same key"))keyWarnings.push(message.text());});
  test.skip(process.env.KNOWLEDGE_MIRROR_ENABLED !== "true", "Run with KNOWLEDGE_MIRROR_ENABLED=true");
  const courses=(await (await request.get("/api/courses")).json()).courses;
  const course=courses.find((item:{assignments:unknown[]})=>item.assignments.length),assignment=course.assignments[0];
  const context=await (await request.get(`/api/study/workspace?assignment=${assignment.id}`)).json();
  const sources=Array.from({length:12},(_,index)=>({id:`recovery-${index}`,hash:`version-${index}`,name:`Recovery ${index}.pdf`}));
  let queued=false,queuedReads=0,posts=0,withdrawn=false;
  const batches:string[][]=[];
  await page.route("**/api/study/workspace?*",route=>route.fulfill({json:{...context,sources,state:{revision:1,sourceIds:[],messages:[]}}}));
  await page.route("**/api/knowledge-mirror/status?*",route=>{
    const ids=new URL(route.request().url()).searchParams.getAll("documentId");batches.push(ids);
    expect(ids.length).toBeLessThanOrEqual(10);
    if(withdrawn) return route.fulfill({status:404,json:{error:"A source is no longer available. Refresh the workspace."}});
    if(queued)queuedReads++;
    return route.fulfill({json:{courseId:course.id,configured:true,documents:ids.map(id=>({documentId:id,runId:"fixture-run",status:id==="recovery-0"?(queued?(queuedReads>1?"succeeded":"queued"):"failed"):"failed",remainingAttempts:id==="recovery-1"?0:2,attempts:id==="recovery-1"?3:1,canRequest:id==="recovery-0"&&!queued,hasPreviousRun:true,errorCode:id==="recovery-2"?"provider_authentication_failed":null}))}});
  });
  await page.route("**/api/knowledge-mirror/extractions",route=>{
    expect(route.request().method()).toBe("POST");expect(route.request().postDataJSON()).toEqual({documentId:"recovery-0"});posts++;queued=true;
    return route.fulfill({status:202,json:{status:"queued",runId:"fixture-run"}});
  });
  await page.goto(`/study?assignment=${assignment.id}`);
  const panel=page.getByRole("region",{name:"Concept extraction status"});
  await expect(panel.getByRole("button",{name:"Retry extraction for Recovery 0.pdf",exact:true})).toBeVisible();
  expect(posts).toBe(0);await expect(page.getByRole("checkbox",{name:"Recovery 0.pdf",exact:true})).not.toBeChecked();
  await expect(panel.getByText("Attempt limit reached.",{exact:false})).toBeVisible();
  await expect(panel.getByRole("button",{name:"Retry extraction for Recovery 1.pdf",exact:true})).toHaveCount(0);
  await expect(panel.getByText("The AI provider connection needs repair.",{exact:false})).toBeVisible();
  await expect(panel.getByRole("button",{name:"Retry extraction for Recovery 2.pdf",exact:true})).toHaveCount(0);
  await panel.getByRole("button",{name:"Retry extraction for Recovery 0.pdf",exact:true}).click();
  await expect(panel.getByText("Queued for background processing",{exact:true})).toBeVisible();
  await expect(panel.getByText("Extracted within the stated coverage",{exact:true})).toBeVisible();
  expect(posts).toBe(1);await expect(page.getByRole("checkbox",{name:"Recovery 0.pdf",exact:true})).not.toBeChecked();
  await panel.getByRole("button",{name:"Next extraction sources",exact:true}).click();
  await expect(panel.getByText("Recovery 10.pdf",{exact:true})).toBeVisible();
  expect(batches.some(ids=>ids.includes("recovery-10")&&ids.length===2)).toBe(true);
  withdrawn=true;await panel.getByRole("button",{name:"Refresh extraction status",exact:true}).click();
  await expect(panel.getByRole("alert")).toContainText("source is no longer available");
  await expect(panel.getByText("Recovery 10.pdf",{exact:true})).toHaveCount(0);expect(posts).toBe(1);expect(keyWarnings).toEqual([]);
});

test("extended coverage reads on demand and queues exactly the selected manifest window",async({page,request})=>{
  test.skip(process.env.KNOWLEDGE_MIRROR_ENABLED!=="true","Run with KNOWLEDGE_MIRROR_ENABLED=true");
  const courses=(await(await request.get("/api/courses")).json()).courses,course=courses.find((item:{assignments:unknown[]})=>item.assignments.length),assignment=course.assignments[0];
  const context=await(await request.get(`/api/study/workspace?assignment=${assignment.id}`)).json();
  const token0="c".repeat(64),token1="d".repeat(64);let reads=0,posts=0,phase=0;
  await page.route("**/api/study/workspace?*",route=>route.fulfill({json:{...context,sources:[{id:"window-source",hash:"window-version",name:"Windows.pdf"}],state:{revision:1,messages:[],sourceIds:[]}}}));
  await page.route("**/api/knowledge-mirror/status?*",route=>route.fulfill({json:{courseId:course.id,configured:true,documents:[{documentId:"window-source",status:"succeeded",remainingAttempts:2,attempts:1,canRequest:false,hasPreviousRun:true}]}}));
  await page.route("**/api/knowledge-mirror/coverage?*",route=>{
    reads++;const done=phase>=3;
    return route.fulfill({json:{documentId:"window-source",courseId:course.id,configured:true,totalChunks:phase===4?300:9,processedChunks:done?(phase===4?256:9):phase===2?8:0,completedWindows:done?(phase===4?32:2):phase===2?1:0,windowCount:phase===4?32:2,limited:phase===4,storedTextCovered:done&&phase!==4,nextWindow:done?null:{index:phase===2?1:0,token:phase===2?token1:token0,status:phase===1?"queued":"not_requested",remainingAttempts:3,canRequest:phase!==1}}});
  });
  await page.route("**/api/knowledge-mirror/coverage",route=>{
    posts++;expect(route.request().method()).toBe("POST");expect(route.request().postDataJSON()).toEqual({documentId:"window-source",windowToken:posts===1?token0:token1});phase=posts===1?1:3;
    return route.fulfill({status:202,json:{status:"queued",windowIndex:posts-1}});
  });
  await page.goto(`/study?assignment=${assignment.id}`);
  const panel=page.getByRole("region",{name:"Concept extraction status"});
  await expect(panel.getByText("Windows.pdf",{exact:true})).toBeVisible();expect(reads).toBe(0);expect(posts).toBe(0);
  await panel.getByText("Inspect text coverage for Windows.pdf",{exact:true}).click();
  const next=panel.getByRole("button",{name:"Extract next text window for Windows.pdf",exact:true});
  await expect(next).toBeVisible();expect(posts).toBe(0);await next.click();
  await expect(panel.getByText("Next window: 1 · queued",{exact:false})).toBeVisible();await expect(next).toHaveCount(0);expect(posts).toBe(1);
  phase=2;await panel.getByRole("button",{name:"Refresh text coverage for Windows.pdf",exact:true}).click();
  await expect(panel.getByText("1 of 2 bounded windows complete",{exact:false})).toBeVisible();await expect(next).toBeVisible();expect(posts).toBe(1);
  await next.click();await expect(panel.getByText("All eligible stored text chunks have been processed.",{exact:false})).toBeVisible();expect(posts).toBe(2);
  await expect(page.getByRole("checkbox",{name:"Windows.pdf",exact:true})).not.toBeChecked();
  phase=4;await panel.getByRole("button",{name:"Refresh text coverage for Windows.pdf",exact:true}).click();
  await expect(panel.getByText("This does not represent full text coverage.",{exact:false})).toBeVisible();
  await expect(panel.getByText("All eligible stored text chunks have been processed.",{exact:false})).toHaveCount(0);expect(posts).toBe(2);
});

test("relationship feedback retries retain identity and clearing preserves unreviewed history", async ({page,request})=>{
  test.skip(process.env.KNOWLEDGE_MIRROR_ENABLED !== "true", "Run with KNOWLEDGE_MIRROR_ENABLED=true");
  const courses=(await (await request.get("/api/courses")).json()).courses, course=courses[0];
  const history:{id:string;kind:string;occurredAt:string}[]=[], identities:string[]=[];
  let fail=true;
  await page.route("**/api/knowledge-mirror/graph?*",route=>route.fulfill({json:{...graph(course.id),relationshipFeedback:history.map(row=>({...row,relationId:"edge",evidenceId:"relation-evidence"}))}}));
  await page.route("**/api/knowledge-mirror/relationship-feedback",route=>{
    const body=route.request().postDataJSON();identities.push(body.requestId);
    if(fail){fail=false;return route.fulfill({status:503,json:{error:"Controlled failure"}});}
    history.unshift({id:body.requestId,kind:body.action,occurredAt:new Date().toISOString()});
    return route.fulfill({json:{status:"recorded"}});
  });
  await page.goto(`/knowledge-mirror?courseId=${course.id}`);
  await page.getByRole("button",{name:"Chain rule Interaction recorded",exact:true}).click();
  await page.getByText("Report a relationship issue",{exact:true}).click();
  await page.getByRole("button",{name:"Save relationship report"}).click();
  await expect(page.getByRole("alert").filter({hasText:"Controlled failure"})).toContainText("Controlled failure");
  await page.getByRole("button",{name:"Save relationship report"}).click();
  await expect(page.getByText("Report a relationship issue · Reported",{exact:true})).toBeVisible();
  expect(identities[0]).toBe(identities[1]);
  await page.getByText("Report a relationship issue · Reported",{exact:true}).click();
  await page.getByRole("button",{name:"Clear my relationship report"}).click();
  await expect(page.getByText("Report a relationship issue",{exact:true})).toBeVisible();
  await page.getByText("Report a relationship issue",{exact:true}).click();
  await expect(page.getByRole("list",{name:"Your relationship feedback history"}).getByRole("listitem")).toHaveCount(2);
  await expect(page.getByRole("list",{name:"Your relationship feedback history"})).toContainText("Report cleared");
  await expect(page.getByText("Relationships · unreviewed",{exact:true})).toBeVisible();
});


test("specific correction previews stay local until explicitly saved and never rewrite graph edges", async ({page,request})=>{
  test.skip(process.env.KNOWLEDGE_MIRROR_ENABLED !== "true", "Run with KNOWLEDGE_MIRROR_ENABLED=true");
  const courses=(await (await request.get("/api/courses")).json()).courses, course=courses[0];
  const history:{id:string;kind:string;occurredAt:string;relationId:string;evidenceId:string}[]=[];
  let writes=0;
  await page.route("**/api/knowledge-mirror/graph?*",route=>route.fulfill({json:{...graph(course.id),relationshipFeedback:history}}));
  await page.route("**/api/knowledge-mirror/relationship-feedback",route=>{
    const body=route.request().postDataJSON();writes++;
    history.unshift({id:body.requestId,kind:body.action,occurredAt:new Date().toISOString(),relationId:"edge",evidenceId:"relation-evidence"});
    return route.fulfill({json:{status:"recorded"}});
  });
  await page.goto(`/knowledge-mirror?courseId=${course.id}`);
  await page.getByRole("button",{name:"Chain rule Interaction recorded",exact:true}).click();
  await page.getByText("Report a relationship issue",{exact:true}).click();
  await expect(page.getByLabel("Correction preview")).toContainText("Backpropagation → prerequisite of → Chain rule");
  expect(writes).toBe(0);
  await page.getByLabel("Correction",{exact:true}).selectOption("propose_prerequisite_of");
  await expect(page.getByRole("button",{name:"Save correction proposal"})).toBeDisabled();
  await page.getByLabel("Correction",{exact:true}).selectOption("propose_part_of");
  await expect(page.getByLabel("Correction preview")).toContainText("Chain rule → part of → Backpropagation");
  expect(writes).toBe(0);
  await page.getByRole("button",{name:"Save correction proposal"}).click();
  await page.getByText("Report a relationship issue · Reported",{exact:true}).click();
  await expect(page.getByRole("list",{name:"Your relationship feedback history"})).toContainText("Proposed part of · unreviewed");
  await expect(page.getByText("Chain rule → prerequisite of → Backpropagation",{exact:true})).toBeVisible();
  expect(writes).toBe(1);
});
