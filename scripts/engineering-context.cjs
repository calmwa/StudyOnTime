const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { privateDirectory } = require('./developer-tooling.cjs');
const required = ['AGENTS.md', 'docs/STUDYONTIME_MASTER_PLAN.md', 'docs/DEVELOPMENT_PROGRESS.md', 'docs/DEVELOPMENT_BACKLOG.md', 'docs/STUDYONTIME_ARCHITECTURE.md', 'docs/AI_TUTORING_DESIGN.md', 'docs/EVALUATION_PLAN.md', 'docs/TECHNICAL_DECISIONS.md'];

function readSection(root, file, start, end) {
  root = fs.realpathSync(root);
  if (!/^(AGENTS\.md|docs\/[A-Za-z0-9_/-]+\.md)$/.test(file) || file.split('/').includes('..') || !Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start || end - start >= 80) throw Error('Read an explicit public project Markdown path and at most 80 lines');
  const target = path.join(root, file);
  if (fs.realpathSync(target) !== target) throw Error('Context files must not be symlinks');
  const lines = fs.readFileSync(target, 'utf8').split('\n'), text = lines.slice(start - 1, end).map((line, offset) => `${start + offset}: ${line}`).join('\n');
  return { file, start, end: Math.min(end, lines.length), text: text.slice(0, 8000), truncated: text.length > 8000 };
}
function scan(root, previous = {}) {
  root = fs.realpathSync(root);
  return required.map(file => {
    const target = path.join(root, file);
    if (fs.realpathSync(target) !== target) throw Error('Context files must not be symlinks');
    const content = fs.readFileSync(target, 'utf8'), hash = createHash('sha256').update(content).digest('hex');
    return { file, hash, changedSinceLastScan: previous[file] !== hash, characters: content.length,
      sections: content.split('\n').flatMap((line, index) => /^## /.test(line) ? [{ line: index + 1, title: line.slice(3) }] : []) };
  });
}
function main() {
  const root = fs.realpathSync(path.resolve(__dirname, '..')), args = process.argv.slice(2);
  if (args[0] === '--read' && args.length === 4) { console.log(JSON.stringify(readSection(root, args[1], Number(args[2]), Number(args[3])))); return; }
  if (args.length) throw Error('Use no arguments for changed-context routing, or --read FILE START END');
  const output = privateDirectory(root, 'engineering-context'), state = path.join(output, 'fingerprints.json');
  if (fs.existsSync(state) && fs.lstatSync(state).isSymbolicLink()) throw Error('Context state must not be a symlink');
  const previous = fs.existsSync(state) ? JSON.parse(fs.readFileSync(state, 'utf8')) : {}, files = scan(root, previous);
  fs.writeFileSync(state, JSON.stringify(Object.fromEntries(files.map(row => [row.file, row.hash]))), { mode: 0o600 });
  console.log(JSON.stringify({ note: 'A scan is not a read receipt. Read required/current material when it is absent from agent context; otherwise revisit changed/relevant sections. Historical archives are not printed.',
    files: files.map(row => ({ file: row.file, hash: row.hash.slice(0, 12), changed: row.changedSinceLastScan, lines: row.sections.slice(0, 8).map(section => `${section.line}:${section.title}`).join(' | '), moreSections: row.sections.length > 8 })) }));
}
module.exports = { readSection, scan, required };
if (require.main === module) { try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; } }
