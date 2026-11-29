import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { knowledgeMirrorUnavailable } from "@/lib/knowledge-mirror-release";
import { requestBudgetResponse } from "@/lib/request-budget";
import { readPracticeAttemptControl, removePracticeAttempt, listPracticeChanges } from "@/lib/knowledge-practice-controls";
import { submitKnowledgePractice } from "@/lib/knowledge-mirror-practice";
import { knowledgeQuery } from "@/lib/knowledge-mirror-store";

const json = (value:unknown,status=200) => Response.json(value,{status,headers:{"Cache-Control":"no-store"}});
const id = (value:unknown):value is string => typeof value==="string" && /^[a-f0-9]{64}$/.test(value);
export async function GET(request:Request) {
  const paused=knowledgeMirrorUnavailable();if(paused)return paused;
  try {
    const userId=requireTenantUserId(request),params=new URL(request.url).searchParams,attemptId=params.get("attemptId");
    const assignmentId=params.get("assignmentId");
    if([...params.keys()].join()==="assignmentId"&&assignmentId&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,190}$/.test(assignmentId)){
      const owned=await knowledgeQuery("SELECT a.id FROM assignments a JOIN courses c ON c.id=a.course_id AND c.user_id=a.user_id WHERE a.id=? AND a.user_id=? AND c.is_hidden=0",[assignmentId,userId]);
      return owned.length?json(await listPracticeChanges(userId,assignmentId)):json({error:"Assignment unavailable"},404);
    }
    if([...params.keys()].join()!=="attemptId"||!id(attemptId))return json({error:"Choose one saved attempt"},400);
    const view=await readPracticeAttemptControl(userId,attemptId);return view?json(view):json({error:"Attempt unavailable"},404);
  }catch(error){return authErrorResponse(error)||json({error:"Attempt controls unavailable"},503);}
}
export async function POST(request:Request) {
  const paused=knowledgeMirrorUnavailable();if(paused)return paused;
  try {
    const userId=requireTenantUserId(request),text=await request.text();if(text.length>32000)return json({error:"Attempt request is too large"},413);
    const body=JSON.parse(text);
    if(!body||typeof body!=="object"||Array.isArray(body)||!id(body.attemptId)||!Number.isSafeInteger(body.revision)||body.revision<0||body.revision>=1e9)return json({error:"Choose a saved attempt and its current revision"},400);
    const keys=Object.keys(body).sort().join();
    const remove=keys==="action,attemptId,requestId,revision"&&body.action==="remove"&&typeof body.requestId==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.requestId);
    const correct=keys==="action,attemptId,response,revision,rubricId"&&body.action==="correct"&&id(body.rubricId);
    if(!remove&&!correct)return json({error:"Choose correction or removal without extra fields"},400);
    const limited=await requestBudgetResponse(userId,"knowledge");if(limited)return limited;
    const result=remove?await removePracticeAttempt(userId,{attemptId:body.attemptId,revision:body.revision,requestId:body.requestId}):await submitKnowledgePractice(userId,body.rubricId,body.response,{attemptId:body.attemptId,revision:body.revision});
    if(result.status==="unavailable")return json({error:"Attempt or current reviewed source unavailable"},404);
    if(result.status==="conflict")return json({error:"Attempt changed or the request identity was reused. Reload before trying again."},409);
    if(result.status==="deferred")return json({error:"The corrected response could not be scored",reason:result.reason},422);
    return json(result,result.status==="recorded"||result.status==="removed"?201:200);
  }catch(error){return authErrorResponse(error)||json({error:error instanceof SyntaxError?"Invalid JSON":"Could not update the practice attempt"},error instanceof SyntaxError?400:503);}
}
