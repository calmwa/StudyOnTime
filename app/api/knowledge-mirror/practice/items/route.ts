import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { knowledgeMirrorUnavailable } from "@/lib/knowledge-mirror-release";
import { knowledgePracticeItems } from "@/lib/knowledge-mirror-practice";
import { knowledgeQuery } from "@/lib/knowledge-mirror-store";
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function GET(request:Request) {
 const paused=knowledgeMirrorUnavailable();if(paused)return paused;
 try {
  const userId=requireTenantUserId(request),params=new URL(request.url).searchParams,assignmentId=params.get("assignmentId");
  if([...params.keys()].join()!=="assignmentId"||!assignmentId||assignmentId.length>191)return json({error:"Choose one assignment"},400);
  const owned=await knowledgeQuery("SELECT a.id FROM assignments a JOIN courses c ON c.id=a.course_id AND c.user_id=a.user_id WHERE a.id=? AND a.user_id=? AND c.is_hidden=0",[assignmentId,userId]);
  if(!owned.length)return json({error:"Assignment unavailable"},404);
  return json(await knowledgePracticeItems(userId,assignmentId));
 }catch(error){return authErrorResponse(error)||json({error:"Practice unavailable"},503);}
}
