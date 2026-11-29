const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

function privateDirectory(root, ...segments) {
  let current = fs.realpathSync(root);
  for (const segment of ['.local-test', ...segments]) {
    if (!/^[a-zA-Z0-9._-]+$/.test(segment) || ['.', '..'].includes(segment)) throw Error('Invalid private directory');
    current = path.join(current, segment);
    const existing = fs.lstatSync(current, { throwIfNoEntry: false });
    if (existing && (existing.isSymbolicLink() || !existing.isDirectory())) throw Error('Private directory must not escape the project');
    fs.mkdirSync(current, { recursive: true, mode: 0o700 });
  }
  return current;
}

function toolEnvironment(directory, inherited = process.env) {
  const env = Object.fromEntries(['PATH', 'SystemRoot', 'WINDIR'].filter(key => inherited[key]).map(key => [key, inherited[key]]));
  return { ...env, PATH: [path.dirname(process.execPath), env.PATH].filter(Boolean).join(path.delimiter),
    HOME: directory, TMPDIR: os.tmpdir(), XDG_CONFIG_HOME: directory,
    CI: 'true', DO_NOT_TRACK: '1', NEXT_TELEMETRY_DISABLED: '1',
    PROMPTFOO_DISABLE_TELEMETRY: 'true', PROMPTFOO_DISABLE_UPDATE: 'true', PROMPTFOO_DISABLE_REMOTE_GENERATION: 'true', PROMPTFOO_CACHE_ENABLED: 'false' };
}

function developerTool(root, kind) {
  if (!['cli', 'evaluation'].includes(kind)) throw Error('Unknown developer tool');
  const metadata = JSON.parse(fs.readFileSync(path.join(root, '.codex/developer-tools.json'), 'utf8'))[kind];
  const directory = privateDirectory(root, 'developer-tools', 'lean');
  const packageRoot = path.join(directory, 'node_modules', metadata.package);
  if (fs.realpathSync(packageRoot) !== packageRoot) throw Error('Developer packages must not escape their installation');
  const installed = JSON.parse(fs.readFileSync(path.join(packageRoot, 'package.json'), 'utf8'));
  if (installed.version !== metadata.version) throw Error('Run npm run setup:engineering-tools for pinned developer tools');
  const bin = typeof installed.bin === 'string' ? installed.bin : installed.bin[kind === 'cli' ? 'playwright-cli' : 'promptfoo'];
  if (typeof bin !== 'string' || !fs.realpathSync(path.join(packageRoot, bin)).startsWith(fs.realpathSync(packageRoot) + path.sep)) throw Error('Invalid developer entrypoint');
  return { entrypoint: path.join(packageRoot, bin), directory, metadata };
}

module.exports = { privateDirectory, toolEnvironment, developerTool };
