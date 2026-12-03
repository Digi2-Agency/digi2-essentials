const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const scrollPath = path.join(__dirname, '..', 'webflow-scripts', 'modules', 'scroll.js');
const SOURCE = fs.readFileSync(scrollPath, 'utf8');

// Minimal DOM: elements found by id (#x) or attribute ([d2-scroll]); layout is
// a fixed document-space top/height per element. Clicks go through a capture
// phase and a bubble phase on document, so a stopPropagation() in capture keeps
// bubble listeners (Webflow's jQuery handler lives there) from running.
function createEl(tag, attrs, layout) {
  const el = {
    tagName: tag.toUpperCase(),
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
  Object.defineProperty(el, 'id', { get() { return el.attributes.id || ''; } });
  return el;
}

function matches(node, sel) {
  if (sel.indexOf(',') !== -1) return sel.split(',').some((part) => matches(node, part.trim()));
  if (sel.charAt(0) === '#') return node.attributes.id === sel.slice(1);
  const m = /^\[([^\]=]+)\]$/.exec(sel);
  return !!(m && node.hasAttribute(m[1]));
}

// opts.before(add) adds elements before the module runs (auto-init tests);
// opts.readyState defaults to 'complete'.
function setup(opts) {
  opts = opts || {};
  const els = [];
  const listeners = { capture: {}, bubble: {} };
  const calls = [];
  const pushed = [];
  const win = {
    scrollY: opts.scrollY || 0,
    innerHeight: opts.innerHeight || 800,
    scrollTo(x, y) { calls.push(y); },
    addEventListener() {},
    location: { hash: opts.hash || '' },
    history: { pushState(state, title, url) { pushed.push(url); win.location.hash = url; } },
    matchMedia: (q) => ({ matches: !!opts.reduced && q.indexOf('prefers-reduced-motion') !== -1 }),
  };
  // Run animation to completion synchronously: each frame is 10 s after the last.
  let frame = 0;
  win.requestAnimationFrame = (fn) => { fn(frame++ * 10000); };
  const doc = {
    readyState: opts.readyState || 'complete',
    addEventListener(type, fn, capture) {
      const bucket = listeners[capture === true ? 'capture' : 'bubble'];
      (bucket[type] = bucket[type] || []).push(fn);
    },
    querySelectorAll(sel) { return els.filter((e) => matches(e, sel)); },
    querySelector(sel) { return els.find((e) => matches(e, sel)) || null; },
  };
  function add(attrs, layout, tag) {
    const el = createEl(tag || 'div', attrs, layout);
    el.getBoundingClientRect = () => ({ top: el._top - win.scrollY, height: el._height });
    els.push(el);
    return el;
  }
  if (opts.before) opts.before(add);
  const ctx = { window: win, document: doc, requestAnimationFrame: (fn) => win.requestAnimationFrame(fn), Array, Object, Math, Number, String, console };
  win.digi2 = {};
  vm.createContext(ctx);
  vm.runInContext(SOURCE, ctx);
  function fire(type) {
    (listeners.capture[type] || []).concat(listeners.bubble[type] || []).forEach((fn) => fn({ type }));
  }
  // Stand-in for Webflow's "click.wf-scroll": bubble phase on document,
  // scrolls hash links to the section top (records -1 as a marker).
  const webflow = { runs: 0 };
  function installWebflow() {
    doc.addEventListener('click', (e) => {
      const a = e.target.closest('[href]');
      if (a && a.tagName === 'A' && String(a.getAttribute('href')).indexOf('#') !== -1) {
        webflow.runs++;
        e.preventDefault();
        calls.push(-1);
      }
    }, false);
  }
  function click(target) {
    const e = {
      target, defaultPrevented: false, stopped: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.stopped = true; },
      stopImmediatePropagation() { this.stopped = true; },
    };
    for (const fn of listeners.capture.click || []) { if (e.stopped) break; fn(e); }
    for (const fn of listeners.bubble.click || []) { if (e.stopped) break; fn(e); }
    return e;
  }
  function lastY() { return calls[calls.length - 1]; }
  return { win, add, click, calls, pushed, lastY, fire, listeners, webflow, installWebflow, scroll: win.digi2.scroll };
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
  // visible area under the 80 px offset: 2000 - 80 - (800 - 80 - 300) / 2
  assert.equal(t.lastY(), 1710);
});

test('d2-scroll-block="center" on the target works too, with scrollY already > 0', () => {
  const t = setup({ innerHeight: 800, scrollY: 500 });
  t.add({ id: 'a', 'd2-scroll-block': 'center' }, { top: 2000, height: 200 });
  const link = t.add({ 'd2-scroll': '#a' });
  t.scroll.init();
  t.click(link);
  assert.equal(t.lastY(), 2000 - 80 - (720 - 200) / 2);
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
  t.add({ id: 'exact' }, { top: 4000, height: 720 }); // == 800 - 80: does not fit
  const a = t.add({ 'd2-scroll': '#tall', 'd2-scroll-block': 'center' });
  const b = t.add({ 'd2-scroll': '#exact', 'd2-scroll-block': 'center' });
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
  assert.equal(t.lastY(), 1710);
  t.scroll.to('#a', { block: 'start' });
  assert.equal(t.lastY(), 1920);

  const u = setup({ innerHeight: 800 });
  u.add({ id: 'a' }, { top: 2000, height: 300 });
  u.scroll.init();
  u.scroll.to('a', { block: 'center' });
  assert.equal(u.lastY(), 1710);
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
  assert.deepEqual(t.calls, [1710]);
});

// --- Webflow takeover (capture phase) ---------------------------------------

test('Webflow: one click on <a href="#a" d2-scroll> = one scroll, ours, centred', () => {
  const t = setup({ innerHeight: 800 });
  t.add({ id: 'a' }, { top: 2000, height: 300 });
  const link = t.add({ href: '#a', 'd2-scroll': '#a', 'd2-scroll-block': 'center' }, null, 'a');
  t.installWebflow(); // webflow.js runs before the loader
  t.scroll.init();
  t.calls.length = 0;
  const e = t.click(link);
  assert.equal(t.webflow.runs, 0, "Webflow's handler must not run");
  assert.ok(e.defaultPrevented);
  assert.ok(!t.calls.includes(-1));
  assert.equal(t.lastY(), 1710);
  assert.deepEqual(t.pushed, ['#a']);
});

test('Webflow: hash is not pushed again when already in the URL, nor with updateHash:false', () => {
  const t = setup({ hash: '#a' });
  t.add({ id: 'a' }, { top: 2000, height: 300 });
  const link = t.add({ href: '#a', 'd2-scroll': '#a' }, null, 'a');
  t.scroll.init();
  t.click(link);
  assert.deepEqual(t.pushed, []);

  const u = setup();
  u.add({ id: 'a' }, { top: 2000, height: 300 });
  const l2 = u.add({ href: '#a', 'd2-scroll': '#a' }, null, 'a');
  u.scroll.init({ updateHash: false });
  u.click(l2);
  assert.deepEqual(u.pushed, []);
  assert.equal(u.lastY(), 1920);
});

test('a non-anchor d2-scroll element does not stop propagation or touch the URL', () => {
  const t = setup();
  t.add({ id: 'a' }, { top: 2000, height: 300 });
  const btn = t.add({ 'd2-scroll': '#a' }, null, 'button');
  t.scroll.init();
  const e = t.click(btn);
  assert.ok(e.defaultPrevented);
  assert.equal(e.stopped, false);
  assert.deepEqual(t.pushed, []);
});

test('missing target: the click is left alone (href / Webflow still work)', () => {
  const t = setup();
  const link = t.add({ href: '#nope', 'd2-scroll': '#nope' }, null, 'a');
  t.installWebflow();
  t.scroll.init();
  const e = t.click(link);
  assert.equal(t.webflow.runs, 1);
  assert.equal(e.stopped, false);
});

// --- Auto-init ----------------------------------------------------------------

test('auto-init: page with [d2-scroll] works without calling init()', () => {
  let link;
  const t = setup({ innerHeight: 800, before(add) {
    add({ id: 'a' }, { top: 2000, height: 300 });
    link = add({ href: '#a', 'd2-scroll': '#a', 'd2-scroll-block': 'center' }, null, 'a');
  } });
  t.installWebflow();
  assert.equal((t.listeners.capture.click || []).length, 1);
  t.click(link);
  assert.equal(t.webflow.runs, 0);
  assert.equal(t.lastY(), 2000 - 80 - (800 - 80 - 300) / 2);
});

test('auto-init waits for DOMContentLoaded while the document is loading', () => {
  let link;
  const t = setup({ readyState: 'loading', before(add) {
    add({ id: 'a' }, { top: 2000, height: 300 });
    link = add({ 'd2-scroll': '#a' }, null, 'button');
  } });
  assert.equal((t.listeners.capture.click || []).length, 0);
  t.fire('DOMContentLoaded');
  assert.equal(t.listeners.capture.click.length, 1);
  t.click(link);
  assert.equal(t.lastY(), 1920);
});

test('auto-init: nothing attached on a page without d2-scroll', () => {
  const t = setup();
  assert.equal((t.listeners.capture.click || []).length, 0);
});

test('init() after auto-init swaps options without a second listener', () => {
  let link;
  const t = setup({ before(add) {
    add({ id: 'a' }, { top: 2000, height: 300 });
    link = add({ 'd2-scroll': '#a' }, null, 'button');
  } });
  t.scroll.init({ offset: 50 });
  assert.equal(t.listeners.capture.click.length, 1);
  t.calls.length = 0;
  t.click(link);
  assert.equal(t.lastY(), 1950);
  assert.ok(t.calls.length > 0 && t.calls.every((y) => y !== -1));
});

test('to() works before init() (defaults)', () => {
  const t = setup();
  t.add({ id: 'a' }, { top: 2000, height: 300 });
  t.scroll.to('#a');
  assert.equal(t.lastY(), 1920);
});

// --- Offset per link / target --------------------------------------------------

test('d2-scroll-offset on the link wins over the target and the option', () => {
  const t = setup();
  t.add({ id: 'a', 'd2-scroll-offset': '60' }, { top: 2000, height: 300 });
  const l1 = t.add({ 'd2-scroll': '#a', 'd2-scroll-offset': '100' }, null, 'button');
  const l2 = t.add({ 'd2-scroll': '#a' }, null, 'button');
  t.scroll.init();
  t.click(l1);
  assert.equal(t.lastY(), 1900);
  t.click(l2);
  assert.equal(t.lastY(), 1940);
});

test('d2-scroll-offset="auto" = height of the fixed header', () => {
  const t = setup();
  const nav = t.add({ class: 'w-nav' }, { top: 0, height: 100 });
  t.win.getComputedStyle = (el) => ({ position: el === nav ? 'fixed' : 'static' });
  // matches() knows only #id and [attr]: mark the nav for the header query
  nav.attributes['d2-scroll-header'] = '';
  t.add({ id: 'a' }, { top: 2000, height: 300 });
  const link = t.add({ 'd2-scroll': '#a', 'd2-scroll-offset': 'auto' }, null, 'button');
  t.scroll.init();
  t.click(link);
  assert.equal(t.lastY(), 1900);
});

test('Mapeciaki numbers: 692 px form, 731 px screen, 100 px nav -> centred under the nav', () => {
  const t = setup({ innerHeight: 731 });
  t.add({ id: 'form', 'd2-scroll-block': 'center', 'd2-scroll-offset': '100' }, { top: 3000, height: 692 });
  t.add({ id: 'cards', 'd2-scroll-block': 'center', 'd2-scroll-offset': '100' }, { top: 5000, height: 632 });
  t.scroll.init();
  t.scroll.to('#form');           // 692 >= 631: does not fit -> start
  assert.equal(t.lastY(), 2900);
  t.scroll.to('#cards');          // 632 >= 631: start as well
  assert.equal(t.lastY(), 4900);
  t.add({ id: 'box', 'd2-scroll-block': 'center', 'd2-scroll-offset': '100' }, { top: 7000, height: 431 });
  t.scroll.to('#box');            // (631 - 431) / 2 = 100 under the nav
  assert.equal(t.lastY(), 7000 - 100 - 100);
});
