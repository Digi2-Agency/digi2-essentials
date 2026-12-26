// webflow-scripts/consent/head-consent-default.html: pasted into page heads
// before GTM. It must ALWAYS push one full consent default (without one, Google
// tags run as if consent was given) and never write: the banner owns the record.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'webflow-scripts', 'consent', 'head-consent-default.html');
const HTML = fs.readFileSync(FILE, 'utf8');
const CODE = HTML.match(/<script>([\s\S]*)<\/script>/)[1];
const ALL = ['ad_personalization', 'ad_storage', 'ad_user_data', 'analytics_storage', 'personalization_storage', 'functionality_storage', 'security_storage'];
const DAY = 86400000;
const all = (v) => JSON.stringify(ALL.reduce((o, k) => Object.assign(o, { [k]: v }), {}));
const YES = all('granted'), NO = all('denied');
const at = (days, h) => JSON.stringify({ t: Date.now() - days * DAY, h });

function run(store, code) {
  const writes = [];
  const w = {};
  w.window = w;
  Object.defineProperty(w, 'localStorage', store
    ? { value: { getItem: (k) => (k in store ? store[k] : null), setItem: (k) => writes.push(k), removeItem: (k) => writes.push(k) } }
    : { get() { throw new Error('SecurityError'); } });
  vm.runInNewContext(code || CODE, w);
  assert.equal(w.dataLayer.length, 1, 'exactly one push');
  const [cmd, mode, state] = Array.from(w.dataLayer[0]);
  assert.deepEqual([cmd, mode], ['consent', 'default']);
  assert.deepEqual(Object.keys(state).sort(), ALL.slice().sort(), 'all seven categories');
  assert.deepEqual(writes, [], 'read only');
  return ALL.filter((k) => state[k] === 'granted');
}

const V2 = 'consentModeV2', AT = 'consentModeV2:savedAt';
const part = JSON.stringify({ analytics_storage: 'granted', ad_storage: 'denied' });
for (const [name, store, granted] of [
  ['no record', {}, []],
  ['accepted, 364 days', { [V2]: YES, [AT]: at(364, YES) }, ALL],
  ['accepted, 366 days', { [V2]: YES, [AT]: at(366, YES) }, []],
  ['accepted, no date (banner up to 0.1.9)', { [V2]: YES }, ALL],
  ['accepted, date of another choice', { [V2]: YES, [AT]: at(366, NO) }, ALL],
  ['accepted, date in the future (the banner restarts it)', { [V2]: YES, [AT]: at(-30, YES) }, ALL],
  ['accepted, broken date', { [V2]: YES, [AT]: '{broken' }, ALL],
  ['refused', { [V2]: NO, [AT]: at(1, NO) }, []],
  ['statistics only, other categories missing', { [V2]: part, [AT]: at(1, part) }, ['analytics_storage']],
  ['no marketing decision: no choice', { [V2]: JSON.stringify({ analytics_storage: 'granted' }) }, []],
  ['empty object', { [V2]: '{}' }, []],
  ['null', { [V2]: 'null' }, []],
  ['a number', { [V2]: '5' }, []],
  ['broken JSON', { [V2]: '{broken' }, []],
  ['only the old consentMode key', { consentMode: YES }, []],
  ['storage blocked', null, []],
]) {
  test('consent default: ' + name, () => assert.deepEqual(run(store).sort(), granted.slice().sort()));
}

// An optimizer (LiteSpeed, a minifier) may join the lines: a // comment would
// then switch off everything after it (digi2-wordpress PR 221/222).
test('works joined into one line, no // comments', () => {
  assert.doesNotMatch(CODE, /(^|[^:])\/\//m);
  for (const glue of ['', ' ']) {
    const one = CODE.trim().split('\n').join(glue);
    assert.deepEqual(run({}, one), []);
    assert.deepEqual(run({ [V2]: YES, [AT]: at(1, YES) }, one).sort(), ALL.slice().sort());
  }
});

test('the snippet in the docs is the source, character for character', () => {
  const lines = HTML.trim();
  assert.ok(fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8').includes(lines), 'README.md');
  const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  assert.ok(unescape(fs.readFileSync(path.join(ROOT, 'docs.html'), 'utf8')).includes(lines), 'docs.html');
  const w = { D2DOCS: { modules: {} } }; w.window = w;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'docs', 'data2.js'), 'utf8'), w);
  assert.ok(JSON.stringify(w.D2DOCS).includes(JSON.stringify(lines).slice(1, -1)), 'docs/data2.js');
});
