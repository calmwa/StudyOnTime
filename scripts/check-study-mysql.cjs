/** Disposable MySQL only. Never reads application env files or accepts a DB URL. */
const { spawnSync } = require('node:child_process');
const { mkdtempSync, cpSync, rmSync, existsSync } = require('node:fs');
const { tmpdir, homedir } = require('node:os');
const path = require('node:path');
const { randomUUID, randomBytes } = require('node:crypto');
const root = path.resolve(__dirname, '..');
const docker = existsSync(path.join(homedir(), '.docker/bin/docker')) ? path.join(homedir(), '.docker/bin/docker') : 'docker';
const name = `study-mysql-${randomUUID()}`;
const password = randomBytes(24).toString('hex');
const temporary = mkdtempSync(path.join(tmpdir(), 'study-mysql-'));
// Allowlist prevents inherited production/service credentials reaching tests.
const env = Object.fromEntries(['PATH', 'HOME', 'TMPDIR', 'DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_CONFIG'].filter(k => process.env[k]).map(k => [k, process.env[k]]));
function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: temporary, env, encoding: 'utf8', timeout: 120000, ...options });
  if (result.error || result.status !== 0) throw new Error(`${path.basename(command)} failed: ${(result.error?.message || result.stderr || result.stdout || '').replaceAll(password, '[redacted]')}`);
  return result.stdout?.trim();
}
let created = false;
try {
  try { run(docker, ['info', '--format', '{{.ServerVersion}}'], { timeout: 10000 }); }
  catch { throw new Error('Docker engine unavailable. Start Docker Desktop, then rerun npm run check:study:mysql. No database was contacted.'); }
  console.log('Starting disposable MySQL 8.4 on a loopback-only random port.');
  // No bind mounts or persistent volumes; -v in cleanup removes anonymous data.
  created = true;
  run(docker, ['run', '--detach', '--name', name, '--publish', '127.0.0.1::3306', '--env', 'MYSQL_ROOT_PASSWORD', '--env', 'MYSQL_DATABASE=study_budget_test', 'mysql:8.4'], { env: { ...env, MYSQL_ROOT_PASSWORD: password }, timeout: 300000 });
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    const probe = spawnSync(docker, ['exec', '--env', 'MYSQL_PWD', name, 'mysql', '-uroot', '-e', 'SELECT 1'], { env: { ...env, MYSQL_PWD: password }, stdio: 'ignore', timeout: 3000 });
    if (probe.status === 0) { ready = true; break; }
    if (attempt % 10 === 0) console.log('Waiting for disposable MySQL to initialize...');
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
  }
  if (!ready) throw new Error('Disposable MySQL did not become ready.');
  const binding = run(docker, ['port', name, '3306/tcp']);
  if (!/^127\.0\.0\.1:\d+$/.test(binding)) throw new Error('Refusing unexpected database port binding.');
  const testEnv = { ...env, NODE_ENV: 'test', DATABASE_URL: `mysql://root:${password}@${binding}/study_budget_test?connection_limit=4`, RUN_STUDY_MYSQL_TESTS: '1' };
  // Copy schema/history outside repo so Prisma cannot discover a project .env.
  cpSync(path.join(root, 'prisma/migrations'), path.join(temporary, 'prisma/migrations'), { recursive: true });
  cpSync(path.join(root, 'prisma/schema.prisma'), path.join(temporary, 'prisma/schema.prisma'));
  const prisma = path.join(root, 'node_modules/prisma/build/index.js');
  for (const command of ['deploy', 'deploy', 'status']) {
    run(process.execPath, [prisma, 'migrate', command, '--schema', path.join(temporary, 'prisma/schema.prisma')], { env: testEnv });
  }
  console.log('Migration history applied; repeat deploy and status passed. Running concurrency checks.');
  run(process.execPath, ['--import', 'tsx', '--test', '--test-concurrency=1', 'tests/integration/study-mysql.test.ts', 'tests/integration/study-import-manifest.test.ts', 'tests/integration/academic-context.test.ts', 'tests/integration/assignment-file-links.test.ts', 'tests/integration/knowledge-mirror.test.ts', 'tests/integration/knowledge-mirror-windows.test.ts'], { cwd: root, env: testEnv, stdio: 'inherit' });
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (created) {
    const cleanup = spawnSync(docker, ['rm', '--force', '--volumes', name], { env, stdio: 'ignore', timeout: 30000 });
    if (cleanup.status !== 0) { console.error(`Could not remove disposable container ${name}; remove it manually.`); process.exitCode = 1; }
  }
  rmSync(temporary, { recursive: true, force: true });
}
