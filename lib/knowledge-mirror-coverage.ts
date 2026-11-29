import { knowledgeSource, knowledgeQuery, type KnowledgeRun, type KnowledgeSource } from "./knowledge-mirror-store";
import { knowledgeProvider } from "./knowledge-mirror";
import { knowledgeExtractionConfigured } from "./knowledge-mirror-status";
import { knowledgeId, KM_WINDOW_PIPELINE, KM_WINDOW_CHUNKS, KM_WINDOW_CHARACTERS, KM_MAX_WINDOWS } from "./knowledge-mirror-types";
import { isMysqlConfigured } from "./prisma";
import { knowledgeAuthenticationBlocked, knowledgeFailureCode } from "./knowledge-mirror-failures";

/** Plan all bounded manifests in one read, not one provider job per window.
 * This function never queues, dispatches, spends or marks a window complete. */
export async function planKnowledgeCoverage(userId: string, documentId: string) {
  const source = await knowledgeSource(userId, documentId, 0); if (!source) return null;
  const length = isMysqlConfigured() ? "CHAR_LENGTH" : "LENGTH";
  const [totals] = await knowledgeQuery<{total: number; maximum: number}>(`SELECT COUNT(*) AS total,MAX(${length}(content)) AS maximum FROM document_chunks WHERE document_id=? AND user_id=? AND course_id=? AND page_number>0`, [documentId,userId,source.courseId]);
  const rows = await knowledgeQuery<{id:string;page:number;content:string}>(`SELECT id,page_number AS page,SUBSTR(content,1,${KM_WINDOW_CHARACTERS}) AS content FROM document_chunks WHERE document_id=? AND user_id=? AND course_id=? AND page_number>0 ORDER BY chunk_index,id LIMIT ${KM_MAX_WINDOWS*KM_WINDOW_CHUNKS}`, [documentId,userId,source.courseId]);
  const provider = knowledgeProvider(), configured = knowledgeExtractionConfigured(provider);
  const runs = await knowledgeQuery<KnowledgeRun & {result_count:number|null; artifacts:number}>(`SELECT r.*,(SELECT COUNT(*) FROM knowledge_evidence e WHERE e.run_id=r.id) AS artifacts FROM knowledge_extraction_runs r WHERE user_id=? AND document_id=? AND source_hash=? AND pipeline=?${provider ? " AND provider=? AND model=?" : ""} ORDER BY created_at DESC,id DESC LIMIT 1025`, [userId,documentId,source.hash,KM_WINDOW_PIPELINE,...(provider?[provider.provider,provider.model]:[])]);
  const windows = Array.from({length:Math.ceil(rows.length/KM_WINDOW_CHUNKS)},(_,index)=>{
    const passages=rows.slice(index*KM_WINDOW_CHUNKS,(index+1)*KM_WINDOW_CHUNKS);
    const manifest:KnowledgeSource={...source,windowIndex:index,pipeline:KM_WINDOW_PIPELINE,passages,inputHash:knowledgeId(index,passages),truncated:Number(totals.total)>(index+1)*KM_WINDOW_CHUNKS || Number(totals.maximum)>KM_WINDOW_CHARACTERS};
    const run=runs.find(run=>run.window_index===index&&run.input_hash===manifest.inputHash);
    let status=run?.status||"not_requested";
    if(status==="succeeded"&&Number(run!.artifacts)<(run!.result_count||0))status="artifacts_withdrawn";
    if(status==="running"&&run?.lease_until&&new Date(run.lease_until).getTime()<=Date.now())status="waiting_recovery";
    const attempts=run?.attempts||0;
    const errorCode = knowledgeFailureCode(run?.error_code || null);
    return {index,token:provider?knowledgeId("coverage-request-v2",userId,documentId,manifest.hash,manifest.inputHash,provider.provider,provider.model):null,manifest,runId:run?.id||null,status,attempts,errorCode,remainingAttempts:Math.max(0,3-attempts),canRequest:configured&&!knowledgeAuthenticationBlocked(errorCode)&&attempts<3&&["not_requested","failed","cancelled","artifacts_withdrawn","waiting_recovery"].includes(status)};
  });
  const next=windows.find(window=>window.status!=="succeeded")||null;
  const limited=Number(totals.total)>KM_MAX_WINDOWS*KM_WINDOW_CHUNKS||Number(totals.maximum)>KM_WINDOW_CHARACTERS||runs.length>1024;
  const state={documentId,courseId:source.courseId,configured,totalChunks:Number(totals.total),processedChunks:windows.filter(window=>window.status==="succeeded").reduce((sum,window)=>sum+window.manifest.passages.length,0),windowCount:windows.length,completedWindows:windows.filter(window=>window.status==="succeeded").length,limited,storedTextCovered:!limited&&!next,windows:windows.map(({manifest: _manifest,...window})=>window),nextWindow:next?{index:next.index,token:next.token,status:next.status,remainingAttempts:next.remainingAttempts,canRequest:next.canRequest}:null,limits:{windows:KM_MAX_WINDOWS,chunksPerWindow:KM_WINDOW_CHUNKS,charactersPerChunk:KM_WINDOW_CHARACTERS}};
  return {state,nextSource:next?.manifest||null};
}
