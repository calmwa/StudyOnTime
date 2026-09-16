import { randomUUID } from "node:crypto";
import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";
import type { AIResult } from "./ai";

export async function claimSummary(id: string, userId: string, courseId: string): Promise<{ payload?: string; token?: string; retryAfter?: number }> {
  const now = new Date();
  const until = new Date(now.getTime() + 90_000);
  const token = randomUUID();
  if (isMysqlConfigured()) {
    // Native insert-ignore plus conditional claim works across server instances.
    await prisma.aiSummary.createMany({ data: [{ id, userId, courseId, leaseUntil: new Date(0), leaseToken: "", inputTokens: 0, outputTokens: 0 }], skipDuplicates: true });
    const row = await prisma.aiSummary.findFirst({ where: { id, userId } });
    if (row?.payload) return { payload: row.payload };
    const result = await prisma.aiSummary.updateMany({ where: { id, userId, payload: null, leaseUntil: { lte: now } }, data: { leaseUntil: until, leaseToken: token } });
    return result.count ? { token } : { retryAfter: Math.max(1, Math.ceil(((row?.leaseUntil.getTime() ?? until.getTime()) - now.getTime()) / 1000)) };
  }
  const db = getDb();
  return db.transaction(() => {
    db.prepare("INSERT OR IGNORE INTO ai_summaries (id,user_id,course_id,lease_until,lease_token,input_tokens,output_tokens) VALUES (?,?,?,0,'',0,0)").run(id,userId,courseId);
    const row = db.prepare("SELECT payload,lease_until FROM ai_summaries WHERE id=? AND user_id=?").get(id,userId) as { payload: string | null; lease_until: number };
    if (row.payload) return { payload: row.payload };
    const result = db.prepare("UPDATE ai_summaries SET lease_until=?,lease_token=? WHERE id=? AND user_id=? AND payload IS NULL AND lease_until<=?").run(until.getTime(),token,id,userId,now.getTime());
    return result.changes ? { token } : { retryAfter: Math.max(1, Math.ceil((row.lease_until - now.getTime()) / 1000)) };
  })();
}

export async function finishSummary(id: string, token: string, payload: string | null, result?: AIResult) {
  // Failed generations cool down for five minutes, avoiding automatic retry storms.
  const until = new Date(Date.now() + 300_000);
  const data = { payload, leaseUntil: until, provider: result?.provider, model: result?.model, inputTokens: result?.usage ? { increment: result.usage.inputTokens } : undefined, outputTokens: result?.usage ? { increment: result.usage.outputTokens } : undefined };
  if (isMysqlConfigured()) {
    await prisma.aiSummary.updateMany({ where: { id, leaseToken: token }, data });
  } else {
    getDb().prepare("UPDATE ai_summaries SET payload=?,lease_until=?,provider=COALESCE(?,provider),model=COALESCE(?,model),input_tokens=COALESCE(input_tokens,0)+COALESCE(?,0),output_tokens=COALESCE(output_tokens,0)+COALESCE(?,0) WHERE id=? AND lease_token=?")
      .run(payload,until.getTime(),result?.provider ?? null,result?.model ?? null,result?.usage?.inputTokens ?? null,result?.usage?.outputTokens ?? null,id,token);
  }
}
