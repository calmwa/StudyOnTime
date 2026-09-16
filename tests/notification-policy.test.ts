import test from 'node:test';import assert from 'node:assert/strict';
import {reminderSlot,verifiedCanvasReminder,parseNotificationPreferences} from '../lib/notification-policy.ts';
const prefs={assignmentsEnabled:true,leadMinutes:120,repeatMinutes:15,announcementsEnabled:false};
const due=Date.parse('2026-11-01T07:00:00Z');
const assignment={id:'a',name:'Work',courseCode:'CS',dueAt:new Date(due).toISOString(),isSubmitted:false,isGraded:false,isExcused:false,omitFromFinalGrade:false};
test('reminders use absolute instants, skip missed repeats, and stop at the deadline',()=>{
 assert.equal(reminderSlot(assignment,prefs,due-7200001),null);
 assert.equal(reminderSlot(assignment,prefs,due-60000),due-15*60000);
 assert.equal(reminderSlot(assignment,prefs,due),null);
 assert.equal(reminderSlot({...assignment,isExcused:true},prefs,due-60000),null);
 assert.equal(reminderSlot({...assignment,isSubmitted:true},prefs,due-60000),null);
 assert.equal(reminderSlot({...assignment,completedLocally:true},prefs,due-60000),null);
 assert.equal(reminderSlot({...assignment,dueAt:'invalid'},prefs,due-60000),null);
});
test('verification fails closed for unknown or non-submission work',()=>{
 assert.equal(verifiedCanvasReminder({id:1,name:'Work'},'a','CS'),null);
 assert.equal(verifiedCanvasReminder({id:1,name:'Work',submission:{workflow_state:'unsubmitted'},submission_types:['on_paper']},'a','CS'),null);
 assert.throws(()=>parseNotificationPreferences({...prefs,repeatMinutes:1}));
 assert.throws(()=>parseNotificationPreferences({...prefs,userId:'someone'}));
});
