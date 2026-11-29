import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { knowledgeMirrorUnavailable } from "@/lib/knowledge-mirror-release";
import { planKnowledgeCoverage } from "@/lib/knowledge-mirror-coverage";
import { knowledgeSource, queueKnowledgeRun } from "@/lib/knowledge-mirror-store";
import { knowledgeProvider } from "@/lib/knowledge-mirror";
import { knowledgeExtractionConfigured } from "@/lib/knowledge-mirror-status";
import { requestBudgetResponse } from "@/lib/request-budget";
import { dispatchKnowledgeExtraction } from "@/lib/inngest/client";
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function GET(request:Request) {
  const paused=knowledgeMirrorUnavailable();if(paused)return paused;
  try {
    const userId=requireTenantUserId(request),params=new URL(request.url).searchParams,id=params.get("documentId");
    if(!id||id.length>191||params.getAll("documentId").length!==1||[...params.keys()].some(key=>key!=="documentId"))return json({error:"Choose one document"},400);
    const plan=await planKnowledgeCoverage(userId,id);return plan?json(plan.state):json({error:"Document unavailable"},404);
  } catch(error){return authErrorResponse(error)||json({error:"Coverage unavailable"},503);}
}
export async function POST(request:Request) {
  const paused=knowledgeMirrorUnavailable();if(paused)return paused;
  try {
    const userId=requireTenantUserId(request),body=await request.json().catch(()=>null);
    if(!body||Object.keys(body).sort().join()!=="documentId,windowToken"||typeof body.documentId!=="string"||!body.documentId||body.documentId.length>191||typeof body.windowToken!=="string"||!/^[a-f0-9]{64}$/.test(body.windowToken))return json({error:"Choose one document and its current server-issued window token"},400);
    const plan=await planKnowledgeCoverage(userId,body.documentId);if(!plan)return json({error:"Document unavailable"},404);
    const provider=knowledgeProvider();if(!provider||!knowledgeExtractionConfigured(provider))return json({error:"Extraction configuration unavailable"},503);
    const requested=plan.state.windows.find(window=>window.token===body.windowToken);
    if(!requested)return json({error:"Source or extraction settings changed. Refresh coverage."},409);
    if(plan.state.nextWindow&&requested.index>plan.state.nextWindow.index)return json({error:"Finish the earlier window before requesting this one"},409);
    if(requested.status==="succeeded")return json({status:"succeeded",runId:requested.runId,windowIndex:requested.index,coverage:plan.state});
    if(requested.remainingAttempts===0)return json({error:"This window's attempt limit is reached; it cannot be reset here",coverage:plan.state},409);
    const source=await knowledgeSource(userId,body.documentId,requested.index);
    if(!source||source.hash!==plan.nextSource?.hash||source.inputHash!==plan.nextSource.inputHash)return json({error:"Source changed. Refresh coverage before continuing."},409);
    const limited=await requestBudgetResponse(userId,"ai");if(limited)return limited;
    const run=await queueKnowledgeRun(source,provider.provider,provider.model);
    if(run.error_code==="provider_authentication_failed")return json({error:"Extraction is paused until the provider connection is repaired"},409);
    if(run.attempts>=3&&run.status!=="succeeded")return json({error:"Window attempt limit reached"},409);
    if(run.status!=="succeeded")try{await dispatchKnowledgeExtraction(run.id);}catch{/* Durable queue; no delivery claim. */}
    return json({runId:run.id,status:run.status,windowIndex:requested.index,message:"One window request saved. Further windows require another explicit request."},run.status==="succeeded"?200:202);
  } catch(error){return authErrorResponse(error)||json({error:"Could not queue coverage window"},503);}
}
