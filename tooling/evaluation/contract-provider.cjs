const path = require('node:path');
const { spawnSync } = require('node:child_process');
module.exports = class OfflineContractProvider {
  id() { return 'studyontime-offline-contract'; }
  async callApi(prompt) {
    if (!/^[a-z-]{1,60}$/.test(prompt)) throw Error('Select a bounded controlled case');
    const root = path.resolve(__dirname, '../..');
    const result = spawnSync(process.execPath, ['--require', path.join(root, 'scripts/developer-offline.cjs'), '--import', path.join(root, 'node_modules/tsx/dist/loader.mjs'), path.join(root, 'scripts/evaluate-tutor-contract.ts'), prompt], { cwd: process.cwd(), env: process.env, encoding: 'utf8', timeout: 15000 });
    if (result.error || result.status !== 0) throw Error('Offline contract provider failed');
    return { output: result.stdout.trim() };
  }
};
