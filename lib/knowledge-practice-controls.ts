import { createHash } from "node:crypto";
import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";
import { knowledgeQuery } from "./knowledge-mirror-store";

export const practiceControlSql = "SELECT * FROM knowledge_practice_attempt_controls WHERE id=? AND user_id=?";
export interface PracticeControlRow { id: string; user_id: string; course_id: string; assignment_id: string; revision: number; state: string; replacement_id: string | null; input_fingerprint: string }
export const practiceControlInsert = "INSERT INTO knowledge_practice_attempt_controls(id,user_id,course_id,assignment_id,revision,state,replacement_id,input_fingerprint) VALUES (?,?,?,?,?,?,?,?)";
export const practiceControlFingerprint = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const ownedSql = `SELECT t.id,t.course_id,t.assignment_id,t.rubric_id FROM knowledge_practice_attempts t
 JOIN courses c ON c.id=t.course_id AND c.user_id=t.user_id JOIN assignments a ON a.id=t.assignment_id AND a.course_id=t.course_id AND a.user_id=t.user_id WHERE t.id=? AND t.user_id=?`;
type Owned = { id: string; course_id: string; assignment_id: string; rubric_id: string };
export async function readPracticeAttemptControl(userId: string, attemptId: string) {
  const [owned] = await knowledgeQuery<Owned>(ownedSql,[attemptId,userId]);
  const [control] = await knowledgeQuery<PracticeControlRow>(practiceControlSql,[attemptId,userId]);
  if (!owned && !control) return null;
  return { revision: Number(control?.revision || 0), state: control?.state || "active" };
}
export async function removePracticeAttempt(userId: string, input: { attemptId: string; revision: number; requestId: string }) {
  const fingerprint = practiceControlFingerprint(["remove",userId,input]), [owned] = await knowledgeQuery<Owned>(ownedSql,[input.attemptId,userId]);
  const [initial] = await knowledgeQuery<PracticeControlRow>(practiceControlSql,[input.attemptId,userId]);
  const courseId = owned?.course_id || initial?.course_id;
  if (!courseId) return {status:"unavailable" as const};
  const decide = (current: PracticeControlRow | undefined) => {
    if (current?.state === "removed" && current.input_fingerprint === fingerprint) return {status:"replayed" as const};
    if (Number(current?.revision || 0) !== input.revision) return {status:"conflict" as const};
    return {status:"removed" as const};
  };
  const update = "UPDATE knowledge_practice_attempt_controls SET revision=?,state='removed',input_fingerprint=? WHERE id=? AND user_id=?";
  if (isMysqlConfigured()) return prisma.$transaction(async tx => {
    const parents = await tx.$queryRawUnsafe<unknown[]>("SELECT id FROM courses WHERE id=? AND user_id=? FOR UPDATE",courseId,userId);
    if (!parents.length) return {status:"unavailable" as const};
    const [fresh] = await tx.$queryRawUnsafe<Owned[]>(ownedSql,input.attemptId,userId);
    const [current] = await tx.$queryRawUnsafe<PracticeControlRow[]>(practiceControlSql,input.attemptId,userId);
    if (!fresh && !current) return {status:"unavailable" as const};
    const result = decide(current); if (result.status !== "removed") return result;
    if (current) await tx.$executeRawUnsafe(update,input.revision+1,fingerprint,input.attemptId,userId);
    else await tx.$executeRawUnsafe(practiceControlInsert,input.attemptId,userId,courseId,fresh.assignment_id,input.revision+1,"removed",null,fingerprint);
    await tx.$executeRawUnsafe("DELETE FROM knowledge_practice_attempts WHERE id=? AND user_id=?",input.attemptId,userId);
    return result;
  },{maxWait:5000,timeout:10000});
  const db = getDb();
  return db.transaction(() => {
    if (!db.prepare("SELECT id FROM courses WHERE id=? AND user_id=?").get(courseId,userId)) return {status:"unavailable" as const};
    const fresh = db.prepare(ownedSql).get(input.attemptId,userId) as Owned | undefined;
    const current = db.prepare(practiceControlSql).get(input.attemptId,userId) as PracticeControlRow | undefined;
    if (!fresh && !current) return {status:"unavailable" as const};
    const result = decide(current); if (result.status !== "removed") return result;
    if (current) db.prepare(update).run(input.revision+1,fingerprint,input.attemptId,userId);
    else db.prepare(practiceControlInsert).run(input.attemptId,userId,courseId,fresh!.assignment_id,input.revision+1,"removed",null,fingerprint);
    db.prepare("DELETE FROM knowledge_practice_attempts WHERE id=? AND user_id=?").run(input.attemptId,userId);
    return result;
  }).immediate();
}
export async function exportPracticeControls(userId: string) {
  const rows = await knowledgeQuery<{ id: string; revision: number; state: string; replacement_id: string | null; assignment_id: string }>("SELECT id,revision,state,replacement_id,assignment_id FROM knowledge_practice_attempt_controls WHERE user_id=? ORDER BY id LIMIT 1001",[userId]);
  return { controls: rows.slice(0,1000), truncated: rows.length > 1000, scope:"Content-free correction/removal markers; removed answers are purged" };
}
export async function exportSupersededPractice(userId: string, assignmentId?: string) {
  const { currentKnowledgePracticeAttempt } = await import("./knowledge-mirror-practice");
  const rows = await knowledgeQuery<{id:string}>(`SELECT id FROM knowledge_practice_attempt_controls WHERE user_id=? AND state='superseded' ${assignmentId?"AND assignment_id=?":""} ORDER BY id LIMIT 101`,[userId,...(assignmentId?[assignmentId]:[])]);
  const attempts = [];
  for (const row of rows.slice(0,100)) {
    const current = await currentKnowledgePracticeAttempt(userId,row.id,knowledgeQuery,false,true);
    if (current) attempts.push(current.attempt);
  }
  return { attempts, truncated:rows.length>100, scope:"Superseded original scored records under current source authorization; never current learning evidence" };
}
export async function listPracticeChanges(userId:string,assignmentId:string) {
  const changes=await knowledgeQuery<{id:string;revision:number;state:string;replacement_id:string|null}>("SELECT id,revision,state,replacement_id FROM knowledge_practice_attempt_controls WHERE user_id=? AND assignment_id=? ORDER BY created_at DESC,id DESC LIMIT 101",[userId,assignmentId]);
  const originals=await exportSupersededPractice(userId,assignmentId);
  return {changes:changes.slice(0,100),originals:originals.attempts,truncated:changes.length>100||originals.truncated};
}
