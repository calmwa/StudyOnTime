import { createHash } from "node:crypto";
import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";
import { retainStudySources } from "./study-source-catalog";
import { identifyStudyMessages } from "./study-message-identity";
import { studyCourseResearchContext, publicStudyMessages, type StudyState } from "./study-workspace";

const sessionId = (userId: string, courseId: string) => createHash("sha256").update(JSON.stringify(["course-study", userId, courseId])).digest("hex");
export async function courseStudyContext(userId: string, courseId: string) {
  const context = await studyCourseResearchContext(userId, courseId);
  if (!context) return null;
  const id = sessionId(userId, courseId);
  const row = isMysqlConfigured()
    ? await prisma.courseStudySession.findUnique({ where: { id }, select: { revision: true, messagesJson: true, sourcesJson: true } })
    : getDb().prepare("SELECT revision,messages_json AS messagesJson,sources_json AS sourcesJson FROM course_study_sessions WHERE id=? AND user_id=? AND course_id=?").get(id, userId, courseId) as { revision: number; messagesJson: string; sourcesJson: string } | undefined;
  const state: StudyState = row ? { revision: row.revision, messages: identifyStudyMessages(userId, `course:${courseId}`, JSON.parse(row.messagesJson)), sourceIds: JSON.parse(row.sourcesJson) } : { revision: 0, messages: [], sourceIds: [] };
  return { ...context, sources: await retainStudySources(userId, courseId, context.sources, state), courseId, state };
}
export type CourseStudyContext = NonNullable<Awaited<ReturnType<typeof courseStudyContext>>>;
export function publicCourseStudy(context: CourseStudyContext) {
  return { courseId: context.courseId, courseName: context.courseName, sources: context.sources, state: { ...context.state, messages: publicStudyMessages(context.state.messages, context.sources) } };
}
export async function saveCourseStudy(userId: string, context: CourseStudyContext, next: StudyState) {
  const id = sessionId(userId, context.courseId);
  if (isMysqlConfigured()) {
    await prisma.courseStudySession.upsert({ where: { id }, update: {}, create: { id, userId, courseId: context.courseId, messagesJson: "[]", sourcesJson: "[]" } });
    return (await prisma.courseStudySession.updateMany({ where: { id, userId, courseId: context.courseId, revision: context.state.revision }, data: { messagesJson: JSON.stringify(next.messages), sourcesJson: JSON.stringify(next.sourceIds), revision: { increment: 1 } } })).count === 1;
  }
  const db = getDb();
  return db.transaction(() => {
    db.prepare("INSERT OR IGNORE INTO course_study_sessions(id,user_id,course_id,messages_json,sources_json) VALUES (?,?,?,'[]','[]')").run(id, userId, context.courseId);
    return db.prepare("UPDATE course_study_sessions SET revision=revision+1,messages_json=?,sources_json=? WHERE id=? AND user_id=? AND revision=?").run(JSON.stringify(next.messages), JSON.stringify(next.sourceIds), id, userId, context.state.revision).changes === 1;
  }).immediate();
}
