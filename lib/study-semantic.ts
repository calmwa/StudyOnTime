import { trackedStudyEmbedding } from "./study-embedding";
import { getDb } from "./db";
import { prisma, isMysqlConfigured } from "./prisma";
import { studyDocumentScope, STUDY_DOCUMENT_SQL } from "./study-document-access";
import { studyChunks, type StudyChunk } from "./study-workspace";
import { consumeRequestBudget } from "./request-budget";
import { retrieveStudyPassages } from "./study-retrieval";
import { EMBEDDING_DIMENSIONS, VECTOR_PIPELINE, queryStudyVectors, studyNamespace, vectorKey, vectorRequest, studySemanticEnabled, type VectorMatch } from "./study-vector-client";

export function sourceVectorVersion(documentId: string, hash: string) { return vectorKey(VECTOR_PIPELINE,documentId,hash); }
export function chunkVectorId(chunk: StudyChunk) { return vectorKey(sourceVectorVersion(chunk.document_id,chunk.hash),chunk.id,chunk.content); }
function manifest(chunks: StudyChunk[]) { return vectorKey(VECTOR_PIPELINE,...chunks.map(chunkVectorId).sort()); }
interface IndexDocument { id:string; userId:string; courseId:string; fileHash:string; vectorIndex:string|null; }
async function indexDocument(id: string): Promise<IndexDocument|null> {
  if (isMysqlConfigured()) {
    const document = await prisma.document.findUnique({where:{id}});
    if (!document) return null;
    return prisma.document.findFirst({where:{id,...await studyDocumentScope(document.userId,document.courseId)},select:{id:true,userId:true,courseId:true,fileHash:true,vectorIndex:true}});
  }
  return getDb().prepare(`SELECT id,user_id AS userId,course_id AS courseId,file_hash AS fileHash,vector_index AS vectorIndex FROM documents d WHERE id=? AND ${STUDY_DOCUMENT_SQL}`).get(id) as IndexDocument|undefined || null;
}

/** Called only by a signed worker or an isolated diagnostic. Querying never indexes. */
export async function indexStudyDocument(documentId: string) {
  if (!studySemanticEnabled()) return {status:"paused"};
  const document=await indexDocument(documentId); if (!document) return {status:"unavailable"};
  const chunks=await studyChunks(document.userId,document.courseId,[documentId]);
  if (!chunks.length || chunks.length>200) {
    const marker=`unsupported:${VECTOR_PIPELINE}`;
    if (isMysqlConfigured()) await prisma.document.updateMany({where:{id:documentId,userId:document.userId},data:{vectorIndex:marker}});
    else getDb().prepare("UPDATE documents SET vector_index=? WHERE id=? AND user_id=?").run(marker,documentId,document.userId);
    return {status:"unsupported",message:"Semantic preview supports up to 200 text chunks per PDF."};
  }
  const expected=manifest(chunks);
  if (document.vectorIndex===expected) return {status:"unchanged"};
  if (await consumeRequestBudget(document.userId,"documents")) throw new Error("Index request limit reached");
  const info=await vectorRequest<{dimension:number;similarityFunction:string}>("/info",undefined,"GET");
  if (info.dimension!==EMBEDDING_DIMENSIONS || info.similarityFunction!=="COSINE") throw new Error("Vector index must use 1536 dimensions and cosine similarity");
  if (isMysqlConfigured()) await prisma.document.updateMany({where:{id:documentId,userId:document.userId},data:{vectorIndex:"pending",vectorIndexedAt:null}});
  else getDb().prepare("UPDATE documents SET vector_index='pending',vector_indexed_at=NULL WHERE id=? AND user_id=?").run(documentId,document.userId);
  let inputTokens=0;
  const ids:string[]=[];
  try {
    for (let start=0;start<chunks.length;start+=32) {
      if (!studySemanticEnabled() || !await indexDocument(documentId)) throw new Error("Source withdrawn while indexing");
      const batch=chunks.slice(start,start+32);
      const embedded=await trackedStudyEmbedding(document.userId,"index_embedding",batch.map(c=>c.content)); inputTokens+=embedded.inputTokens;
      const vectors=batch.map((chunk,i)=>({id:chunkVectorId(chunk),vector:embedded.vectors[i],metadata:{course:vectorKey(document.courseId),version:sourceVectorVersion(documentId,document.fileHash)}}));
      ids.push(...vectors.map(v=>v.id));
      await vectorRequest(`/upsert/${studyNamespace(document.userId)}`,vectors);
    }
    const current=await indexDocument(documentId);
    const currentChunks=current ? await studyChunks(document.userId,document.courseId,[documentId]) : [];
    if (!studySemanticEnabled() || !current || current.fileHash!==document.fileHash || manifest(currentChunks)!==expected) throw new Error("Source changed while indexing");
    if (isMysqlConfigured()) {
      const result=await prisma.document.updateMany({where:{id:documentId,...await studyDocumentScope(document.userId,document.courseId),fileHash:document.fileHash},data:{vectorIndex:expected,vectorIndexedAt:new Date()}});
      if (!result.count) throw new Error("Source withdrawn while indexing");
    } else {
      const result=getDb().prepare(`UPDATE documents AS d SET vector_index=?,vector_indexed_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=? AND file_hash=? AND ${STUDY_DOCUMENT_SQL}`).run(expected,documentId,document.userId,document.fileHash);
      if (!result.changes) throw new Error("Source withdrawn while indexing");
    }
    return {status:"indexed",chunks:chunks.length,inputTokens};
  } catch (cause) {
    // Only this version's deterministic IDs, never another tenant/namespace.
    if (ids.length) await vectorRequest(`/delete/${studyNamespace(document.userId)}`,{ids},"DELETE").catch(()=>console.warn("Study vector cleanup needs reconciliation"));
    throw new Error("Study indexing failed; keyword search remains available",{cause});
  }
}

/** Only canonical, authorized chunks can become source text, regardless of what
 * an index returns. The remote request is also filtered before nearest-neighbor search. */
export function fuseStudyPassages(chunks: StudyChunk[], lexical: StudyChunk[], matches: VectorMatch[], threshold=0.60) {
  const allowed=new Map(chunks.map(c=>[chunkVectorId(c),c]));
  const semantic=matches.filter((m,i)=>m.score>=threshold && allowed.has(m.id) && matches.findIndex(other=>other.id===m.id)===i).map(m=>allowed.get(m.id)!);
  const scores=new Map<string,number>();
  for (const list of [lexical,semantic]) for (const [rank,chunk] of list.entries()) scores.set(chunk.id,(scores.get(chunk.id)||0)+1/(60+rank+1));
  const ordered=chunks.filter(c=>scores.has(c.id)).map(c=>({...c,score:scores.get(c.id)!})).sort((a,b)=>b.score-a.score || a.id.localeCompare(b.id));
  const seen=new Set<string>(), perDocument=new Map<string,number>();
  return ordered.filter(c=>{
    const normalized=c.content.replace(/\s+/g," ").trim();
    if (seen.has(normalized) || (perDocument.get(c.document_id)||0)>=3) return false;
    seen.add(normalized);perDocument.set(c.document_id,(perDocument.get(c.document_id)||0)+1);return true;
  }).slice(0,6);
}
export async function retrieveHybridStudyPassages(userId:string,courseId:string,chunks:StudyChunk[],query:string) {
  const lexical=retrieveStudyPassages(chunks,query,6);
  if (!studySemanticEnabled()) return {passages:lexical,mode:"lexical",inputTokens:0};
  let inputTokens=0;
  try {
    const indexed:StudyChunk[]=[];
    for (const id of [...new Set(chunks.map(c=>c.document_id))]) {
      const group=chunks.filter(c=>c.document_id===id), document=await indexDocument(id);
      if (document?.userId===userId && document.courseId===courseId && document.vectorIndex===manifest(group)) indexed.push(...group);
    }
    if (!indexed.length) return {passages:lexical,mode:"lexical",inputTokens:0};
    const embedded=await trackedStudyEmbedding(userId,"query_embedding",[query.slice(0,2000)]); inputTokens=embedded.inputTokens;
    const versions=[...new Set(indexed.map(c=>sourceVectorVersion(c.document_id,c.hash)))];
    const matches=await queryStudyVectors(userId,courseId,versions,embedded.vectors[0]);
    return {passages:fuseStudyPassages(chunks,lexical,matches),mode:"hybrid",inputTokens:embedded.inputTokens};
  } catch { return {passages:lexical,mode:"lexical-fallback",inputTokens}; }
}

export async function pendingStudyIndexes() {
  if (!studySemanticEnabled()) return [];
  if (isMysqlConfigured()) return prisma.document.findMany({where:{vectorIndexedAt:null,OR:[{vectorIndex:null},{vectorIndex:{notIn:[`unsupported:${VECTOR_PIPELINE}`,`failed:${VECTOR_PIPELINE}`]}}],storedPath:{not:null},studyAvailable:true,chunks:{some:{pageNumber:{not:null}}}},select:{id:true},orderBy:{createdAt:"asc"},take:10});
  return getDb().prepare(`SELECT d.id FROM documents d WHERE vector_indexed_at IS NULL AND (vector_index IS NULL OR vector_index NOT IN (?,?)) AND stored_path IS NOT NULL AND ${STUDY_DOCUMENT_SQL} AND EXISTS (SELECT 1 FROM document_chunks c WHERE c.document_id=d.id AND c.page_number IS NOT NULL) ORDER BY created_at LIMIT 10`).all(`unsupported:${VECTOR_PIPELINE}`,`failed:${VECTOR_PIPELINE}`) as {id:string}[];
}

/** Exhausted worker retries stop automatic spending. A deliberate new index event retries it. */
export async function failStudyIndex(documentId:string) {
  const marker=`failed:${VECTOR_PIPELINE}`;
  if (isMysqlConfigured()) await prisma.document.updateMany({where:{id:documentId,vectorIndexedAt:null},data:{vectorIndex:marker}});
  else getDb().prepare("UPDATE documents SET vector_index=? WHERE id=? AND vector_indexed_at IS NULL").run(marker,documentId);
}
