import { requireTenantUserId, authErrorResponse } from "@/lib/auth";
import { databaseErrorResponse } from "@/lib/database-errors";
import { notificationInbox, markNotificationsRead } from "@/lib/notifications";
export async function GET(request:Request){
  try{return Response.json(await notificationInbox(requireTenantUserId(request)),{headers:{'Cache-Control':'no-store'}});}
  catch(error){return authErrorResponse(error)||databaseErrorResponse(error)||Response.json({error:'Unable to load notifications. Please retry.'},{status:500});}
}
export async function PATCH(request:Request){
  try{
    const userId=requireTenantUserId(request);const body=await request.json().catch(()=>null);
    if(!body||typeof body!=='object'||Array.isArray(body)||!((body.all===true && Object.keys(body).length===1)||(typeof body.id==='string'&&body.id.length>0&&body.id.length<=64&&Object.keys(body).length===1)))return Response.json({error:'Specify a notification id or all: true.'},{status:400});
    await markNotificationsRead(userId,body.all===true?null:body.id);
    return Response.json({success:true});
  }catch(error){return authErrorResponse(error)||databaseErrorResponse(error)||Response.json({error:'Unable to update notifications. Please retry.'},{status:500});}
}
