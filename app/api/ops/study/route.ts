import { authErrorResponse, requireTenantUserId } from "@/lib/auth";
import { studyBuddyUnavailable } from "@/lib/study-buddy-release";
import { knowledgeQuery } from "@/lib/knowledge-mirror-store";
import { isMysqlConfigured } from "@/lib/prisma";
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export async function GET(request: Request) {
  const paused = studyBuddyUnavailable(); if (paused) return paused;
  try {
    const user = requireTenantUserId(request), owner = process.env.STUDY_OPERATOR_USER_ID?.trim() || process.env.KNOWLEDGE_PRACTICE_OWNER_ID?.trim();
    if (!owner || user !== owner) return json({ error: "Operator access required" }, 403);
    const now = new Date(), start = new Date(now); start.setUTCHours(0,0,0,0);
    const since = isMysqlConfigured() ? start : start.toISOString();
    const elapsed = isMysqlConfigured() ? "TIMESTAMPDIFF(MICROSECOND,started_at,finished_at)/1000.0" : "(julianday(finished_at)-julianday(started_at))*86400000";
    const results = await Promise.allSettled([
      isMysqlConfigured() ? knowledgeQuery<{status:string;count:number}>("SELECT status,COUNT(*) AS count FROM sync_jobs WHERE user_id=? GROUP BY status", [user]) : Promise.resolve([]),
      knowledgeQuery<{status:string;count:number}>("SELECT status,COUNT(*) AS count FROM study_imports WHERE user_id=? GROUP BY status", [user]),
      knowledgeQuery<{status:string;count:number}>("SELECT status,COUNT(*) AS count FROM knowledge_extraction_runs WHERE user_id=? GROUP BY status", [user]),
      knowledgeQuery<{feature:string;status:string;count:number;costMicros:number|null;unknownCosts:number;averageMs:number|null}>(`SELECT feature,status,COUNT(*) AS count,SUM(estimated_cost_micros) AS costMicros,SUM(CASE WHEN estimated_cost_micros IS NULL AND cost_reservation_micros IS NOT NULL THEN 1 ELSE 0 END) AS unknownCosts,AVG(CASE WHEN finished_at IS NOT NULL THEN ${elapsed} ELSE NULL END) AS averageMs FROM study_usage WHERE user_id=? AND started_at>=? GROUP BY feature,status`, [user,since]),
    ]);
    const names = ["sync", "imports", "extraction", "usage"];
    const sections = Object.fromEntries(results.map((result,index)=>[names[index],result.status === "fulfilled" ? result.value.map(row=>Object.fromEntries(Object.entries(row).map(([key,value])=>[key,typeof value === "bigint"?Number(value):value]))) : null]));
    return json({ checkedAt:now.toISOString(),scope:"operator-account",healthy:results.every(result=>result.status === "fulfilled"),sections,limitations:["Queue counts are not proof of worker delivery.","Unknown costs retain their reservations.","Cloud backup retention, restore and production readiness require separate evidence."] });
  } catch (error) { return authErrorResponse(error) || json({error:"Operator status unavailable"},503); }
}
