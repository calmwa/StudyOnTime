import { requireTenantUserId, authErrorResponse } from "@/lib/auth";
import { databaseErrorResponse } from "@/lib/database-errors";
import { processNotifications } from "@/lib/notifications";
export async function POST(request:Request){
  try{return Response.json({success:true,...await processNotifications(requireTenantUserId(request))});}
  catch(error){return authErrorResponse(error)||databaseErrorResponse(error)||Response.json({error:'Could not check Canvas for new reminders. Check your connection and retry.'},{status:502});}
}
