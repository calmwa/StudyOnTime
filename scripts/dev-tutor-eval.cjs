const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { privateDirectory, toolEnvironment, developerTool } = require('./developer-tooling.cjs');
function evalPlan(root, args, inherited = process.env) {
  if (args.length && !(args.length === 1 && ['--help', '--version'].includes(args[0]))) throw Error('Evaluation defaults to fixed offline fixtures; no model, target or config overrides');
  const tool = developerTool(root, 'evaluation'), directory = privateDirectory(root, 'tutor-contract-eval');
  return { command: process.execPath, args: ['--require', path.join(root, 'scripts/developer-offline.cjs'), tool.entrypoint,
    ...(args.length ? args : ['eval', '--config', path.join(root, 'tooling/evaluation/promptfooconfig.json'), '--no-cache', '--no-write', '--output', path.join(directory, 'latest.json'), '--no-progress-bar', '--max-concurrency', '1'])], cwd: directory, env: toolEnvironment(directory, inherited) };
}
function main() {
  const root = fs.realpathSync(path.resolve(__dirname, '..')), plan = evalPlan(root, process.argv.slice(2));
  if (process.argv.length > 2) {
    const result = spawnSync(plan.command, plan.args, { cwd: plan.cwd, env: plan.env, stdio: 'inherit', timeout: 120000 });
    if (result.error || result.status !== 0) process.exitCode = 1;
    return;
  }
  const directory = fs.mkdtempSync(path.join(plan.cwd, 'run-')), output = path.join(directory, 'results.json'), log = path.join(directory, 'tool.log');
  plan.args[plan.args.indexOf('--output') + 1] = output;
  const fd = fs.openSync(log, 'wx', 0o600);
  let result;
  try { result = spawnSync(plan.command, plan.args, { cwd: plan.cwd, env: plan.env, stdio: ['ignore', fd, fd], timeout: 120000 }); }
  finally { fs.closeSync(fd); }
  const stats = fs.existsSync(output) ? JSON.parse(fs.readFileSync(output, 'utf8')).results?.stats : null;
  const config = JSON.parse(fs.readFileSync(path.join(root, 'tooling/evaluation/promptfooconfig.json'), 'utf8'));
  const expected = config.tests.length * config.prompts.length * config.providers.length;
  const passed = expected > 0 && !result.error && result.status === 0 && stats?.successes === expected && stats.failures === 0 && stats.errors === 0;
  const summary = { status: passed ? 'passed' : 'failed', scope: 'synthetic contract fixtures; not live teaching quality', expected, successes: stats?.successes ?? null, failures: stats?.failures ?? null, errors: stats?.errors ?? null, modelTokenUsage: null, record: path.relative(root, output), log: path.relative(root, log) };
  fs.writeFileSync(path.join(directory, 'summary.json'), JSON.stringify(summary, null, 2), { mode: 0o600 });
  console.log('TUTOR_CONTRACT_EVAL ' + JSON.stringify(summary));
  if (!passed) process.exitCode = 1;
}
module.exports = { evalPlan };
if (require.main === module) { try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; } }
