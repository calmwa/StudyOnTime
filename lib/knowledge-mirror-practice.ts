import { preparePracticePackage, publicPracticePresentation } from "./knowledge-mirror-practice-package";
import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";
import { knowledgeQuery, KM_SOURCE_SCOPE } from "./knowledge-mirror-store";
import { assessKnowledgePractice, type AssessmentResult } from "./knowledge-mirror-assessment";

interface RubricRow { id:string; user_id:string; course_id:string; assignment_id:string; evidence_id:string; item_id:string; item_version:string; rubric_version:string; definition:string; concept_id:string; content:string; document_id:string; source_hash:string; page:number; document_name:string; quote:string }
const sourceJoins = `JOIN knowledge_evidence e ON e.id=b.evidence_id AND e.user_id=b.user_id AND e.course_id=b.course_id
 JOIN knowledge_extraction_runs r ON r.id=e.run_id AND r.user_id=e.user_id AND r.course_id=e.course_id AND r.status='succeeded'
 JOIN documents d ON d.id=r.document_id AND d.user_id=r.user_id AND d.course_id=r.course_id AND d.file_hash=r.source_hash
 JOIN courses c ON c.id=d.course_id
 JOIN assignments a ON a.id=b.assignment_id AND a.user_id=b.user_id AND a.course_id=b.course_id
 JOIN document_chunks p ON p.id=e.chunk_id AND p.document_id=d.id AND p.user_id=e.user_id AND p.course_id=e.course_id AND p.page_number=e.page`;
const scopeSql = `b.review_state='reviewed' AND e.concept_id IS NOT NULL AND ${KM_SOURCE_SCOPE}`;
/** Rubrics are provisioned through trusted server tooling, never student request
 * payloads. Each immutable rubric binds one concept evidence record in v1. */
async function currentRubric(userId:string,rubricId:string) {
 const [row] = await knowledgeQuery<RubricRow & {quote:string}>(`SELECT b.*,e.concept_id,e.quote,r.document_id,r.source_hash,e.page,d.file_name AS document_name,SUBSTR(p.content,1,1800) AS content FROM knowledge_practice_rubrics b ${sourceJoins} WHERE b.id=? AND b.user_id=? AND ${scopeSql}`, [rubricId,userId]);
 if(!row || row.definition.length>64000 || !row.content.replace(/\s+/g," ").includes(row.quote)) return null;
 let definition,packet;try {definition=JSON.parse(row.definition); if(definition?.format==="practice-package-v1") {packet=preparePracticePackage(definition);if(packet.review.withdrawnAt)return null;definition=packet.rubric;} } catch {return null;}
 if(!definition || definition.id!==row.id || definition.version!==row.rubric_version || definition.itemId!==row.item_id || definition.itemVersion!==row.item_version || definition.userId!==row.user_id || definition.courseId!==row.course_id || definition.assignmentId!==row.assignment_id || definition.reviewStatus!=="reviewed") return null;
 return {row,definition,packet};
}
export async function submitKnowledgePractice(userId:string,rubricId:string,response:unknown) {
 const current=await currentRubric(userId,rubricId);if(!current) return {status:"unavailable" as const};
 const {row,definition}=current;
 const result=assessKnowledgePractice(definition,response,{userId,courseId:row.course_id,assignmentId:row.assignment_id,itemId:row.item_id,itemVersion:row.item_version,evidence:[{id:row.evidence_id,conceptId:row.concept_id}]});
 if(result.status!=="scored") return {status:"deferred" as const,reason:result.reason};
 const existingSql="SELECT input_fingerprint,result FROM knowledge_practice_attempts WHERE id=? AND user_id=?";
 type Saved={input_fingerprint:string;result:string};
 const replay=(saved:Saved)=>saved.input_fingerprint===result.inputFingerprint ? {status:"replayed" as const,result:JSON.parse(saved.result) as AssessmentResult} : {status:"conflict" as const};
 const binary=isMysqlConfigured()?"BINARY ":"";
 const guard=`SELECT b.id FROM knowledge_practice_rubrics b ${sourceJoins} WHERE b.id=? AND b.user_id=? AND ${scopeSql} AND ${binary}b.definition=? AND ${binary}SUBSTR(p.content,1,1800)=?`;
 const guardValues=[rubricId,userId,row.definition,row.content];
 const insert="INSERT INTO knowledge_practice_attempts(id,user_id,course_id,assignment_id,rubric_id,input_fingerprint,response,result) VALUES (?,?,?,?,?,?,?,?)";
 const values=[result.attemptId,userId,row.course_id,row.assignment_id,rubricId,result.inputFingerprint,JSON.stringify(response),JSON.stringify(result)];
 // Serialize even different request IDs against rubric withdrawal/review changes.
 if(isMysqlConfigured()) return prisma.$transaction(async tx=>{
   await tx.$queryRawUnsafe("SELECT id FROM knowledge_practice_rubrics WHERE id=? AND user_id=? FOR UPDATE",rubricId,userId);
   const permitted=await tx.$queryRawUnsafe<unknown[]>(guard+" FOR UPDATE",...guardValues);if(!permitted.length) return {status:"unavailable" as const};
   const [saved]=await tx.$queryRawUnsafe<Saved[]>(existingSql,result.attemptId,userId);if(saved) return replay(saved);
   const changed=await tx.$executeRawUnsafe(insert+" ON DUPLICATE KEY UPDATE id=knowledge_practice_attempts.id",...values);
   const [persisted]=await tx.$queryRawUnsafe<Saved[]>(existingSql,result.attemptId,userId);
   if(persisted.input_fingerprint!==result.inputFingerprint) return {status:"conflict" as const};
   return {status:changed===1?"recorded" as const:"replayed" as const,result};
 },{maxWait:5000,timeout:10000});
 return getDb().transaction(()=>{
   if(!getDb().prepare(guard).get(...guardValues)) return {status:"unavailable" as const};
   const saved=getDb().prepare(existingSql).get(result.attemptId,userId) as Saved|undefined;if(saved) return replay(saved);
   getDb().prepare(insert).run(...values);return {status:"recorded" as const,result};
 }).immediate();
}
/** Current-source lifecycle projection; returns no rubric answer keys. */
export async function knowledgePracticeHistory(userId:string,assignmentId?:string) {
 const rows=await knowledgeQuery<{id:string;rubric_id:string;assignment_id:string;result:string;response:string;created_at:Date|string}>(`SELECT t.id,t.rubric_id,t.assignment_id,t.result,t.response,t.created_at FROM knowledge_practice_attempts t JOIN knowledge_practice_rubrics b ON b.id=t.rubric_id AND b.user_id=t.user_id ${sourceJoins} WHERE t.user_id=? AND ${scopeSql} ${assignmentId?"AND t.assignment_id=?":""} ORDER BY t.created_at DESC,t.id DESC LIMIT 101`,assignmentId?[userId,assignmentId]:[userId]);
 const attempts=[];
 for(const row of rows.slice(0,100)) {
   const current=await currentRubric(userId,row.rubric_id);if(!current) continue;
   const saved=JSON.parse(row.result) as AssessmentResult, response=JSON.parse(row.response);
   const recomputed=assessKnowledgePractice(current.definition,response,{userId,courseId:current.row.course_id,assignmentId:current.row.assignment_id,itemId:current.row.item_id,itemVersion:current.row.item_version,evidence:[{id:current.row.evidence_id,conceptId:current.row.concept_id}]});
   if(saved.status!=="scored" || recomputed.status!=="scored" || saved.inputFingerprint!==recomputed.inputFingerprint) continue;
   attempts.push({id:row.id,assignmentId:row.assignment_id,rubricId:row.rubric_id,result:saved,response,createdAt:new Date(row.created_at).toISOString()});
 }
 return {attempts,truncated:rows.length>100};
}

/** Read-only, bounded, explicit whitelist projection. Legacy rubrics without
 * authored prompts are not turned into invented practice questions. */
export async function knowledgePracticeItems(userId:string,assignmentId:string) {
 const rows=await knowledgeQuery<{id:string}>("SELECT id FROM knowledge_practice_rubrics WHERE user_id=? AND assignment_id=? AND review_state='reviewed' ORDER BY created_at DESC,id DESC LIMIT 21",[userId,assignmentId]);
 const items=[];
 for(const candidate of rows.slice(0,20)) {
  const current=await currentRubric(userId,candidate.id);if(!current?.packet)continue;
  const {row}=current;
  items.push({...publicPracticePresentation(current.packet),source:{documentName:row.document_name,page:row.page,quote:row.quote,url:`/api/study/source?${new URLSearchParams({id:row.document_id,hash:row.source_hash,page:String(row.page)})}`}});
 }
 return {items,truncated:rows.length>20};
}
