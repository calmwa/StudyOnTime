// Opt-in live development-instance test. Creates and removes two disposable users.
const { loadEnvConfig } = require("@next/env");
const { chromium } = require("@playwright/test");
const { createClerkClient } = require("@clerk/backend");
const { randomUUID, randomBytes } = require("node:crypto");
const assert = require("node:assert/strict");
const { createDatabaseClient } = require("../lib/mysql-config.cjs");

async function main() {
  loadEnvConfig(process.cwd(), !process.argv.includes("--production"));
  const base = process.env.CLERK_TEST_BASE_URL || "http://localhost:3000";
  if (!['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error("Run this check against a loopback development server.");
  if (!process.env.CLERK_SECRET_KEY?.startsWith("sk_test_") || !process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith("pk_test_")) throw new Error("This test requires development Clerk keys.");
  if (process.env.AUTH_DEV_USER_ID || !process.env.DATABASE_URL?.startsWith("mysql://")) throw new Error("Clear AUTH_DEV_USER_ID and configure MySQL first.");
  assert.equal((await fetch(`${base}/api/courses`, { signal: AbortSignal.timeout(30_000) })).status, 401, "Signed-out API must reject access");
  const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
  assert.equal((await clerk.instance.get()).environmentType, "development");
  const testing = await clerk.testingTokens.createTestingToken();
  const domain = Buffer.from(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY.split('_').slice(2).join('_'), 'base64').toString().replace(/\$$/, '');
  const environmentResponse = await fetch(`https://${domain}/v1/environment`, { signal: AbortSignal.timeout(15_000) });
  if (!environmentResponse.ok) throw new Error('Cannot read development authentication settings');
  const environment = await environmentResponse.json();
  const attributes = (environment.response?.user_settings || environment.user_settings)?.attributes || {};
  const prisma = createDatabaseClient();
  const browser = await chromium.launch({ headless: true });
  const users = [], pages = [], serverErrors = [];
  let stage = "creating test users";
  try {
    for (let i = 0; i < 2; i++) {
      const user = await clerk.users.createUser({
        emailAddress: [`copilot-${randomUUID()}+clerk_test@example.com`],
        ...(attributes.password?.enabled ? { password: randomBytes(32).toString('base64url') } : {}),
        ...(attributes.username?.enabled ? { username: `copilot_${randomBytes(10).toString('hex')}` } : {}),
        ...(attributes.first_name?.enabled ? { firstName: "Copilot" } : {}),
        ...(attributes.last_name?.enabled ? { lastName: "Test" } : {}),
        privateMetadata: { purpose: "automated-local-verification" },
      });
      users.push(user.id);
      const context = await browser.newContext();
      await context.route(`https://${domain}/v1/**`, async route => {
        const url = new URL(route.request().url());
        url.searchParams.set('__clerk_testing_token', testing.token);
        await route.continue({ url: url.toString() });
      });
      const page = await context.newPage(); pages.push(page);
      page.on('response', response => {
        if (response.url().startsWith(`${base}/api/`) && response.status() >= 500) serverErrors.push(response.status());
      });
      stage = "loading Clerk sign-in widget";
      await page.goto(`${base}/sign-in`);
      await page.waitForFunction(() => window.Clerk?.loaded, { timeout: 30_000 });
      await page.locator('.cl-signIn-root').waitFor({ timeout: 15_000 });
      stage = "creating a genuine Clerk session";
      const ticket = await clerk.signInTokens.createSignInToken({ userId: user.id, expiresInSeconds: 60 });
      const attempt = await page.evaluate(async value => {
        try {
          const result = await window.Clerk.client.signIn.create({ strategy: 'ticket', ticket: value });
          if (result.status === 'complete') await window.Clerk.setActive({ session: result.createdSessionId });
          return { status: result.status, codes: [] };
        } catch (error) { return { status: 'error', codes: error.errors?.map(item => item.code) || [] }; }
      }, ticket.token);
      if (attempt.status !== 'complete') {
        console.error('Clerk sign-in result:', attempt.status, attempt.codes.filter(code => /^[a-z_]+$/.test(code)).join(','));
        throw new Error('Sign-in did not complete');
      }
      await page.goto(base);
      await page.waitForFunction(() => Boolean(window.Clerk?.session));
    }
    const api = (page, path, method = 'GET', body) => page.evaluate(async ({ path, method, body }) => {
      const r = await fetch(path, { method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: r.status, body: await r.json() };
    }, { path, method, body });
    stage = "checking authenticated MySQL data and tenant isolation";
    for (const page of pages) {
      const response = await api(page, '/api/courses');
      assert.equal(response.status, 200);
      assert.equal(response.body.courses.length, 0);
    }
    const courseId = `clerk-test-${randomUUID()}`;
    await prisma.course.create({ data: { id: courseId, userId: users[0], code: 'QA', name: 'Clerk isolation fixture' } });
    const created = await api(pages[0], '/api/tasks', 'POST', { course_id: courseId, title: 'Private task', planned_minutes: 25 });
    assert.equal(created.status, 200);
    assert.equal((await api(pages[1], '/api/tasks', 'POST', { course_id: courseId, title: 'Forbidden task' })).status, 404);
    assert.equal((await api(pages[1], '/api/tasks', 'PATCH', { id: created.body.id, is_completed: true })).status, 404);
    assert.equal((await api(pages[1], '/api/courses')).body.courses.length, 0);
    assert.equal((await api(pages[0], '/api/courses')).body.courses.length, 1);
    stage = "checking sign-out";
    for (const page of pages) {
      await page.evaluate(() => window.Clerk.signOut());
      assert.equal((await api(page, '/api/courses')).status, 401);
    }
    assert.equal(serverErrors.length, 0, 'Dashboard API requests must not fail during first sign-in');
    console.log('PASS: Clerk widget, two real development sessions, authenticated MySQL saves, cross-user rejection, and sign-out.');
    console.log('Ticket sign-in does not verify delivery of real email/SMS, social login, or production-domain configuration.');
  } catch (error) {
    // Do not print SDK/browser request details, which can contain tickets or tokens.
    console.error(`Clerk browser verification failed while ${stage} (${error.status || error.code || error.name || 'unknown'}).`);
    if (Array.isArray(error.errors)) console.error('Clerk validation codes:', error.errors.map(item => [item.code, item.meta?.paramName].filter(value => typeof value === 'string' && /^[a-z_]+$/.test(value)).join(':')).join(', '));
    process.exitCode = 1;
  } finally {
    await browser.close();
    let cleaned = true;
    for (const id of users) {
      try { await clerk.users.deleteUser(id); } catch { cleaned = false; }
      try { await prisma.user.deleteMany({ where: { id } }); } catch { cleaned = false; }
    }
    await prisma.$disconnect();
    if (!cleaned) { console.error('Test cleanup incomplete. Inspect development users tagged automated-local-verification.'); process.exitCode = 1; }
    else console.log('Disposable Clerk users and application records removed.');
  }
}
main().catch(error => { console.error(`Clerk browser preflight failed (${error.status || error.code || error.name || 'unknown'}). Start the development server and run check:clerk first.`); process.exitCode = 1; });
