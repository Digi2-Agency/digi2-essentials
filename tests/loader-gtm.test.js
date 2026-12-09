// The GTM container id decides which JS Tag Manager runs on the page. It is
// read only from the loader tag, and only in the GTM-XXXX form: a d2-gtm on a
// page declaration (CMS content, an Embed) must not swap or add a container.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const LOADER = path.join(__dirname, '..', 'webflow-scripts', 'digi2-loader.js');
const GOOGLE = path.join(__dirname, '..', 'webflow-scripts', 'modules', 'google.js');
const SRC = 'https://cdn.jsdelivr.net/gh/x/y@latest/dist/digi2-loader.min.js';
const BASE = 'https://cdn.jsdelivr.net/gh/x/y@latest/dist/modules/';

function decl(attrs) {
  return {
    attributes: Object.keys(attrs).map((name) => ({ name })),
    getAttribute: (n) => (Object.prototype.hasOwnProperty.call(attrs, n) ? attrs[n] : null),
  };
}

function page(tagAttrs, decls) {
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
    querySelectorAll: (sel) => (sel.indexOf('digi2-module') !== -1 ? (decls || []) : []),
    querySelector: () => null,
    currentScript: {
      src: SRC,
      getAttribute: (n) => (n === 'src' ? SRC : Object.prototype.hasOwnProperty.call(tagAttrs, n) ? tagAttrs[n] : null),
      hasAttribute: (n) => Object.prototype.hasOwnProperty.call(tagAttrs, n),
      attributes: Object.keys(tagAttrs).map((name) => ({ name })),
    },
    head: { appendChild(el) { injected.push(el); } },
    body: { appendChild() {} },
    documentElement: {},
    createElement: () => ({ setAttribute() {}, addEventListener() {} }),
  };
  window.document = document;
  const quiet = Object.assign({}, console, { warn: (...a) => warnings.push(a.join(' ')), error: () => {} });
  const context = vm.createContext({
    window, document, console: quiet, navigator: { userAgent: 'node-test' },
    setTimeout, clearTimeout, MutationObserver: class { observe() {} }, Promise,
  });
  vm.runInContext(fs.readFileSync(LOADER, 'utf8'), context, { filename: LOADER });
  function runSecond(src, attrs) {
    document.currentScript = {
      src,
      getAttribute: (n) => (n === 'src' ? src : Object.prototype.hasOwnProperty.call(attrs, n) ? attrs[n] : null),
      hasAttribute: (n) => Object.prototype.hasOwnProperty.call(attrs, n),
      attributes: Object.keys(attrs).map((name) => ({ name })),
    };
    vm.runInContext(fs.readFileSync(LOADER, 'utf8'), context, { filename: LOADER });
  }
  return { window, warnings, runSecond, srcs: () => injected.map((s) => s.src).filter(Boolean) };
}

test('d2-gtm on the loader tag sets the container id', () => {
  const p = page({ 'd2-gtm': 'GTM-ABC1234' });
  assert.equal(p.window.digi2._gtmId, 'GTM-ABC1234');
  assert.deepEqual(p.srcs(), [BASE + 'google.min.js']);
  assert.deepEqual(p.warnings, []);
});

test('d2-gtm on a page declaration does not replace the loader tag id', () => {
  const p = page({ 'd2-gtm': 'GTM-ABC1234' }, [decl({ 'd2-gtm': 'GTM-EVIL999' })]);
  assert.equal(p.window.digi2._gtmId, 'GTM-ABC1234');
  assert.ok(p.warnings.some((w) => w.indexOf('GTM-EVIL999') !== -1));
});

test('d2-gtm on a page declaration does not add a container, but loads the google module', () => {
  const p = page({}, [decl({ 'd2-gtm': 'GTM-EVIL999' })]);
  assert.equal(p.window.digi2._gtmId, undefined);
  assert.deepEqual(p.srcs(), [BASE + 'google.min.js']);
});

test('a value that is not a GTM-XXXX id is refused on the loader tag', () => {
  for (const bad of ['GTM-ABC&l=x', 'GTM-AB', 'UA-123', 'GTM-ABC1234"><x', ' GTM-']) {
    const p = page({ 'd2-gtm': bad });
    assert.equal(p.window.digi2._gtmId, undefined, bad);
    assert.ok(p.warnings.length > 0, 'warns for ' + bad);
  }
});

test('surrounding spaces in a valid id are trimmed', () => {
  const p = page({ 'd2-gtm': ' GTM-ABC1234 ' });
  assert.equal(p.window.digi2._gtmId, 'GTM-ABC1234');
});

test('a lower-case id is the same container, upper-cased', () => {
  const p = page({ 'd2-gtm': 'gtm-abc1234' });
  assert.equal(p.window.digi2._gtmId, 'GTM-ABC1234');
  assert.deepEqual(p.warnings, []);
});

test('the same id on a declaration as on the loader tag gives no warning', () => {
  const p = page({ 'd2-gtm': 'GTM-ABC1234' }, [decl({ 'd2-gtm': 'GTM-ABC1234' })]);
  assert.equal(p.window.digi2._gtmId, 'GTM-ABC1234');
  assert.deepEqual(p.warnings, []);
});

test('a second loader does not replace the site loader container', () => {
  const p = page({ 'd2-gtm': 'GTM-ABC1234' });
  const ctxWindow = p.window;
  // second loader on the same page, with another id on its own tag
  const second = {
    src: 'https://cdn.jsdelivr.net/gh/x/y@v1.12.1/dist/digi2-loader.min.js',
    attrs: { 'd2-gtm': 'GTM-OTHER99' },
  };
  p.runSecond(second.src, second.attrs);
  assert.equal(ctxWindow.digi2._gtmId, 'GTM-ABC1234');
  assert.ok(p.warnings.some((w) => w.indexOf('GTM-OTHER99') !== -1));
});

test('a second loader brings its own container when the site loader has none', () => {
  // Documented since the #97 review: the second loader's own tag (never a
  // declaration) may set the id when the site loader did not.
  const p = page({});
  assert.equal(p.window.digi2._gtmId || null, null);
  p.runSecond('https://cdn.jsdelivr.net/gh/x/y@v1.12.1/dist/digi2-loader.min.js', { 'd2-gtm': 'GTM-OTHER99' });
  assert.equal(p.window.digi2._gtmId, 'GTM-OTHER99');
});

function runGoogle(gtmId) {
  const scripts = [];
  const warnings = [];
  const first = { parentNode: { insertBefore: (el) => scripts.push(el) } };
  const document = {
    readyState: 'complete',
    addEventListener() {},
    getElementsByTagName: () => [first],
    createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }),
    body: { insertBefore() {}, appendChild() {}, firstChild: null },
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  const window = {
    document, dataLayer: [], addEventListener() {},
    localStorage: { getItem: () => null, setItem() {} },
    digi2: { _gtmId: gtmId, on() {}, emit() {}, log() {}, attr: () => null },
  };
  const quiet = Object.assign({}, console, { warn: (...a) => warnings.push(a.join(' ')), log: () => {} });
  const context = vm.createContext({ window, document, console: quiet, localStorage: window.localStorage, setTimeout, clearTimeout });
  try { vm.runInContext(fs.readFileSync(GOOGLE, 'utf8'), context, { filename: GOOGLE }); } catch (e) { /* rest of the module needs more DOM */ }
  return { srcs: scripts.map((s) => s.src).filter(Boolean), warnings };
}

test('google.js on its own injects GTM only for a GTM-XXXX id', () => {
  assert.deepEqual(runGoogle('GTM-ABC1234').srcs, ['https://www.googletagmanager.com/gtm.js?id=GTM-ABC1234']);
  assert.deepEqual(runGoogle('gtm-abc1234').srcs, ['https://www.googletagmanager.com/gtm.js?id=GTM-ABC1234']);
  const bad = runGoogle('GTM-ABC1234&l=evil');
  assert.deepEqual(bad.srcs, []);
  assert.ok(bad.warnings.length > 0);
});
