import { requireTenantUserId, authErrorResponse } from "@/lib/auth";
import { databaseErrorResponse } from "@/lib/database-errors";
import { parseNotificationPreferences } from "@/lib/notification-policy";
import { savePreferences } from "@/lib/notifications";
export async function PUT(request:Request){
  try{
    const userId=requireTenantUserId(request);
    let preferences;
    try{preferences=parseNotificationPreferences(await request.json());}catch{return Response.json({error:'Choose a reminder between 5 minutes and 7 days and a supported repeat interval.'},{status:400});}
    return Response.json({preferences:await savePreferences(userId,preferences)});
  }catch(error){return authErrorResponse(error)||databaseErrorResponse(error)||Response.json({error:'Unable to save notification preferences. Please retry.'},{status:500});}
}
