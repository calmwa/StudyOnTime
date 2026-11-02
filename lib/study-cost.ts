import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import type Database from "better-sqlite3";

const MAX_MICROS = 1_000_000_000;
export class StudyCostConfigurationError extends Error {
  constructor() { super("Study Buddy's operating budget is not configured for this model. Original course materials remain available."); }
}
export class StudyCostLimitError extends Error {
  constructor(readonly retryAfter: number) { super("Study Buddy's daily operating budget is reached. Please try again after the daily reset."); }
}
export interface StudyCostInput { texts: string[]; maxOutputTokens: number; }
interface Rates { model: string; input: number; output: number; }
export interface StudyCostQuote { reservation: number; rates: Rates; userLimit: number; siteLimit: number; }
export function studyCostEnabled() { return process.env.NODE_ENV === "production" || process.env.STUDY_COST_CONTROLS_ENABLED === "true"; }
/** Decimal USD to integer microdollars; no floating-point budget comparisons. */
function dollars(value: unknown, allowZero = false): number {
  const text = typeof value === "number" ? String(value) : value;
  if (typeof text !== "string" || !/^\d{1,4}(\.\d{1,6})?$/.test(text)) throw new StudyCostConfigurationError();
  const [whole, fraction = ""] = text.split(".");
  const micros = Number(whole) * 1_000_000 + Number(fraction.padEnd(6,"0"));
  if (micros > MAX_MICROS || micros < (allowZero ? 0 : 1)) throw new StudyCostConfigurationError();
  return micros;
}
function cost(input: number, output: number, rates: Rates) {
  const value = (BigInt(input) * BigInt(rates.input) + BigInt(output) * BigInt(rates.output) + 999999n) / 1000000n;
  if (value > BigInt(MAX_MICROS)) throw new StudyCostConfigurationError();
  return Number(value);
}
export function quoteStudyCost(provider: string, model: string | undefined, input?: StudyCostInput): StudyCostQuote | null {
  if (!studyCostEnabled()) return null;
  if (provider !== "openai" || !model || !input || !input.texts.length || input.texts.length > 32 || !Number.isInteger(input.maxOutputTokens) || input.maxOutputTokens < 0 || input.maxOutputTokens > 4096) throw new StudyCostConfigurationError();
  let configured;
  try { configured = JSON.parse(process.env.STUDY_MODEL_RATES_JSON || "{}"); } catch { throw new StudyCostConfigurationError(); }
  const entry = configured?.[`openai:${model}`];
  const rates = { model, input: dollars(entry?.input), output: dollars(entry?.output, input.maxOutputTokens === 0) };
  // Current text-only calls: UTF-8 bytes plus a generous framing allowance.
  // This is a conservative reservation estimate, not an exact tokenizer count.
  const bytes = Buffer.byteLength(JSON.stringify(input.texts), "utf8");
  if (bytes > 400_000) throw new StudyCostConfigurationError();
  return { reservation: Math.max(1, cost(bytes + 4096, input.maxOutputTokens, rates)), rates,
    userLimit: dollars(process.env.STUDY_USER_DAILY_USD), siteLimit: dollars(process.env.STUDY_SITE_DAILY_USD) };
}
export function estimateStudyCost(ratesJson: string | null, input: number | null, output: number | null, model?: string): number | null {
  if (!ratesJson || input === null || output === null) return null;
  try { const rates = JSON.parse(ratesJson) as Rates; return model && model !== rates.model ? null : cost(input, output, rates); }
  catch { return null; }
}
function buckets(userId: string, day: Date, quote: StudyCostQuote) {
  const date = day.toISOString().slice(0,10);
  return [{ id: `${date}:site`, userId: null, limit: quote.siteLimit }, { id: `${date}:user:${createHash("sha256").update(userId).digest("hex")}`, userId, limit: quote.userLimit }];
}
const denied = (day: Date) => new StudyCostLimitError(Math.max(1, Math.ceil((day.getTime() + 86400000 - Date.now()) / 1000)));
/** Called inside the same transaction as usage admission. Reservations remain
 * held for the UTC day even after failures or account deletion (site aggregate).
 * This intentionally favors under-spending over returning uncertain allowances. */
export async function reserveStudyCostMysql(tx: Prisma.TransactionClient, userId: string, day: Date, quote: StudyCostQuote) {
  const targets = buckets(userId, day, quote);
  for (const target of targets) {
    await tx.$executeRaw`INSERT INTO study_cost_budgets (id,user_id,day,reserved_micros) VALUES (${target.id},${target.userId},${day},0) ON DUPLICATE KEY UPDATE id=id`;
    const rows = await tx.$queryRaw<{ reserved: number }[]>`SELECT reserved_micros AS reserved FROM study_cost_budgets WHERE id=${target.id} FOR UPDATE`;
    if (Number(rows[0].reserved) + quote.reservation > target.limit) throw denied(day);
  }
  for (const target of targets) await tx.studyCostBudget.update({ where: { id: target.id }, data: { reservedMicros: { increment: quote.reservation } } });
}
export function reserveStudyCostSqlite(db: Database.Database, userId: string, day: Date, quote: StudyCostQuote) {
  const targets = buckets(userId, day, quote);
  for (const target of targets) {
    db.prepare("INSERT OR IGNORE INTO study_cost_budgets(id,user_id,day,reserved_micros) VALUES (?,?,?,0)").run(target.id,target.userId,day.toISOString());
    const row = db.prepare("SELECT reserved_micros AS reserved FROM study_cost_budgets WHERE id=?").get(target.id) as {reserved:number};
    if (row.reserved + quote.reservation > target.limit) throw denied(day);
  }
  for (const target of targets) db.prepare("UPDATE study_cost_budgets SET reserved_micros=reserved_micros+? WHERE id=?").run(quote.reservation,target.id);
}
