// d2-promo / d2-promo-state: the loader tag wins over a page declaration and
// over a second loader (audit 2026-12-09 pt 6, v1.14.0).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const LOADER = path.join(__dirname, '..', 'webflow-scripts', 'digi2-loader.js');
const SRC = 'https://cdn.jsdelivr.net/gh/Digi2-Agency/digi2-essentials@latest/dist/digi2-loader.min.js';
const A = 'https://api.2destate.com/api/v1/projects/a/promo-state';
const B = 'https://api.2destate.com/api/v1/projects/b/promo-state';

function el(attrs) {
  return {
    nodeType: 1,
    src: attrs.src,
    attributes: Object.keys(attrs).map((name) => ({ name })),
    getAttribute: (n) => (n in attrs ? attrs[n] : null),
    hasAttribute: (n) => n in attrs,
    querySelectorAll: () => [],
  };
}

function page(tagAttrs, declarations) {
  const warnings = [];
  const injected = [];
  const document = {
    readyState: 'complete', documentElement: {}, body: {},
    currentScript: el(Object.assign({ src: SRC }, tagAttrs)),
    querySelector: () => null,
    querySelectorAll: (s) => (s.indexOf('digi2-module') !== -1 ? (declarations || []).map(el) : []),
    createElement: () => ({}),
    head: { appendChild: (s) => injected.push(s) },
    addEventListener() {}, removeEventListener() {},
  };
  const window = {
    location: { search: '', href: 'https://example.com/' }, document, innerWidth: 1440,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout,
  };
  const context = vm.createContext({
    window, document, navigator: { userAgent: 'node-test' }, setTimeout, clearTimeout, Promise,
    console: { log() {}, info() {}, error() {}, warn: (...a) => warnings.push(a.join(' ')) },
    MutationObserver: class { observe() {} },
  });
  const run = () => vm.runInContext(fs.readFileSync(LOADER, 'utf8'), context, { filename: LOADER });
  run();
  return {
    digi2: window.digi2,
    warnings,
    srcs: () => injected.map((s) => s.src).filter(Boolean),
    second(attrs) { document.currentScript = el(Object.assign({ src: SRC }, attrs)); run(); },
  };
}

const CASES = [['d2-promo', '_promoEndpoint', A, B], ['d2-promo-state', '_promoState', 'inactive', 'active']];

for (const [attr, key, first, other] of CASES) {
  test(attr + ': loader tag only', () => {
    const p = page({ [attr]: first });
    assert.equal(p.digi2[key], first);
    assert.deepEqual(p.warnings, []);
    assert.ok(p.srcs().some((s) => s.endsWith('promo.min.js')));
  });

  test(attr + ': a declaration does not replace the loader tag', () => {
    const p = page({ [attr]: first }, [{ [attr]: other }]);
    assert.equal(p.digi2[key], first);
    assert.equal(p.warnings.length, 1);
    assert.match(p.warnings[0], new RegExp(attr + ' on a page declaration is ignored'));
  });

  test(attr + ': a declaration is used when the loader tag has none, the first one wins', () => {
    const p = page({}, [{ [attr]: first }, { [attr]: other }]);
    assert.equal(p.digi2[key], first);
    assert.equal(p.warnings.length, 1);
    assert.ok(p.srcs().some((s) => s.endsWith('promo.min.js')));
  });

  test(attr + ': the same value twice gives no warning', () => {
    const p = page({ [attr]: first }, [{ [attr]: first }]);
    assert.equal(p.digi2[key], first);
    assert.deepEqual(p.warnings, []);
  });

  test(attr + ': a second loader keeps the value of the first', () => {
    const p = page({ [attr]: first });
    p.second({ [attr]: other });
    assert.equal(p.digi2[key], first);
    assert.ok(p.warnings.some((w) => w.indexOf(attr + ' on a second loader is ignored') !== -1));
  });

  test(attr + ': a second loader tag beats a declaration read earlier', () => {
    const p = page({}, [{ [attr]: other }]);
    p.second({ [attr]: first });
    assert.equal(p.digi2[key], first);
  });
}

test('the endpoint from the loader tag and the state from a declaration work together', () => {
  const p = page({ 'd2-promo': A }, [{ 'd2-promo-state': 'active' }]);
  assert.equal(p.digi2._promoEndpoint, A);
  assert.equal(p.digi2._promoState, 'active');
  assert.deepEqual(p.warnings, []);
});

test('d2-floating-dock was removed: a warning, no request', () => {
  const p = page({ 'd2-floating-dock': '' });
  assert.deepEqual(p.srcs(), []);
  assert.ok(p.warnings.some((w) => w.indexOf('"floating-dock"') !== -1));
});
