/** Bounded summaries over the maintained isolated checker; no new test policy. */
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { copyInputs, ciEnvironment, stagesForMode, runStage, preserveFailures } = require('./check-ci.cjs');
const { privateDirectory } = require('./developer-tooling.cjs');

function selection(root, args) {
  root = fs.realpathSync(root);
  if (args.length === 1 && args[0] === '--checkpoint') return { kind: 'checkpoint', modes: ['--checks', '--build', '--browser-active', '--browser-off'], files: [] };
  if (args[0] !== '--focus' || args.length < 2) throw Error('Use --focus with explicit test files, or --checkpoint');
  const files = [...new Set(args.slice(1))];
  if (files.length > 20) throw Error('Focus is limited to 20 explicit test files');
  for (const file of files) {
    if (!/^(tests\/[a-zA-Z0-9._-]+\.test\.ts|tests\/integration\/[a-zA-Z0-9._-]+\.test\.ts|tests\/browser\/[a-zA-Z0-9._-]+\.spec\.ts)$/.test(file) || file === 'tests/browser/ai-release.spec.ts') throw Error('Choose explicit owned unit/integration/active-browser tests');
    const target = path.join(root, file);
    if (!fs.existsSync(target) || fs.realpathSync(target) !== target || !fs.lstatSync(target).isFile()) throw Error('Focused tests must be regular project files');
  }
  return { kind: 'focused', modes: ['--checks', ...(files.some(file => file.startsWith('tests/browser/')) ? ['--browser-active'] : [])], files };
}
function focusedStages(mode, directory, files) {
  const stages = stagesForMode(mode, directory);
  if (mode === '--browser-active') return [{ ...stages[0], args: [...stages[0].args.slice(0, 3), ...files.filter(file => file.startsWith('tests/browser/')).map(file => path.basename(file))] }];
  return stages.flatMap(stage => {
    if (!['unit', 'sqlite-integration'].includes(stage.name)) return [stage];
    const selected = files.filter(file => stage.name === 'unit' ? /^tests\/[^/]+\.test\.ts$/.test(file) : file.startsWith('tests/integration/'));
    if (!selected.length) return [];
    return [{ ...stage, args: stage.args.filter(argument => !argument.startsWith('tests/')).concat(selected) }];
  });
}
function counts(log) {
  const text = fs.readFileSync(log, 'utf8'), result = {};
  for (const key of ['tests', 'pass', 'fail', 'skipped']) {
    const matches = [...text.matchAll(new RegExp(`^# ${key} (\\d+)$`, 'gm'))];
    if (matches.length) result[key] = Number(matches.at(-1)[1]);
  }
  return result;
}
async function main() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major !== 22 || minor < 13) throw Error('Use Node >=22.13 <23');
  const root = fs.realpathSync(path.resolve(__dirname, '..')), chosen = selection(root, process.argv.slice(2));
  const parent = privateDirectory(root, 'engineering-runs'), output = fs.mkdtempSync(path.join(parent, 'run-'));
  const record = { scope: chosen.kind, selectedFiles: chosen.files, status: 'running', modes: [], databaseChecks: 'separate disposable commands remain required when applicable', modelTokenUsage: null };
  const save = () => fs.writeFileSync(path.join(output, 'summary.json'), JSON.stringify(record, null, 2), { mode: 0o600 });
  save();
  try {
    for (const mode of chosen.modes) {
      const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'studyontime-engineering-'));
      try {
        copyInputs(root, directory);
        fs.cpSync(path.join(root, 'node_modules'), path.join(directory, 'node_modules'), { recursive: true, verbatimSymlinks: true, mode: fs.constants.COPYFILE_FICLONE });
        const env = ciEnvironment(mode, directory), stages = chosen.kind === 'focused' ? focusedStages(mode, directory, chosen.files) : stagesForMode(mode, directory);
        for (const stage of stages) {
          const log = path.join(output, `${mode.slice(2)}-${stage.name}.log`), fd = fs.openSync(log, 'wx', 0o600);
          let diagnostic;
          try { await runStage(stage, directory, env, { stdio: ['ignore', fd, fd], log: line => { diagnostic = JSON.parse(line.slice('CI_CHECK '.length)); } }); }
          finally { fs.closeSync(fd); record.modes.push({ mode, ...diagnostic, ...counts(log), log: path.basename(log) }); save(); }
          console.log(`ENGINEERING_CHECK ${stage.name} passed ${JSON.stringify(counts(log))}`);
        }
      } catch (error) {
        const artifacts = preserveFailures(root, directory, mode);
        if (artifacts) record.failureArtifacts = path.relative(root, artifacts);
        throw error;
      } finally { fs.rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
    }
    record.status = 'passed';
  } catch (error) { record.status = 'failed'; throw error; }
  finally { save(); console.log(`ENGINEERING_RECORD ${path.relative(root, path.join(output, 'summary.json'))}`); }
}
module.exports = { selection, focusedStages, counts };
if (require.main === module) main().catch(error => { console.error(`Engineering verification failed: ${error.message}`); process.exitCode = 1; });
