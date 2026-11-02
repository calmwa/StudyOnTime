import { getDb } from "./db";
import { isMysqlConfigured, prisma } from "./prisma";

// Shared across all server instances and all AI endpoints for the same account.
// These are request-attempt budgets, not monetary billing or token accounting.
export const REQUEST_BUDGETS = {
  knowledge: { minute: 10, day: 100 },
  ai: { minute: 6, day: 60 },
  canvas: { minute: 3, day: 60 },
  documents: { minute: 10, day: 100 },
  scheduler: { minute: 10, day: 100 },
} as const;
export type BudgetKind = keyof typeof REQUEST_BUDGETS;

export async function consumeRequestBudget(userId: string, kind: BudgetKind, now = Date.now()): Promise<number> {
  const windows = ([['minute', 60_000], ['day', 86_400_000]] as const).map(([name, duration]) => ({
    scope: `${kind}:${name}`, duration, start: Math.floor(now / duration) * duration, limit: REQUEST_BUDGETS[kind][name],
  }));
  if (isMysqlConfigured()) {
    return prisma.$transaction(async tx => {
      let retryAfter = 0;
      // Fixed lock order and per-account keys avoid a global hot row.
      for (const window of windows) {
        await tx.$executeRaw`INSERT INTO request_budgets (user_id, scope, window_start, request_count)
          VALUES (${userId}, ${window.scope}, ${window.start}, 1)
          ON DUPLICATE KEY UPDATE request_count = IF(window_start < ${window.start}, 1, LEAST(request_count + 1, ${window.limit + 1})),
          window_start = GREATEST(window_start, ${window.start})`;
        const rows = await tx.$queryRaw<{ count: number }[]>`SELECT request_count AS count FROM request_budgets WHERE user_id = ${userId} AND scope = ${window.scope}`;
        if (Number(rows[0].count) > window.limit) retryAfter = Math.max(retryAfter, Math.ceil((window.start + window.duration - now) / 1000));
      }
      return retryAfter;
    }, { maxWait: 5_000, timeout: 10_000 });
  }
  const db = getDb();
  return db.transaction(() => {
    let retryAfter = 0;
    for (const window of windows) {
      db.prepare(`INSERT INTO request_budgets (user_id, scope, window_start, request_count) VALUES (?, ?, ?, 1)
        ON CONFLICT(user_id, scope) DO UPDATE SET
        request_count = CASE WHEN window_start < excluded.window_start THEN 1 ELSE MIN(request_count + 1, ?) END,
        window_start = MAX(window_start, excluded.window_start)`).run(userId, window.scope, window.start, window.limit + 1);
      const row = db.prepare('SELECT request_count AS count FROM request_budgets WHERE user_id = ? AND scope = ?').get(userId, window.scope) as { count: number };
      if (row.count > window.limit) retryAfter = Math.max(retryAfter, Math.ceil((window.start + window.duration - now) / 1000));
    }
    return retryAfter;
  })();
}

export async function requestBudgetResponse(userId: string, kind: BudgetKind): Promise<Response | null> {
  const retryAfter = await consumeRequestBudget(userId, kind);
  return retryAfter ? Response.json({ error: "Request limit reached. Please try again later.", retry_after_seconds: retryAfter }, {
    status: 429, headers: { "Retry-After": String(retryAfter), "Cache-Control": "no-store" },
  }) : null;
}
