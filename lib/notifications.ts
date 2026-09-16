import { createHash, randomUUID } from "node:crypto";
import { getDb, ensureTenantUser } from "./db";
import { isMysqlConfigured, prisma, ensurePrismaTenantUser } from "./prisma";
import { reminderSlot, verifiedCanvasReminder, type NotificationPreferences, type ReminderAssignment } from "./notification-policy";
import { decryptToken } from "./crypto";
import { fetchCourseAssignmentGroups } from "./canvas";
import { courseCodeLabel } from "./course-display";

type PreferenceRow = NotificationPreferences & { announcementsSince: Date | null; lastCheckedAt: Date | null; processingError: string | null };
function localPreferences(row: any): PreferenceRow {
  return { assignmentsEnabled: Boolean(row.assignments_enabled), announcementsEnabled: Boolean(row.announcements_enabled), leadMinutes: row.lead_minutes, repeatMinutes: row.repeat_minutes,
    announcementsSince: row.announcements_since ? new Date(row.announcements_since) : null, lastCheckedAt: row.last_checked_at ? new Date(row.last_checked_at) : null, processingError: row.processing_error };
}
export async function ensurePreferences(userId: string) {
  if (isMysqlConfigured()) {
    await ensurePrismaTenantUser(userId);
    return prisma.notificationPreference.upsert({ where: { userId }, update: {}, create: { userId } });
  }
  ensureTenantUser(userId);
  getDb().prepare("INSERT OR IGNORE INTO notification_preferences (user_id,next_check_at) VALUES (?,?)").run(userId,new Date().toISOString());
  return localPreferences(getDb().prepare("SELECT * FROM notification_preferences WHERE user_id=?").get(userId));
}
export async function savePreferences(userId: string, preferences: NotificationPreferences, now = new Date()) {
  const previous = await ensurePreferences(userId);
  const announcementsSince = preferences.announcementsEnabled && !previous.announcementsEnabled ? now : previous.announcementsSince;
  if (isMysqlConfigured()) await prisma.notificationPreference.update({where:{userId},data:{...preferences,announcementsSince,nextCheckAt:now,leaseToken:null,lockedUntil:null,processingError:null}});
  else getDb().prepare("UPDATE notification_preferences SET assignments_enabled=?,lead_minutes=?,repeat_minutes=?,announcements_enabled=?,announcements_since=?,next_check_at=?,lease_token=NULL,locked_until=NULL,processing_error=NULL WHERE user_id=?").run(Number(preferences.assignmentsEnabled),preferences.leadMinutes,preferences.repeatMinutes,Number(preferences.announcementsEnabled),announcementsSince?.toISOString()||null,now.toISOString(),userId);
  return preferences;
}
export async function notificationInbox(userId: string, now = new Date()) {
  const p = await ensurePreferences(userId);
  const preferences = { assignmentsEnabled:p.assignmentsEnabled, leadMinutes:p.leadMinutes, repeatMinutes:p.repeatMinutes, announcementsEnabled:p.announcementsEnabled };
  if (isMysqlConfigured()) {
    const where={userId,expiresAt:{gt:now}};
    const [notifications,unreadCount]=await Promise.all([prisma.notification.findMany({where,orderBy:[{createdAt:"desc"},{id:"asc"}],take:100}),prisma.notification.count({where:{...where,readAt:null}})]);
    return {preferences,notifications,unreadCount,lastCheckedAt:p.lastCheckedAt,processingError:p.processingError};
  }
  const db=getDb();
  const rows=db.prepare("SELECT * FROM notifications WHERE user_id=? AND expires_at>? ORDER BY created_at DESC,id ASC LIMIT 100").all(userId,now.toISOString()) as any[];
  const count=db.prepare("SELECT COUNT(*) n FROM notifications WHERE user_id=? AND expires_at>? AND read_at IS NULL").get(userId,now.toISOString()) as {n:number};
  return {preferences,notifications:rows.map(r=>({id:r.id,kind:r.kind,title:r.title,body:r.body,href:r.href,createdAt:r.created_at,readAt:r.read_at})),unreadCount:count.n,lastCheckedAt:p.lastCheckedAt,processingError:p.processingError};
}
export async function markNotificationsRead(userId:string,id:string|null,now=new Date()) {
  if(isMysqlConfigured())return (await prisma.notification.updateMany({where:{userId,...(id?{id}:{}),readAt:null},data:{readAt:now}})).count;
  return getDb().prepare(`UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL${id?' AND id=?':''}`).run(now.toISOString(),userId,...(id?[id]:[])).changes;
}

type SourceAssignment = ReminderAssignment & {courseId:string;canvasId:number|null;courseCanvasId:number|null};
type Sources = {assignments:SourceAssignment[];announcements:{id:string;title:string;courseCode:string;postedAt:Date}[];token:string|null;domain:string|null;live:boolean};
async function sources(userId:string):Promise<Sources>{
  if(isMysqlConfigured()){
    const [assignments,announcements,setting]=await Promise.all([
      prisma.assignment.findMany({where:{userId,course:{isHidden:false}},include:{course:true}}),
      prisma.announcement.findMany({where:{userId,course:{isHidden:false}},include:{course:true}}),
      prisma.userSettings.findUnique({where:{userId}})]);
    return {assignments:assignments.map(a=>({id:a.id,name:a.name,courseId:a.courseId,canvasId:a.canvasId,courseCanvasId:a.course.canvasId,courseCode:a.course.code,dueAt:a.dueAt?.toISOString()||null,completedLocally:a.completedLocally,isSubmitted:a.isSubmitted,isGraded:a.isGraded,isExcused:a.isExcused,omitFromFinalGrade:a.omitFromFinalGrade})),announcements:announcements.map(a=>({id:a.id,title:a.title,courseCode:a.course.code,postedAt:a.postedAt})),token:setting?.encryptedCanvasToken||null,domain:setting?.canvasDomain||null,live:true};
  }
  const db=getDb();const setting=db.prepare("SELECT * FROM user_settings WHERE user_id=?").get(userId) as any;
  const assignments=db.prepare("SELECT a.*,c.code,c.canvas_id course_canvas_id FROM assignments a JOIN courses c ON c.id=a.course_id WHERE a.user_id=? AND c.user_id=? AND c.is_hidden=0").all(userId,userId) as any[];
  const announcements=db.prepare("SELECT a.*,c.code FROM announcements a JOIN courses c ON c.id=a.course_id WHERE a.user_id=? AND c.user_id=? AND c.is_hidden=0").all(userId,userId) as any[];
  return {assignments:assignments.map(a=>({id:a.id,name:a.name,courseId:a.course_id,canvasId:a.canvas_id,courseCanvasId:a.course_canvas_id,courseCode:a.code,dueAt:a.due_at,completedLocally:Boolean(a.is_completed_locally),isSubmitted:Boolean(a.is_submitted),isGraded:Boolean(a.is_graded),isExcused:Boolean(a.is_excused),omitFromFinalGrade:Boolean(a.omit_from_final_grade)})),announcements:announcements.map(a=>({id:a.id,title:a.title,courseCode:a.code,postedAt:new Date(a.posted_at)})),token:setting?.encrypted_canvas_token||null,domain:setting?.canvas_domain||null,live:Boolean(setting?.encrypted_canvas_token)||setting?.app_mode==='live'};
}

/** Per-account leases and deterministic IDs prevent duplicate reminders across tabs. */
export async function processNotifications(userId:string,now=new Date()) {
  let preferences=await ensurePreferences(userId);const lease=randomUUID();const until=new Date(now.getTime()+30_000);
  const claimed=isMysqlConfigured() ? (await prisma.notificationPreference.updateMany({where:{userId,nextCheckAt:{lte:now},OR:[{lockedUntil:null},{lockedUntil:{lt:now}}]},data:{leaseToken:lease,lockedUntil:until}})).count
    :getDb().prepare("UPDATE notification_preferences SET lease_token=?,locked_until=? WHERE user_id=? AND next_check_at<=? AND (locked_until IS NULL OR locked_until<?)").run(lease,until.toISOString(),userId,now.toISOString(),now.toISOString()).changes;
  if(!claimed)return {processed:false,created:0};
  try {
    preferences=await ensurePreferences(userId);
    const source=await sources(userId);
    let candidates=source.assignments.filter(a=>reminderSlot(a,preferences,now.getTime())!==null);
    if(source.live && candidates.length){
      if(!source.token)throw new Error("Connect Canvas to verify submission status before reminders can be delivered.");
      const token=decryptToken(source.token);const verified:SourceAssignment[]=[];
      const deadline=Date.now()+15_000;
      for(const courseId of new Set(candidates.map(a=>a.courseCanvasId))){
        if(!courseId)continue;
        const groups=await fetchCourseAssignmentGroups(courseId,token,source.domain||undefined,deadline);
        const assignments=groups.flatMap(g=>g.assignments||[]);
        for(const local of candidates.filter(a=>a.courseCanvasId===courseId)){
          const remote=assignments.find(a=>a.id===local.canvasId);if(!remote)continue;
          const check=verifiedCanvasReminder(remote,local.id,local.courseCode);
          if(check && reminderSlot(check,preferences,now.getTime())!==null)verified.push({...local,...check});
        }
      }
      candidates=verified;
    }
    const entries:{id:string;userId:string;kind:string;sourceId:string;title:string;body:string;href:string;createdAt:Date;expiresAt:Date}[]=[];
    for(const a of candidates){const slot=reminderSlot(a,preferences,now.getTime())!;
      const key=preferences.repeatMinutes===0 ? 'once' : String(slot);
      entries.push({id:createHash('sha256').update(JSON.stringify([userId,'assignment',a.id,a.dueAt,key])).digest('hex'),userId,kind:'assignment_due',sourceId:a.id,title:a.name,body:`${courseCodeLabel(a.courseCode)} · Due ${new Date(a.dueAt!).toISOString()}. This assignment still needs a submission.`,href:`/?assignment=${encodeURIComponent(a.id)}#deadlines`,createdAt:now,expiresAt:new Date(a.dueAt!)});
    }
    if(preferences.announcementsEnabled && preferences.announcementsSince)for(const a of source.announcements){
      if(a.postedAt<preferences.announcementsSince||a.postedAt>now||a.postedAt.getTime()<now.getTime()-30*86400000)continue;
      entries.push({id:createHash('sha256').update(JSON.stringify([userId,'announcement',a.id])).digest('hex'),userId,kind:'announcement',sourceId:a.id,title:a.title,body:`New announcement in ${courseCodeLabel(a.courseCode)}.`,href:'/#announcements',createdAt:now,expiresAt:new Date(a.postedAt.getTime()+30*86400000)});
    }
    const activeIds=candidates.map(a=>a.id);
    const announcementIds=source.announcements.map(a=>a.id);
    let created=0;
    const next=new Date(now.getTime()+60_000);
    if(isMysqlConfigured()){
      await prisma.$transaction(async tx=>{
        const owns=await tx.notificationPreference.updateMany({where:{userId,leaseToken:lease},data:{leaseToken:null,lockedUntil:null,nextCheckAt:next,lastCheckedAt:now,processingError:null}});
        if(!owns.count)return;
        await tx.notification.deleteMany({where:{userId,OR:[{expiresAt:{lte:now}},{kind:'assignment_due',sourceId:{notIn:activeIds}},{kind:'announcement',sourceId:{notIn:announcementIds}}]}});
        if(entries.length)created=(await tx.notification.createMany({data:entries,skipDuplicates:true})).count;
      });
    }else{
      const db=getDb();db.transaction(()=>{
        const owns=db.prepare("UPDATE notification_preferences SET lease_token=NULL,locked_until=NULL,next_check_at=?,last_checked_at=?,processing_error=NULL WHERE user_id=? AND lease_token=?").run(next.toISOString(),now.toISOString(),userId,lease);if(!owns.changes)return;
        db.prepare("DELETE FROM notifications WHERE user_id=? AND expires_at<=?").run(userId,now.toISOString());
        const old=db.prepare("SELECT id,source_id,kind FROM notifications WHERE user_id=?").all(userId) as any[];
        for(const row of old)if(!(row.kind==='assignment_due'?activeIds:announcementIds).includes(row.source_id))db.prepare("DELETE FROM notifications WHERE id=? AND user_id=?").run(row.id,userId);
        const insert=db.prepare("INSERT OR IGNORE INTO notifications (id,user_id,kind,source_id,title,body,href,created_at,expires_at) VALUES (?,?,?,?,?,?,?,?,?)");
        for(const e of entries)created+=insert.run(e.id,userId,e.kind,e.sourceId,e.title,e.body,e.href,e.createdAt.toISOString(),e.expiresAt.toISOString()).changes;
      })();
    }
    return {processed:true,created};
  }catch(error){
    const message="Could not verify the latest Canvas submission status. Check your connection and retry; no new reminders were sent.";
    if(isMysqlConfigured())await prisma.notificationPreference.updateMany({where:{userId,leaseToken:lease},data:{leaseToken:null,lockedUntil:null,nextCheckAt:new Date(now.getTime()+60_000),processingError:message}});
    else getDb().prepare("UPDATE notification_preferences SET lease_token=NULL,locked_until=NULL,next_check_at=?,processing_error=? WHERE user_id=? AND lease_token=?").run(new Date(now.getTime()+60_000).toISOString(),message,userId,lease);
    throw error;
  }
}
