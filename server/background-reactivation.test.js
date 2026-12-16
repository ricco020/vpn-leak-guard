const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

test('reactivating Pro restarts an enabled watch; revocation does not start it', async () => {
  const state = { watchEnabled: true, homeIp: '192.0.2.1', license: 'VLG-TEST', paidOk: true, paidCheckedAt: Date.now() };
  const listeners = {};
  const alarms = [];
  const event = name => ({ addListener(fn) { listeners[name] = fn; } });
  const chrome = {
    storage: { local: { get: async () => ({ ...state }), set: async v => Object.assign(state, v) }, onChanged: event('storage') },
    alarms: { clear: async name => alarms.push(['clear', name]), create: (name, opts) => alarms.push(['create', name, opts]), onAlarm: event('alarm') },
    runtime: { onInstalled: event('install'), onStartup: event('startup'), setUninstallURL() {} }
  };
  const context = { chrome, importScripts() {}, VLG: { links: { uninstall: 'https://example.com' }, WATCH_MINUTES_DEFAULT: 2 }, Date, Math };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../background.js'), 'utf8'), context);
  listeners.storage({ paidOk: { oldValue: false, newValue: true } }, 'local');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(alarms.filter(a => a[0] === 'create').length, 1);
  alarms.length = 0;
  listeners.storage({ paidOk: { oldValue: true, newValue: false } }, 'local');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(alarms.length, 0);
});
