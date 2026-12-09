// Audit 2026-12-09 (SOC 2, CRM 58e56879): DOM hardening in lazy, toasts,
// interactions. Tiny DOM of our own — these modules touch only a few APIs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const mod = (name) => fs.readFileSync(path.join(__dirname, '..', 'webflow-scripts', 'modules', name + '.js'), 'utf8');

function el(tagName, attrs) {
  const classes = new Set();
  const e = {
    tagName: tagName.toUpperCase(),
    attributes: Object.assign({}, attrs || {}),
    children: [],
    style: {},
    className: '',
    textContent: '',
    _innerHTML: '',
    _listeners: {},
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) },
    getAttribute(n) { return Object.prototype.hasOwnProperty.call(this.attributes, n) ? this.attributes[n] : null; },
    setAttribute(n, v) { this.attributes[n] = String(v); },
    removeAttribute(n) { delete this.attributes[n]; },
    hasAttribute(n) { return Object.prototype.hasOwnProperty.call(this.attributes, n); },
    addEventListener(t, fn) { (this._listeners[t] = this._listeners[t] || []).push(fn); },
    removeEventListener() {},
    appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
    insertBefore(c) { c.parentNode = this; this.children.unshift(c); return c; },
    removeChild(c) { this.children = this.children.filter((x) => x !== c); return c; },
    querySelector() { return null; },
    load() { this.loaded = true; },
  };
  Object.defineProperty(e, 'innerHTML', {
    get() { return this._innerHTML; },
    set(v) { this._innerHTML = String(v); this.htmlSet = true; },
  });
  return e;
}

function env(extra) {
  const head = el('head');
  const body = el('body');
  const document = {
    readyState: 'complete', head, body,
    createElement: (t) => el(t),
    querySelectorAll: () => [],
    querySelector: () => null,
    addEventListener() {},
  };
  const window = Object.assign({
    digi2: { log() {} },
    location: { href: 'https://site.pl/oferta', origin: 'https://site.pl' },
    requestAnimationFrame: (cb) => { cb(); return 1; },
  }, extra || {});
  const warnings = [];
  const context = vm.createContext({
    window, document, URL, setTimeout, clearTimeout,
    console: { log() {}, error() {}, warn: (...a) => warnings.push(a.join(' ')) },
    Image: function () {},
    IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
    getComputedStyle: () => ({}),
  });
  return { window, document, head, body, context, warnings };
}

// ---- lazy ------------------------------------------------------------------

function lazyEnv() {
  const e = env();
  vm.runInContext(mod('lazy'), e.context);
  e.window.digi2.lazy.init({ blur: false, fadeIn: false });
  return e;
}

test('lazy: an iframe with d2-lazy="javascript:…" is not loaded and gets the error class', () => {
  const e = lazyEnv();
  for (const bad of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,<script>x</script>', 'vbscript:x']) {
    const frame = el('iframe', { 'd2-lazy': bad });
    e.window.digi2.lazy.load(frame);
    assert.equal(frame.src, undefined, bad);
    assert.equal(frame.classList.contains('d2-lazy-error'), true, bad);
  }
  assert.ok(e.warnings.some((w) => w.includes('not an http(s) or relative address')));
});

test('lazy: http(s), protocol-relative and relative addresses still load in iframe and video', () => {
  const e = lazyEnv();
  for (const ok of ['https://www.youtube-nocookie.com/embed/x', '//player.vimeo.com/video/1', '/media/film.mp4', 'film.mp4']) {
    const frame = el('iframe', { 'd2-lazy': ok });
    e.window.digi2.lazy.load(frame);
    assert.equal(frame.src, ok, ok);
    const video = el('video', { 'd2-lazy': ok });
    e.window.digi2.lazy.load(video);
    assert.equal(video.src, ok, ok);
    assert.equal(video.loaded, true);
  }
});

// ---- toasts ----------------------------------------------------------------

function toastEnv() {
  const e = env();
  vm.runInContext(mod('toasts'), e.context);
  return e;
}

function lastToast(e) {
  const container = e.body.children[e.body.children.length - 1];
  return container.children[container.children.length - 1];
}

test('toasts: the message is text by default — markup is shown, never parsed', () => {
  const e = toastEnv();
  e.window.digi2.toasts.error('<img src=x onerror=alert(1)>');
  const msg = lastToast(e).children.find((c) => c.className === 'd2-toast-msg');
  assert.equal(msg.textContent, '<img src=x onerror=alert(1)>');
  assert.notEqual(msg.htmlSet, true);
});

test('toasts: html: true keeps the old HTML behaviour for your own markup', () => {
  const e = toastEnv();
  e.window.digi2.toasts.show('<strong>Zapisano</strong>', { html: true });
  const msg = lastToast(e).children.find((c) => c.className === 'd2-toast-msg');
  assert.equal(msg.innerHTML, '<strong>Zapisano</strong>');
});

test('toasts: icon and close button are still there', () => {
  const e = toastEnv();
  e.window.digi2.toasts.success('ok');
  const t = lastToast(e);
  assert.ok(t.children.some((c) => c.className === 'd2-toast-icon'));
  assert.ok(t.children.some((c) => c.className === 'd2-toast-close'));
});

// ---- interactions -------------------------------------------------------------

test('interactions: an instance id ending in a backslash cannot break out of the preload <style>', () => {
  const e = env();
  const target = el('div', { 'd2-interaction-target': 'x\\"]{}body{display:none}[a="' });
  e.document.readyState = 'loading';
  e.document.querySelectorAll = (sel) => (sel === '[d2-interaction-target]' ? [target] : []);
  vm.runInContext(mod('interactions'), e.context);
  const style = e.head.children.find((c) => c.tagName === 'STYLE');
  assert.ok(style, 'preload style injected');
  // Every " inside the value is escaped, so the selector holds one attribute value.
  const value = style.textContent.match(/^\[d2-instance="((?:[^"\\]|\\.)*)"\]/);
  assert.ok(value, style.textContent);
  assert.equal(value[1], 'x\\\\\\"]{}body{display:none}[a=\\"');
  const outside = style.textContent.replace(/"(?:[^"\\]|\\.)*"/g, '""');
  assert.equal((outside.match(/\{/g) || []).length, 1, 'one rule only: ' + style.textContent);
});
