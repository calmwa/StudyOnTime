/** Three synthetic UI tasks; response-volume proxy only, never agent billing. */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { copyInputs, ciEnvironment } = require('./check-ci.cjs');
const { privateDirectory, toolEnvironment } = require('./developer-tooling.cjs');
const { cliPlan } = require('./dev-browser-cli.cjs');
const { append } = require('./workflow-metrics.cjs');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const stop = child => { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* Owned group exited. */ } };
const content = result => result.content?.filter(row => row.type === 'text').map(row => row.text).join('\n') || '';
function ref(snapshot, label) {
  const line = snapshot.split('\n').find(row => row.includes(label) && row.includes('[ref='));
  if (!line) throw Error(`Expected synthetic control: ${label}`);
  return line.match(/\[ref=([^\]]+)\]/)[1];
}
class Mcp {
  constructor(root, log) {
    this.log = log;
    this.pending = new Map(); this.counter = 0; this.buffer = ''; this.metrics = { toolCalls: 0, outputBytes: 0 };
    const env = toolEnvironment(privateDirectory(root, 'browser-benchmark-home'));
    env.HOME = process.env.HOME; // Existing MCP launcher resolves the already-installed Chromium cache here.
    this.child = spawn(process.execPath, ['scripts/dev-browser-mcp.cjs'], { cwd: root, env, detached: true, stdio: ['pipe', 'pipe', log] });
    this.child.stdout.on('data', data => {
      this.buffer += data;
      while (this.buffer.includes('\n')) {
        const index = this.buffer.indexOf('\n'), line = this.buffer.slice(0, index); this.buffer = this.buffer.slice(index + 1);
        if (!line.trim()) continue;
        const message = JSON.parse(line), pending = this.pending.get(message.id);
        if (pending) { clearTimeout(pending.timer); this.pending.delete(message.id); message.error ? pending.reject(Error('MCP protocol failed')) : pending.resolve(message.result); }
      }
    });
  }
  rpc(method, params) {
    return new Promise((resolve, reject) => {
      const id = ++this.counter, timer = setTimeout(() => { this.pending.delete(id); reject(Error('MCP timed out')); }, 30000);
      this.pending.set(id, { resolve, reject, timer }); this.child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  }
  async initialize() {
    await this.rpc('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'studyontime-output-pilot', version: '1' } });
    this.child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
    const tools = await this.rpc('tools/list', {}); this.discoveryBytes = Buffer.byteLength(JSON.stringify(tools));
  }
  async call(name, args = {}) {
    const result = await this.rpc('tools/call', { name, arguments: args }); this.metrics.toolCalls++; this.metrics.outputBytes += Buffer.byteLength(JSON.stringify(result));
    if (result.isError) { fs.writeSync(this.log, `MCP_ERROR ${content(result)}\n`); throw Error(`MCP ${name} failed`); }
    return content(result);
  }
  async snapshot() { return this.call('browser_snapshot'); }
  async read() { return this.snapshot(); }
  async navigate(url) { await this.call('browser_navigate', { url }); }
  async click(label) { await this.call('browser_click', { target: ref(await this.snapshot(), label) }); }
  async select(label, value) { await this.call('browser_select_option', { target: ref(await this.snapshot(), label), values: [value] }); }
  async close() { try { await this.call('browser_close'); } finally { for (const entry of this.pending.values()) clearTimeout(entry.timer); stop(this.child); } }
}
class Cli {
  constructor(root, session, log) { this.root = root; this.session = session; this.log = log; this.opened = false; this.metrics = { toolCalls: 0, outputBytes: 0, snapshotFileBytes: 0 }; }
  async call(...args) {
    const plan = cliPlan(this.root, [`--session=${this.session}`, ...args]);
    const result = spawnSync(plan.command, plan.args, { cwd: plan.cwd, env: plan.env, encoding: 'utf8', timeout: 45000 });
    if (typeof this.log === 'number') fs.writeSync(this.log, `CLI ${args[0]}\n${result.stdout || ''}\n${result.stderr || ''}\n`);
    this.metrics.toolCalls++; this.metrics.outputBytes += Buffer.byteLength((result.stdout || '') + (result.stderr || ''));
    if (result.error || result.status !== 0 || /^### Error/m.test(result.stdout || '')) throw Error(`CLI ${args[0]} failed`);
    return { text: result.stdout, directory: plan.cwd };
  }
  async navigate(url) { await this.call(this.opened ? 'goto' : 'open', url); this.opened = true; }
  async snapshot() {
    const result = await this.call('snapshot');
    const inline = result.text.match(/```yaml\n([\s\S]*?)```/);
    if (inline) return inline[1];
    const matches = [...result.text.matchAll(/\(([^\n)]+\.ya?ml)\)/g)];
    if (!matches.length) throw Error('CLI snapshot artifact missing');
    const file = path.resolve(result.directory, matches.at(-1)[1]);
    if (!fs.realpathSync(file).startsWith(fs.realpathSync(result.directory) + path.sep)) throw Error('Unexpected snapshot path');
    const text = fs.readFileSync(file, 'utf8'); this.metrics.snapshotFileBytes += Buffer.byteLength(text); return text;
  }
  async read(label) { return (await this.call('find', label)).text; }
  async click(label) { await this.call('click', ref(await this.read(label), label)); }
  async select(label, value) { await this.call('select', ref(await this.read(label), label), value); }
  async close() { if (this.opened) await this.call('close'); }
}
async function until(read, predicate) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) { const value = await read(); if (predicate(value)) return value; await pause(100); }
  throw Error('Synthetic state did not settle');
}
async function benchmark() {
  if (process.argv.length !== 2) throw Error('Benchmark accepts no account, provider or target arguments');
  const [major, minor] = process.versions.node.split('.').map(Number); if (major !== 22 || minor < 22) throw Error('Use Node >=22.22 <23');
  const root = fs.realpathSync(path.resolve(__dirname, '..')), parent = privateDirectory(root, 'browser-pilots'), output = fs.mkdtempSync(path.join(parent, 'pilot-'));
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'studyontime-browser-pilot-')), base = 'http://127.0.0.1:3100';
  let server, mcp, cli, db, activeSample; const log = fs.openSync(path.join(output, 'server.log'), 'wx', 0o600);
  const json = async (route, body) => {
    const response = await fetch(base + route, { ...(body ? { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base }, body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw Error('Synthetic fixture API failed'); return response.json();
  };
  try {
    await new Promise((resolve, reject) => { const probe = net.createServer(); probe.once('error', () => reject(Error('Fixture port is occupied; existing servers are not reused'))); probe.listen(3100, '127.0.0.1', () => probe.close(resolve)); });
    copyInputs(root, directory); fs.cpSync(path.join(root, 'node_modules'), path.join(directory, 'node_modules'), { recursive: true, verbatimSymlinks: true, mode: fs.constants.COPYFILE_FICLONE });
    const env = ciEnvironment('--browser-active', directory); env.LOCAL_BROWSER_PORT = '3100';
    server = spawn(process.execPath, ['scripts/local-dev.cjs', '--smoke'], { cwd: directory, env, detached: true, stdio: ['ignore', log, log] });
    const deadline = Date.now() + 120000; let ready = false;
    while (Date.now() < deadline) { if (server.exitCode !== null) throw Error('Fresh fixture server failed'); try { if ((await fetch(base + '/api/settings', { signal: AbortSignal.timeout(1000) })).ok) { ready = true; break; } } catch { /* Starting. */ } await pause(100); }
    assert.ok(ready);
    const courses = (await json('/api/courses')).courses, course = courses.find(row => row.assignments.length), assignment = course.assignments[0];
    const folders = fs.readdirSync(path.join(directory, '.local-test')).filter(name => /^browser-run-/.test(name)); assert.equal(folders.length, 1);
    db = new (require(path.join(root, 'node_modules/better-sqlite3')))(path.join(directory, '.local-test', folders[0], 'browser.sqlite'));
    mcp = new Mcp(root, log); await mcp.initialize(); cli = new Cli(root, `pilot-${path.basename(output).toLowerCase()}`, log);
    const cases = [];
    for (const scenario of ['goal', 'preferences', 'preview']) {
      for (const [variant, engine] of [['baseline', mcp], ['lean', cli]]) {
        db.prepare('DELETE FROM request_budgets WHERE user_id=?').run('local-browser-student');
        const memory = await json('/api/study/memory', { action: 'inspect', courseId: course.id, selectedSources: [], query: '' });
        await json('/api/study/memory', { action: 'reset', courseId: course.id, revision: memory.controls.revision });
        const prefs = await json('/api/study/preferences'); await json('/api/study/preferences', { action: 'reset', revision: prefs.revision });
        db.prepare('DELETE FROM request_budgets WHERE user_id=?').run('local-browser-student');
        engine.metrics = { toolCalls: 0, outputBytes: 0, ...(variant === 'lean' ? { snapshotFileBytes: 0 } : {}) };
        activeSample = { task: `${path.basename(output)}-${scenario}`, variant, engine };
        await engine.navigate(base + (scenario === 'preferences' ? `/study?assignment=${assignment.id}` : `/study?course=${course.id}`));
        await until(() => engine.read(scenario === 'preferences' ? 'Study preferences' : 'What Study Buddy remembers'), text => text.includes(scenario === 'preferences' ? 'Study preferences' : 'What Study Buddy remembers'));
        if (scenario === 'preferences') {
          await engine.click('Study preferences'); await until(() => engine.read('Example preference'), text => text.includes('Example preference'));
          await engine.select('Example preference', 'prefer_examples'); await engine.click('Save study defaults');
          await until(() => json('/api/study/preferences'), row => row.preferences?.examples === 'prefer_examples');
          await engine.navigate(`${base}/study?assignment=${assignment.id}`); await until(() => engine.read('Study preferences'), text => text.includes('Study preferences')); await engine.click('Study preferences');
          await until(() => engine.read('Prefer worked examples'), text => /Prefer worked examples.*selected/.test(text));
        } else {
          await engine.click('What Study Buddy remembers'); await until(() => engine.read('Study goal for this course'), text => text.includes('Study goal for this course'));
          if (scenario === 'goal') {
            await engine.select('Study goal for this course', 'review'); await engine.click('Save study goal');
            await until(() => json('/api/study/memory', { action: 'inspect', courseId: course.id, selectedSources: [], query: '' }), row => row.controls.goal === 'review');
            await engine.navigate(`${base}/study?course=${course.id}`); await until(() => engine.read('What Study Buddy remembers'), text => text.includes('What Study Buddy remembers')); await engine.click('What Study Buddy remembers');
            await until(() => engine.read('Review what I have studied'), text => /Review what I have studied.*selected/.test(text));
          } else {
            await engine.click('Refresh memory preview');
            const state = await json('/api/study/memory', { action: 'inspect', courseId: course.id, selectedSources: [], query: '' }); assert.deepEqual(state.concepts, []); assert.equal(state.controls.goal, null);
            assert.match(await engine.read('No relevant learning evidence'), /No relevant learning evidence/);
          }
        }
        const row = { task: `${path.basename(output)}-${scenario}`, variant, scope: 'browser-output-proxy', ...engine.metrics, qualityPassed: true, failedChecks: 0, regressions: 0 };
        delete row.snapshotFileBytes; append(root, row);
        activeSample = null;
        cases.push({ scenario, variant, ...engine.metrics, qualityPassed: true }); console.log(`BROWSER_PILOT ${scenario} ${variant} passed`);
      }
    }
    const result = { scope: 'synthetic browser output-volume proxy', cases, discoveryBytes: mcp.discoveryBytes, modelTokens: null, interpretation: 'No agent/model was called. These are raw tool-response bytes, not measured billing/context savings. The lean path used narrow CLI find snippets; optional snapshot-file bytes are reported separately. The fixed-order pilot includes polling/cache effects and is not a randomized agent study. Each path verified the same intended SQL-backed behavior; fixtures reset request budgets between cases. No app rate limit changed.' };
    fs.writeFileSync(path.join(output, 'summary.json'), JSON.stringify(result, null, 2), { mode: 0o600 }); console.log(`BROWSER_PILOT_RECORD ${path.relative(root, path.join(output, 'summary.json'))}`);
  } catch (error) {
    if (activeSample) append(root, { task: activeSample.task, variant: activeSample.variant, scope: 'browser-output-proxy',
      toolCalls: activeSample.engine.metrics.toolCalls, outputBytes: activeSample.engine.metrics.outputBytes, failedChecks: 1, regressions: null, qualityPassed: false });
    fs.writeFileSync(path.join(output, 'failure.json'), JSON.stringify({ status: 'failed', scope: 'browser-output-proxy', modelTokens: null, message: error.message.slice(0, 300) }), { mode: 0o600 });
    throw error;
  } finally {
    if (cli) await cli.close().catch(() => {}); if (mcp) await mcp.close().catch(() => {}); if (db) db.close(); if (server) stop(server);
    await pause(1000); if (server) { try { process.kill(-server.pid, 'SIGKILL'); } catch { /* Exited. */ } }
    fs.closeSync(log); fs.rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
module.exports = { Mcp, Cli, ref };
if (require.main === module) benchmark().catch(error => { console.error(`Browser pilot failed: ${error.message}`); process.exitCode = 1; });
