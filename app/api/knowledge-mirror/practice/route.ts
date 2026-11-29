import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { knowledgeMirrorUnavailable } from "@/lib/knowledge-mirror-release";
import { submitKnowledgePractice, knowledgePracticeHistory } from "@/lib/knowledge-mirror-practice";
import { knowledgeQuery } from "@/lib/knowledge-mirror-store";
import { practiceWorkForHistory } from "@/lib/knowledge-practice-work";
import { requestBudgetResponse } from "@/lib/request-budget";
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request:Request) {
 const paused=knowledgeMirrorUnavailable();if(paused)return paused;
 try {
  const userId=requireTenantUserId(request),text=await request.text();if(text.length>32000)return json({error:"Practice response is too large"},413);
  const body=JSON.parse(text);
  if(!body || Object.keys(body).sort().join()!=="response,rubricId" || typeof body.rubricId!=="string" || !/^[a-f0-9]{64}$/.test(body.rubricId))return json({error:"Choose a practice rubric and response"},400);
  const limited=await requestBudgetResponse(userId,"knowledge");if(limited)return limited;
  const result=await submitKnowledgePractice(userId,body.rubricId,body.response);
  if(result.status==="unavailable")return json({error:"Reviewed practice or its source is unavailable"},404);
  if(result.status==="conflict")return json({error:"Request identity was already used for different practice content"},409);
  if(result.status==="deferred")return json({status:"deferred",reason:result.reason},422);
  return json(result,result.status==="recorded"?201:200);
 }catch(error){return authErrorResponse(error) || (error instanceof SyntaxError?json({error:"Invalid JSON"},400):json({error:"Could not save practice"},503));}
}
export async function GET(request:Request) {
 const paused=knowledgeMirrorUnavailable();if(paused)return paused;
 try {
  const userId=requireTenantUserId(request),params=new URL(request.url).searchParams;
  const assignmentId=params.get("assignmentId");
  if([...params.keys()].join()!=="assignmentId" || !assignmentId || assignmentId.length>191)return json({error:"Choose one assignment"},400);
  const owned=await knowledgeQuery("SELECT a.id FROM assignments a JOIN courses c ON c.id=a.course_id AND c.user_id=a.user_id WHERE a.id=? AND a.user_id=? AND c.is_hidden=0",[assignmentId,userId]);
  if(!owned.length)return json({error:"Assignment unavailable"},404);
  const history=await knowledgePracticeHistory(userId,assignmentId);
  const work=await practiceWorkForHistory(userId,history.attempts.map(attempt=>attempt.id));
  return json({...history,attempts:history.attempts.map(attempt=>({...attempt,work:work.get(attempt.id)}))});
 }catch(error){return authErrorResponse(error)||json({error:"Practice history unavailable"},503);}
}
