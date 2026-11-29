/** Private, append-only observations. Missing model telemetry stays null. */
const fs = require('node:fs');
const path = require('node:path');
const { privateDirectory } = require('./developer-tooling.cjs');
const fields = ['task', 'variant', 'scope', 'inputTokens', 'cachedTokens', 'outputTokens', 'reasoningTokens', 'toolCalls', 'outputBytes', 'failedChecks', 'regressions', 'qualityPassed'];
function validate(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).some(key => !fields.includes(key)) ||
    !/^[A-Za-z0-9_-]{1,80}$/.test(raw.task) || !['baseline', 'lean'].includes(raw.variant) || !['agent', 'browser-output-proxy'].includes(raw.scope) || typeof raw.qualityPassed !== 'boolean') throw Error('Invalid workflow metric record');
  const result = { task: raw.task, variant: raw.variant, scope: raw.scope, qualityPassed: raw.qualityPassed };
  for (const key of fields.filter(key => !['task', 'variant', 'scope', 'qualityPassed'].includes(key))) {
    const value = raw[key] ?? null;
    if (value !== null && (!Number.isSafeInteger(value) || value < 0)) throw Error('Metrics must be nonnegative integers or null');
    result[key] = value;
  }
  if (result.cachedTokens !== null && (result.inputTokens === null || result.cachedTokens > result.inputTokens)) throw Error('Cached tokens require a compatible input total');
  if (raw.scope === 'browser-output-proxy' && ['inputTokens', 'cachedTokens', 'outputTokens', 'reasoningTokens'].some(key => result[key] !== null)) throw Error('Browser output is not agent token telemetry');
  return result;
}
function append(root, raw) {
  const value = validate(raw), directory = privateDirectory(root, 'workflow-metrics');
  const target = path.join(directory, `${value.task}-${value.variant}-${value.scope}.json`);
  fs.writeFileSync(target, JSON.stringify(value, null, 2), { flag: 'wx', mode: 0o600 });
  return target;
}
function report(root) {
  const directory = privateDirectory(root, 'workflow-metrics');
  const rows = fs.readdirSync(directory).filter(file => /^[A-Za-z0-9_-]+\.json$/.test(file)).sort((a, b) => fs.statSync(path.join(directory, a)).mtimeMs - fs.statSync(path.join(directory, b)).mtimeMs).map(file => {
    const target = path.join(directory, file);
    if (fs.lstatSync(target).isSymbolicLink() || fs.statSync(target).size > 4000) throw Error('Invalid private metric file');
    return validate(JSON.parse(fs.readFileSync(target, 'utf8')));
  });
  const paired = [];
  for (const row of rows.filter(row => row.variant === 'lean')) {
    const baseline = rows.find(prior => prior.task === row.task && prior.scope === row.scope && prior.variant === 'baseline');
    if (!baseline) continue;
    paired.push({ task: row.task, scope: row.scope, comparableQualityPassed: baseline.qualityPassed && row.qualityPassed,
      toolOutputBytesSaved: baseline.outputBytes !== null && row.outputBytes !== null ? baseline.outputBytes - row.outputBytes : null,
      inputTokensSaved: row.scope === 'agent' && baseline.inputTokens !== null && row.inputTokens !== null ? baseline.inputTokens - row.inputTokens : null });
  }
  return { interpretation: 'Output bytes/calls are proxies; only supplied client/provider telemetry establishes agent tokens. Compare matching tasks/scopes and passing quality; keep failed observations.', totalRecords: rows.length, failedQualityRecords: rows.filter(row => !row.qualityPassed).length, comparisons: paired.slice(-3), rows: rows.slice(-6), truncated: rows.length > 6 || paired.length > 3 };
}
function main() {
  const root = fs.realpathSync(path.resolve(__dirname, '..')), args = process.argv.slice(2);
  if (!args.length) console.log(JSON.stringify(report(root)));
  else if (args.length === 2 && args[0] === '--record') {
    if (fs.statSync(args[1]).size > 4000) throw Error('Metric input too large');
    console.log(path.relative(root, append(root, JSON.parse(fs.readFileSync(args[1], 'utf8')))));
  } else throw Error('Use --record JSON_FILE, or no arguments for the report');
}
module.exports = { validate, append, report };
if (require.main === module) { try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; } }
