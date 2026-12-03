const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const scrollPath = path.join(__dirname, '..', 'webflow-scripts', 'modules', 'scroll.js');
const SOURCE = fs.readFileSync(scrollPath, 'utf8');

// Minimal DOM: elements found by id (#x) or attribute ([d2-scroll]); layout is
// a fixed document-space top/height per element.
function createEl(attrs, layout) {
  const el = {
    attributes: Object.assign({}, attrs || {}),
    parentElement: null,
    _top: (layout && layout.top) || 0,
    _height: (layout && layout.height) || 0,
    classList: { add() {}, remove() {} },
    getAttribute(n) { return Object.prototype.hasOwnProperty.call(this.attributes, n) ? this.attributes[n] : null; },
    hasAttribute(n) { return Object.prototype.hasOwnProperty.call(this.attributes, n); },
    closest(sel) {
      let node = this;
      while (node) { if (matches(node, sel)) return node; node = node.parentElement; }
      return null;
    },
  };
  return el;
}

function matches(node, sel) {
  if (sel.charAt(0) === '#') return node.attributes.id === sel.slice(1);
  const m = /^\[([^\]=]+)\]$/.exec(sel);
  return !!(m && node.hasAttribute(m[1]));
}

function setup(opts) {
  opts = opts || {};
  const els = [];
  const listeners = {};
  const calls = [];
  const win = {
    scrollY: opts.scrollY || 0,
    innerHeight: opts.innerHeight || 800,
    scrollTo(x, y) { calls.push(y); },
    addEventListener() {},
    matchMedia: (q) => ({ matches: !!opts.reduced && q.indexOf('prefers-reduced-motion') !== -1 }),
  };
  // Run animation to completion synchronously: each frame is 10 s after the last.
  let frame = 0;
  win.requestAnimationFrame = (fn) => { fn(frame++ * 10000); };
  const doc = {
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    querySelectorAll(sel) { return els.filter((e) => matches(e, sel)); },
    querySelector(sel) { return els.find((e) => matches(e, sel)) || null; },
  };
  const ctx = { window: win, document: doc, requestAnimationFrame: (fn) => win.requestAnimationFrame(fn), Array, Object, Math, Number, String, console };
  win.digi2 = {};
  vm.createContext(ctx);
  vm.runInContext(SOURCE, ctx);
  // getBoundingClientRect follows the current scroll position.
  function add(attrs, layout) {
    const el = createEl(attrs, layout);
    el.getBoundingClientRect = () => ({ top: el._top - win.scrollY, height: el._height });
    els.push(el);
    return el;
  }
  function click(target) {
    const e = { target, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    (listeners.click || []).forEach((fn) => fn(e));
    return e;
  }
  function lastY() { return calls[calls.length - 1]; }
  return { win, add, click, calls, lastY, scroll: win.digi2.scroll };
}

test('default stays top - offset (no d2-scroll-block)', () => {
  const t = setup();
  const sec = t.add({ id: 'a' }, { top: 2000, height: 300 });
  const link = t.add({ 'd2-scroll': '#a' });
  t.scroll.init();
  t.click(link);
  assert.equal(t.lastY(), 2000 - 80);
  assert.ok(sec);
});

test('d2-scroll-block="center" on the link centres the target', () => {
  const t = setup({ innerHeight: 800 });
  t.add({ id: 'a' }, { top: 2000, height: 300 });
  const link = t.add({ 'd2-scroll': '#a', 'd2-scroll-block': 'center' });
  t.scroll.init();
  t.click(link);
  // 2000 - (800 - 300) / 2
  assert.equal(t.lastY(), 1750);
});

test('d2-scroll-block="center" on the target works too, with scrollY already > 0', () => {
  const t = setup({ innerHeight: 800, scrollY: 500 });
  t.add({ id: 'a', 'd2-scroll-block': 'center' }, { top: 2000, height: 200 });
  const link = t.add({ 'd2-scroll': '#a' });
  t.scroll.init();
  t.click(link);
  assert.equal(t.lastY(), 2000 - 300);
});

test('the link attribute wins over the target attribute', () => {
  const t = setup({ innerHeight: 800 });
  t.add({ id: 'a', 'd2-scroll-block': 'center' }, { top: 2000, height: 200 });
  const link = t.add({ 'd2-scroll': '#a', 'd2-scroll-block': 'start' });
  t.scroll.init();
  t.click(link);
  assert.equal(t.lastY(), 1920);
});

test('a target taller than the room under the offset falls back to start', () => {
  const t = setup({ innerHeight: 800 });
  t.add({ id: 'tall' }, { top: 2000, height: 1000 });
  t.add({ id: 'almost' }, { top: 4000, height: 700 }); // gap 50 < offset 80
  const a = t.add({ 'd2-scroll': '#tall', 'd2-scroll-block': 'center' });
  const b = t.add({ 'd2-scroll': '#almost', 'd2-scroll-block': 'center' });
  t.scroll.init();
  t.click(a);
  assert.equal(t.lastY(), 1920);
  t.click(b);
  assert.equal(t.lastY(), 3920);
});

test('JS: block option in init() and per call in to()', () => {
  const t = setup({ innerHeight: 800 });
  t.add({ id: 'a' }, { top: 2000, height: 300 });
  t.scroll.init({ block: 'center' });
  t.scroll.to('#a');
  assert.equal(t.lastY(), 1750);
  t.scroll.to('#a', { block: 'start' });
  assert.equal(t.lastY(), 1920);

  const u = setup({ innerHeight: 800 });
  u.add({ id: 'a' }, { top: 2000, height: 300 });
  u.scroll.init();
  u.scroll.to('a', { block: 'center' });
  assert.equal(u.lastY(), 1750);
});

test('an unknown value is ignored (falls through to the default)', () => {
  const t = setup();
  t.add({ id: 'a' }, { top: 2000, height: 300 });
  const link = t.add({ 'd2-scroll': '#a', 'd2-scroll-block': 'middle' });
  t.scroll.init();
  t.click(link);
  assert.equal(t.lastY(), 1920);
});

test('center never scrolls above the page top', () => {
  const t = setup({ innerHeight: 800 });
  t.add({ id: 'a' }, { top: 100, height: 200 });
  t.scroll.init();
  t.scroll.to('#a', { block: 'center' });
  assert.equal(t.lastY(), 0);
});

test('prefers-reduced-motion: center scroll is one instant jump', () => {
  const t = setup({ innerHeight: 800, reduced: true });
  t.add({ id: 'a' }, { top: 2000, height: 300 });
  t.scroll.init();
  t.calls.length = 0;
  t.scroll.to('#a', { block: 'center' });
  assert.deepEqual(t.calls, [1750]);
});
