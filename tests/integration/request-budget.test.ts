import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("request budgets limit bursts, reset windows, isolate users, and bound retained rows", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'copilot-budget-'));
  Object.assign(process.env, { DATABASE_URL: '', NODE_ENV: 'test', SQLITE_PATH: path.join(dir, 'test.sqlite') });
  const { getDb, ensureTenantUser } = await import('../../lib/db');
  const { consumeRequestBudget, requestBudgetResponse } = await import('../../lib/request-budget');
  const db = getDb();
  const now = Math.floor(Date.now() / 86_400_000) * 86_400_000 + 1000;
  try {
    ensureTenantUser('budget-a'); ensureTenantUser('budget-b');
    const burst = await Promise.all(Array.from({ length: 30 }, () => consumeRequestBudget('budget-a', 'ai', now)));
    assert.equal(burst.filter(retry => retry === 0).length, 6);
    assert.equal(await consumeRequestBudget('budget-b', 'ai', now), 0);
    assert.equal(await consumeRequestBudget('budget-a', 'ai', now + 60_000), 0);
    for (let minute = 2; minute < 40; minute++) await consumeRequestBudget('budget-a', 'ai', now + minute * 60_000);
    assert.ok(await consumeRequestBudget('budget-a', 'ai', now + 40 * 60_000) > 60, 'Daily quota must outlast minute-window reset');
    assert.equal(await consumeRequestBudget('budget-a', 'ai', now + 86_400_000), 0);
    assert.equal((db.prepare('SELECT COUNT(*) AS count FROM request_budgets WHERE user_id = ?').get('budget-a') as any).count, 2);
    // 1,000 synthetic tenants test key isolation/storage growth, not production throughput.
    for (let i = 0; i < 1000; i++) {
      const id = `budget-scale-${i}`; ensureTenantUser(id);
      assert.equal(await consumeRequestBudget(id, 'canvas', now), 0);
    }
    ensureTenantUser('budget-http');
    for (let i = 0; i < 3; i++) assert.equal(await requestBudgetResponse('budget-http', 'canvas'), null);
    const denied = await requestBudgetResponse('budget-http', 'canvas');
    assert.equal(denied?.status, 429); assert.ok(Number(denied?.headers.get('Retry-After')) > 0);
    db.prepare('DELETE FROM users WHERE id = ?').run('budget-a');
    assert.equal((db.prepare('SELECT COUNT(*) AS count FROM request_budgets WHERE user_id = ?').get('budget-a') as any).count, 0);
  } finally { db.close(); await rm(dir, { recursive: true, force: true }); }
});
