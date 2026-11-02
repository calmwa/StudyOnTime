import { requireTenantUserId,authErrorResponse } from "@/lib/auth";
import { knowledgeMirrorUnavailable } from "@/lib/knowledge-mirror-release";
import { practiceOwnerAllowed,reviewPracticePackage,withdrawPracticePackage } from "@/lib/knowledge-mirror-practice-review";
import { requestBudgetResponse } from "@/lib/request-budget";
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request:Request) {
 const paused=knowledgeMirrorUnavailable();if(paused)return paused;
 try {
  const actorId=requireTenantUserId(request);if(!practiceOwnerAllowed(actorId))return json({error:"Owner review is not available for this account"},403);
  const text=await request.text();if(text.length>64000)return json({error:"Review package is too large"},413);
  const body=JSON.parse(text),keys=body&&Object.keys(body).sort().join();
  if(!body||!(body.action==="preview"&&keys==="action,packet"||body.action==="approve"&&keys==="action,packet,previewToken"&&typeof body.previewToken==="string"&&/^[a-f0-9]{64}$/.test(body.previewToken)||body.action==="withdraw"&&keys==="action,rubricId"&&typeof body.rubricId==="string"&&/^[a-f0-9]{64}$/.test(body.rubricId)))return json({error:"Choose preview, approve with preview token, or withdraw"},400);
  const limited=await requestBudgetResponse(actorId,"knowledge");if(limited)return limited;
  const result=body.action==="withdraw"?await withdrawPracticePackage(actorId,body.rubricId):await reviewPracticePackage(actorId,body.packet,body.action==="approve"?body.previewToken:undefined);
  const status=result.status==="forbidden"?403:result.status==="unavailable"?404:result.status==="invalid"?422:["conflict","stale_preview"].includes(result.status)?409:result.status==="approved"?201:200;
  return json(result,status);
 }catch(error){return authErrorResponse(error)||(error instanceof SyntaxError?json({error:"Invalid JSON"},400):json({error:"Review operation failed"},503));}
}
