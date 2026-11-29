const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { privateDirectory, toolEnvironment } = require('./developer-tooling.cjs');

function main() {
  if (process.argv.length !== 2) throw Error('Setup accepts no account or target arguments');
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major !== 22 || minor < 22) throw Error('Developer evaluation tools require Node >=22.22 <23');
  const root = path.resolve(__dirname, '..'), directory = privateDirectory(root, 'developer-tools', 'lean');
  for (const name of ['package.json', 'package-lock.json']) {
    const source = path.join(root, 'tooling/developer', name);
    if (fs.lstatSync(source).isSymbolicLink()) throw Error('Tool manifests must be regular files');
    if (fs.lstatSync(path.join(directory, name), { throwIfNoEntry: false })?.isSymbolicLink()) throw Error('Installed manifests must stay private');
    fs.copyFileSync(source, path.join(directory, name));
  }
  const home = privateDirectory(root, 'developer-tools', 'home');
  const result = spawnSync('npm', ['ci', '--prefix', directory, '--ignore-scripts', '--no-audit', '--no-fund'],
    { cwd: directory, env: toolEnvironment(home), stdio: 'inherit', timeout: 300000 });
  if (result.error || result.status !== 0) throw Error('Pinned developer tool installation failed');
  console.log('Pinned Playwright CLI and offline evaluation tooling installed. No application hooks ran.');
}
if (require.main === module) { try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; } }
