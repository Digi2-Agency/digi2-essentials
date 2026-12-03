const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const scrollPath = path.join(__dirname, '..', 'webflow-scripts', 'modules', 'scroll.js');
const SOURCE = fs.readFileSync(scrollPath, 'utf8');

// Minimal DOM: elements found by id (#x) or attribute ([d2-scroll]); layout is
// a fixed document-space top/height per element. Clicks go capture (document)
// -> the element's own listeners -> bubble (document), honouring
// stopPropagation(). A mini jQuery delegates namespaced handlers from one native
// bubble listener on document, like the real one (Webflow's "click.wf-scroll").
function createEl(tag, attrs, layout) {
  const el = {
    tagName: tag.toUpperCase(),
    attributes: Object.assign({}, attrs || {}),
    parentElement: null,
    _top: (layout && layout.top) || 0,
    _height: (layout && layout.height) || 0,
    classList: { add() {}, remove() {} },
    _own: [],
    addEventListener(type, fn) { if (type === 'click') this._own.push(fn); },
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
  if (sel.charAt(0) === '.') return String(node.attributes.class || '').split(/\s+/).includes(sel.slice(1));
  if (sel === 'a[href]') return node.tagName === 'A' && node.hasAttribute('href');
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
    _listeners: {},
    addEventListener(type, fn) { (win._listeners[type] = win._listeners[type] || []).push(fn); },
    location: { hash: opts.hash || '', host: 'example.com', pathname: '/page' },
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
    getElementById(id) { return els.find((e) => e.attributes.id === id) || null; },
  };
  function add(attrs, layout, tag) {
    const el = createEl(tag || 'div', attrs, layout);
    if (el.tagName === 'A') {
      // HTMLAnchorElement's resolved URL parts, against https://example.com/page
      const u = () => new URL(el.attributes.href || '', 'https://example.com/page');
      Object.defineProperty(el, 'host', { get: () => u().host });
      Object.defineProperty(el, 'pathname', { get: () => u().pathname });
    }
    el.getBoundingClientRect = () => ({ top: el._top - win.scrollY, height: el._height });
    els.push(el);
    return el;
  }
  // Mini jQuery: $(document).on('click.ns', selector?, fn) / .off('click.ns'),
  // $._data(document, 'events').click = [{ namespace, selector, handler }].
  const jq = { click: [], bound: false };
  function jqDispatch(e) {
    jq.click.slice().forEach((h) => {
      const cur = h.selector ? e.target.closest(h.selector) : doc;
      if (!cur) return;
      h.handler.call(cur, { target: e.target, currentTarget: cur, metaKey: e.metaKey, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey,
        altKey: e.altKey, button: e.button, preventDefault() { e.preventDefault(); }, stopPropagation() {} });
    });
  }
  function $(node) {
    return {
      on(evNs, sel, fn) {
        if (typeof sel === 'function') { fn = sel; sel = undefined; }
        const [type, ns] = evNs.split('.');
        if (type !== 'click') return this;
        if (!jq.bound) { jq.bound = true; doc.addEventListener('click', jqDispatch, false); }
        jq.click.push({ namespace: ns || '', selector: sel, handler: fn });
        return this;
      },
      off(evNs) {
        const ns = evNs.split('.')[1];
        jq.click = jq.click.filter((h) => h.namespace !== ns);
        return this;
      },
    };
  }
  $._data = () => ({ click: jq.click });
  if (opts.jquery !== false) win.jQuery = $;
  // Stand-in for Webflow's "click.wf-scroll" on a[href*="#"]: scrolls to the
  // section top (records -1 as a marker).
  const webflow = { runs: 0 };
  function installWebflow() {
    $(doc).on('click.wf-scroll', '[href]', function (e) {
      if (String(this.getAttribute('href')).indexOf('#') === -1) return;
      webflow.runs++;
      e.preventDefault();
      calls.push(-1);
    });
  }
  if (opts.webflowFirst) installWebflow();
  if (opts.before) opts.before(add);
  const ctx = { window: win, document: doc, requestAnimationFrame: (fn) => win.requestAnimationFrame(fn), Array, Object, Math, Number, String, console };
  win.digi2 = {};
  vm.createContext(ctx);
  vm.runInContext(SOURCE, ctx);
  function fire(type) {
    (listeners.capture[type] || []).concat(listeners.bubble[type] || []).forEach((fn) => fn({ type }));
  }
  function fireWin(type) { (win._listeners[type] || []).forEach((fn) => fn({ type })); }
  function click(target) {
    const e = {
      target, defaultPrevented: false, stopped: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.stopped = true; },
      stopImmediatePropagation() { this.stopped = true; },
    };
    for (const fn of listeners.capture.click || []) { if (e.stopped) break; fn(e); }
    if (!e.stopped) target._own.forEach((fn) => fn(e));
    for (const fn of listeners.bubble.click || []) { if (e.stopped) break; fn(e); }
    return e;
  }
  function lastY() { return calls[calls.length - 1]; }
  return { win, doc, add, click, calls, pushed, lastY, fire, fireWin, listeners, jq, webflow, installWebflow, scroll: win.digi2.scroll };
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

test('Webflow: one click on <a href="#a" d2-scroll> = one scroll, ours; the click still reaches everyone', () => {
  const t = setup({ innerHeight: 800, webflowFirst: true });
  t.add({ id: 'a' }, { top: 2000, height: 300 });
  const link = t.add({ href: '#a', 'd2-scroll': '#a', 'd2-scroll-block': 'center' }, null, 'a');
  const seen = { link: 0, doc: 0 };
  link.addEventListener('click', () => { seen.link++; });            // e.g. prz-v3-120.js
  t.doc.addEventListener('click', () => { seen.doc++; }, false);     // e.g. GTM gtm.linkClick
  t.scroll.init();
  t.calls.length = 0;
  const e = t.click(link);
  assert.equal(t.webflow.runs, 0, "Webflow's wf-scroll handler must skip a d2-scroll link");
  assert.equal(e.stopped, false, 'the click must not be stopped');
  assert.deepEqual(seen, { link: 1, doc: 1 });
  assert.ok(e.defaultPrevented);
  assert.ok(!t.calls.includes(-1));
  assert.equal(t.lastY(), 1710);
  assert.deepEqual(t.pushed, ['#a']);
});

test('Webflow: a plain anchor (no d2-scroll) still gets Webflow\'s scroll', () => {
  const t = setup({ webflowFirst: true });
  t.add({ id: 'a' }, { top: 2000, height: 300 });
  t.add({ 'd2-scroll': '#a' }, null, 'button');
  const plain = t.add({ href: '#a' }, null, 'a');
  t.scroll.init();
  t.calls.length = 0;
  t.click(plain);
  assert.equal(t.webflow.runs, 1);
  assert.deepEqual(t.calls, [-1]);
});

test('Webflow bound after us: wrapped on window load, never twice', () => {
  const t = setup();
  t.add({ id: 'a' }, { top: 2000, height: 300 });
  const link = t.add({ href: '#a', 'd2-scroll': '#a' }, null, 'a');
  t.scroll.init();
  t.installWebflow(); // webflow.js after the loader
  t.fireWin('load');
  t.fireWin('load');
  assert.equal(t.jq.click.filter((h) => h.namespace === 'wf-scroll').length, 1);
  t.click(link);
  assert.equal(t.webflow.runs, 0);
  assert.equal(t.lastY(), 1920);
});

test('Webflow.push: wrapping runs from Webflow\'s ready queue too', () => {
  let queued = null;
  const t = setup({ before() {} });
  t.win.Webflow = { push(fn) { queued = fn; } };
  t.add({ id: 'a' }, { top: 2000, height: 300 });
  const link = t.add({ href: '#a', 'd2-scroll': '#a' }, null, 'a');
  t.scroll.init();
  t.installWebflow();
  assert.equal(typeof queued, 'function');
  queued();
  t.click(link);
  assert.equal(t.webflow.runs, 0);
});

test('no jQuery: nothing to wrap, our scroll still works', () => {
  const t = setup({ jquery: false });
  t.add({ id: 'a' }, { top: 2000, height: 300 });
  const link = t.add({ href: '#a', 'd2-scroll': '#a' }, null, 'a');
  t.scroll.init();
  t.fireWin('load');
  const e = t.click(link);
  assert.equal(e.stopped, false);
  assert.equal(t.lastY(), 1920);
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
  const t = setup({ innerHeight: 800, webflowFirst: true, before(add) {
    add({ id: 'a' }, { top: 2000, height: 300 });
    link = add({ href: '#a', 'd2-scroll': '#a', 'd2-scroll-block': 'center' }, null, 'a');
  } });
  assert.equal((t.listeners.bubble.click || []).filter((fn) => fn.name === 'onLinkClick').length, 1);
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
  const ours = () => (t.listeners.bubble.click || []).filter((fn) => fn.name === 'onLinkClick').length;
  assert.equal(ours(), 0);
  t.fire('DOMContentLoaded');
  assert.equal(ours(), 1);
  t.click(link);
  assert.equal(t.lastY(), 1920);
});

test('auto-init: nothing attached on a page without d2-scroll', () => {
  const t = setup();
  assert.equal((t.listeners.bubble.click || []).length, 0);
});

test('init() after auto-init swaps options without a second listener', () => {
  let link;
  const t = setup({ before(add) {
    add({ id: 'a' }, { top: 2000, height: 300 });
    link = add({ 'd2-scroll': '#a' }, null, 'button');
  } });
  t.scroll.init({ offset: 50 });
  assert.equal(t.listeners.bubble.click.filter((fn) => fn.name === 'onLinkClick').length, 1);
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

test('offset auto: a fixed <nav class="nav_new"> found via elementFromPoint', () => {
  const t = setup();
  const nav = t.add({}, { top: 0, height: 100 }, 'nav');
  const inner = t.add({}, { top: 0, height: 40 }, 'a');
  inner.parentElement = nav;
  t.win.innerWidth = 1280;
  t.win.getComputedStyle = (el) => ({ position: el === nav ? 'fixed' : 'static' });
  t.doc.elementFromPoint = (x, y) => (y <= 100 ? inner : null);
  t.add({ id: 'a' }, { top: 2000, height: 300 });
  const link = t.add({ 'd2-scroll': '#a', 'd2-scroll-offset': 'auto' }, null, 'button');
  t.scroll.init();
  t.click(link);
  assert.equal(t.lastY(), 1900);
});

test('offset auto: a full-screen fixed overlay (cookie banner) on top of the nav is skipped', () => {
  // mapeciaki.pl without consent: #consentsBanner.d2c (fixed, top 0, 900 px)
  // covers nav.nav_new (fixed, 100 px). MUTACJA: without the height cap the
  // offset is 900 and the target lands at the bottom of the screen.
  const t = setup({ innerHeight: 900 });
  const nav = t.add({}, { top: 0, height: 100 }, 'nav');
  const navLink = t.add({}, { top: 0, height: 40 }, 'a');
  navLink.parentElement = nav;
  const banner = t.add({ id: 'consentsBanner', class: 'd2c' }, { top: 0, height: 900 });
  const bannerText = t.add({}, { top: 0, height: 900 }, 'p');
  bannerText.parentElement = banner;
  t.win.innerWidth = 1440;
  t.win.getComputedStyle = (el) => ({ position: el === nav || el === banner ? 'fixed' : 'static' });
  t.doc.elementsFromPoint = () => [bannerText, banner, navLink, nav];
  t.doc.elementFromPoint = () => bannerText;
  t.add({ id: 'a' }, { top: 2000, height: 300 });
  const link = t.add({ 'd2-scroll': '#a', 'd2-scroll-offset': 'auto' }, null, 'button');
  t.scroll.init();
  t.click(link);
  assert.equal(t.lastY(), 1900);
});

test('offset auto: a tall fixed <header> is skipped; d2-scroll-header is trusted at any height', () => {
  const t = setup({ innerHeight: 800 });
  const menu = t.add({ class: 'w-nav' }, { top: 0, height: 800 });
  t.win.getComputedStyle = (el) => ({ position: el === menu ? 'fixed' : 'static' });
  t.add({ id: 'a' }, { top: 2000, height: 300 });
  const link = t.add({ 'd2-scroll': '#a', 'd2-scroll-offset': 'auto' }, null, 'button');
  t.scroll.init();
  t.click(link);
  assert.equal(t.lastY(), 2000);                 // nothing header-sized: offset 0
  menu.attributes['d2-scroll-header'] = '';
  t.click(link);
  assert.equal(t.lastY(), 1200);
});

// --- Whole-page mode: d2-scroll-anchors ---------------------------------------

function anchorsPage(flagAttrs, extra) {
  let flag;
  const t = setup(Object.assign({ innerHeight: 800, webflowFirst: true, before(add) {
    flag = add(Object.assign({}, flagAttrs), null, 'body');
    add({ id: 'map' }, { top: 2000, height: 300 });
    add({ id: 'formularz' }, { top: 4000, height: 300 });
  } }, extra || {}));
  t.flag = flag;
  return t;
}

test('anchors: flag alone starts the module; <a href="#map"> is ours, centred', () => {
  const t = anchorsPage({ 'd2-scroll-anchors': 'center' });
  const link = t.add({ href: '#map' }, null, 'a');
  const seen = { link: 0, doc: 0 };
  link.addEventListener('click', () => { seen.link++; });
  t.doc.addEventListener('click', () => { seen.doc++; }, false);
  const e = t.click(link);
  assert.equal(t.webflow.runs, 0);
  assert.equal(e.stopped, false);
  assert.deepEqual(seen, { link: 1, doc: 1 });
  assert.equal(t.lastY(), 2000 - 80 - (720 - 300) / 2);
  assert.deepEqual(t.pushed, ['#map']);
});

test('anchors: same-page path link is ours, another page is not', () => {
  const t = anchorsPage({ 'd2-scroll-anchors': '' });
  const same = t.add({ href: '/page#map' }, null, 'a');
  const other = t.add({ href: '/inna#map' }, null, 'a');
  t.click(same);
  assert.equal(t.webflow.runs, 0);
  assert.equal(t.lastY(), 1920);
  t.calls.length = 0;
  t.click(other);
  assert.ok(!t.calls.some((y) => y !== -1), 'another page: not ours');
});

test('anchors: page offset from the flag, link/target attributes still win', () => {
  const t = anchorsPage({ 'd2-scroll-anchors': 'center', 'd2-scroll-offset': '100' });
  t.add({ id: 'opinie', 'd2-scroll-block': 'start' }, { top: 6000, height: 300 });
  const a = t.add({ href: '#map' }, null, 'a');
  const b = t.add({ href: '#opinie' }, null, 'a');
  const c = t.add({ href: '#map', 'd2-scroll-offset': '60' }, null, 'a');
  t.click(a);
  assert.equal(t.lastY(), 2000 - 100 - (700 - 300) / 2);
  t.click(b);
  assert.equal(t.lastY(), 5900);
  t.click(c);
  assert.equal(t.lastY(), 2000 - 60 - (740 - 300) / 2);
});

test('anchors: skipped links are left to Webflow / the browser', () => {
  const t = anchorsPage({ 'd2-scroll-anchors': 'center' });
  const skipped = [
    t.add({ href: '#' }, null, 'a'),                                   // empty link
    t.add({ id: 'q-next', href: '#formularz', 'd2-scroll-ignore': '' }, null, 'a'),
    t.add({ href: '#map', 'data-cal-link': 'mapeciaki/30min' }, null, 'a'),
    t.add({ href: '#map', class: 'w-tab-link' }, null, 'a'),
    t.add({ href: '#map', 'data-w-tab': 'Tab 1' }, null, 'a'),
    t.add({ href: '#map', target: '_blank' }, null, 'a'),
    t.add({ href: '#nie-ma' }, null, 'a'),                             // no target
  ];
  skipped.forEach((link) => {
    t.calls.length = 0;
    const e = t.click(link);
    const ours = t.calls.some((y) => y !== -1);
    assert.equal(ours, false, 'ours ran for ' + JSON.stringify(link.attributes));
    assert.equal(e.stopped, false);
  });
  // #q-next (d2-scroll-ignore) keeps Webflow's own scroll
  assert.ok(t.webflow.runs >= 1);
});

test('anchors: ctrl/cmd/middle click is not taken', () => {
  const t = anchorsPage({ 'd2-scroll-anchors': '' });
  const link = t.add({ href: '#map' }, null, 'a');
  const e = { target: link, metaKey: true, defaultPrevented: false, stopped: false,
    preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; } };
  t.listeners.bubble.click.forEach((fn) => fn(e));
  assert.equal(e.defaultPrevented, true, 'Webflow (stand-in) prevents it, not us');
  assert.ok(!t.calls.some((y) => y !== -1));
});

test('anchors: flag on the loader <script> works too; no flag = plain anchors untouched', () => {
  const t = setup({ webflowFirst: true, before(add) {
    add({ 'd2-scroll-anchors': '', src: 'digi2-loader.min.js' }, null, 'script');
    add({ id: 'map' }, { top: 2000, height: 300 });
  } });
  const link = t.add({ href: '#map' }, null, 'a');
  t.click(link);
  assert.equal(t.webflow.runs, 0);
  assert.equal(t.lastY(), 1920);

  const u = setup({ webflowFirst: true });
  u.add({ id: 'map' }, { top: 2000, height: 300 });
  u.add({ 'd2-scroll': '#map' }, null, 'button');
  u.scroll.init();
  const plain = u.add({ href: '#map' }, null, 'a');
  u.click(plain);
  assert.equal(u.webflow.runs, 1);
});

// --- Variant matrix gaps (tests/VARIANTS.md, scroll) ---------------------------

// digi2.attr stand-in: "desktop;mobile@767" → the value for the current width,
// as the loader resolves it (max-width breakpoints).
function responsiveAttr(win) {
  return (el, name, fallback) => {
    const raw = el.getAttribute(name);
    if (raw == null) return fallback;
    const parts = String(raw).split(';');
    let value = parts[0];
    parts.slice(1).forEach((p) => {
      const m = p.match(/^(.*)@(\d+)$/);
      if (m && win.innerWidth <= Number(m[2])) value = m[1];
    });
    return value;
  };
}

test('offset auto: a sticky <header> counts like a fixed one', () => {
  const t = setup();
  const header = t.add({}, { top: 0, height: 72 }, 'header');
  t.doc.querySelectorAll = (sel) => (sel.indexOf('header') !== -1 ? [header] : []);
  t.win.getComputedStyle = (el) => ({ position: el === header ? 'sticky' : 'static' });
  t.add({ id: 'a' }, { top: 2000, height: 300 });
  const link = t.add({ 'd2-scroll': '#a', 'd2-scroll-offset': 'auto' }, null, 'button');
  t.scroll.init();
  t.click(link);
  assert.equal(t.lastY(), 2000 - 72);
});

test('offset auto: a header that scrolls away (position static) adds nothing', () => {
  const t = setup();
  const header = t.add({ 'd2-scroll-header': '' }, { top: 0, height: 72 }, 'header');
  t.win.getComputedStyle = () => ({ position: 'static' });
  t.add({ id: 'a' }, { top: 2000, height: 300 });
  const link = t.add({ 'd2-scroll': '#a', 'd2-scroll-offset': 'auto' }, null, 'button');
  t.scroll.init();
  t.click(link);
  assert.ok(header);
  assert.equal(t.lastY(), 2000);
});

test('responsive values: offset 100;56@767 and block center;start@767 on desktop and phone', () => {
  for (const [width, height, expected] of [
    [1280, 800, 3000 - 100 - (700 - 300) / 2],   // desktop: centre under 100 px
    [390, 844, 3000 - 56],                         // phone: start under 56 px
  ]) {
    const t = setup({ innerHeight: height });
    t.win.innerWidth = width;
    t.win.digi2.attr = responsiveAttr(t.win);
    t.add({ id: 'a' }, { top: 3000, height: 300 });
    const link = t.add({ 'd2-scroll': '#a', 'd2-scroll-offset': '100;56@767', 'd2-scroll-block': 'center;start@767' }, null, 'button');
    t.scroll.init();
    t.click(link);
    assert.equal(t.lastY(), expected, 'width ' + width);
  }
});

test('anchors + reduced motion: one instant jump, the click still propagates', () => {
  const t = setup({ reduced: true, webflowFirst: true, before(add) {
    add({ 'd2-scroll-anchors': 'center' }, null, 'body');
    add({ id: 'map' }, { top: 2000, height: 300 });
  } });
  const link = t.add({ href: '#map' }, null, 'a');
  const e = t.click(link);
  assert.equal(e.stopped, false);
  assert.equal(t.webflow.runs, 0);
  assert.equal(t.calls.filter((y) => y !== -1).length, 1);
  assert.equal(t.lastY(), 2000 - 80 - (720 - 300) / 2);
});
