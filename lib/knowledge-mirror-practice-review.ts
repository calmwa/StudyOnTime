import { createHash,randomUUID } from "node:crypto";
import { getDb } from "./db";
import { prisma,isMysqlConfigured } from "./prisma";
import { knowledgeQuery,KM_SOURCE_SCOPE } from "./knowledge-mirror-store";
import { preparePracticePackage } from "./knowledge-mirror-practice-package";

export const practiceOwnerAllowed=(actorId:string)=>!!process.env.KNOWLEDGE_PRACTICE_OWNER_ID?.trim()&&process.env.KNOWLEDGE_PRACTICE_OWNER_ID.trim()===actorId;
const canonical=(value:unknown):string=>JSON.stringify(value&&typeof value==="object"?(Array.isArray(value)?value.map(item=>JSON.parse(canonical(item))):Object.fromEntries(Object.entries(value).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([key,item])=>[key,JSON.parse(canonical(item))]))):value);
const hash=(...values:unknown[])=>createHash("sha256").update(canonical(values)).digest("hex");
const sourceSql=`SELECT e.id,e.concept_id,r.source_hash,d.file_name,e.page,e.quote,SUBSTR(p.content,1,1800) AS content FROM knowledge_evidence e
 JOIN knowledge_extraction_runs r ON r.id=e.run_id AND r.user_id=e.user_id AND r.course_id=e.course_id AND r.status='succeeded'
 JOIN documents d ON d.id=r.document_id AND d.user_id=r.user_id AND d.course_id=r.course_id AND d.file_hash=r.source_hash
 JOIN courses c ON c.id=d.course_id
 JOIN assignments a ON a.id=? AND a.user_id=e.user_id AND a.course_id=e.course_id
 JOIN document_chunks p ON p.id=e.chunk_id AND p.document_id=d.id AND p.user_id=e.user_id AND p.course_id=e.course_id AND p.page_number=e.page
 WHERE e.id=? AND e.concept_id=? AND e.user_id=? AND e.course_id=? AND ${KM_SOURCE_SCOPE}`;
type Source={id:string;concept_id:string;source_hash:string;file_name:string;page:number;quote:string;content:string};
type Saved={definition:string;review_state:string};
export async function reviewPracticePackage(actorId:string,input:unknown,previewToken?:string) {
 if(!practiceOwnerAllowed(actorId))return {status:"forbidden" as const};
 let packet;try{packet=preparePracticePackage(input);}catch{return {status:"invalid" as const};}
 if(packet.review.withdrawnAt)return {status:"invalid" as const};
 const rubric=packet.rubric,criteria=rubric.criteria as {evidenceId:string;conceptId:string}[],criterion=criteria[0];
 const args=[String(rubric.assignmentId),criterion.evidenceId,criterion.conceptId,String(rubric.userId),String(rubric.courseId)];
 const [source]=await knowledgeQuery<Source>(sourceSql,args);
 if(!source||!source.content.replace(/\s+/g," ").includes(source.quote))return {status:"unavailable" as const};
 const content={rubric:packet.rubric,presentation:packet.presentation,reference:packet.review.reference};
 const token=hash("practice-owner-preview-v1",actorId,content,source);
 const summary={rubricId:String(rubric.id),assignmentId:String(rubric.assignmentId),courseId:String(rubric.courseId),criteriaCount:criteria.length,source:{documentName:source.file_name,page:source.page,quote:source.quote},provisionalOnly:true};
 if(previewToken===undefined)return {status:"preview" as const,previewToken:token,...summary};
 if(previewToken!==token)return {status:"stale_preview" as const};
 // Server records actual approver and time; input metadata grants no authority.
 packet.review={reference:packet.review.reference,reviewedAt:new Date().toISOString(),reviewerId:actorId,approvalId:randomUUID()};
 const definition=canonical(packet);
 const values=[String(rubric.id),String(rubric.userId),String(rubric.courseId),String(rubric.assignmentId),criterion.evidenceId,String(rubric.itemId),String(rubric.itemVersion),String(rubric.version),definition];
 const insert="INSERT INTO knowledge_practice_rubrics(id,user_id,course_id,assignment_id,evidence_id,item_id,item_version,rubric_version,review_state,definition) VALUES (?,?,?,?,?,?,?,?,'reviewed',?)";
 const existing="SELECT definition,review_state FROM knowledge_practice_rubrics WHERE id=?";
 const outcome=(saved:Saved)=>{
  let old;try{old=preparePracticePackage(JSON.parse(saved.definition));}catch{return {status:"conflict" as const};}
  if(saved.review_state!=="reviewed"||old.review.reviewerId!==actorId||canonical({rubric:old.rubric,presentation:old.presentation,reference:old.review.reference})!==canonical(content))return {status:"conflict" as const};
  return {status:old.review.approvalId===packet.review.approvalId?"approved" as const:"replayed" as const,...summary};
 };
 if(isMysqlConfigured())return prisma.$transaction(async tx=>{
  const [live]=await tx.$queryRawUnsafe<Source[]>(sourceSql+" FOR UPDATE",...args);
  if(!live||canonical(live)!==canonical(source)||!practiceOwnerAllowed(actorId))return {status:"stale_preview" as const};
  await tx.$executeRawUnsafe(insert+" ON DUPLICATE KEY UPDATE id=knowledge_practice_rubrics.id",...values);
  const [saved]=await tx.$queryRawUnsafe<Saved[]>(existing,String(rubric.id));return outcome(saved);
 },{maxWait:5000,timeout:10000});
 return getDb().transaction(()=>{
  const live=getDb().prepare(sourceSql).get(...args);
  if(!live||canonical(live)!==canonical(source)||!practiceOwnerAllowed(actorId))return {status:"stale_preview" as const};
  getDb().prepare(insert+" ON CONFLICT DO NOTHING").run(...values);
  return outcome(getDb().prepare(existing).get(String(rubric.id)) as Saved);
 }).immediate();
}
export async function withdrawPracticePackage(actorId:string,rubricId:string) {
 if(!practiceOwnerAllowed(actorId))return {status:"forbidden" as const};
 const existing="SELECT definition,review_state FROM knowledge_practice_rubrics WHERE id=?";
 const alter=(saved:Saved|undefined)=>{
  if(!saved)return {status:"unavailable" as const};
  let packet;try{packet=preparePracticePackage(JSON.parse(saved.definition));}catch{return {status:"invalid" as const};}
  if(saved.review_state==="withdrawn")return {status:"replayed" as const};
  packet.review.withdrawnBy=actorId;packet.review.withdrawnAt=new Date().toISOString();
  return {status:"write" as const,definition:canonical(packet)};
 };
 const update="UPDATE knowledge_practice_rubrics SET review_state='withdrawn',definition=? WHERE id=?";
 if(isMysqlConfigured())return prisma.$transaction(async tx=>{
  const [saved]=await tx.$queryRawUnsafe<Saved[]>(existing+" FOR UPDATE",rubricId);const result=alter(saved);
  if(result.status!=="write")return result;
  await tx.$executeRawUnsafe(update,result.definition,rubricId);return {status:"withdrawn" as const};
 },{maxWait:5000,timeout:10000});
 return getDb().transaction(()=>{const result=alter(getDb().prepare(existing).get(rubricId) as Saved|undefined);if(result.status!=="write")return result;getDb().prepare(update).run(result.definition,rubricId);return {status:"withdrawn" as const};}).immediate();
}
