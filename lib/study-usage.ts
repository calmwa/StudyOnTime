import { quoteStudyCost, estimateStudyCost, recordedStudyCostRates, reserveStudyCostMysql, reserveStudyCostSqlite, type StudyCostInput } from "./study-cost";
import { randomUUID } from "node:crypto";
import { AIResponseError } from "./ai";
import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";

export type StudyUsageFeature = "answer" | "concept_extraction" | "research_plan" | "web_research" | "index_embedding" | "query_embedding";
export const STUDY_USAGE_LIMITS = { concurrent: 2, answersPerDay: 60, embeddingsPerDay: 200, staleMs: 10 * 60_000 } as const;
export class StudyUsageLimitError extends Error {
  constructor(message: string, readonly retryAfter: number) { super(message); this.name = "StudyUsageLimitError"; }
}
export type StudyUsageOutcome = "succeeded" | "failed" | "rejected" | "conflict";
interface Usage { inputTokens?: number; outputTokens?: number; }
const tokens = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 2147483647 ? value : null;

/** Retry only database-confirmed transaction rollbacks, never ambiguous network
 * failures. Admission contains no provider calls or other external side effects. */
async function retryAdmission<T>(operation: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await operation(); }
    catch (error) {
      const known = error as { code?: string; meta?: { code?: string } } | null;
      const rolledBack = known?.code === "P2034" || (known?.code === "P2010" && String(known.meta?.code) === "1213");
      if (!rolledBack || attempt >= 2) throw error;
      await new Promise(resolve => setTimeout(resolve, 20 * (attempt + 1) + Math.floor(Math.random() * 20)));
    }
  }
}

/** Persist intent BEFORE a provider call. Null usage means unknown, never free.
 * No prompts, source text, provider errors, credentials or billing charges are stored. */
export async function beginStudyUsage(userId: string, feature: StudyUsageFeature, provider: string, model?: string, costInput?: StudyCostInput) {
  const quote = quoteStudyCost(provider, model, costInput);
  const id = randomUUID();
  const data = { id, userId, feature, provider: provider.slice(0, 32), model: model?.slice(0, 191) || null, status: "pending", costReservationMicros: quote?.reservation ?? null, costRatesJson: quote ? JSON.stringify(quote.rates) : null };
  const now = new Date(), cutoff = new Date(now.getTime() - STUDY_USAGE_LIMITS.staleMs);
  const day = new Date(now); day.setUTCHours(0, 0, 0, 0);
  const textAttempt = ["answer", "concept_extraction", "research_plan", "web_research"].includes(feature);
  const dailyLimit = textAttempt ? STUDY_USAGE_LIMITS.answersPerDay : STUDY_USAGE_LIMITS.embeddingsPerDay;
  const denial = (active: number, daily: number) => {
    if (daily >= dailyLimit) return new StudyUsageLimitError(`Study Buddy's daily ${textAttempt ? "text generation" : "search preparation"} preview limit is reached. Try again tomorrow.`, Math.ceil((day.getTime() + 86_400_000 - now.getTime()) / 1000));
    if (active >= STUDY_USAGE_LIMITS.concurrent) return new StudyUsageLimitError("Study Buddy is already working on two requests. Please try again shortly.", 60);
    return null;
  };
  if (isMysqlConfigured()) {
    const result = await retryAdmission(() => prisma.$transaction(async tx => {
      // Serialize admission across app instances using the existing tenant row.
      const owners = await tx.$queryRaw<{id:string}[]>`SELECT id FROM users WHERE id=${userId} FOR UPDATE`;
      if (!owners.length) throw new Error("Study account unavailable");
      await tx.studyUsage.updateMany({ where: { userId, status: { in: ["pending", "received"] }, startedAt: { lte: cutoff } }, data: { status: "interrupted", finishedAt: now } });
      const active = await tx.studyUsage.count({ where: { userId, status: { in: ["pending", "received"] } } });
      const daily = await tx.studyUsage.count({ where: { userId, startedAt: { gte: day }, feature: { in: textAttempt ? ["answer", "concept_extraction", "research_plan", "web_research"] : ["index_embedding", "query_embedding"] } } });
      const limited = denial(active, daily); if (limited) return limited;
      if (quote) await reserveStudyCostMysql(tx, userId, day, quote);
      await tx.studyUsage.create({ data: { ...data, startedAt: now } });
      return id;
    }));
    if (result instanceof StudyUsageLimitError) throw result;
    return result;
  }
  const db = getDb();
  const result = db.transaction(() => {
    db.prepare("UPDATE study_usage SET status='interrupted',finished_at=? WHERE user_id=? AND status IN ('pending','received') AND julianday(started_at)<=julianday(?)").run(now.toISOString(), userId, cutoff.toISOString());
    const active = (db.prepare("SELECT COUNT(*) AS n FROM study_usage WHERE user_id=? AND status IN ('pending','received')").get(userId) as {n:number}).n;
    const daily = (db.prepare("SELECT COUNT(*) AS n FROM study_usage WHERE user_id=? AND julianday(started_at)>=julianday(?) AND ((?=1 AND feature IN ('answer','concept_extraction','research_plan','web_research')) OR (?=0 AND feature IN ('index_embedding','query_embedding')))").get(userId, day.toISOString(), Number(textAttempt), Number(textAttempt)) as {n:number}).n;
    const limited = denial(active, daily); if (limited) return limited;
    if (quote) reserveStudyCostSqlite(db, userId, day, quote);
    db.prepare("INSERT INTO study_usage(id,user_id,feature,provider,model,status,started_at,cost_reservation_micros,cost_rates_json) VALUES (?,?,?,?,?,?,?,?,?)").run(id, userId, feature, data.provider, data.model, data.status, now.toISOString(), data.costReservationMicros, data.costRatesJson);
    return id;
  }).immediate();
  if (result instanceof StudyUsageLimitError) throw result;
  return result;
}

export async function recordStudyUsage(userId: string, id: string, usage?: Usage, model?: string, webSearchCalls?: number) {
  const data = { inputTokens: tokens(usage?.inputTokens), outputTokens: tokens(usage?.outputTokens), status: "received", ...(model ? { model: model.slice(0, 191) } : {}) };
  if (isMysqlConfigured()) {
    const reservation = await prisma.studyUsage.findFirst({ where: { id, userId }, select: { costRatesJson: true } });
    const costRatesJson = recordedStudyCostRates(reservation?.costRatesJson || null, webSearchCalls);
    const estimatedCostMicros = estimateStudyCost(costRatesJson, data.inputTokens, data.outputTokens, model);
    await prisma.studyUsage.updateMany({ where: { id, userId, status: "pending" }, data: { ...data, estimatedCostMicros, costRatesJson } });
    // A late response can fill unknown usage without reviving an expired lease.
    const reported = { estimatedCostMicros, inputTokens: data.inputTokens, outputTokens: data.outputTokens, costRatesJson, ...(model ? { model: model.slice(0, 191) } : {}) };
    await prisma.studyUsage.updateMany({ where: { id, userId, status: "interrupted", inputTokens: null, outputTokens: null }, data: reported });
  } else {
    const db = getDb();
    const reservation = db.prepare("SELECT cost_rates_json FROM study_usage WHERE id=? AND user_id=?").get(id,userId) as {cost_rates_json:string|null}|undefined;
    const ratesJson = recordedStudyCostRates(reservation?.cost_rates_json || null, webSearchCalls);
    const estimated = estimateStudyCost(ratesJson, data.inputTokens, data.outputTokens, model);
    db.prepare("UPDATE study_usage SET estimated_cost_micros=?,input_tokens=?,output_tokens=?,cost_rates_json=?,status=CASE WHEN status='pending' THEN 'received' ELSE status END,model=COALESCE(?,model) WHERE id=? AND user_id=? AND (status='pending' OR (status='interrupted' AND input_tokens IS NULL AND output_tokens IS NULL))").run(estimated, data.inputTokens, data.outputTokens, ratesJson, model?.slice(0, 191) || null, id, userId);
  }
}
export async function settleStudyUsage(userId: string, id: string, status: StudyUsageOutcome) {
  if (isMysqlConfigured()) await prisma.studyUsage.updateMany({ where: { id, userId, status: { in: ["pending", "received"] } }, data: { status, finishedAt: new Date() } });
  else getDb().prepare("UPDATE study_usage SET status=?,finished_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=? AND status IN ('pending','received')").run(status, id, userId);
}
/** A settlement outage leaves a visible pending/received record for reconciliation. */
export async function trySettleStudyUsage(userId: string, id: string, status: StudyUsageOutcome) {
  try { await settleStudyUsage(userId, id, status); }
  catch { console.warn("Study usage settlement requires reconciliation"); }
}

export async function recordFailedStudyUsage(userId: string, id: string, error: unknown) {
  if (!(error instanceof AIResponseError)) return;
  try { await recordStudyUsage(userId, id, error.usage, error.model); }
  catch { console.warn("Study failure usage could not be persisted; reservation retained"); }
}

/** Older hosted deployments can still export other data before this additive
 * migration is applied. Null explicitly means the ledger is not available. */
export async function exportStudyUsage(userId: string) {
  if (!isMysqlConfigured()) return getDb().prepare("SELECT * FROM study_usage WHERE user_id=? ORDER BY started_at,id").all(userId);
  try { return await prisma.studyUsage.findMany({ where: { userId }, orderBy: [{ startedAt: "asc" }, { id: "asc" }] }); }
  catch (error) {
    if (error && typeof error === "object" && "code" in error && ["P2021","P2022"].includes(String(error.code))) return null;
    throw error;
  }
}


/** Bounded cleanup records uncertainty; it never replays a provider call or
 * refunds daily attempt limits, since an interrupted request may have cost money. */
export async function reconcileStudyUsage() {
  const cutoff = new Date(Date.now() - STUDY_USAGE_LIMITS.staleMs);
  if (isMysqlConfigured()) {
    const rows = await prisma.studyUsage.findMany({ where: { status: { in: ["pending", "received"] }, startedAt: { lte: cutoff } }, select: { id: true }, orderBy: { startedAt: "asc" }, take: 100 });
    const result = await prisma.studyUsage.updateMany({ where: { id: { in: rows.map(row => row.id) }, status: { in: ["pending", "received"] }, startedAt: { lte: cutoff } }, data: { status: "interrupted", finishedAt: new Date() } });
    return result.count;
  }
  const result = getDb().prepare("UPDATE study_usage SET status='interrupted',finished_at=CURRENT_TIMESTAMP WHERE id IN (SELECT id FROM study_usage WHERE status IN ('pending','received') AND julianday(started_at)<=julianday(?) ORDER BY started_at LIMIT 100) AND status IN ('pending','received')").run(cutoff.toISOString());
  return result.changes;
}
