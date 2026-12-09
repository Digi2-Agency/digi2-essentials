// The loader puts a module name straight into the script URL. Only names of
// modules this release ships may get there: a page attribute must not be able
// to load another file from the CDN (path traversal to any npm package) or a
// module that exists only in a prerelease tag.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const LOADER = path.join(__dirname, '..', 'webflow-scripts', 'digi2-loader.js');
const SRC = 'https://cdn.jsdelivr.net/gh/x/y@latest/dist/digi2-loader.min.js';
const BASE = 'https://cdn.jsdelivr.net/gh/x/y@latest/dist/modules/';

function page(attrs, decls) {
  const injected = [];
  const warnings = [];
  const window = {
    innerWidth: 1200,
    addEventListener() {},
    getComputedStyle: () => ({ display: 'block' }),
    location: { href: 'https://example.com/' },
    requestAnimationFrame: (cb) => { cb(); return 1; },
  };
  const document = {
    readyState: 'complete',
    addEventListener() {},
    querySelectorAll: (sel) => (decls && sel.indexOf('digi2-module') !== -1 ? decls : []),
    querySelector: () => null,
    currentScript: {
      src: SRC,
      getAttribute: (n) => (n === 'src' ? SRC : Object.prototype.hasOwnProperty.call(attrs, n) ? attrs[n] : null),
      hasAttribute: (n) => Object.prototype.hasOwnProperty.call(attrs, n),
      attributes: Object.keys(attrs).map((name) => ({ name })),
    },
    head: { appendChild(el) { injected.push(el); } },
    body: { appendChild() {} },
    documentElement: {},
    createElement: () => ({ setAttribute() {}, addEventListener() {} }),
  };
  window.document = document;
  const quiet = Object.assign({}, console, {
    warn: (...a) => warnings.push(a.join(' ')),
    error: () => {},
  });
  const context = vm.createContext({
    window, document, console: quiet, navigator: { userAgent: 'node-test' },
    setTimeout, clearTimeout, MutationObserver: class { observe() {} }, Promise,
  });
  vm.runInContext(fs.readFileSync(LOADER, 'utf8'), context, { filename: LOADER });
  const srcs = () => injected.map((s) => s.src).filter(Boolean);
  return { window, srcs, warnings };
}

test('d2-modules with a path does not load a file outside the library', () => {
  const p = page({ 'd2-modules': '../../../../../npm/evil@1/x forms' });
  assert.deepEqual(p.srcs(), [BASE + 'forms.min.js']);
  assert.ok(p.warnings.some((w) => w.indexOf('../../../../../npm/evil@1/x') !== -1), 'warns about the rejected name');
});

test('a d2-.. attribute does not climb out of modules/', () => {
  const p = page({ 'd2-..': '', 'd2-tabs': '' });
  assert.deepEqual(p.srcs(), [BASE + 'tabs.min.js']);
});

test('an unknown d2-x attribute is not fetched (no prerelease module through @latest)', () => {
  const p = page({ 'd2-foo': '', 'd2-forms': '' });
  assert.deepEqual(p.srcs(), [BASE + 'forms.min.js']);
  assert.equal(p.warnings.filter((w) => w.indexOf('"foo"') !== -1).length, 1, 'one warning');
});

test('a page declaration with an unknown or path name is ignored', () => {
  const decl = { attributes: [{ name: 'd2-modules' }], getAttribute: (n) => (n === 'd2-modules' ? '../x//evil' : null) };
  const p = page({}, [decl]);
  assert.deepEqual(p.srcs(), []);
});

test('digi2.modules.require rejects an unknown or path name without a request', async () => {
  const p = page({});
  await assert.rejects(p.window.digi2.modules.require('../../npm/evil@1/x'), /Unknown module/);
  await assert.rejects(p.window.digi2.modules.requireAll(['forms', 'nope']), /Unknown module/);
  assert.deepEqual(p.srcs().filter((s) => s.indexOf('evil') !== -1 || s.indexOf('nope') !== -1), []);
});

test('every module in webflow-scripts/modules is on the list and loads', () => {
  const dir = path.join(__dirname, '..', 'webflow-scripts', 'modules');
  const names = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3));
  assert.ok(names.length > 20);
  const p = page({ 'd2-modules': names.join(' ') });
  assert.deepEqual(p.srcs().sort(), names.map((n) => BASE + n + '.min.js').sort());
  assert.deepEqual(p.warnings, []);
});

test('aliases still resolve to their module', () => {
  const p = page({ 'd2-gtm': 'GTM-TEST123', 'd2-accordion': '', 'd2-dropdown': '', 'd2-country-picker-only': 'pl', 'd2-format-price': '' });
  assert.deepEqual(p.srcs().sort(), ['google', 'tabs', 'dropdowns', 'country-picker', 'format'].map((n) => BASE + n + '.min.js').sort());
});

test('names are matched exactly: case, encoded dots, non-strings', async () => {
  const p = page({ 'd2-modules': 'Forms %2e%2e/x FORMS' });
  assert.deepEqual(p.srcs(), []);
  await assert.rejects(p.window.digi2.modules.require(['forms']), /Unknown module/);
  await assert.rejects(p.window.digi2.modules.require('__proto__'), /Unknown module/);
  assert.ok(p.warnings.some((w) => w.indexOf('"__proto__"') !== -1), 'warns for prototype names too');
  assert.deepEqual(p.srcs(), []);
});

test('d2-ab-datalayer on the loader tag is an option, not a module', () => {
  const p = page({ 'd2-ab-tests': 'sitemap', 'd2-ab-datalayer': 'false' });
  assert.deepEqual(p.srcs(), [BASE + 'ab-tests.min.js']);
  assert.deepEqual(p.warnings, []);
});

test('every file in dist/modules is on the list (floating-dock included)', () => {
  const dir = path.join(__dirname, '..', 'dist', 'modules');
  const names = fs.readdirSync(dir).filter((f) => f.endsWith('.min.js')).map((f) => f.slice(0, -7));
  const p = page({ 'd2-modules': names.join(' ') });
  assert.deepEqual(p.srcs().sort(), names.map((n) => BASE + n + '.min.js').sort());
  assert.deepEqual(p.warnings, []);
});
