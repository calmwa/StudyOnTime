import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execute = promisify(execFile);
test("disposable MySQL enforces cross-process usage and cost reservations", { skip: process.env.RUN_STUDY_MYSQL_TESTS !== "1", timeout: 90000 }, async t => {
  const database = new URL(process.env.DATABASE_URL!);
  assert.equal(database.hostname, "127.0.0.1");
  assert.equal(database.pathname, "/study_budget_test");
  Object.assign(process.env, { STUDY_COST_CONTROLS_ENABLED: "true", STUDY_USER_DAILY_USD: "1", STUDY_SITE_DAILY_USD: "1", STUDY_MODEL_RATES_JSON: JSON.stringify({ "openai:fixture": { input: "1", output: "2" } }) });
  const { prisma, ensurePrismaTenantUser } = await import("../../lib/prisma");
  const { quoteStudyCost, StudyCostLimitError } = await import("../../lib/study-cost");
  const { beginStudyUsage, recordStudyUsage, settleStudyUsage, reconcileStudyUsage } = await import("../../lib/study-usage");
  const input = { texts: ["question"], maxOutputTokens: 100 };
  const quote = quoteStudyCost("openai", "fixture", input)!;
  const admit = async (user: string) => {
    const result = await execute(process.execPath, ["--import", "tsx", "tests/fixtures/study-mysql-admission.ts", user], { env: process.env, timeout: 30000 });
    return JSON.parse(result.stdout) as { id?: string; denied?: boolean };
  };
  const reset = async () => {
    await prisma.studyUsage.deleteMany();
    await prisma.studyCostBudget.deleteMany();
  };
  try {
    // This fixture is serial and guarded to the disposable database. Site cost
    // reservations deliberately survive tenant deletion in preceding suites.
    const inheritedBuckets = await prisma.studyCostBudget.count();
    t.diagnostic(`Resetting ${inheritedBuckets} synthetic inherited budget buckets before the isolated admission scenario`);
    await reset();
    await ensurePrismaTenantUser("mysql-a"); await ensurePrismaTenantUser("mysql-b");
    const concurrent = await Promise.all([admit("mysql-a"), admit("mysql-a"), admit("mysql-a")]);
    assert.equal(concurrent.filter(r => r.id).length, 2);
    assert.equal(concurrent.filter(r => r.denied).length, 1);
    assert.equal(await prisma.studyUsage.count(), 2);
    await reset();
    process.env.STUDY_SITE_DAILY_USD = (quote.reservation / 1e6).toFixed(6);
    for (let round = 0; round < 4; round++) {
      const competing = await Promise.all([admit("mysql-a"), admit("mysql-b")]);
      assert.equal(competing.filter(r => r.id).length, 1);
      assert.equal(competing.filter(r => r.denied).length, 1);
      assert.equal(await prisma.studyUsage.count(), 1);
      await reset();
    }
    const race = await Promise.all([admit("mysql-a"), admit("mysql-b")]);
    assert.equal(race.filter(r => r.id).length, 1);
    assert.equal(race.filter(r => r.denied).length, 1);
    assert.equal(await prisma.studyUsage.count(), 1);
    const usage = await prisma.studyUsage.findFirstOrThrow();
    const site = await prisma.studyCostBudget.findFirstOrThrow({ where: { userId: null } });
    assert.equal(site.reservedMicros, quote.reservation);
    // Another owner cannot write the successful attempt's usage.
    await recordStudyUsage(usage.userId === "mysql-a" ? "mysql-b" : "mysql-a", usage.id, { inputTokens: 99, outputTokens: 99 });
    assert.equal((await prisma.studyUsage.findUniqueOrThrow({ where: { id: usage.id } })).inputTokens, null);
    await prisma.studyUsage.update({ where: { id: usage.id }, data: { startedAt: new Date(Date.now() - 660000) } });
    assert.equal(await reconcileStudyUsage(), 1);
    process.env.STUDY_MODEL_RATES_JSON = JSON.stringify({ "openai:fixture": { input: "10", output: "20" } });
    await recordStudyUsage(usage.userId, usage.id, { inputTokens: 100, outputTokens: 20 }, "fixture");
    await settleStudyUsage(usage.userId, usage.id, "succeeded");
    const late = await prisma.studyUsage.findUniqueOrThrow({ where: { id: usage.id } });
    assert.equal(late.status, "interrupted"); assert.equal(late.estimatedCostMicros, 140);
    assert.equal((await prisma.studyCostBudget.findUniqueOrThrow({ where: { id: site.id } })).reservedMicros, quote.reservation);
    await prisma.user.delete({ where: { id: usage.userId } });
    assert.equal(await prisma.studyUsage.count(), 0);
    assert.equal((await prisma.studyCostBudget.findUniqueOrThrow({ where: { id: site.id } })).reservedMicros, quote.reservation);
    await reset();
    await ensurePrismaTenantUser("mysql-a");
    process.env.STUDY_SITE_DAILY_USD = "1"; process.env.STUDY_USER_DAILY_USD = "0.000001";
    await assert.rejects(beginStudyUsage("mysql-a", "answer", "openai", "fixture", input), StudyCostLimitError);
    assert.equal(await prisma.studyUsage.count(), 0);
    assert.equal(await prisma.studyCostBudget.count(), 0, "User denial rolls back site bucket creation");
  } finally { await prisma.$disconnect(); }
});
