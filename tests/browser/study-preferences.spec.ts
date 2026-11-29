import { mkdtempSync, chmodSync } from "node:fs";
import { test,expect } from '@playwright/test';
const settings={revision:0,preferences:null as null|{defaultDepth:string;explanationStyle:string;examples:string},provenance:'not_set'};
test('saved study defaults are collapsed, persistent, editable and never overwrite a newer question choice',async({page,request})=>{
 const courses=(await(await request.get('/api/courses')).json()).courses,course=courses[0],assignment=course.assignments[0];
 const screenshots=mkdtempSync('/tmp/studyontime-preferences-');let runtimeErrors=0;page.on('pageerror',()=>runtimeErrors++);
 let saved={...settings},writes=0,reads=0;
 await page.route('**/api/study/preferences',async route=>{
  if(route.request().method()==='GET'){reads++;return route.fulfill({json:saved});}
  writes++;const body=route.request().postDataJSON();expect(body.revision).toBe(saved.revision);
  if(writes===1)return route.fulfill({status:503,json:{error:'Controlled preference save failure'}});
  saved={revision:saved.revision+1,preferences:body.action==='reset'?null:body.preferences,provenance:body.action==='reset'?'not_set':'student_selected'};
  return route.fulfill({json:saved});
 });
 await page.goto(`/study?assignment=${assignment.id}`);
 const editor=page.getByText('Study preferences',{exact:true}).locator('..');
 await expect(page.getByRole('heading',{name:'Study Buddy',exact:true})).toBeVisible();await expect(editor.getByLabel('Default answer depth',{exact:true})).not.toBeVisible();expect(writes).toBe(0);
 await editor.locator('summary').focus();await page.keyboard.press('Enter');
 await expect(editor.getByLabel('Default answer depth',{exact:true})).toHaveValue('quick');
 await editor.getByLabel('Default answer depth',{exact:true}).selectOption('lesson');await editor.getByLabel('How explanations start',{exact:true}).selectOption('step_by_step');await editor.getByLabel('Example preference',{exact:true}).selectOption('prefer_examples');
 await editor.getByRole('button',{name:'Save study defaults',exact:true}).click();await expect(editor.getByRole('alert')).toContainText('Controlled preference save failure');
 await expect(editor.getByLabel('Default answer depth',{exact:true})).toHaveValue('lesson');
 await editor.getByRole('button',{name:'Save study defaults',exact:true}).click();await expect(editor.getByText('Study defaults saved.',{exact:true})).toBeVisible();
 await expect(page.getByLabel('Answer depth',{exact:true})).toHaveValue('lesson');
 await expect(page).toHaveTitle(/Study On Time|StudyOnTime/i);await expect(page.locator('[data-nextjs-dialog-overlay]')).toHaveCount(0);
 await page.screenshot({path:screenshots+'/desktop.png',fullPage:true});chmodSync(screenshots+'/desktop.png',0o600);
 await page.getByLabel('Answer depth',{exact:true}).selectOption('quick');await editor.getByRole('button',{name:'Reload saved defaults',exact:true}).click();
 await expect(page.getByLabel('Answer depth',{exact:true})).toHaveValue('quick');
 await page.reload();await expect(page.getByLabel('Answer depth',{exact:true})).toHaveValue('lesson');
 await page.goto(`/study?course=${course.id}`);await expect(page.getByLabel('Answer depth',{exact:true})).toHaveValue('lesson');
 await page.getByText('Study preferences',{exact:true}).click();await page.getByRole('button',{name:'Reset saved defaults',exact:true}).click();
 await expect(page.getByText('Saved defaults reset.',{exact:true})).toBeVisible();await expect(page.getByLabel('Answer depth',{exact:true})).toHaveValue('quick');
 await page.setViewportSize({width:320,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:screenshots+'/mobile.png',fullPage:true});chmodSync(screenshots+'/mobile.png',0o600);
 expect(writes).toBe(3);expect(reads).toBeGreaterThan(2);expect(runtimeErrors).toBe(0);console.log(JSON.stringify({preferencesScreenshotDirectory:screenshots}));
});

test('late defaults loading preserves the explicit question depth and a stale save keeps the draft',async({page,request})=>{
 const courses=(await(await request.get('/api/courses')).json()).courses,course=courses[0];let release!:()=>void;
 const waiting=new Promise<void>(resolve=>{release=resolve;});let reads=0;
 await page.route('**/api/study/preferences',async route=>{
  if(route.request().method()==='POST')return route.fulfill({status:409,json:{error:'Your preferences changed. Reload them before saving again.'}});
  reads++;await waiting;return route.fulfill({json:{revision:2,preferences:{defaultDepth:'quick',explanationStyle:'direct',examples:'when_useful'},provenance:'student_selected'}});
 });
 await page.goto(`/study?course=${course.id}`);await page.getByLabel('Answer depth',{exact:true}).selectOption('lesson');release();
 const editor=page.getByText('Study preferences',{exact:true}).locator('..');await editor.locator('summary').click();await expect(editor.getByLabel('Default answer depth',{exact:true})).toHaveValue('quick');
 await expect(page.getByLabel('Answer depth',{exact:true})).toHaveValue('lesson');
 await editor.getByLabel('Example preference',{exact:true}).selectOption('prefer_examples');await editor.getByRole('button',{name:'Save study defaults',exact:true}).click();
 await expect(editor.getByRole('alert')).toContainText('Your preferences changed');await expect(editor.getByLabel('Example preference',{exact:true})).toHaveValue('prefer_examples');expect(reads).toBeGreaterThan(0);
});

test.describe('touch study preferences',()=>{
 test.use({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
 test('touch controls keep readable input text and zoom remains available',async({page,request})=>{
  const courses=(await(await request.get('/api/courses')).json()).courses;
  await page.route('**/api/study/preferences',route=>route.fulfill({json:settings}));
  await page.goto(`/study?course=${courses[0].id}`);await page.getByText('Study preferences',{exact:true}).click();
  const select=page.getByLabel('Default answer depth',{exact:true});await expect(select).toHaveValue('quick');
  expect(await select.evaluate(element=>parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(16);
  await page.getByLabel('Ask about this course',{exact:true}).focus();
  expect(await page.getByLabel('Ask about this course',{exact:true}).evaluate(element=>parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(16);
  expect(await page.locator('meta[name="viewport"]').getAttribute('content')).not.toMatch(/user-scalable=no|maximum-scale=1(?:,|$)/);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 });
});

test('asking locks the visible answer depth before a delayed saved default arrives',async({page,request})=>{
 const courses=(await(await request.get('/api/courses')).json()).courses,course=courses[0];
 const context=await(await request.get(`/api/study/course?course=${course.id}`)).json();context.research={enabled:true,webAvailable:true};
 let release!:()=>void;const waiting=new Promise<void>(resolve=>{release=resolve;});let asked=false;
 await page.route('**/api/study/preferences',async route=>{await waiting;return route.fulfill({json:{revision:1,preferences:{defaultDepth:'lesson',explanationStyle:'direct',examples:'when_useful'},provenance:'student_selected'}});});
 await page.route('**/api/study/course?*',route=>route.fulfill({json:context}));
 await page.route('**/api/study/course',route=>{const body=route.request().postDataJSON();expect(body.depth).toBe('quick');asked=true;return route.fulfill({json:{...context,state:{...context.state,revision:context.state.revision+1}}});});
 await page.goto(`/study?course=${course.id}`);await page.getByLabel('Ask about this course',{exact:true}).fill('Explain a general academic topic');
 await page.getByRole('button',{name:'Ask Study Buddy',exact:true}).click();await expect.poll(()=>asked).toBe(true);release();
 await page.getByText('Study preferences',{exact:true}).click();await expect(page.getByLabel('Default answer depth',{exact:true})).toHaveValue('lesson');
 await expect(page.getByLabel('Answer depth',{exact:true})).toHaveValue('quick');
});
