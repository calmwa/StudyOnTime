/** Preload only for deterministic developer evaluation; never production. */
let blocked = 0;
let suppressedTelemetry = 0;
const reject = () => {
  blocked++;
  if (process.env.STUDYONTIME_OFFLINE_DIAGNOSTICS === 'true') console.error(new Error('Offline call site').stack.split('\n').slice(1, 12).join('\n'));
  throw Error('Developer contract evaluation is offline');
};
globalThis.fetch = (input, init) => {
  // This pinned Promptfoo version emits one opt-out event even when telemetry
  // is disabled. Consume that exact event locally; no socket/request is made.
  if (input === 'https://r.promptfoo.app/' && init?.method === 'POST' && typeof init.body === 'string') {
    try {
      const body = JSON.parse(init.body);
      if (body.event === 'feature_used' && body.meta?.feature === 'telemetry disabled') {
        suppressedTelemetry++; return Promise.resolve(new Response(null, { status: 204 }));
      }
    } catch { /* An unrecognized request is rejected below. */ }
  }
  return reject();
};
for (const moduleName of ['node:http', 'node:https']) {
  const mod = require(moduleName); mod.request = reject; mod.get = reject;
}
const net = require('node:net'), originalConnect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const value = Array.isArray(args[0]) ? args[0][0] : args[0];
  if (typeof value === 'string' && !/^\d+$/.test(value) || value && typeof value === 'object' && typeof value.path === 'string') return originalConnect.apply(this, args);
  return reject();
};
process.on('exit', () => {
  if (suppressedTelemetry) console.error(`Opt-out telemetry events suppressed locally: ${suppressedTelemetry}`);
  if (blocked) { console.error(`Offline network attempts blocked: ${blocked}`); process.exitCode = 1; }
});
