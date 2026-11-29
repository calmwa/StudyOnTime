const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { privateDirectory, toolEnvironment, developerTool } = require('./developer-tooling.cjs');
const arity = { open: 1, goto: 1, click: 1, fill: 2, type: 1, press: 1, select: 2, check: 1, uncheck: 1, snapshot: 0, find: 1, resize: 2, screenshot: 0, reload: 0, close: 0, console: 0, requests: 0 };
function cliPlan(root, raw, inherited = process.env) {
  const args = [...raw]; let session = 'studyontime';
  if (args[0]?.startsWith('--session=')) session = args.shift().slice('--session='.length);
  if (!/^[a-z0-9-]{1,60}$/.test(session)) throw Error('Choose a bounded developer session name');
  const [command, ...values] = args, help = ['--help', '--version'].includes(command) && values.length === 0;
  if (!help && (!Object.hasOwn(arity, command) || values.length !== arity[command] || values.some(value => value.startsWith('-') || value.length > 8000))) throw Error('Use a supported local browser command; no profile, script, account or configuration overrides');
  if (['open', 'goto'].includes(command)) {
    const url = new URL(values[0]);
    if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(url.hostname) || !['3000', '3100', '3202', '3203'].includes(url.port) || url.username || url.password) throw Error('Developer browser defaults to named loopback fixture ports only');
  }
  if (command === 'resize' && values.some(value => !/^\d{3,4}$/.test(value) || Number(value) < 240 || Number(value) > 3840)) throw Error('Choose bounded browser dimensions');
  const tool = developerTool(root, 'cli'), directory = privateDirectory(root, 'browser-cli', session);
  const config = path.join(directory, 'cli.config.json');
  if (fs.existsSync(config) && fs.lstatSync(config).isSymbolicLink()) throw Error('Browser configuration must stay private');
  fs.writeFileSync(config, JSON.stringify({ browser: { browserName: 'chromium', isolated: true,
    launchOptions: { executablePath: require(path.join(root, 'node_modules/@playwright/test')).chromium.executablePath(), headless: true }, contextOptions: { viewport: { width: 1440, height: 1000 } } }, outputDir: directory }), { mode: 0o600 });
  return { command: process.execPath, args: [tool.entrypoint, ...(help ? args : [`-s=${session}`, ...args, ...(command === 'open' ? ['--config', config, '--idle-timeout', '120000'] : [])])], cwd: directory, env: toolEnvironment(directory, inherited) };
}
function main() {
  const plan = cliPlan(fs.realpathSync(path.resolve(__dirname, '..')), process.argv.slice(2));
  const result = spawnSync(plan.command, plan.args, { cwd: plan.cwd, env: plan.env, stdio: 'inherit', timeout: 45000 });
  if (result.error || result.status !== 0) process.exitCode = 1;
}
module.exports = { cliPlan };
if (require.main === module) { try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; } }
