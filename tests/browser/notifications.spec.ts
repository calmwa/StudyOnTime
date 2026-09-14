import {test,expect} from '@playwright/test';

test('notification settings, inbox, read state, and assignment links work end to end',async({page,request})=>{
 await page.goto('/');await expect(page.locator('main')).toHaveAttribute('aria-busy','false');
 await page.getByRole('button',{name:/^Open notifications/}).click();
 const dialog=page.getByRole('dialog',{name:'Notifications',exact:true});
 const assignments=dialog.getByRole('switch',{name:/Unsubmitted assignments/});
 await expect(assignments).toBeEnabled();await assignments.check();
 await dialog.getByLabel('Minutes before the deadline').fill('10080');
 await dialog.getByRole('button',{name:'Save preferences',exact:true}).click();
 await expect(dialog.getByRole('status')).toHaveText('Preferences saved');
 await request.post('/api/notifications/process');
 await expect.poll(async()=> (await (await request.get('/api/notifications')).json()).unreadCount).toBeGreaterThan(0);
 await dialog.getByRole('button',{name:'Refresh notifications',exact:true}).click();
 await expect(dialog.getByRole('button',{name:'Mark all read'})).toBeVisible();
 const result=await (await request.get('/api/notifications')).json();
 const reminder=result.notifications.find((n:any)=>n.kind==='assignment_due');expect(reminder).toBeTruthy();
 await page.route('**/api/notifications',async route=>{
  if(route.request().method()==='PATCH')await route.fulfill({status:503,json:{error:'Could not save read state.'}});else await route.fallback();
 });
 await dialog.getByRole('button',{name:'Mark all read'}).click();
 await expect(dialog.getByRole('alert').filter({hasText:'Could not save read state'})).toBeVisible();
 expect((await (await request.get('/api/notifications')).json()).unreadCount).toBeGreaterThan(0);
 await page.unroute('**/api/notifications');
 await dialog.getByRole('button',{name:'Mark all read'}).click();
 await expect(dialog.getByRole('button',{name:'Mark all read'})).toHaveCount(0);
 await page.reload();await page.getByRole('button',{name:'Open notifications',exact:true}).click();
 await expect(dialog.getByRole('switch',{name:/Unsubmitted assignments/})).toBeChecked();
 await expect(dialog.getByLabel('Minutes before the deadline')).toHaveValue('10080');
 await page.goto(reminder.href);
 await expect(page.getByRole('dialog').getByRole('heading',{name:reminder.title,exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Close assignment overview'}).click();
 await request.put('/api/notifications/preferences',{data:{assignmentsEnabled:false,leadMinutes:120,repeatMinutes:0,announcementsEnabled:false}});
 await request.post('/api/notifications/process');
});

test('mobile notification preferences preserve edits after a failed save and support keyboard dismissal',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');
 const trigger=page.getByRole('button',{name:/^Open notifications/});await trigger.click();
 const dialog=page.getByRole('dialog',{name:'Notifications',exact:true});
 await dialog.getByRole('switch',{name:/Unsubmitted assignments/}).check();
 const minutes=dialog.getByLabel('Minutes before the deadline');await minutes.fill('45');
 await page.route('**/api/notifications/preferences',route=>route.fulfill({status:503,json:{error:'Preferences could not be saved.'}}));
 await dialog.getByRole('button',{name:'Save preferences',exact:true}).click();
 await expect(dialog.getByRole('alert').filter({hasText:'Preferences could not be saved'})).toBeVisible();
 await expect(minutes).toHaveValue('45');
 await expect(dialog.getByText('Preferences saved',{exact:true})).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.keyboard.press('Escape');await expect(dialog).not.toBeVisible();await expect(trigger).toBeFocused();
});
