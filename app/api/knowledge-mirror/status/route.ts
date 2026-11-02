import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { knowledgeMirrorUnavailable } from "@/lib/knowledge-mirror-release";
import { knowledgeDocumentStatuses } from "@/lib/knowledge-mirror-status";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(request: Request) {
  const paused=knowledgeMirrorUnavailable(); if(paused) return paused;
  try {
    const userId=requireTenantUserId(request), params=new URL(request.url).searchParams, courseId=params.get("courseId"), ids=params.getAll("documentId");
    if(!courseId || courseId.length>191 || params.getAll("courseId").length!==1 || [...params.keys()].some(key=>!["courseId","documentId"].includes(key)) || !ids.length || ids.length>10 || new Set(ids).size!==ids.length || ids.some(id=>!id || id.length>191)) return json({error:"Choose one course and up to ten distinct documents"},400);
    const result=await knowledgeDocumentStatuses(userId,courseId,ids);
    return result ? json(result) : json({error:"A source is no longer available. Refresh the workspace."},404);
  } catch(error) { return authErrorResponse(error) || json({error:"Extraction status unavailable. Your assignment and PDFs remain available."},503); }
}
