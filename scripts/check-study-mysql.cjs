/** Disposable MySQL only. Never reads application env files or accepts a DB URL. */
const { spawnSync } = require('node:child_process');
const { mkdtempSync, cpSync, rmSync, existsSync, writeFileSync } = require('node:fs');
const { tmpdir, homedir } = require('node:os');
const path = require('node:path');
const { randomUUID, randomBytes } = require('node:crypto');
const args = process.argv.slice(2);
if (args.length && (args.length !== 1 || !['--canvas', '--legacy'].includes(args[0]))) {
  console.error('Usage: check-study-mysql.cjs [--canvas|--legacy]. Only disposable databases are supported.');
  process.exit(1);
}
const canvasOnly = args[0] === '--canvas';
const legacyOnly = args[0] === '--legacy';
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
  // Canvas selection uses the shared study adapter switch; its schema-repair
  // case additionally requires the Canvas-only opt-in. Never enable legacy
  // tests in either suite, or run schema-altering checks in parallel.
  const testEnv = { ...env, NODE_ENV: 'test', DATABASE_URL: `mysql://root:${password}@${binding}/study_budget_test?connection_limit=4`,
    ...(legacyOnly ? { RUN_MYSQL_TESTS: '1' } : { RUN_STUDY_MYSQL_TESTS: '1', ...(canvasOnly ? { RUN_MYSQL_SYNC_TESTS: '1' } : {}) }) };
  // Copy schema/history outside repo so Prisma cannot discover a project .env.
  cpSync(path.join(root, 'prisma/migrations'), path.join(temporary, 'prisma/migrations'), { recursive: true });
  cpSync(path.join(root, 'prisma/schema.prisma'), path.join(temporary, 'prisma/schema.prisma'));
  const prisma = path.join(root, 'node_modules/prisma/build/index.js');
  const migration = '20261226020000_canvas_participation';
  const fixtureSql = sql => run(docker, ['exec', '--env', 'MYSQL_PWD', name, 'mysql', '-uroot', '-N', 'study_budget_test', '-e', sql], { env: { ...env, MYSQL_PWD: password } });
  if (canvasOnly) {
    // Exercise an existing account across the additive migration, in the disposable copy only.
    const migrations = path.join(temporary, 'prisma/migrations');
    rmSync(path.join(migrations, migration), { recursive: true });
    run(process.execPath, [prisma, 'migrate', 'deploy', '--schema', path.join(temporary, 'prisma/schema.prisma')], { env: testEnv });
    fixtureSql("INSERT INTO users (id,email) VALUES ('legacy-owner','legacy@example.invalid'); INSERT INTO courses (id,user_id,canvas_id,code,name,current_grade,is_hidden) VALUES ('legacy-class','legacy-owner',42,'LEG','Legacy',87,1)");
    cpSync(path.join(root, 'prisma/migrations', migration), path.join(migrations, migration), { recursive: true });
  }
  for (const command of ['deploy', 'deploy', 'status']) {
    run(process.execPath, [prisma, 'migrate', command, '--schema', path.join(temporary, 'prisma/schema.prisma')], { env: testEnv });
  }
  if (canvasOnly && fixtureSql("SELECT COUNT(*) FROM courses WHERE id='legacy-class' AND is_hidden=1 AND current_grade=87 AND canvas_participation IS NULL") !== '1') {
    throw new Error("Existing course changed during participation migration");
  }
  console.log('Migration history applied; repeat deploy and status passed. Running isolated checks.');
  const suites = legacyOnly ? ['tests/integration/workflows.test.ts']
    : canvasOnly ? ['tests/integration/canvas-mysql-isolation.test.ts', 'tests/integration/canvas-selected-course.test.ts']
      : ['tests/integration/study-mysql.test.ts', 'tests/integration/study-import-manifest.test.ts', 'tests/integration/academic-context.test.ts', 'tests/integration/assignment-file-links.test.ts', 'tests/integration/knowledge-mirror.test.ts', 'tests/integration/knowledge-mirror-windows.test.ts', 'tests/integration/knowledge-mirror-recovery.test.ts', 'tests/integration/knowledge-mirror-profile.test.ts', 'tests/integration/study-research.test.ts', 'tests/integration/study-source-retention.test.ts', 'tests/integration/study-checklist.test.ts', 'tests/integration/study-upload.test.ts', 'tests/integration/study-answer-reliability.test.ts', 'tests/integration/account-worker-lifecycle.test.ts', 'tests/integration/student-learning-context.test.ts', 'tests/integration/student-learning-tutoring.test.ts', 'tests/integration/practice-work.test.ts', 'tests/integration/study-preferences.test.ts', 'tests/integration/student-memory.test.ts', 'tests/integration/academic-evidence.test.ts', 'tests/integration/practice-lifecycle.test.ts'];
  run(process.execPath, ['--import', 'tsx', '--test', '--test-concurrency=1', ...suites], { cwd: root, env: testEnv, stdio: 'inherit' });
  if (!canvasOnly && !legacyOnly) {
    console.log('Verifying backup and restore of synthetic records in a second disposable database.');
    run(docker, ['exec', '--env', 'MYSQL_PWD', name, 'mysql', '-uroot', 'study_budget_test', '-e', "INSERT INTO users(id,email) VALUES ('restore-probe','restore-probe@example.invalid'); INSERT INTO courses(id,user_id,code,name) VALUES ('restore-course','restore-probe','QA','Restore fixture'); INSERT INTO course_study_sessions(id,user_id,course_id,messages_json,sources_json) VALUES ('restore-session','restore-probe','restore-course','[]','[]');"], { env: { ...env, MYSQL_PWD: password } });
    const dump = run(docker, ['exec', '--env', 'MYSQL_PWD', name, 'mysqldump', '-uroot', '--single-transaction', '--no-tablespaces', '--set-gtid-purged=OFF', 'study_budget_test'], { env: { ...env, MYSQL_PWD: password } });
    writeFileSync(path.join(temporary, 'synthetic-backup.sql'), dump, { mode: 0o600, flag: 'wx' });
    run(docker, ['exec', '--env', 'MYSQL_PWD', name, 'mysql', '-uroot', '-e', 'CREATE DATABASE study_restore_test'], { env: { ...env, MYSQL_PWD: password } });
    run(docker, ['exec', '-i', '--env', 'MYSQL_PWD', name, 'mysql', '-uroot', 'study_restore_test'], { env: { ...env, MYSQL_PWD: password }, input: dump });
    const restored = run(docker, ['exec', '--env', 'MYSQL_PWD', name, 'mysql', '-uroot', '-N', 'study_restore_test', '-e', "SELECT COUNT(*) FROM users WHERE id='restore-probe'; SELECT COUNT(*) FROM course_study_sessions WHERE id='restore-session' AND messages_json='[]' AND sources_json='[]'; SELECT COUNT(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL;"], { env: { ...env, MYSQL_PWD: password } }).split(/\s+/).map(Number);
    const expectedMigrations = require('node:fs').readdirSync(path.join(root,'prisma/migrations')).filter(name=>/^\d{14}_/.test(name)).length;
    if (restored[0] !== 1 || restored[1] !== 1 || restored[2] !== expectedMigrations) throw new Error('Synthetic backup restore verification failed');
    console.log('PASS: synthetic backup restored account, saved course session and complete migration history. Provider backup retention remains an external check.');
  } else if (canvasOnly) console.log('PASS: Canvas synchronization, missing-schema recovery, selection, grades, deadlines, tenant isolation and failed-import preservation. No working account database was used.');
  else console.log('PASS: legacy MySQL onboarding, workflows, account isolation, storage, export/deletion and jobs. No working account database was used.');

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
