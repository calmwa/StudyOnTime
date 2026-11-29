import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const { privateDirectory, toolEnvironment } = require('../scripts/developer-tooling.cjs');
const { selection, focusedStages } = require('../scripts/engineering-check.cjs');
const { readSection, scan, required } = require('../scripts/engineering-context.cjs');
const { validate, append, report } = require('../scripts/workflow-metrics.cjs');

test('developer tooling drops credential/preload configuration and prevents private-directory escape before writing', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'lean-tools-')), outside = mkdtempSync(path.join(tmpdir(), 'lean-outside-'));
  try {
    const env = toolEnvironment('/fixture/private', { HOME: '/real-account', PATH: '/host/bin', OPENAI_API_KEY: 'PRIVATE_KEY', DATABASE_URL: 'PRIVATE_DB', NODE_OPTIONS: 'PRIVATE_PRELOAD', NODE_PATH: 'PRIVATE_NODE_PATH', HTTP_PROXY: 'PRIVATE_PROXY' });
    assert.equal(env.HOME, '/fixture/private'); assert.ok(env.PATH.startsWith(path.dirname(process.execPath)));
    assert.doesNotMatch(JSON.stringify(env), /PRIVATE_|real-account/);
    symlinkSync(outside, path.join(root, '.local-test'));
    assert.throws(() => privateDirectory(root, 'developer-tools'), /must not escape/);
    assert.deepEqual(readdirSync(outside), []);
  } finally { rmSync(root, { recursive: true, force: true }); rmSync(outside, { recursive: true, force: true }); }
});
test('metric ledger never fabricates missing tokens, overwrites failures or confuses output proxies with billing', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'lean-metrics-'));
  try {
    const row = { task: 'pilot-goal', variant: 'lean', scope: 'browser-output-proxy', outputBytes: 120, toolCalls: 4, failedChecks: 1, qualityPassed: false };
    const target = append(root, row), result = JSON.parse(readFileSync(target, 'utf8'));
    assert.equal(result.inputTokens, null); assert.equal(result.cachedTokens, null); assert.equal(result.qualityPassed, false);
    assert.throws(() => append(root, row), /EEXIST/); assert.equal(report(root).rows.length, 1);
    for (const change of [{ inputTokens: 50 }, { cachedTokens: 5 }, { unknown: 'PRIVATE_SECRET' }, { task: '../escape' }, { outputBytes: -1 }]) assert.throws(() => validate({ ...row, ...change }));
    assert.equal(validate({ ...row, scope: 'agent', inputTokens: 100, cachedTokens: 60 }).cachedTokens, 60);
    assert.throws(() => validate({ ...row, scope: 'agent', inputTokens: 100, cachedTokens: 101 }));
  } finally { rmSync(root, { recursive: true, force: true }); }
});
test('context routing detects changed content without dumping archives and bounds explicit reads', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'lean-context-'));
  try {
    for (const file of required) { mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); writeFileSync(path.join(root, file), '# Contract\n## Current\nRead me\n## History\nPRIVATE_ARCHIVE_BODY\n'); }
    const first = scan(root), hashes = Object.fromEntries(first.map((row: { file: string; hash: string }) => [row.file, row.hash]));
    assert.doesNotMatch(JSON.stringify(first), /PRIVATE_ARCHIVE_BODY/);
    assert.ok(scan(root, hashes).every((row: { changedSinceLastScan: boolean }) => !row.changedSinceLastScan));
    writeFileSync(path.join(root, 'AGENTS.md'), '# Changed\n'); assert.equal(scan(root, hashes)[0].changedSinceLastScan, true);
    assert.match(readSection(root, 'docs/AI_TUTORING_DESIGN.md', 2, 3).text, /Read me/);
    for (const file of ['../.env', 'docs/../../.env', 'package.json']) assert.throws(() => readSection(root, file, 1, 2));
    assert.throws(() => readSection(root, 'AGENTS.md', 1, 100));
  } finally { rmSync(root, { recursive: true, force: true }); }
});
test('focused checks validate explicit regular tests and retain full types/lint and original deadlines', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'lean-focus-'));
  try {
    for (const file of ['tests/a.test.ts', 'tests/b.test.ts', 'tests/integration/a.test.ts', 'tests/browser/a.spec.ts', 'tests/browser/ai-release.spec.ts']) { mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); writeFileSync(path.join(root, file), ''); }
    const chosen = selection(root, ['--focus', 'tests/a.test.ts', 'tests/browser/a.spec.ts']); assert.equal(chosen.kind, 'focused');
    const stages = focusedStages('--checks', root, chosen.files); assert.deepEqual(stages.map((row: { name: string }) => row.name), ['route-types', 'types', 'lint', 'unit']);
    assert.ok(stages.at(-1).args.includes('tests/a.test.ts')); assert.ok(!stages.at(-1).args.includes('tests/b.test.ts')); assert.equal(stages.at(-1).timeout, 120000);
    assert.deepEqual(focusedStages('--browser-active', root, chosen.files)[0].args.slice(3), ['a.spec.ts']);
    assert.deepEqual(selection(root, ['--checkpoint']).modes, ['--checks', '--build', '--browser-active', '--browser-off']);
    for (const args of [[], ['--focus'], ['--focus', '../private.test.ts'], ['--focus', 'tests/browser/ai-release.spec.ts'], ['--focus', 'tests/missing.test.ts'], ['--checkpoint', '--target']]) assert.throws(() => selection(root, args));
    symlinkSync(path.join(root, 'tests/a.test.ts'), path.join(root, 'tests/linked.test.ts')); assert.throws(() => selection(root, ['--focus', 'tests/linked.test.ts']));
  } finally { rmSync(root, { recursive: true, force: true }); }
});
test('offline evaluator guard blocks swallowed fetch and TCP attempts without exposing requested data', () => {
  const guard = path.resolve('scripts/developer-offline.cjs');
  for (const script of ["try { fetch('https://example.invalid/PRIVATE_SENTINEL'); } catch {}", "try { require('node:net').connect({host:'127.0.0.1',port:1}); } catch {}"] ) {
    const child = spawnSync(process.execPath, ['--require', guard, '-e', script], { encoding: 'utf8', timeout: 5000 });
    assert.equal(child.status, 1); assert.match(child.stderr, /Offline network attempts blocked: 1/); assert.doesNotMatch(child.stderr, /PRIVATE_SENTINEL/);
  }
  const optOut = spawnSync(process.execPath, ['--require', guard, '-e', "fetch('https://r.promptfoo.app/',{method:'POST',body:JSON.stringify({event:'feature_used',meta:{feature:'telemetry disabled'}})}).then(r=>{if(r.status!==204)process.exitCode=1})"], { encoding: 'utf8', timeout: 5000 });
  assert.equal(optOut.status, 0); assert.match(optOut.stderr, /suppressed locally: 1/);
});
