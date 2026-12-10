const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const modulePath = path.join(__dirname, '..', 'webflow-scripts', 'modules', 'cookies.js');

// v1.13 (audit 2026-12-09): path, domain and sameSite checked, Secure on https,
// reading never throws.
function env({ cookie = '', hostname = 'www.example.com', protocol = 'https:' } = {}) {
  const writes = [];
  const warnings = [];
  const document = {};
  Object.defineProperty(document, 'cookie', { get: () => cookie, set: (v) => { writes.push(v); } });
  const window = { digi2: {}, location: { hostname, protocol } };
  const quiet = Object.assign({}, console, { warn: (...a) => warnings.push(a.join(' ')) });
  const context = vm.createContext({ window, document, console: quiet });
  vm.runInContext(fs.readFileSync(modulePath, 'utf8'), context, { filename: modulePath });
  return { cookies: window.digi2.cookies, writes, warnings };
}

test('v1.13: a path or domain with ";" does not add cookie attributes', () => {
  const e = env();
  e.cookies.set('a', '1', { path: '/;domain=evil.com', domain: 'example.com;secure' });
  assert.equal(e.writes.length, 1);
  assert.doesNotMatch(e.writes[0], /evil/);
  assert.match(e.writes[0], /;path=\/;/);
  assert.doesNotMatch(e.writes[0], /domain=/);
  assert.equal(e.warnings.length, 2);
});

test('v1.13: domain only for this site or its parent', () => {
  const ok = env();
  ok.cookies.set('a', '1', { domain: '.example.com' });
  assert.match(ok.writes[0], /domain=\.example\.com/);
  const other = env();
  other.cookies.set('a', '1', { domain: 'other.com' });
  assert.doesNotMatch(other.writes[0], /domain=/);
  const suffix = env({ hostname: 'notexample.com' });
  suffix.cookies.set('a', '1', { domain: 'example.com' });
  assert.doesNotMatch(suffix.writes[0], /domain=/, 'a host that only ends with the text is not a parent');
});

test('v1.13: Secure by default on https, off on http or with secure:false; SameSite=None forces it', () => {
  const https = env(); https.cookies.set('a', '1');
  assert.match(https.writes[0], /;secure;/);
  const http = env({ protocol: 'http:' }); http.cookies.set('a', '1');
  assert.doesNotMatch(http.writes[0], /secure/);
  const off = env(); off.cookies.set('a', '1', { secure: false });
  assert.doesNotMatch(off.writes[0], /secure/);
  const none = env({ protocol: 'http:' }); none.cookies.set('a', '1', { sameSite: 'none' });
  assert.match(none.writes[0], /secure;SameSite=None$/);
  const bad = env(); bad.cookies.set('a', '1', { sameSite: 'Lax;domain=evil.com' });
  assert.match(bad.writes[0], /SameSite=Lax$/);
});

test('v1.13: a stray % in the jar does not break get() or getAll()', () => {
  const e = env({ cookie: 'promo=50%off; name=Jan%20K' });
  assert.equal(e.cookies.get('promo'), '50%off');
  assert.equal(e.cookies.get('name'), 'Jan K');
  assert.deepEqual(Object.assign({}, e.cookies.getAll()), { promo: '50%off', name: 'Jan K' });
});
