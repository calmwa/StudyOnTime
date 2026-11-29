/** Developer-only stdio server. Never load app env, data, accounts or a profile. */
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
function browserPlan(root, inherited = process.env) {
  const metadata = JSON.parse(fs.readFileSync(path.join(root, '.codex/developer-tools.json'), 'utf8')).browser;
  const installation = path.join(root, '.local-test/developer-tools/playwright-mcp/node_modules/@playwright/mcp');
  if (JSON.parse(fs.readFileSync(path.join(installation, 'package.json'), 'utf8')).version !== metadata.version) throw Error('Run npm run setup:developer-browser to install the pinned tool');
  const executable = require(path.join(root, 'node_modules/@playwright/test')).chromium.executablePath();
  if (!fs.existsSync(executable)) throw Error('Install the project Playwright Chromium browser first');
  const output = path.join(root, '.local-test/browser-mcp');
  fs.mkdirSync(output, { recursive: true, mode: 0o700 });
  if (fs.realpathSync(output) !== path.join(fs.realpathSync(root), '.local-test/browser-mcp')) throw Error('Browser output must stay in the project private directory');
  const env = Object.fromEntries(['HOME','PATH','TMPDIR','SystemRoot','WINDIR'].filter(key => inherited[key]).map(key => [key,inherited[key]]));
  const origins = [3000,3100,3202,3203].flatMap(port => [`http://127.0.0.1:${port}`,`http://localhost:${port}`]).join(';');
  return { command: process.execPath, args: [path.join(installation,'cli.js'),'--headless','--isolated','--ignore-roots','--executable-path',executable,'--output-dir',output,'--allowed-origins',origins], cwd: output, env };
}
function main() {
  if (process.argv.length !== 2) throw Error('Developer browser accepts no overrides');
  const plan = browserPlan(path.resolve(__dirname,'..'));
  const child = spawn(plan.command, plan.args, { cwd: plan.cwd, env: plan.env, stdio: 'inherit' });
  for (const signal of ['SIGINT','SIGTERM']) process.on(signal, () => child.kill(signal));
  child.on('error', () => { console.error('Developer browser could not start'); process.exitCode = 1; });
  child.on('exit', code => { process.exitCode = code ?? 1; });
}
module.exports = { browserPlan };
if (require.main === module) { try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; } }
