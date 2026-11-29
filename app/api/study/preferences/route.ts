import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { studyBuddyUnavailable } from "@/lib/study-buddy-release";
import { readStudyPreferences, saveStudyPreferences } from "@/lib/study-preferences";
import { parseStudyPreferences } from "@/lib/study-preferences-contract";
import { requestBudgetResponse } from "@/lib/request-budget";
const json = (data: unknown,status=200) => Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
export async function GET(request: Request) {
  const paused=studyBuddyUnavailable();if(paused)return paused;
  try {
    const user=requireTenantUserId(request);
    if(new URL(request.url).search)return json({error:"Open your own study preferences"},400);
    const view=await readStudyPreferences(user);
    return view?json(view):json({error:"Study account unavailable"},404);
  }catch(error){return authErrorResponse(error)||json({error:"Study preferences unavailable"},503);}
}
export async function POST(request:Request) {
  const paused=studyBuddyUnavailable();if(paused)return paused;
  try {
    const user=requireTenantUserId(request),text=await request.text();if(text.length>1500)return json({error:"Preference request is too large"},413);
    const body=JSON.parse(text);
    if(!body||Array.isArray(body)||Object.keys(body).sort().join()!==(body.action==="save"?"action,preferences,revision":"action,revision")||!["save","reset"].includes(body.action)||!Number.isSafeInteger(body.revision)||body.revision<0||body.revision>1_000_000_000)return json({error:"Reload saved preferences and choose your defaults"},400);
    const preferences=body.action==="save"?parseStudyPreferences(body.preferences):null;
    if(body.action==="save"&&!preferences)return json({error:"Choose the available explanation and example options"},400);
    const limited=await requestBudgetResponse(user,"knowledge");if(limited)return limited;
    const result=await saveStudyPreferences(user,body.revision,preferences);
    if(result.status==="unavailable")return json({error:"Study account unavailable"},404);
    if(result.status==="conflict")return json({error:"Your preferences changed. Reload them before saving again."},409);
    if(result.status!=="saved")return json({error:"Choose your preferences again"},400);
    return json(result.view);
  }catch(error){return authErrorResponse(error)||(error instanceof SyntaxError?json({error:"Invalid JSON"},400):json({error:"Could not save study preferences"},503));}
}
