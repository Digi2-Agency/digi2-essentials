const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const modulePath = path.join(__dirname, '..', 'webflow-scripts', 'modules', 'popups.js');

function createElement(tagName, attrs, textContent) {
  const classes = new Set();
  const el = {
    tagName: tagName.toUpperCase(),
    attributes: Object.assign({}, attrs || {}),
    children: [],
    parentNode: null,
    parentElement: null,
    style: { display: '', overflow: '', setProperty(name, value) { this[name] = value; } },
    textContent: textContent || '',
    offsetHeight: 0,
    _listeners: {},
    classList: {
      add(name) { classes.add(name); },
      remove(name) { classes.delete(name); },
      contains(name) { return classes.has(name); },
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null;
    },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    removeAttribute(name) { delete this.attributes[name]; },
    hasAttribute(name) { return Object.prototype.hasOwnProperty.call(this.attributes, name); },
    addEventListener(type, fn) { this._listeners[type] = fn; },
    removeEventListener(type) { delete this._listeners[type]; },
    appendChild(child) {
      child.parentNode = this;
      child.parentElement = this;
      this.children.push(child);
      return child;
    },
    contains(node) {
      if (node === this) return true;
      return this.children.some((child) => child.contains && child.contains(node));
    },
    closest(selector) {
      let node = this;
      while (node) {
        if (matchesSelector(node, selector)) return node;
        node = node.parentElement;
      }
      return null;
    },
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; },
    querySelectorAll(selector) {
      const results = [];
      const selectors = selector.split(',').map((item) => item.trim()).filter(Boolean);
      function walk(node) {
        node.children.forEach((child) => {
          if (selectors.some((sel) => matchesSelector(child, sel))) results.push(child);
          walk(child);
        });
      }
      walk(this);
      return results;
    },
  };

  if (attrs && attrs.class) {
    attrs.class.split(/\s+/).filter(Boolean).forEach((name) => classes.add(name));
  }
  return el;
}

function matchesSelector(node, selector) {
  if (!node || !selector) return false;
  if (selector.indexOf(',') !== -1) {
    return selector.split(',').map((s) => s.trim()).filter(Boolean)
      .some((s) => matchesSelector(node, s));
  }
  let simple = selector.trim();
  const tagMatch = simple.match(/^[a-zA-Z][a-zA-Z0-9-]*/);
  if (tagMatch && node.tagName !== tagMatch[0].toUpperCase()) return false;
  if (simple.startsWith('.')) return node.classList.contains(simple.slice(1));
  if (simple.startsWith('#')) return node.getAttribute('id') === simple.slice(1);
  const attrMatches = Array.from(simple.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/g));
  for (const match of attrMatches) {
    if (!node.hasAttribute(match[1])) return false;
    if (match[2] !== undefined && node.getAttribute(match[1]) !== match[2]) return false;
  }
  return !!tagMatch || attrMatches.length > 0;
}

function createEnvironment({ store = {}, pathname = '/', search = '', cookie = '' } = {}) {
  const body = createElement('body');
  const documentElement = createElement('html');
  const docListeners = {};
  const timers = [];

  const document = {
    body,
    documentElement,
    readyState: 'complete',
    cookie,
    visibilityState: 'visible',
    addEventListener(type, fn) {
      docListeners[type] = docListeners[type] || [];
      docListeners[type].push(fn);
    },
    removeEventListener(type, fn) {
      if (docListeners[type]) docListeners[type] = docListeners[type].filter((h) => h !== fn);
    },
    querySelector(selector) { return body.querySelector(selector); },
    querySelectorAll(selector) { return body.querySelectorAll(selector); },
    createElement,
  };

  const window = {
    digi2: { log() {} },
    location: { href: 'https://example.com' + pathname + search, pathname, search },
    scrollY: 0,
  };
  window.document = document;

  // window-level listeners — the start gate gives the page three ways to say
  // "go" and one of them is a DOM event on window.
  const winListeners = {};
  window.addEventListener = function (type, fn) {
    (winListeners[type] = winListeners[type] || []).push(fn);
  };
  window.removeEventListener = function (type, fn) {
    if (winListeners[type]) winListeners[type] = winListeners[type].filter((h) => h !== fn);
  };

  const sessionStorage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem(k, v) { store[k] = String(v); },
    removeItem(k) { delete store[k]; },
  };

  // Capturing setTimeout — records (fn, ms) so tests can assert the delay and
  // fire the callback manually instead of waiting in real time.
  function fakeSetTimeout(fn, ms) {
    timers.push({ fn: fn, ms: ms });
    return timers.length - 1;
  }
  function fakeClearTimeout() {}

  const env = {
    context: vm.createContext({
      window,
      document,
      navigator: { userAgent: 'node-test' },
      sessionStorage,
      console,
      setTimeout: fakeSetTimeout,
      clearTimeout: fakeClearTimeout,
      Date,
      URLSearchParams,
    }),
    window,
    document,
    body,
    timers,
    dispatchWindow(type) {
      (winListeners[type] || []).slice().forEach((fn) => fn({ type }));
    },
    dispatchDoc(type, target, extra) {
      const event = Object.assign({ target, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } }, extra || {});
      (docListeners[type] || []).forEach((fn) => fn(event));
      return event;
    },
  };
  return env;
}

// The loader's event bus, in miniature — signal() remembers, when() replays.
// The popups module only ever calls when(); the rest is here so a test can
// signal the way a real page does.
function installBus(env) {
  const listeners = {};
  const signalled = {};
  const bus = env.window.digi2;
  bus.on = (event, fn) => { (listeners[event] = listeners[event] || []).push(fn); };
  bus.off = (event, fn) => {
    if (listeners[event]) listeners[event] = listeners[event].filter((f) => f !== fn);
  };
  bus.emit = (event, data) => { (listeners[event] || []).slice().forEach((fn) => fn(data)); };
  bus.signal = (event, data) => { signalled[event] = { data }; bus.emit(event, data); };
  bus.signalled = (event) => Object.prototype.hasOwnProperty.call(signalled, event);
  bus.when = (event, fn) => {
    if (signalled[event]) { fn(signalled[event].data); return () => {}; }
    let done = false;
    const once = (data) => { if (done) return; done = true; bus.off(event, once); fn(data); };
    bus.on(event, once);
    return () => bus.off(event, once);
  };
  return bus;
}

function loadPopupsModule(env) {
  const code = fs.readFileSync(modulePath, 'utf8');
  vm.runInContext(code, env.context, { filename: modulePath });
}

// Format a timestamp as "YYYY-MM-DD HH:MM:SS" in local time — matching how the
// module parses schedule bounds (local, no offset).
function fmtLocal(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ` +
    `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

const HOUR = 3600 * 1000;

function buildPopup(env, { schedule, scheduleAttr, dataAttr } = {}) {
  const attrs = { class: 'popup__overlay' };
  if (scheduleAttr) attrs['d2-popup-schedule'] = scheduleAttr;
  if (dataAttr) attrs['data-d2-popup-schedule'] = dataAttr;
  env.body.appendChild(createElement('div', attrs));

  const options = { animation: 'none', openOnLoad: true };
  if (schedule !== undefined) options.schedule = schedule;
  return env.window.digi2.popups.create('promo', options);
}

test('popup inside its scheduled window opens on load', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const now = Date.now();
  const inst = buildPopup(env, { schedule: `${fmtLocal(now - HOUR)}, ${fmtLocal(now + HOUR)}` });
  assert.equal(inst.isVisible, true);
  assert.equal(inst.popupElement.style.display, 'flex');
});

test('popup before its scheduled window stays hidden', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const now = Date.now();
  const inst = buildPopup(env, { schedule: `${fmtLocal(now + HOUR)}, ${fmtLocal(now + 2 * HOUR)}` });
  assert.equal(inst.isVisible, false);
  assert.notEqual(inst.popupElement.style.display, 'flex');
});

test('popup after its scheduled window stays hidden', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const now = Date.now();
  const inst = buildPopup(env, { schedule: `${fmtLocal(now - 2 * HOUR)}, ${fmtLocal(now - HOUR)}` });
  assert.equal(inst.isVisible, false);
  assert.notEqual(inst.popupElement.style.display, 'flex');
});

test('schedule is read from the d2-popup-schedule attribute', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const now = Date.now();
  const inst = buildPopup(env, { scheduleAttr: `${fmtLocal(now - HOUR)}, ${fmtLocal(now + HOUR)}` });
  assert.equal(inst.isVisible, true);
});

test('schedule falls back to data-d2-popup-schedule', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const now = Date.now();
  const inst = buildPopup(env, { dataAttr: `${fmtLocal(now + HOUR)}, ${fmtLocal(now + 2 * HOUR)}` });
  assert.equal(inst.isVisible, false);
});

test('open-ended start (no end bound) keeps the popup live afterwards', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const now = Date.now();
  const inst = buildPopup(env, { schedule: `${fmtLocal(now - HOUR)},` });
  assert.equal(inst.isVisible, true);
});

test('open-ended end (no start bound) suppresses once past', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const now = Date.now();
  const inst = buildPopup(env, { schedule: `,${fmtLocal(now - HOUR)}` });
  assert.equal(inst.isVisible, false);
});

test('no schedule means always allowed', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const inst = buildPopup(env, {});
  assert.equal(inst.isVisible, true);
});

test('object form { from, to } opens inside the window', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const now = Date.now();
  const inst = buildPopup(env, { schedule: { from: fmtLocal(now - HOUR), to: fmtLocal(now + HOUR) } });
  assert.equal(inst.isVisible, true);
});

test('object form { from, to } stays hidden before the window', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const now = Date.now();
  const inst = buildPopup(env, { schedule: { from: fmtLocal(now + HOUR), to: fmtLocal(now + 2 * HOUR) } });
  assert.equal(inst.isVisible, false);
});

test('object form with only { from } stays open-ended afterwards', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const now = Date.now();
  const inst = buildPopup(env, { schedule: { from: fmtLocal(now - HOUR) } });
  assert.equal(inst.isVisible, true);
});

test('object form with only { to } suppresses once past', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const now = Date.now();
  const inst = buildPopup(env, { schedule: { to: fmtLocal(now - HOUR) } });
  assert.equal(inst.isVisible, false);
});

test('empty object schedule imposes no restriction', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const inst = buildPopup(env, { schedule: { from: '', to: '' } });
  assert.equal(inst.isVisible, true);
});

test('data-tag click trigger opens the popup after the configured delay', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  env.body.appendChild(createElement('div', { class: 'popup__overlay' }));
  const btn = createElement('button', { 'd2-show-popup': 'lead', 'd2-show-popup-delay': '50' });
  env.body.appendChild(btn);
  const inst = env.window.digi2.popups.create('lead', { animation: 'none' });

  env.dispatchDoc('click', btn);
  assert.equal(inst.isVisible, false);        // not opened yet
  assert.equal(env.timers.length, 1);
  assert.equal(env.timers[0].ms, 50000);      // 50s in ms

  env.timers[0].fn();                          // fire the timer
  assert.equal(inst.isVisible, true);
});

test('data-tag click without delay opens immediately', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  env.body.appendChild(createElement('div', { class: 'popup__overlay' }));
  const btn = createElement('button', { 'd2-show-popup': 'lead' });
  env.body.appendChild(btn);
  const inst = env.window.digi2.popups.create('lead', { animation: 'none' });

  env.dispatchDoc('click', btn);
  assert.equal(inst.isVisible, true);
  assert.equal(env.timers.length, 0);
});

test('delay is read from the data-d2- prefixed attribute too', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  env.body.appendChild(createElement('div', { class: 'popup__overlay' }));
  const btn = createElement('button', { 'data-d2-show-popup': 'lead', 'data-d2-show-popup-delay': '10' });
  env.body.appendChild(btn);
  const inst = env.window.digi2.popups.create('lead', { animation: 'none' });

  env.dispatchDoc('click', btn);
  assert.equal(inst.isVisible, false);
  assert.equal(env.timers[0].ms, 10000);
  env.timers[0].fn();
  assert.equal(inst.isVisible, true);
});

test('d2-popup-exclude keeps the popup inert on a matching subpage', () => {
  const env = createEnvironment();
  env.window.location.href = 'https://example.com/wyszukiwarka';
  loadPopupsModule(env);

  env.body.appendChild(createElement('div', {
    class: 'popup__overlay',
    'd2-popup-exclude': '/wyszukiwarka|/kontakt',
  }));
  const inst = env.window.digi2.popups.create('promo', { animation: 'none', openOnLoad: true });

  assert.equal(inst.isVisible, false);
  assert.notEqual(inst.popupElement && inst.popupElement.style.display, 'flex');

  // Even an explicit d2-show-popup click must not open it here.
  const btn = createElement('button', { 'd2-show-popup': 'promo' });
  env.body.appendChild(btn);
  env.dispatchDoc('click', btn);
  assert.equal(inst.isVisible, false);
});

test('d2-popup-exclude does not affect other subpages', () => {
  const env = createEnvironment();
  env.window.location.href = 'https://example.com/oferta';
  loadPopupsModule(env);

  env.body.appendChild(createElement('div', {
    class: 'popup__overlay',
    'd2-popup-exclude': '/wyszukiwarka|/kontakt',
  }));
  const inst = env.window.digi2.popups.create('promo', { animation: 'none', openOnLoad: true });

  assert.equal(inst.isVisible, true);
});

test('d2-popup-include whitelists subpages (skips others)', () => {
  const env = createEnvironment();
  env.window.location.href = 'https://example.com/o-nas';
  loadPopupsModule(env);

  env.body.appendChild(createElement('div', {
    class: 'popup__overlay',
    'd2-popup-include': '/oferta|/produkty',
  }));
  const inst = env.window.digi2.popups.create('promo', { animation: 'none', openOnLoad: true });
  assert.equal(inst.isVisible, false);
});

test('create() from <head> retries once the DOM is parsed instead of dying', () => {
  const env = createEnvironment();
  env.document.readyState = 'loading';        // still parsing <head>
  loadPopupsModule(env);

  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (m) => warnings.push(String(m));
  let inst;
  try {
    inst = env.window.digi2.popups.create('late', {
      popupSelector: '.popup__overlay', animation: 'none', openOnLoad: true,
    });
  } finally {
    console.warn = originalWarn;
  }

  assert.equal(warnings.length, 0, 'no warning yet — it is waiting for the DOM');
  assert.equal(inst.popupElement, null, 'markup does not exist yet');

  // Markup arrives, then DOMContentLoaded fires.
  const popup = createElement('div', { class: 'popup__overlay' });
  env.body.appendChild(popup);
  env.document.readyState = 'complete';
  env.dispatchDoc('DOMContentLoaded');

  assert.equal(inst.popupElement, popup, 'element picked up on the retry');
  assert.equal(inst.isVisible, true, 'openOnLoad still honoured after the retry');
});

test('a genuinely missing element still warns, with a hint about <head>', () => {
  const env = createEnvironment();           // readyState: 'complete'
  loadPopupsModule(env);
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (m) => warnings.push(String(m));
  try {
    env.window.digi2.popups.create('nope', { popupSelector: '.does-not-exist' });
  } finally {
    console.warn = originalWarn;
  }
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /element not found/);
  assert.match(warnings[0], /Before <\/body>/, 'points at the usual cause');
});

// ---- setCookieOnClose / canShow / showIfPending -----------------------------
// Sequenced popups: a welcome popup that must finish before a second one may
// appear, and a video popup that should keep coming back until actually watched.

function seqEnv() {
  const env = createEnvironment();
  loadPopupsModule(env);
  env.body.appendChild(createElement('div', { class: 'p-welcome' }));
  env.body.appendChild(createElement('div', { class: 'p-video' }));
  return env;
}

test('setCookieOnClose:false — closing does not suppress the popup', () => {
  const env = seqEnv();
  const video = env.window.digi2.popups.create('video', {
    popupSelector: '.p-video', animation: 'none',
    cookieName: 'popup_video_watched', setCookieOnClose: false,
  });

  video.show();
  assert.equal(video.isVisible, true);
  video._closeByUser();
  assert.equal(video.isVisible, false);
  assert.equal(env.document.cookie, '', 'dismissing it writes no cookie');

  // …until the goal is reached.
  video.markSeen();
  assert.match(env.document.cookie, /popup_video_watched=true/);
});

test('setCookieOnClose defaults to true — existing behaviour is unchanged', () => {
  const env = seqEnv();
  const promo = env.window.digi2.popups.create('promo', {
    popupSelector: '.p-welcome', animation: 'none', cookieName: 'promo_closed',
  });
  promo.show();
  promo._closeByUser();
  assert.match(env.document.cookie, /promo_closed=true/);
});

test('canShow() vetoes the open and showIfPending() replays it later', () => {
  const env = seqEnv();
  const welcome = env.window.digi2.popups.create('welcome', {
    popupSelector: '.p-welcome', animation: 'none', cookieName: null,
  });
  const video = env.window.digi2.popups.create('video', {
    popupSelector: '.p-video', animation: 'none', cookieName: null,
    canShow: () => !welcome.isVisible,
  });

  welcome.show();
  video.show();                       // blocked — welcome is on screen
  assert.equal(video.isVisible, false);
  assert.equal(video.pendingShow, true, 'the request is parked, not dropped');

  welcome.hide();
  assert.equal(video.showIfPending(), true);
  assert.equal(video.isVisible, true);
  assert.equal(video.pendingShow, false);
});

test('showIfPending() is a no-op when nothing was deferred', () => {
  const env = seqEnv();
  const video = env.window.digi2.popups.create('video', {
    popupSelector: '.p-video', animation: 'none', cookieName: null,
  });
  assert.equal(video.showIfPending(), false);
  assert.equal(video.isVisible, false);
});

// ---- video ------------------------------------------------------------------

function createVideo(attrs) {
  const v = createElement('video', attrs || {});
  v.muted = true;
  v.volume = 0;
  v.currentTime = 0;
  v.paused = true;
  v.playCalls = 0;
  v.play = function () { this.playCalls += 1; this.paused = false; return { catch() {} }; };
  v.pause = function () { this.paused = true; };
  return v;
}

function videoEnv({ videoOpt, unmuteAttrs } = {}) {
  const env = createEnvironment();
  loadPopupsModule(env);
  const popup = createElement('div', { id: 'popup-video', class: 'popup__overlay' });
  const vid = createVideo({ 'data-src': 'https://cdn.test/film.mp4' });
  popup.appendChild(vid);
  const unmute = createElement('button', unmuteAttrs || { 'data-popup': 'unmute' });
  popup.appendChild(unmute);
  env.body.appendChild(popup);

  const inst = env.window.digi2.popups.create('film', {
    popupSelector: '.popup__overlay', animation: 'none', cookieName: 'video_seen',
    video: videoOpt === undefined ? true : videoOpt,
  });
  return { env, inst, vid, unmute };
}

test('video: opening lazy-loads data-src and starts playback', () => {
  const { inst, vid } = videoEnv();
  assert.equal(vid.getAttribute('src'), null, 'nothing fetched before the popup opens');

  inst.show();
  assert.equal(vid.getAttribute('src'), 'https://cdn.test/film.mp4');
  assert.equal(vid.playCalls, 1);
});

test('video: closing pauses, rewinds and re-mutes so the next open can autoplay', () => {
  const { inst, vid, unmute } = videoEnv();
  inst.show();
  vid.muted = false;
  vid.currentTime = 42;

  inst.hide();
  assert.equal(vid.paused, true);
  assert.equal(vid.currentTime, 0);
  assert.equal(vid.muted, true);
  assert.equal(unmute.style.display, '', 'unmute button comes back');
});

test('video: the unmute button unmutes, replays and hides itself', () => {
  const { inst, vid, unmute } = videoEnv();
  inst.show();
  assert.equal(unmute.style.display, '', 'shown while muted');

  unmute._listeners.click();
  assert.equal(vid.muted, false);
  assert.equal(vid.volume, 1);
  assert.equal(unmute.style.display, 'none');
});

test('video: cookieOnEnd writes the cookie only once the film actually finishes', () => {
  const { env, inst, vid } = videoEnv({ videoOpt: { cookieOnEnd: true } });
  inst.show();
  inst._closeByUser();
  assert.equal(env.document.cookie, '', 'dismissing early is not "watched"');

  inst.show();
  vid._listeners.ended();
  assert.match(env.document.cookie, /video_seen=true/);
});

test('video: closeOnEnd hides the popup when playback finishes', () => {
  const { inst, vid } = videoEnv({ videoOpt: { closeOnEnd: true } });
  inst.show();
  assert.equal(inst.isVisible, true);
  vid._listeners.ended();
  assert.equal(inst.isVisible, false);
});

test('video: autoplay:false wires everything but does not start playback', () => {
  const { inst, vid } = videoEnv({ videoOpt: { autoplay: false } });
  inst.show();
  assert.equal(vid.getAttribute('src'), 'https://cdn.test/film.mp4', 'still lazy-loaded');
  assert.equal(vid.playCalls, 0);
});

test('video: a custom unmuteSelector is honoured', () => {
  const { inst, vid, unmute } = videoEnv({
    videoOpt: { unmuteSelector: '.sound-on' }, unmuteAttrs: { class: 'sound-on' },
  });
  inst.show();
  unmute._listeners.click();
  assert.equal(vid.muted, false);
});

test('video: no <video> in the popup warns instead of failing silently', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  env.body.appendChild(createElement('div', { class: 'popup__overlay' }));

  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (m) => warnings.push(String(m));
  try {
    env.window.digi2.popups.create('film', {
      popupSelector: '.popup__overlay', animation: 'none', video: true,
    });
  } finally {
    console.warn = originalWarn;
  }
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /no <video> found/);
});

test('video: cookieOnEnd flips setCookieOnClose off, but an explicit value wins', () => {
  const implied = videoEnv({ videoOpt: { cookieOnEnd: true } });
  assert.equal(implied.inst.options.setCookieOnClose, false, 'inferred from cookieOnEnd');

  // Explicit opt-in: cookie on BOTH close and end.
  const env = createEnvironment();
  loadPopupsModule(env);
  const popup = createElement('div', { class: 'popup__overlay' });
  popup.appendChild(createVideo({}));
  env.body.appendChild(popup);
  const inst = env.window.digi2.popups.create('film', {
    popupSelector: '.popup__overlay', animation: 'none', cookieName: 'seen',
    setCookieOnClose: true, video: { cookieOnEnd: true },
  });
  assert.equal(inst.options.setCookieOnClose, true, 'explicit setting is not overridden');
});

test('wasSeen() reflects dismissal, so chained popups can skip what was closed', () => {
  const env = seqEnv();
  const promo = env.window.digi2.popups.create('promo', {
    popupSelector: '.p-welcome', animation: 'none', cookieName: 'promo_seen',
  });
  assert.equal(promo.wasSeen(), false);

  promo.show();
  promo._closeByUser();
  assert.equal(promo.wasSeen(), true);

  // show() itself still ignores the cookie — it's an explicit command.
  promo.show();
  assert.equal(promo.isVisible, true, 'show() is not gated by wasSeen()');
});

test('a throwing canShow() does not mute the popup — it opens and warns', () => {
  const env = seqEnv();
  const warnings = [];
  const origWarn = console.warn;
  console.warn = (msg) => warnings.push(String(msg));
  try {
    const video = env.window.digi2.popups.create('video', {
      popupSelector: '.p-video', animation: 'none',
      // classic integration typo: references an undeclared variable
      canShow: function () { return !undeclaredPopup.isVisible; },
    });
    video.show();
    assert.equal(video.isVisible, true, 'a broken veto degrades to "no veto"');
  } finally {
    console.warn = origWarn;
  }
  assert.ok(warnings.some((w) => w.includes('canShow') && w.includes('video')),
    'the failure is reported with the popup name');
});

test('a throwing onClose() still closes the popup and writes the cookie', () => {
  const env = seqEnv();
  const warnings = [];
  const origWarn = console.warn;
  console.warn = (msg) => warnings.push(String(msg));
  try {
    const promo = env.window.digi2.popups.create('promo', {
      popupSelector: '.p-welcome', animation: 'none', cookieName: 'promo_seen',
      onClose: function () { missingPopup.showIfPending(); },
    });
    promo.show();
    promo._closeByUser();
    assert.equal(promo.isVisible, false, 'the popup closes despite the broken callback');
    assert.match(env.document.cookie, /promo_seen=true/, 'the cookie is still written');
  } finally {
    console.warn = origWarn;
  }
  assert.ok(warnings.some((w) => w.includes('onClose') && w.includes('promo')),
    'the failure is reported with the popup name');
});

// ---------------------------------------------------------------------------
// Sequences — a chain of popups spread across a whole visit
// ---------------------------------------------------------------------------

// The sequence clock reads Date.now() deltas, so tests need to move time
// themselves. Must be installed BEFORE the module runs.
function installFakeClock(env, startAt = 1700000000000) {
  let now = startAt;
  const RealDate = Date;
  function FakeDate(...args) {
    return args.length ? new RealDate(...args) : new RealDate(now);
  }
  FakeDate.now = () => now;
  FakeDate.parse = RealDate.parse;
  FakeDate.UTC = RealDate.UTC;
  FakeDate.prototype = RealDate.prototype;
  env.context.Date = FakeDate;
  return { advance(ms) { now += ms; } };
}

// One "page" of a visit: a fresh document sharing the visit's sessionStorage.
function chainPage(store, pathname = '/') {
  const env = createEnvironment({ store, pathname });
  const clock = installFakeClock(env);
  loadPopupsModule(env);
  ['welcome', 'oferta', 'newsletter', 'kontakt']
    .forEach((n) => env.body.appendChild(createElement('div', { class: 'p-' + n })));
  return { env, clock };
}

// Create the four chain popups on this page — each with its own cookie, none
// with an auto-trigger: the sequence is what opens them.
function chainPopups(env) {
  const made = {};
  ['welcome', 'oferta', 'newsletter', 'kontakt'].forEach((n) => {
    made[n] = env.window.digi2.popups.create(n, {
      popupSelector: '.p-' + n, animation: 'none', cookieName: 'seq_' + n,
    });
  });
  return made;
}

const CHAIN = [
  { popup: 'welcome', after: 4 },
  { popup: 'oferta', after: 60, afterPageChange: true },
  { popup: 'newsletter', after: 180 },
  { popup: 'kontakt', after: 180 },
];

// Advance the visible clock one second at a time. Every queued tick fires each
// second — a page may run more than one sequence, and firing just the first
// would starve the others of half their ticks.
function runSeconds(env, clock, seconds) {
  for (let i = 0; i < seconds; i++) {
    clock.advance(1000);
    const due = env.timers.filter((t) => t.ms === 1000 && !t.fired);
    if (!due.length) return;
    due.forEach((t) => { t.fired = true; t.fn(); });
  }
}

test('sequence: each step opens the configured time after the previous one closed', () => {
  const store = {};
  const page1 = chainPage(store, '/');
  const popups = chainPopups(page1.env);
  page1.env.window.digi2.popups.sequence(CHAIN);

  runSeconds(page1.env, page1.clock, 3);
  assert.equal(popups.welcome.isVisible, false, 'not yet at 3 s');
  runSeconds(page1.env, page1.clock, 2);
  assert.equal(popups.welcome.isVisible, true, 'opens 4 s after arrival');

  popups.welcome._closeByUser();

  // Step two also needs a page change, so on this page it never fires.
  runSeconds(page1.env, page1.clock, 120);
  assert.equal(popups.oferta.isVisible, false, 'waits for another page');

  // ---- the visitor navigates ----
  const page2 = chainPage(store, '/oferta');
  const p2 = chainPopups(page2.env);
  page2.env.window.digi2.popups.sequence(CHAIN);

  assert.equal(p2.oferta.isVisible, false, 'the minute has to pass on the new page too');
  runSeconds(page2.env, page2.clock, 60);
  assert.equal(p2.oferta.isVisible, true, '1 min after the welcome was closed');

  p2.oferta._closeByUser();
  runSeconds(page2.env, page2.clock, 179);
  assert.equal(p2.newsletter.isVisible, false);
  runSeconds(page2.env, page2.clock, 2);
  assert.equal(p2.newsletter.isVisible, true, '3 min after the previous close');

  p2.newsletter._closeByUser();
  runSeconds(page2.env, page2.clock, 181);
  assert.equal(p2.kontakt.isVisible, true, 'and 3 min more for the last one');

  p2.kontakt._closeByUser();
  runSeconds(page2.env, page2.clock, 600);
  assert.equal(p2.welcome.isVisible, false, 'the chain is finished — nothing else opens');
  assert.equal(p2.oferta.isVisible, false);
  assert.equal(p2.newsletter.isVisible, false);
  assert.equal(p2.kontakt.isVisible, false);
});

test('sequence: the clock pauses while the tab is in the background', () => {
  const store = {};
  const { env, clock } = chainPage(store, '/');
  const popups = chainPopups(env);
  env.window.digi2.popups.sequence(CHAIN);

  env.document.visibilityState = 'hidden';
  runSeconds(env, clock, 30);
  assert.equal(popups.welcome.isVisible, false, 'time away from the tab does not count');

  env.document.visibilityState = 'visible';
  runSeconds(env, clock, 4);
  assert.equal(popups.welcome.isVisible, true, 'and resumes where it left off');
});

test('sequence: navigating away with a popup open counts as dismissing it', () => {
  const store = {};
  const page1 = chainPage(store, '/');
  const popups = chainPopups(page1.env);
  page1.env.window.digi2.popups.sequence(CHAIN);

  runSeconds(page1.env, page1.clock, 5);
  assert.equal(popups.welcome.isVisible, true);
  // …and the visitor leaves without closing it.

  const page2 = chainPage(store, '/oferta');
  const p2 = chainPopups(page2.env);
  const seq = page2.env.window.digi2.popups.sequence(CHAIN);

  assert.equal(seq.status().popup, 'oferta', 'the chain moved on instead of waiting forever');
  runSeconds(page2.env, page2.clock, 60);
  assert.equal(p2.oferta.isVisible, true);
});

test('sequence: a step already dismissed for good is skipped, not reopened', () => {
  const store = {};
  const { env, clock } = chainPage(store, '/');
  const popups = chainPopups(env);
  popups.welcome.markSeen();              // e.g. closed during an earlier visit
  env.window.digi2.popups.sequence(CHAIN);

  runSeconds(env, clock, 5);
  assert.equal(popups.welcome.isVisible, false, 'not reopened');

  // Step two takes over, still needing its page change.
  const page2 = chainPage(store, '/oferta');
  const p2 = chainPopups(page2.env);
  page2.env.window.digi2.popups.sequence(CHAIN);
  runSeconds(page2.env, page2.clock, 60);
  assert.equal(p2.oferta.isVisible, true);
});

test('sequence: steps sharing one cookieName are reported', () => {
  const store = {};
  const { env } = chainPage(store, '/');
  ['welcome', 'oferta'].forEach((n) => {
    env.window.digi2.popups.create(n, { popupSelector: '.p-' + n, animation: 'none' });
  });

  const warnings = [];
  const origWarn = console.warn;
  console.warn = (msg) => warnings.push(String(msg));
  try {
    env.window.digi2.popups.sequence([{ popup: 'welcome', after: 1 }, { popup: 'oferta', after: 1 }]);
  } finally {
    console.warn = origWarn;
  }

  assert.ok(warnings.some((w) => w.includes('cookieName') && w.includes('oferta')),
    'the default shared cookie is called out');
});

test('sequence: listing the same popup twice is a repeat, not a cookie clash', () => {
  const store = {};
  const { env } = chainPage(store, '/');
  const warnings = [];
  const origWarn = console.warn;
  console.warn = (msg) => warnings.push(String(msg));

  env.window.digi2.popups.create('promo', {
    popupSelector: '.p-welcome', animation: 'none', cookieName: 'popup_promo_clicked',
  });

  try {
    env.window.digi2.popups.sequence([
      { popup: 'promo', after: 4 },
      { popup: 'promo', after: 60 },
    ]);
  } finally {
    console.warn = origWarn;
  }

  assert.equal(warnings.length, 0, 'one popup repeated is deliberate — no warning');
});

test('sequence: setCookieOnClose:false lets a later step reopen the same popup', () => {
  const store = {};
  const { env, clock } = chainPage(store, '/');
  // Closing normally marks the popup dismissed for the rest of the page life
  // (in memory, regardless of cookieName), and the next step would skip it as
  // "already seen". setCookieOnClose:false is what makes a repeat work.
  const promo = env.window.digi2.popups.create('promo', {
    popupSelector: '.p-welcome', animation: 'none',
    cookieName: 'popup_promo_clicked', setCookieOnClose: false,
  });
  env.window.digi2.popups.sequence([
    { popup: 'promo', after: 4 },
    { popup: 'promo', after: 60 },
  ]);

  runSeconds(env, clock, 4);
  assert.equal(promo.isVisible, true, 'first showing');
  promo._closeByUser();
  assert.equal(promo.isVisible, false);

  runSeconds(env, clock, 60);
  assert.equal(promo.isVisible, true, 'and it comes back for the second step');
});

test('sequence: one popup shown four times across a visit (the client setup)', () => {
  const store = {};
  const STEPS = [
    { popup: 'promo', after: 4 },
    { popup: 'promo', after: 60, afterPageChange: true },
    { popup: 'promo', after: 180 },
    { popup: 'promo', after: 180 },
  ];
  const makePromo = (env) => env.window.digi2.popups.create('promo', {
    popupSelector: '.p-welcome', animation: 'none',
    cookieName: 'popup_promo_clicked', cookieDurationDays: 0,
    setCookieOnClose: false,          // the popup must stay repeatable
    excludeUrls: ['/kontakt'],
  });

  // ---- page 1 ----
  const p1 = chainPage(store, '/');
  const promo1 = makePromo(p1.env);
  p1.env.window.digi2.popups.sequence(STEPS);

  runSeconds(p1.env, p1.clock, 4);
  assert.equal(promo1.isVisible, true, '1st showing — 4 s after arrival');
  promo1._closeByUser();

  runSeconds(p1.env, p1.clock, 300);
  assert.equal(promo1.isVisible, false, '2nd showing waits for another page');

  // ---- page 2 ----
  const p2 = chainPage(store, '/oferta');
  const promo2 = makePromo(p2.env);
  p2.env.window.digi2.popups.sequence(STEPS);

  runSeconds(p2.env, p2.clock, 59);
  assert.equal(promo2.isVisible, false, 'the minute starts on the new page');
  runSeconds(p2.env, p2.clock, 2);
  assert.equal(promo2.isVisible, true, '2nd showing');
  promo2._closeByUser();

  runSeconds(p2.env, p2.clock, 181);
  assert.equal(promo2.isVisible, true, '3rd showing — 3 min later');
  promo2._closeByUser();

  runSeconds(p2.env, p2.clock, 181);
  assert.equal(promo2.isVisible, true, '4th showing — 3 min more');
  promo2._closeByUser();

  runSeconds(p2.env, p2.clock, 900);
  assert.equal(promo2.isVisible, false, 'and never again this visit');
});

test('sequence: an excluded URL pauses the chain instead of consuming the step', () => {
  const store = {};
  const STEPS = [{ popup: 'promo', after: 4 }, { popup: 'promo', after: 60 }];
  const makePromo = (env) => env.window.digi2.popups.create('promo', {
    popupSelector: '.p-welcome', animation: 'none',
    setCookieOnClose: false, excludeUrls: ['/kontakt'],
  });

  const blocked = chainPage(store, '/kontakt');
  const promoBlocked = makePromo(blocked.env);
  blocked.env.window.digi2.popups.sequence(STEPS);

  runSeconds(blocked.env, blocked.clock, 60);
  assert.equal(promoBlocked.isVisible, false, 'excluded page shows nothing');

  // Leaving the excluded page, the step is still there waiting.
  const ok = chainPage(store, '/');
  const promoOk = makePromo(ok.env);
  ok.env.window.digi2.popups.sequence(STEPS);

  runSeconds(ok.env, ok.clock, 1);
  assert.equal(promoOk.isVisible, true, 'the first step was not burned on /kontakt');
});

test('create({ sequence }) repeats one popup without a separate sequence() call', () => {
  const store = {};
  const { env, clock } = chainPage(store, '/');
  const promo = env.window.digi2.popups.create('promo', {
    popupSelector: '.p-welcome', animation: 'none',
    cookieName: 'popup_promo_clicked',
    sequence: [4, 60, 180],
  });

  assert.equal(promo.options.setCookieOnClose, false,
    'a repeating popup cannot treat closing as "done" — implied automatically');

  runSeconds(env, clock, 4);
  assert.equal(promo.isVisible, true, '1st showing');
  promo._closeByUser();

  runSeconds(env, clock, 61);
  assert.equal(promo.isVisible, true, '2nd showing');
  promo._closeByUser();

  runSeconds(env, clock, 181);
  assert.equal(promo.isVisible, true, '3rd showing');
  promo._closeByUser();

  runSeconds(env, clock, 600);
  assert.equal(promo.isVisible, false, 'three steps, then silence');
});

test('create({ sequence }) takes objects per step and respects an explicit setCookieOnClose', () => {
  const store = {};
  const page1 = chainPage(store, '/');
  const promo = page1.env.window.digi2.popups.create('promo', {
    popupSelector: '.p-welcome', animation: 'none', cookieName: 'popup_promo_clicked',
    setCookieOnClose: true,                       // explicit — must not be overridden
    sequence: [4, { after: 60, afterPageChange: true }],
  });
  assert.equal(promo.options.setCookieOnClose, true, 'the site had the last word');

  runSeconds(page1.env, page1.clock, 4);
  assert.equal(promo.isVisible, true);
  promo._closeByUser();
  assert.equal(promo.wasSeen(), true, 'closing recorded a dismissal — the flag was kept');

  runSeconds(page1.env, page1.clock, 120);
  assert.equal(promo.isVisible, false, 'step two waits for another page');

  // Even once the page changes, a popup dismissed for good is skipped rather
  // than reopened — which is exactly what the explicit flag bought.
  page1.env.window.location.pathname = '/oferta';
  runSeconds(page1.env, page1.clock, 120);
  assert.equal(promo.isVisible, false, 'dismissed for good — no second showing');
});

test('two popups with their own sequences keep separate progress', () => {
  const store = {};
  const { env, clock } = chainPage(store, '/');
  const a = env.window.digi2.popups.create('promo', {
    popupSelector: '.p-welcome', animation: 'none', cookieName: 'a', sequence: [4, 60],
  });
  const b = env.window.digi2.popups.create('oferta', {
    popupSelector: '.p-oferta', animation: 'none', cookieName: 'b', sequence: [30],
  });

  runSeconds(env, clock, 4);
  assert.equal(a.isVisible, true, 'A on its own schedule');
  assert.equal(b.isVisible, false);
  a._closeByUser();

  runSeconds(env, clock, 26);
  assert.equal(b.isVisible, true, 'B on its own');
  b._closeByUser();

  runSeconds(env, clock, 40);
  assert.equal(a.isVisible, true, "B's chain did not consume A's step");
});

test('sequence: a stale cookie from an older config silences the whole chain', () => {
  const store = {};
  const { env, clock } = chainPage(store, '/');
  // A returning visitor still carrying the cookie an earlier version of this
  // popup wrote (back when closing it meant "seen for a day").
  env.document.cookie = 'popup_promo_clicked=true';

  const promo = env.window.digi2.popups.create('promo', {
    popupSelector: '.p-welcome', animation: 'none',
    cookieName: 'popup_promo_clicked',
    sequence: [4, 60, 180],
  });

  runSeconds(env, clock, 300);
  assert.equal(promo.isVisible, false,
    'every step is skipped as "already seen" — the visitor sees nothing at all');
  assert.equal(promo.sequence.status().done, true, 'the chain ran to the end without showing anything');
});

test('sequence: cookieName null ignores any old cookie — new and returning alike', () => {
  const store = {};
  const { env, clock } = chainPage(store, '/');
  env.document.cookie = 'popup_promo_clicked=true';        // same stale cookie

  const promo = env.window.digi2.popups.create('promo', {
    popupSelector: '.p-welcome', animation: 'none',
    cookieName: null,
    sequence: [4, 60],
  });

  runSeconds(env, clock, 4);
  assert.equal(promo.isVisible, true, 'the returning visitor still gets it');
  promo._closeByUser();
  runSeconds(env, clock, 61);
  assert.equal(promo.isVisible, true, 'and the second showing too');
});

// ---------------------------------------------------------------------------
// Traffic targeting — d2-popup-utm
// ---------------------------------------------------------------------------

function utmEnv({ search = '', cookie = '', attrs = {}, options = {}, consent = null } = {}) {
  const env = createEnvironment({ search, cookie });
  if (consent) {
    installBus(env);
    env.consent = consent;
    env.window.digi2.consent = (c) => env.consent[c] || 'unknown';
  }
  loadPopupsModule(env);
  const el = createElement('div', Object.assign({ class: 'popup__overlay' }, attrs));
  env.body.appendChild(el);
  const inst = env.window.digi2.popups.create('promo', Object.assign({
    animation: 'none', openOnLoad: true, cookieName: null,
  }, options));
  return { env, inst, el };
}

test('d2-popup-utm shows the popup only to matching traffic', () => {
  const hit = utmEnv({ search: '?utm_source=facebook', attrs: { 'd2-popup-utm': 'utm_source:facebook' } });
  assert.equal(hit.inst.isVisible, true, 'facebook visitor sees it');

  const miss = utmEnv({ search: '?utm_source=google', attrs: { 'd2-popup-utm': 'utm_source:facebook' } });
  assert.equal(miss.inst.isVisible, false, 'google visitor does not');
});

test('no utm attribute means everyone, as before', () => {
  const plain = utmEnv({ search: '?utm_source=google' });
  assert.equal(plain.inst.isVisible, true);
});

test('a visitor with no campaign at all fails a utm gate', () => {
  const direct = utmEnv({ attrs: { 'd2-popup-utm': 'utm_source:facebook' } });
  assert.equal(direct.inst.isVisible, false, 'direct traffic is not facebook traffic');
});

test('the gate still matches on a later pageview, from the cookie', () => {
  // No query string left — the visitor clicked through to another page.
  const later = utmEnv({ cookie: 'utm_source=facebook', attrs: { 'd2-popup-utm': 'utm_source:facebook' } });
  assert.equal(later.inst.isVisible, true);
});

test('the landing page writes the campaign cookie so the next page can read it — with consent (v1.13)', () => {
  const first = utmEnv({ search: '?utm_source=facebook', attrs: { 'd2-popup-utm': 'utm_source:facebook' },
    consent: { analytics_storage: 'granted' } });
  assert.match(first.env.document.cookie, /utm_source=facebook/, 'captured on first touch');

  const off = utmEnv({
    search: '?utm_source=facebook',
    attrs: { 'd2-popup-utm': 'utm_source:facebook' },
    options: { utmCookie: false },
    consent: { analytics_storage: 'granted' },
  });
  assert.equal(off.env.document.cookie, '', 'utmCookie:false writes nothing');
});

test('v1.13: no consent — the gate works on this pageview, no cookie is written', () => {
  const none = utmEnv({ search: '?utm_source=facebook', attrs: { 'd2-popup-utm': 'utm_source:facebook' }, consent: {} });
  assert.equal(none.inst.isVisible, true, 'the URL still opens the gate');
  assert.equal(none.env.document.cookie, '');

  const old = utmEnv({ search: '?utm_source=facebook', attrs: { 'd2-popup-utm': 'utm_source:facebook' } });
  assert.equal(old.env.document.cookie, '', 'a loader without digi2.consent stores nothing');
});

test('v1.13: consent after load is stored on consent:updated and on pagehide; refusal deletes', () => {
  const env = utmEnv({ search: '?utm_source=facebook', attrs: { 'd2-popup-utm': 'utm_source:facebook' }, consent: {} });
  env.env.consent.analytics_storage = 'granted';
  env.env.window.digi2.emit('consent:updated', {});
  assert.match(env.env.document.cookie, /utm_source=facebook/);

  const gtm = utmEnv({ search: '?utm_source=facebook', attrs: { 'd2-popup-utm': 'utm_source:facebook' }, consent: {} });
  gtm.env.consent.analytics_storage = 'granted';   // banner without the bus event
  gtm.env.dispatchWindow('pagehide');
  assert.match(gtm.env.document.cookie, /utm_source=facebook/);

  const no = utmEnv({ cookie: 'utm_source=facebook', attrs: { 'd2-popup-utm': 'utm_source:facebook' },
    consent: { analytics_storage: 'denied' } });
  assert.match(no.env.document.cookie, /^utm_source=;expires=/, 'deleted (date in the past)');
  assert.ok(Date.parse(no.env.document.cookie.split('expires=')[1].split(';')[0]) < Date.now());
});

test('v1.13: a click id key needs ad_storage, not analytics_storage', () => {
  const env = utmEnv({ search: '?gclid=Cj0', attrs: { 'd2-popup-utm': 'gclid' }, consent: { analytics_storage: 'granted' } });
  assert.equal(env.env.document.cookie, '');
  const ads = utmEnv({ search: '?gclid=Cj0', attrs: { 'd2-popup-utm': 'gclid' }, consent: { ad_storage: 'granted' } });
  assert.match(ads.env.document.cookie, /gclid=Cj0/);
});

test('pipes are OR, and matching ignores case', () => {
  const insta = utmEnv({ search: '?utm_source=instagram', attrs: { 'd2-popup-utm': 'utm_source:facebook|instagram' } });
  assert.equal(insta.inst.isVisible, true);

  const cased = utmEnv({ search: '?utm_source=FaceBook', attrs: { 'd2-popup-utm': 'utm_source: facebook | instagram ' } });
  assert.equal(cased.inst.isVisible, true, 'case and stray spaces do not matter');

  const other = utmEnv({ search: '?utm_source=tiktok', attrs: { 'd2-popup-utm': 'utm_source:facebook|instagram' } });
  assert.equal(other.inst.isVisible, false);
});

test('a bare key means any campaign value for that key', () => {
  const any = utmEnv({ search: '?utm_campaign=spring', attrs: { 'd2-popup-utm': 'utm_campaign' } });
  assert.equal(any.inst.isVisible, true);

  const none = utmEnv({ search: '?utm_source=google', attrs: { 'd2-popup-utm': 'utm_campaign' } });
  assert.equal(none.inst.isVisible, false, 'a different key does not satisfy it');

  const star = utmEnv({ search: '?utm_campaign=summer', attrs: { 'd2-popup-utm': 'utm_campaign:*' } });
  assert.equal(star.inst.isVisible, true, '* reads the same as a bare key');
});

test('d2-popup-utm-exclude hides the popup from that traffic', () => {
  const paid = utmEnv({ search: '?utm_medium=cpc', attrs: { 'd2-popup-utm-exclude': 'utm_medium:cpc' } });
  assert.equal(paid.inst.isVisible, false);

  const organic = utmEnv({ search: '?utm_medium=email', attrs: { 'd2-popup-utm-exclude': 'utm_medium:cpc' } });
  assert.equal(organic.inst.isVisible, true);
});

test('exclude beats include when both match', () => {
  const both = utmEnv({
    search: '?utm_source=facebook&utm_medium=cpc',
    attrs: { 'd2-popup-utm': 'utm_source:facebook', 'd2-popup-utm-exclude': 'utm_medium:cpc' },
  });
  assert.equal(both.inst.isVisible, false);
});

test('the gate also stops delayed triggers and an explicit show()', () => {
  const env = createEnvironment({ search: '?utm_source=google' });
  loadPopupsModule(env);
  env.body.appendChild(createElement('div', { class: 'popup__overlay', 'd2-popup-utm': 'utm_source:facebook' }));
  const inst = env.window.digi2.popups.create('promo', {
    animation: 'none', openAfterDelay: 5, cookieName: null,
  });

  const delay = env.timers.find((t) => t.ms === 5000);
  if (delay) delay.fn();                      // openAfterDelay bypasses _canTrigger
  assert.equal(inst.isVisible, false, 'the delay trigger is gated too');

  env.window.digi2.popups.show('promo');
  assert.equal(inst.isVisible, false, 'and so is an imperative show()');
  assert.equal(inst.pendingShow, false, 'the request is dropped, not parked');
});

test('the utm option works from JS as well as from the attribute', () => {
  const viaJs = utmEnv({ search: '?utm_source=newsletter', options: { utm: 'utm_source:newsletter' } });
  assert.equal(viaJs.inst.isVisible, true);
});

test('a non-utm query key works too — the gate is not hardcoded to utm_*', () => {
  const ref = utmEnv({ search: '?ref=partner-a', attrs: { 'd2-popup-utm': 'ref:partner-a' } });
  assert.equal(ref.inst.isVisible, true);
});

test('an unreadable filter fails open, the way an unparseable schedule does', () => {
  const warnings = [];
  const orig = console.warn;
  console.warn = (m) => warnings.push(String(m));
  let inst;
  try {
    inst = utmEnv({ search: '?utm_source=google', attrs: { 'd2-popup-utm': ':::' } }).inst;
  } finally {
    console.warn = orig;
  }
  assert.equal(inst.isVisible, true, 'garbage does not mute the popup forever');
  assert.ok(warnings.some((w) => w.includes('utm filter')), 'but it is reported');
});

// --- regressions found by the adversarial review of the traffic gate --------

test('a stray % in an unrelated cookie does not blind the traffic gate', () => {
  // decodeURIComponent over the whole jar threw URIError here, and the catch
  // turned it into "no campaign at all" for every key.
  const hit = utmEnv({
    cookie: 'promoCode=SAVE50%; utm_source=facebook',
    attrs: { 'd2-popup-utm': 'utm_source:facebook' },
  });
  assert.equal(hit.inst.isVisible, true, 'the include gate still matches');

  const excluded = utmEnv({
    cookie: 'promoCode=SAVE50%; utm_medium=cpc',
    attrs: { 'd2-popup-utm-exclude': 'utm_medium:cpc' },
  });
  assert.equal(excluded.inst.isVisible, false,
    'and the exclude gate does not fail open onto the traffic it must avoid');
});

test('an encoded semicolon in a foreign cookie cannot forge a campaign', () => {
  const forged = utmEnv({
    cookie: 'pref=x%3Butm_source%3Dfacebook',
    attrs: { 'd2-popup-utm': 'utm_source:facebook' },
  });
  assert.equal(forged.inst.isVisible, false, 'another script cannot fake the visitor origin');
});

test('a campaign value containing a semicolon survives the round trip', () => {
  const stored = utmEnv({
    cookie: 'utm_campaign=a%3Bb',
    attrs: { 'd2-popup-utm': 'utm_campaign:a;b' },
  });
  assert.equal(stored.inst.isVisible, true, 'read back whole, not truncated at the encoded ;');
});

test('a mixed-case query key matches, and utm_* still matches either way', () => {
  const mixed = utmEnv({ search: '?refID=partner-a', attrs: { 'd2-popup-utm': 'refID:partner-a' } });
  assert.equal(mixed.inst.isVisible, true, 'the key is used as written');

  const upperAttr = utmEnv({ search: '?utm_source=facebook', attrs: { 'd2-popup-utm': 'UTM_SOURCE:facebook' } });
  assert.equal(upperAttr.inst.isVisible, true, 'a lowercase fallback covers the usual spelling');
});

test('the dismissal cookie read survives a malformed cookie jar', () => {
  // _getCookie decoded the whole jar unguarded: this used to throw straight
  // out of create().
  const env = createEnvironment({ cookie: 'broken=100%off; popup_seen=true' });
  loadPopupsModule(env);
  env.body.appendChild(createElement('div', { class: 'popup__overlay' }));
  const inst = env.window.digi2.popups.create('promo', {
    animation: 'none', openOnLoad: true, cookieName: 'popup_seen',
  });
  assert.equal(inst.isVisible, false, 'the dismissal is still read, and nothing threw');
});

test('a traffic-gated step is skipped so the chain moves on', () => {
  const store = {};
  const env = createEnvironment({ store, search: '?utm_source=google' });
  loadPopupsModule(env);
  ['welcome', 'oferta'].forEach((n) => env.body.appendChild(createElement('div', { class: 'p-' + n })));

  const welcome = env.window.digi2.popups.create('welcome', {
    popupSelector: '.p-welcome', animation: 'none', cookieName: null,
    utm: 'utm_source:facebook',                 // this visitor came from google
  });
  const oferta = env.window.digi2.popups.create('oferta', {
    popupSelector: '.p-oferta', animation: 'none', cookieName: null,
  });
  const clock = installFakeClock(env);
  const seq = env.window.digi2.popups.sequence([
    { popup: 'welcome', after: 2 },
    { popup: 'oferta', after: 2 },
  ]);

  runSeconds(env, clock, 6);
  assert.equal(welcome.isVisible, false, 'the gated step never opens');
  assert.equal(oferta.isVisible, true, 'and the chain reaches the next step instead of stalling');
  assert.ok(seq.status().step >= 1, 'the sequence advanced past it');
});

// ---------------------------------------------------------------------------
// A scheduled popup must not stack on top of what the visitor opened
// ---------------------------------------------------------------------------

function stackEnv() {
  const store = {};
  const env = createEnvironment({ store });
  // Before the module runs: a sequence stamps Date.now() as it starts, and a
  // clock installed afterwards jumps backwards, so its elapsed time goes
  // negative and no step ever comes due.
  const clock = installFakeClock(env);
  loadPopupsModule(env);
  ['promo', 'contact'].forEach((n) => env.body.appendChild(createElement('div', { class: 'p-' + n })));
  const promo = env.window.digi2.popups.create('promo', {
    popupSelector: '.p-promo', animation: 'none', cookieName: null, sequence: [2],
  });
  const contact = env.window.digi2.popups.create('contact', {
    popupSelector: '.p-contact', animation: 'none', cookieName: null,
  });
  return { env, promo, contact, clock };
}

test('a sequence step waits while the visitor has another popup open', () => {
  const t = stackEnv();
  t.contact.show();                       // visitor clicked a CTA
  assert.equal(t.contact.isVisible, true);

  runSeconds(t.env, t.clock, 6);          // the scheduled promo comes due

  assert.equal(t.promo.isVisible, false,
    'two stacked modals read as broken: closing the top one leaves the other');
  assert.equal(t.contact.isVisible, true, 'what the visitor opened stays');

  // Once the screen is free, the step still runs — it waited, it did not vanish.
  t.contact._closeByUser();
  runSeconds(t.env, t.clock, 2);
  assert.equal(t.promo.isVisible, true);
});

test('opening a popup deliberately dismisses a scheduled one that is in the way', () => {
  const t = stackEnv();
  runSeconds(t.env, t.clock, 3);
  assert.equal(t.promo.isVisible, true, 'the scheduled popup is up');

  t.contact.show();                       // visitor clicks "ask about the price"

  assert.equal(t.contact.isVisible, true);
  assert.equal(t.promo.isVisible, false,
    'the scheduled one gives way — the visitor asked for this form');
});

test('a popup asked for replaces what is on screen instead of stacking on it', () => {
  // Whoever opened the one already up, two modals at once is wrong: whichever
  // the visitor closes leaves the other behind, and that reads as a close
  // button that did nothing.
  const t = stackEnv();
  t.promo.show();                         // opened deliberately, not by the sequence
  t.contact.show();                       // and now the visitor asks for the form

  assert.equal(t.promo.isVisible, false, 'the one that was up gives way');
  assert.equal(t.contact.isVisible, true, 'the one just asked for takes the screen');
});

test('closing the last popup gives the page back', () => {
  // Each popup used to snapshot body.style.overflow for itself. With two of
  // them the second snapshotted the first one's "hidden", so closing the first
  // unlocked the page under an open modal and closing the second locked it for
  // good — a page you cannot scroll reads as "the popup would not close".
  const t = stackEnv();
  assert.equal(t.env.document.body.style.overflow, '', 'starts scrollable');

  t.promo.show();
  assert.equal(t.env.document.body.style.overflow, 'hidden');

  t.contact.show();                    // takes over from the promo
  assert.equal(t.env.document.body.style.overflow, 'hidden',
    'a modal is still on screen — the page stays locked through the handover');

  t.contact.hide();
  assert.equal(t.env.document.body.style.overflow, '',
    'last one closed: the visitor gets their page back');
});

test('opening and closing the same popup twice leaves the page scrollable', () => {
  // The lock is counted, so a handover that loses count leaves the page locked
  // under nothing at all: no popup on screen, no close button to press, and
  // scrolling dead until a reload.
  const t = stackEnv();
  for (let i = 0; i < 3; i++) {
    t.contact.show();
    assert.equal(t.env.document.body.style.overflow, 'hidden', `locked on open ${i + 1}`);
    t.contact._closeByUser();
    assert.equal(t.env.document.body.style.overflow, '', `released on close ${i + 1}`);
  }
});

test('a popup that does not lock scroll leaves the page alone', () => {
  const t = stackEnv();
  const bare = t.env.window.digi2.popups.create('bare', {
    popupSelector: '.p-contact', animation: 'none', cookieName: null, lockScrollOnShow: false,
  });
  bare.show();
  assert.equal(t.env.document.body.style.overflow, '', 'nothing was locked');
  bare.hide();
  assert.equal(t.env.document.body.style.overflow, '');

  t.promo.show();
  assert.equal(t.env.document.body.style.overflow, 'hidden', 'a locking popup still locks');
  t.promo.hide();
  assert.equal(t.env.document.body.style.overflow, '', 'and releases what it took');
});

// ---------------------------------------------------------------------------
// The fade must always finish the bookkeeping — even when the browser
// never reports it
// ---------------------------------------------------------------------------

// Fire every queued timer registered for exactly `ms`, once.
function fireTimers(env, ms) {
  const due = env.timers.filter((t) => t.ms === ms && !t.fired);
  due.forEach((t) => { t.fired = true; t.fn(); });
  return due.length;
}

const FADE_MS = 0.4 * 1000 + 80;   // animationDuration + the module's margin

function fadeEnv() {
  const env = createEnvironment();
  loadPopupsModule(env);
  env.body.appendChild(createElement('div', { class: 'p-contact' }));
  const contact = env.window.digi2.popups.create('contact', {
    popupSelector: '.p-contact', cookieName: null,   // animation: 'fade' by default
  });
  return { env, contact, el: contact.popupElement, body: env.document.body };
}

test('a fade the browser never reports still closes the popup and unlocks the page', () => {
  // transitionend can simply not arrive: display:none, reduced motion, a
  // transition the site's CSS overrode, a backgrounded tab. The close then
  // stalled halfway — popup gone from the screen but the scroll lock still
  // held — and the visitor was left on a page that would not scroll, with no
  // popup to close and nothing to click. Only a reload got out of it.
  const t = fadeEnv();
  t.contact.show();
  fireTimers(t.env, FADE_MS);                  // the open settles
  assert.equal(t.body.style.overflow, 'hidden');

  t.contact._closeByUser();
  assert.equal(t.body.style.overflow, 'hidden', 'still locked while it fades out');

  fireTimers(t.env, FADE_MS);                  // no transitionend ever came
  assert.equal(t.el.style.display, 'none', 'the popup finished closing anyway');
  assert.equal(t.body.style.overflow, '', 'and the page scrolls again');
});

test('a transition finishing inside the popup does not tear it down mid-fade', () => {
  // transitionend bubbles. A button inside the popup finishing its hover
  // transition used to be mistaken for the popup's own fade.
  const t = fadeEnv();
  t.contact.show();
  fireTimers(t.env, FADE_MS);

  t.contact._closeByUser();
  const button = createElement('button');
  t.el.appendChild(button);
  t.el._listeners.transitionend({ target: button });

  assert.equal(t.el.style.display, 'flex', 'a child transition is not the popup closing');

  t.el._listeners.transitionend({ target: t.el });
  assert.equal(t.el.style.display, 'none', 'its own transition is');
  assert.equal(t.body.style.overflow, '');
});

test('the close button works while the popup is still fading in', () => {
  // hide() used to refuse to run while _animating, so an impatient visitor
  // pressing X during the fade-in got nothing at all.
  const t = fadeEnv();
  t.contact.show();                            // fade-in still in flight
  t.contact._closeByUser();

  fireTimers(t.env, FADE_MS);
  assert.equal(t.contact.isVisible, false);
  assert.equal(t.el.style.display, 'none');
  assert.equal(t.body.style.overflow, '', 'no lock left behind');
});

// ---------------------------------------------------------------------------
// An automatic popup waits for the screen — it never lands on what the
// visitor opened
// ---------------------------------------------------------------------------

test('a delayed promo waits while a form is open, then takes its turn', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  ['promo', 'contact'].forEach((n) => env.body.appendChild(createElement('div', { class: 'p-' + n })));
  const promo = env.window.digi2.popups.create('promo', {
    popupSelector: '.p-promo', animation: 'none', cookieName: null, openAfterDelay: 5,
  });
  const contact = env.window.digi2.popups.create('contact', {
    popupSelector: '.p-contact', animation: 'none', cookieName: null,
  });

  contact.show();                              // visitor opened the booking form
  fireTimers(env, 5000);                       // the promo's delay comes due

  assert.equal(promo.isVisible, false, 'it does not cover the form');
  assert.equal(contact.isVisible, true, 'and does not close it either');

  contact._closeByUser();
  assert.equal(promo.isVisible, false,
    'not in the same frame the form disappears — that reads as a swap, not a close');

  fireTimers(env, 600);                        // a beat later
  assert.equal(promo.isVisible, true, 'it waited, it did not vanish');
});

test('a promo that waited still respects the cookie written while it waited', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  ['promo', 'contact'].forEach((n) => env.body.appendChild(createElement('div', { class: 'p-' + n })));
  const promo = env.window.digi2.popups.create('promo', {
    popupSelector: '.p-promo', animation: 'none', cookieName: 'promo_seen', openAfterDelay: 5,
  });
  const contact = env.window.digi2.popups.create('contact', {
    popupSelector: '.p-contact', animation: 'none', cookieName: null,
  });

  contact.show();
  fireTimers(env, 5000);
  promo.markSeen();                            // dismissed elsewhere in the meantime
  contact._closeByUser();
  fireTimers(env, 600);

  assert.equal(promo.isVisible, false, 'the deferred open re-checks, it does not just replay');
});


// ---------------------------------------------------------------------------
// Start gate (startOn)
// ---------------------------------------------------------------------------

function gateEnv(options, attrs) {
  const env = createEnvironment();
  loadPopupsModule(env);
  installBus(env);
  env.body.appendChild(createElement('div', Object.assign({ class: 'popup__overlay' }, attrs || {})));
  const inst = env.window.digi2.popups.create('promo', Object.assign({
    animation: 'none', cookieName: null, openAfterDelay: 7,
  }, options || {}));
  return { env, inst };
}

const delayTimer = (env) => env.timers.find((t) => t.ms === 7000);

test('without startOn the delay timer is armed at once — unchanged behaviour', () => {
  const { env } = gateEnv();
  assert.ok(delayTimer(env), 'openAfterDelay armed immediately');
});

test('startOn holds the delay timer until the milestone is signalled', () => {
  const { env, inst } = gateEnv({ startOn: 'intro:done' });
  assert.equal(delayTimer(env), undefined, 'nothing armed while the intro runs');

  env.window.digi2.signal('intro:done');

  const delay = delayTimer(env);
  assert.ok(delay, 'the delay timer starts when the intro ends');
  delay.fn();
  assert.equal(inst.isVisible, true, 'and the popup opens seven seconds later');
});

test('a milestone signalled before the popup exists still opens the gate', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const bus = installBus(env);
  bus.signal('intro:done');                 // intro finished first — fast connection

  env.body.appendChild(createElement('div', { class: 'popup__overlay' }));
  env.window.digi2.popups.create('promo', {
    animation: 'none', cookieName: null, openAfterDelay: 7, startOn: 'intro:done',
  });
  assert.ok(delayTimer(env), 'when() replays the signal instead of waiting forever');
});

test('a DOM event on window opens the gate too', () => {
  const { env } = gateEnv({ startOn: 'intro:done' });
  assert.equal(delayTimer(env), undefined);
  env.dispatchWindow('intro:done');
  assert.ok(delayTimer(env), 'dispatchEvent works for pages that do not know digi2');
});

test('the failsafe opens the gate when the milestone never arrives', () => {
  const { env } = gateEnv({ startOn: 'intro:done' });
  const failsafe = env.timers.find((t) => t.ms === 10000);
  assert.ok(failsafe, 'a ten-second failsafe is armed by default');
  failsafe.fn();
  assert.ok(delayTimer(env), 'the popup is not lost to an intro that never finished');
});

test('timeout tunes the failsafe and false waits forever', () => {
  const tuned = gateEnv({ startOn: { event: 'intro:done', timeout: 3 } });
  assert.ok(tuned.env.timers.find((t) => t.ms === 3000));

  const never = gateEnv({ startOn: { event: 'intro:done', timeout: false } });
  assert.equal(never.env.timers.length, 0, 'no failsafe at all');
});

test('startOn is read from the element, with its own timeout attribute', () => {
  const { env } = gateEnv({ startOn: null }, {
    'd2-popup-start-on': 'intro:done',
    'd2-popup-start-timeout': '4',
  });
  assert.equal(delayTimer(env), undefined, 'the attribute gates it');
  assert.ok(env.timers.find((t) => t.ms === 4000), 'and tunes the failsafe');
});

test('the gate holds the page back, not the visitor', () => {
  const { env, inst } = gateEnv({ startOn: 'intro:done', openAfterDelay: null });
  env.window.digi2.popups.show('promo');
  assert.equal(inst.isVisible, true, 'a click still opens the popup mid-intro');
});


// ---------------------------------------------------------------------------
// minPageViews — a gate that combines with any trigger
// ---------------------------------------------------------------------------

function viewsEnv(options, attrs, store) {
  const env = createEnvironment({ store: store || {} });
  loadPopupsModule(env);
  env.body.appendChild(createElement('div', Object.assign({ class: 'popup__overlay' }, attrs || {})));
  const inst = env.window.digi2.popups.create('promo', Object.assign({
    animation: 'none', cookieName: null, openAfterDelay: 30,
  }, options || {}));
  return { env, inst };
}

const fire = (env, ms) => {
  const t = env.timers.find((x) => x.ms === ms);
  if (t) t.fn();
  return !!t;
};

test('minPageViews holds an automatic open back until enough pages are seen', () => {
  const first = viewsEnv({ minPageViews: 2 });
  assert.equal(fire(first.env, 30000), true, 'the delay trigger still runs');
  assert.equal(first.inst.isVisible, false, 'but the popup stays shut on page one');
  assert.equal(first.inst.pendingShow, false, 'and the request is dropped, not parked');

  // Second page of the same visit — the counter carries over in sessionStorage.
  const second = viewsEnv({ minPageViews: 2 }, null, { popupPageViews: '1' });
  fire(second.env, 30000);
  assert.equal(second.inst.isVisible, true);
});

test('minPageViews never blocks a popup the visitor asked for', () => {
  const { env, inst } = viewsEnv({ minPageViews: 5 });
  env.window.digi2.popups.show('promo');
  assert.equal(inst.isVisible, true, 'a click on page one still opens it');
});

test('minPageViews reads from the element too', () => {
  const { env, inst } = viewsEnv(null, { 'd2-popup-min-pageviews': '3' });
  fire(env, 30000);
  assert.equal(inst.isVisible, false);
});

test('a page carrying two popups counts one page view, not two', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  env.body.appendChild(createElement('div', { class: 'p-a' }));
  env.body.appendChild(createElement('div', { class: 'p-b' }));
  env.window.digi2.popups.create('a', { popupSelector: '.p-a', animation: 'none', cookieName: null });
  env.window.digi2.popups.create('b', { popupSelector: '.p-b', animation: 'none', cookieName: null });
  assert.equal(env.window.digi2.popups.get('a')._getPageViews(), 1);
});

test('d2-ma condition on the overlay vetoes the open and parks it; no d2-ma on the page = no veto', () => {
  const env = createEnvironment();
  let allowed = false;
  env.window.digi2 = env.window.digi2 || {};
  loadPopupsModule(env);
  env.window.digi2.ma = { allows: () => allowed };
  env.body.appendChild(createElement('div', { class: 'popup__overlay', 'd2-ma-show-segment': '2-pokoje' }));
  const inst = env.window.digi2.popups.create('promo', { animation: 'none', openOnLoad: true });
  assert.equal(inst.isVisible, false);
  assert.equal(inst.pendingShow, true, 'parked for d2-ma to resume');
  allowed = true;
  inst.showIfPending({ auto: true });
  assert.equal(inst.isVisible, true);

  const env2 = createEnvironment();
  loadPopupsModule(env2);
  env2.body.appendChild(createElement('div', { class: 'popup__overlay', 'd2-ma-show-segment': '2-pokoje' }));
  const inst2 = env2.window.digi2.popups.create('promo', { animation: 'none', openOnLoad: true });
  assert.equal(inst2.isVisible, true, 'without d2-ma the attribute means nothing');
});


// ---- Accessibility: focus, trap, Esc, labelling ----------------------------

function focusable(env, tag, attrs) {
  const el = createElement(tag, attrs);
  el.focus = function () { env.document.activeElement = this; };
  return el;
}

function a11yPopup(env, options, withHeading) {
  const overlay = createElement('div', { class: 'popup__overlay' });
  const dialog = createElement('div', { class: 'popup__box' });
  overlay.appendChild(dialog);
  if (withHeading) dialog.appendChild(createElement('h2', {}, 'Oferta'));
  const close = focusable(env, 'button', { class: 'popup__close' });
  const email = focusable(env, 'input', { type: 'email' });
  const send = focusable(env, 'button', {});
  [close, email, send].forEach((x) => dialog.appendChild(x));
  env.body.appendChild(overlay);
  const inst = env.window.digi2.popups.create('promo', Object.assign({ animation: 'none', openOnLoad: false, cookieName: 'promo_x',
    closeTriggerSelector: '.popup__close' }, options || {}));
  return { inst, overlay, close, email, send };
}

test('a11y: open moves focus to the first focusable, close returns it; overlay gets role=dialog + aria-labelledby from its heading', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const button = focusable(env, 'button', {});
  env.body.appendChild(button);
  button.focus();
  const { inst, overlay, close } = a11yPopup(env, {}, true);
  inst.show();
  assert.equal(env.document.activeElement, close);
  assert.equal(overlay.getAttribute('role'), 'dialog');
  assert.equal(overlay.getAttribute('aria-modal'), 'true');
  const h = overlay.querySelector('h2');
  assert.ok(h.id && overlay.getAttribute('aria-labelledby') === h.id);
  inst.hide();
  assert.equal(env.document.activeElement, button, 'focus back on what had it');
});

test('a11y: Esc closes like the X (cookie included); Tab and Shift+Tab stay inside', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const { inst, close, send } = a11yPopup(env);
  inst.show();
  env.document.activeElement = send;
  const tab = env.dispatchDoc('keydown', send, { key: 'Tab' });
  assert.equal(env.document.activeElement, close, 'Tab on the last wraps to the first');
  assert.equal(tab.defaultPrevented, true);
  env.dispatchDoc('keydown', close, { key: 'Tab', shiftKey: true });
  assert.equal(env.document.activeElement, send, 'Shift+Tab on the first wraps to the last');
  env.dispatchDoc('keydown', send, { key: 'Escape' });
  assert.equal(inst.isVisible, false);
  assert.match(env.document.cookie, /promo_x=true/);
  env.dispatchDoc('keydown', send, { key: 'Escape' });
  assert.equal(inst.isVisible, false, 'listener gone after close');
});

test('a11y: page attributes are kept; manageFocus:false and closeOnEsc:false opt out', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const { inst, overlay } = a11yPopup(env, { manageFocus: false, closeOnEsc: false }, true);
  overlay.setAttribute('role', 'alertdialog');
  overlay.setAttribute('aria-label', 'Promocja');
  const before = env.document.activeElement;
  inst.show();
  assert.equal(env.document.activeElement, before, 'focus left alone');
  env.dispatchDoc('keydown', null, { key: 'Escape' });
  assert.equal(inst.isVisible, true, 'Esc ignored');

  const env2 = createEnvironment();
  loadPopupsModule(env2);
  const p2 = a11yPopup(env2, { closeOnEsc: false }, true);
  p2.overlay.setAttribute('role', 'alertdialog');
  p2.overlay.setAttribute('aria-label', 'Promocja');
  p2.inst.show();
  assert.equal(p2.overlay.getAttribute('role'), 'alertdialog');
  assert.equal(p2.overlay.getAttribute('aria-labelledby'), null, 'aria-label already there');
  env2.dispatchDoc('keydown', null, { key: 'Escape' });
  assert.equal(p2.inst.isVisible, true);
});

test('a11y: no close button among focusables → focus goes to the dialog, never into a form field (phone keyboard)', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const overlay = createElement('div', { class: 'popup__overlay' });
  overlay.focus = function () { env.document.activeElement = this; };
  const email = focusable(env, 'input', { type: 'email' });
  overlay.appendChild(email);
  env.body.appendChild(overlay);
  const inst = env.window.digi2.popups.create('form', { animation: 'none', openOnLoad: false });
  inst.show();
  assert.equal(env.document.activeElement, overlay);
  assert.equal(overlay.getAttribute('tabindex'), '-1');
});

test('a11y: focus goes to the close button even when a field comes first; close does not yank focus the visitor moved elsewhere', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const overlay = createElement('div', { class: 'popup__overlay' });
  const email = focusable(env, 'input', { type: 'email' });
  const close = focusable(env, 'button', { class: 'popup__close' });
  overlay.appendChild(email);
  overlay.appendChild(close);
  env.body.appendChild(overlay);
  const start = focusable(env, 'button', {});
  const other = focusable(env, 'a', { href: '#x' });
  env.body.appendChild(start);
  env.body.appendChild(other);
  start.focus();
  const inst = env.window.digi2.popups.create('promo', { animation: 'none', openOnLoad: false, closeTriggerSelector: '.popup__close' });
  inst.show();
  assert.equal(env.document.activeElement, close);
  other.focus(); // the visitor moved on (e.g. a link outside, page scripts)
  inst.hide();
  assert.equal(env.document.activeElement, other);
});

test('a11y: destroy() while open drops the key handler — Tab is not locked on the page', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const { inst, send } = a11yPopup(env);
  inst.show();
  env.window.digi2.popups.destroy('promo');
  assert.equal(inst.isVisible, false);
  env.document.activeElement = send;
  const tab = env.dispatchDoc('keydown', send, { key: 'Tab' });
  assert.equal(tab.defaultPrevented, false, 'no trap left behind');
});

test('a11y: only the top window answers keys; an event another layer handled is left alone; focus in a lightbox or another aria-modal is not pulled back', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const a = a11yPopup(env);
  a.inst.show();
  // A second window over it (e.g. a d2-ma popup over a site modal).
  const overlayB = createElement('div', { class: 'popup__b' });
  const closeB = focusable(env, 'button', { class: 'b__close' });
  overlayB.appendChild(closeB);
  env.body.appendChild(overlayB);
  const b = env.window.digi2.popups.create('b', { popupSelector: '.popup__b', animation: 'none', openOnLoad: false, closeTriggerSelector: '.b__close' });
  b.isVisible = true;
  b._focusIn();
  env.document.activeElement = env.body; // focus dropped to the page (e.g. a click on the backdrop)
  env.dispatchDoc('keydown', env.body, { key: 'Escape' });
  assert.equal(b.isVisible, false, 'top window closed');
  assert.equal(a.inst.isVisible, true, 'the one underneath stays');

  const handled = env.dispatchDoc('keydown', a.send, { key: 'Escape', defaultPrevented: true });
  assert.equal(a.inst.isVisible, true, 'Esc already handled by another layer');
  void handled;

  const lb = createElement('div', { 'd2-lightbox-modal': 'flex' });
  const img = focusable(env, 'button', {});
  lb.appendChild(img);
  env.body.appendChild(lb);
  img.focus();
  const tab = env.dispatchDoc('keydown', img, { key: 'Tab' });
  assert.equal(tab.defaultPrevented, false);
  assert.equal(env.document.activeElement, img, 'trap leaves the lightbox focus alone');
  env.dispatchDoc('keydown', img, { key: 'Escape' });
  assert.equal(a.inst.isVisible, true, 'Esc in the lightbox does not close the popup underneath');

  const modal = createElement('div', { 'aria-modal': 'true' });
  const field = focusable(env, 'input', {});
  modal.appendChild(field);
  env.body.appendChild(modal);
  field.focus();
  assert.equal(env.dispatchDoc('keydown', field, { key: 'Tab' }).defaultPrevented, false);
});

test('a11y: a popup hidden by the page without hide() (getClientRects empty) does not trap keys', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const { inst, overlay, send } = a11yPopup(env);
  inst.show();
  overlay.getClientRects = () => [];
  env.document.activeElement = send;
  assert.equal(env.dispatchDoc('keydown', send, { key: 'Tab' }).defaultPrevented, false);
  env.dispatchDoc('keydown', send, { key: 'Escape' });
  assert.equal(inst.isVisible, true);
});

test('a11y: closing the top popup returns focus to the one underneath', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const a = a11yPopup(env);
  a.inst.show();
  assert.equal(env.document.activeElement, a.close);
  const overlayB = createElement('div', { class: 'popup__b' });
  const closeB = focusable(env, 'button', { class: 'b__close' });
  overlayB.appendChild(closeB);
  env.body.appendChild(overlayB);
  const b = env.window.digi2.popups.create('b', { popupSelector: '.popup__b', animation: 'none', openOnLoad: false, closeTriggerSelector: '.b__close' });
  b.isVisible = true;
  b._focusIn();
  assert.equal(env.document.activeElement, closeB);
  b.hide();
  assert.equal(env.document.activeElement, a.close, 'back in the popup underneath');
  env.dispatchDoc('keydown', a.close, { key: 'Escape' });
  assert.equal(a.inst.isVisible, false, 'the lower one answers keys again');
});

test('a11y: closeOnEsc works without manageFocus (focus untouched, Esc closes)', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const { inst } = a11yPopup(env, { manageFocus: false, closeOnEsc: true });
  const before = env.document.activeElement;
  inst.show();
  assert.equal(env.document.activeElement, before);
  const tab = env.dispatchDoc('keydown', null, { key: 'Tab' });
  assert.equal(tab.defaultPrevented, false, 'no trap without manageFocus');
  env.dispatchDoc('keydown', null, { key: 'Escape' });
  assert.equal(inst.isVisible, false);
});

test('a11y #14: focus moved away by the page right after opening (Webflow anchor scroll) comes back; later, and into another modal, it does not', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const { inst, close } = a11yPopup(env);
  const section = focusable(env, 'div', { id: 'profil', tabindex: '-1' });
  env.body.appendChild(section);
  inst.show();
  assert.equal(env.document.activeElement, close);
  section.focus();
  env.dispatchDoc('focusin', section);
  assert.equal(env.document.activeElement, close, 'pulled back into the popup');

  const lb = createElement('div', { 'd2-lightbox-modal': 'flex' });
  const img = focusable(env, 'button', {});
  lb.appendChild(img);
  env.body.appendChild(lb);
  img.focus();
  env.dispatchDoc('focusin', img);
  assert.equal(env.document.activeElement, img, 'another modal layer keeps its focus');

  const realNow = Date.now;
  Date.now = () => realNow() + 2500;
  try {
    section.focus();
    env.dispatchDoc('focusin', section);
    assert.equal(env.document.activeElement, section, 'after the guard window the page is left alone');
  } finally { Date.now = realNow; }
  inst.hide();
  section.focus();
  env.dispatchDoc('focusin', section);
  assert.equal(env.document.activeElement, section, 'no guard after close');
});

// ---------------------------------------------------------------------------
// Modals the module does not own: cookie banner, hand-written site popups
// ---------------------------------------------------------------------------

function bannerEnv(popupOpts) {
  const env = createEnvironment();
  loadPopupsModule(env);
  // d2-cookies renders its root like this; hiding it sets the hidden attribute.
  const banner = createElement('div', { class: 'd2c', role: 'dialog', 'aria-modal': 'true' });
  env.body.appendChild(banner);
  env.body.appendChild(createElement('div', { class: 'p-promo' }));
  const promo = env.window.digi2.popups.create('promo', Object.assign({
    popupSelector: '.p-promo', animation: 'none', cookieName: null, openAfterDelay: 5,
  }, popupOpts || {}));
  return { env, banner, promo };
}

test('an automatic popup waits for the cookie banner and opens once it is answered', () => {
  const { env, banner, promo } = bannerEnv();
  fireTimers(env, 5000);
  assert.equal(promo.isVisible, false, 'it does not land on the consent banner');
  assert.equal(promo.pendingShow, true, 'it parks instead of giving up');

  fireTimers(env, 1000);                       // banner still up: keeps waiting
  assert.equal(promo.isVisible, false);

  banner.setAttribute('hidden', '');           // visitor answered
  fireTimers(env, 1000);                       // the poll notices
  assert.equal(promo.isVisible, false, 'not in the same frame the banner goes');
  fireTimers(env, 600);
  assert.equal(promo.isVisible, false, 'not 0.6 s after Accept either — that reads as the banner turning into an ad');
  fireTimers(env, 2000);
  assert.equal(promo.isVisible, true, 'it took its turn');
});

test('a popup the visitor asked for still opens while the banner is up', () => {
  const { env, promo } = bannerEnv({ openAfterDelay: null });
  promo.show();
  assert.equal(promo.isVisible, true);
});

test('a hidden banner, or a marked modal that is not shown, does not block anything', () => {
  const { env, banner, promo } = bannerEnv();
  banner.setAttribute('hidden', '');
  env.body.appendChild(createElement('div', { 'data-d2-popups-modal': '', style: '' }));
  env.body.children[env.body.children.length - 1].style.display = 'none';
  fireTimers(env, 5000);
  assert.equal(promo.isVisible, true);
});

test('isScreenBusy(): our popups, marked site modals and aria-modal, but not our own aria-modal', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const own = createElement('div', { class: 'p-form', 'aria-modal': 'true' });
  env.body.appendChild(own);
  const form = env.window.digi2.popups.create('form', {
    popupSelector: '.p-form', animation: 'none', cookieName: null,
  });
  own.style.display = 'none';
  const api = env.window.digi2.popups;
  assert.equal(api.isScreenBusy(), false, 'nothing on screen');

  own.style.display = '';                      // ours is excluded by element, not by style
  assert.equal(api.isScreenBusy(), false, 'our own aria-modal is not a foreign modal');

  form.show();
  assert.equal(api.isScreenBusy(), true, 'a popup of ours is on screen');
  form.hide();
  assert.equal(api.isScreenBusy(), false);

  const site = createElement('div', { 'd2-popups-modal': '' });
  env.body.appendChild(site);
  assert.equal(api.isScreenBusy(), true, 'a site popup marked d2-popups-modal');
  site.setAttribute('aria-hidden', 'true');
  assert.equal(api.isScreenBusy(), false, 'aria-hidden counts as gone');
});

test('a sequence step waits while a site modal is on screen', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const site = createElement('div', { 'data-d2-popups-modal': '' });
  env.body.appendChild(site);
  env.body.appendChild(createElement('div', { class: 'p-promo' }));
  env.window.digi2.popups.create('promo', {
    popupSelector: '.p-promo', animation: 'none', cookieName: null,
  });
  env.window.digi2.popups.sequence([{ popup: 'promo', after: 0 }]);
  const promo = env.window.digi2.popups.get('promo');
  for (let i = 0; i < 3; i++) fireTimers(env, 1000);
  assert.equal(promo.isVisible, false, 'the step does not land on the site modal');
  site.style.display = 'none';
  for (let i = 0; i < 3; i++) fireTimers(env, 1000);
  assert.equal(promo.isVisible, true);
});

// ---- review #82: ancestors, unmarked modals, poll lifecycle, focus ----------

function foreignEnv(popupOpts) {
  const env = createEnvironment();
  loadPopupsModule(env);
  env.body.appendChild(createElement('div', { class: 'p-promo' }));
  const promo = env.window.digi2.popups.create('promo', Object.assign({
    popupSelector: '.p-promo', animation: 'none', cookieName: null, openAfterDelay: 5,
  }, popupOpts || {}));
  return { env, promo };
}

// A fake clock for the 45 s cap on unmarked modals; the module reads Date.now().
function fakeClock(env) {
  let t = 1000000;
  const Real = Date;
  class FakeDate extends Real { static now() { return t; } }
  env.context.Date = FakeDate;
  return { advance(ms) { t += ms; }, restore() { env.context.Date = Real; } };
}

test('a modal closed through its wrapper does not block: opacity 0, display none, aria-hidden, inert, hidden', () => {
  [
    (w) => { w.style.opacity = '0'; },
    (w) => { w.style.display = 'none'; },
    (w) => { w.setAttribute('aria-hidden', 'true'); },
    (w) => { w.setAttribute('inert', ''); },
    (w) => { w.setAttribute('hidden', ''); },
  ].forEach((close, i) => {
    const { env, promo } = foreignEnv();
    const wrap = createElement('div', { class: 'site-modal-wrap' });
    wrap.appendChild(createElement('div', { role: 'dialog', 'aria-modal': 'true' }));
    env.body.appendChild(wrap);
    close(wrap);
    fireTimers(env, 5000);
    assert.equal(promo.isVisible, true, 'case ' + i);
  });
});

test('a modal parked off-canvas (mobile menu slid out) does not block', () => {
  const { env, promo } = foreignEnv();
  env.window.innerWidth = 400;
  env.window.innerHeight = 800;
  const menu = createElement('div', { 'd2-popups-modal': '' });
  menu.getBoundingClientRect = () => ({ left: 400, right: 800, top: 0, bottom: 800, width: 400, height: 800 });
  env.body.appendChild(menu);
  assert.equal(env.window.digi2.popups.isScreenBusy(), false);
  menu.getBoundingClientRect = () => ({ left: 0, right: 400, top: 0, bottom: 800, width: 400, height: 800 });
  assert.equal(env.window.digi2.popups.isScreenBusy(), true, 'slid in = on screen');
});

test('#consentsBanner by id blocks, an aria-modal inside the lightbox does not', () => {
  const { env } = foreignEnv({ openAfterDelay: null });
  const lb = createElement('div', { 'd2-lightbox-modal': '' });
  lb.appendChild(createElement('div', { 'aria-modal': 'true' }));
  env.body.appendChild(lb);
  assert.equal(env.window.digi2.popups.isScreenBusy(), false, 'the lightbox has its own state');
  env.body.appendChild(createElement('div', { id: 'consentsBanner' }));
  assert.equal(env.window.digi2.popups.isScreenBusy(), true);
});

test('an open <dialog> counts like aria-modal', () => {
  const { env } = foreignEnv({ openAfterDelay: null });
  const dlg = createElement('dialog', {});
  env.body.appendChild(dlg);
  assert.equal(env.window.digi2.popups.isScreenBusy(), false, 'closed dialog');
  dlg.setAttribute('open', '');
  assert.equal(env.window.digi2.popups.isScreenBusy(), true);
});

test('an unmarked aria-modal holds popups for 45 s at most, then one warning and the popup opens', () => {
  const { env, promo } = foreignEnv();
  const clock = fakeClock(env);
  const warns = [];
  const origWarn = console.warn;
  console.warn = (...a) => warns.push(a.join(' '));
  try {
    env.body.appendChild(createElement('div', { role: 'dialog', 'aria-modal': 'true' }));
    fireTimers(env, 5000);
    assert.equal(promo.isVisible, false, 'it waits at first');
    for (let i = 0; i < 44; i++) { clock.advance(1000); fireTimers(env, 1000); }
    assert.equal(promo.isVisible, false, 'still within 45 s');
    clock.advance(1000); fireTimers(env, 1000);
    fireTimers(env, 2000);
    assert.equal(promo.isVisible, true, 'it gave up waiting');
    assert.equal(warns.filter((w) => /stop waiting/.test(w)).length, 1, 'exactly one warning');
  } finally { console.warn = origWarn; clock.restore(); }
});

test('a marked d2-popups-modal and the banner hold popups for as long as they are up — no 45 s cap', () => {
  const { env, promo } = foreignEnv();
  const clock = fakeClock(env);
  try {
    env.body.appendChild(createElement('div', { 'data-d2-popups-modal': '' }));
    fireTimers(env, 5000);
    for (let i = 0; i < 120; i++) { clock.advance(1000); fireTimers(env, 1000); fireTimers(env, 5000); }
    assert.equal(promo.isVisible, false);
  } finally { clock.restore(); }
});

test('the poll slows to 5 s after a minute and stops once nothing is parked', () => {
  const { env, promo } = foreignEnv();
  const clock = fakeClock(env);
  try {
    env.body.appendChild(createElement('div', { 'data-d2-popups-modal': '' }));
    fireTimers(env, 5000);
    const pending = (ms) => env.timers.filter((t) => t.ms === ms && !t.fired).length;
    assert.equal(pending(1000), 1, 'polling every second');
    for (let i = 0; i < 60; i++) { clock.advance(1000); fireTimers(env, 1000); }
    assert.equal(pending(1000), 0);
    assert.equal(pending(5000), 1, 'every five seconds after a minute');

    env.window.digi2.popups.destroy('promo');   // nothing waits any more
    fireTimers(env, 5000);
    assert.equal(pending(5000) + pending(1000), 0, 'the poll is gone');
    assert.equal(promo.isVisible, false);
  } finally { clock.restore(); }
});

test('a scroll-triggered popup parked by the banner opens once, with one popup:open', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const bus = installBus(env);
  const opens = [];
  bus.on('popup:open', (d) => opens.push(d.name));
  const banner = createElement('div', { class: 'd2c', role: 'dialog', 'aria-modal': 'true' });
  env.body.appendChild(banner);
  env.body.appendChild(createElement('div', { class: 'p-promo' }));
  const promo = env.window.digi2.popups.create('promo', {
    popupSelector: '.p-promo', animation: 'none', cookieName: null, openAfterScrollPercent: 50,
  });
  env.document.documentElement.scrollHeight = 2000;
  env.document.documentElement.clientHeight = 1000;
  env.window.scrollY = 800;
  env.dispatchDoc('scroll', env.document);
  fireTimers(env, 100);
  assert.equal(promo.isVisible, false, 'parked behind the banner');
  env.dispatchDoc('scroll', env.document);       // more scrolling while it waits
  fireTimers(env, 100);
  banner.setAttribute('hidden', '');
  fireTimers(env, 1000);
  fireTimers(env, 2000);
  assert.equal(promo.isVisible, true);
  assert.deepEqual(opens, ['promo'], 'exactly one popup:open');
});

test('closing a popup that waited for the banner does not send focus to the hidden Accept button', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  const banner = createElement('div', { class: 'd2c', role: 'dialog', 'aria-modal': 'true' });
  const accept = focusable(env, 'button', {});
  accept.blur = function () { if (env.document.activeElement === this) env.document.activeElement = env.body; };
  banner.appendChild(accept);
  env.body.appendChild(banner);
  const { inst, close } = a11yPopup(env, { openAfterDelay: 5 });
  accept.focus();
  fireTimers(env, 5000);
  banner.setAttribute('hidden', '');           // Accept clicked; focus stays on it
  fireTimers(env, 1000);
  fireTimers(env, 2000);
  assert.equal(inst.isVisible, true);
  assert.equal(env.document.activeElement, close, 'focus moved into the popup');
  inst.hide();
  assert.notEqual(env.document.activeElement, accept, 'not back to a hidden button');
});

test('regression #82: dialog.close() or aria-modal removed resets the 45 s clock', () => {
  const { env, promo } = foreignEnv({ openAfterDelay: null });
  const clock = fakeClock(env);
  const origWarn = console.warn;
  console.warn = () => {};
  try {
    const api = env.window.digi2.popups;
    const dlg = createElement('dialog', { open: '' });
    env.body.appendChild(dlg);
    assert.equal(api.isScreenBusy(), true);
    clock.advance(46000);
    assert.equal(api.isScreenBusy(), false, 'gave up after 45 s');

    dlg.removeAttribute('open');               // dialog.close(): no longer matches
    assert.equal(api.isScreenBusy(), false);
    dlg.setAttribute('open', '');              // the visitor opens it again
    assert.equal(api.isScreenBusy(), true, 'a fresh 45 s, not the old gaveUp');

    const m = createElement('div', { 'aria-modal': 'true' });
    dlg.removeAttribute('open');
    env.body.appendChild(m);
    assert.equal(api.isScreenBusy(), true, 'm counts from now');
    clock.advance(46000);
    assert.equal(api.isScreenBusy(), false, 'm gave up');
    m.removeAttribute('aria-modal');
    assert.equal(api.isScreenBusy(), false);
    m.setAttribute('aria-modal', 'true');
    assert.equal(api.isScreenBusy(), true, 'aria-modal put back = counts anew');
    void promo;
  } finally { console.warn = origWarn; clock.restore(); }
});

test('regression #82: a modal closed while no poll ran does not keep gaveUp once a popup got the screen', () => {
  const { env, promo } = foreignEnv({ openAfterDelay: null });
  const clock = fakeClock(env);
  const origWarn = console.warn;
  console.warn = () => {};
  try {
    const api = env.window.digi2.popups;
    const m = createElement('div', { 'aria-modal': 'true' });
    env.body.appendChild(m);
    assert.equal(api.isScreenBusy(), true);
    clock.advance(46000);
    assert.equal(api.isScreenBusy(), false, 'gave up');
    // Closed and reopened with nothing checking in between (no poll running).
    promo.show();                              // visitor opens a popup
    promo.hide();                              // and closes it: resume runs
    fireTimers(env, 600);
    assert.equal(api.isScreenBusy(), true, 'the old gaveUp did not survive the free screen');
  } finally { console.warn = origWarn; clock.restore(); }
});

test('regression 1.10.0: the sites own d2-modal attributes (2destate: open / wrapper / product) never block popups', () => {
  // bernardynska.com, wielka16.com, osiedlebo.pl, rajska77.com and osiedlelatawcow.pl
  // carry d2-modal="open" on always-visible buttons. Marking with [d2-modal] held
  // every automatic popup on those pages forever; the marker is d2-popups-modal.
  const { env, promo } = foreignEnv();
  env.body.appendChild(createElement('div', { 'd2-modal': 'open', class: 'button-secondary' }));
  env.body.appendChild(createElement('div', { 'd2-modal': '' }));
  env.body.appendChild(createElement('div', { 'd2-modal': 'wrapper' }));
  env.body.appendChild(createElement('div', { 'data-d2-modal': 'open' }));
  assert.equal(env.window.digi2.popups.isScreenBusy(), false);
  fireTimers(env, 5000);
  assert.equal(promo.isVisible, true);
});

test('regression 1.10.0: show() never touches the loader stub of digi2.ma (it would fetch and run ma.min.js)', () => {
  // On bernardynska.com every popup open pulled ma.min.js in: digi2.ma is the
  // loader's stub until the module loads, and calling allows() on it fetches it.
  [{ attrs: {} }, { attrs: { 'd2-ma-show-segment': '2-pokoje' } }].forEach(({ attrs }, i) => {
    const env = createEnvironment();
    loadPopupsModule(env);
    let calls = 0;
    env.window.digi2._loaded = { popups: true };          // loader present, ma not loaded
    env.window.digi2.ma = { allows: () => { calls++; return Promise.resolve(); } };
    env.body.appendChild(createElement('div', Object.assign({ class: 'popup__overlay' }, attrs)));
    const inst = env.window.digi2.popups.create('promo', { animation: 'none', openOnLoad: true, cookieName: null });
    assert.equal(inst.isVisible, true, 'case ' + i + ': opens');
    assert.equal(calls, 0, 'case ' + i + ': the stub was not called');
  });
  // ma loaded by the page: the condition is asked.
  const env = createEnvironment();
  loadPopupsModule(env);
  env.window.digi2._loaded = { popups: true, ma: true };
  env.window.digi2.ma = { allows: () => false };
  env.body.appendChild(createElement('div', { class: 'popup__overlay', 'd2-ma-show-segment': 'x' }));
  const inst = env.window.digi2.popups.create('promo', { animation: 'none', openOnLoad: true, cookieName: null });
  assert.equal(inst.isVisible, false, 'loaded ma still vetoes');
});

// d2-attribution (v1.11): the gate reads digi2.attribution, never the cookie,
// and writes nothing.
function attributionUtmEnv({ search = '', cookie = '', value = () => '' } = {}) {
  const env = createEnvironment({ search, cookie });
  loadPopupsModule(env);
  env.window.digi2.attribution = { enabled: true, value };
  const el = createElement('div', { class: 'popup__overlay', 'd2-popup-utm': 'utm_source:facebook' });
  env.body.appendChild(el);
  const inst = env.window.digi2.popups.create('promo', { animation: 'none', openOnLoad: true, cookieName: null });
  return { env, inst };
}

test('d2-attribution: the utm gate reads the loader, not the old cookie', () => {
  const stale = attributionUtmEnv({ cookie: 'utm_source=facebook' });
  assert.equal(stale.inst.isVisible, false, 'an old cookie does not open the gate');
  const fromLayer = attributionUtmEnv({ value: (k) => (k === 'utm_source' ? 'facebook' : '') });
  assert.equal(fromLayer.inst.isVisible, true);
});

test('d2-attribution: no campaign cookie is written', () => {
  const first = attributionUtmEnv({ search: '?utm_source=facebook', value: (k) => (k === 'utm_source' ? 'facebook' : '') });
  assert.equal(first.inst.isVisible, true);
  assert.equal(first.env.document.cookie, '');
});

test('d2-attribution: an explicit utmCookie option warns that it does nothing', () => {
  const env = createEnvironment({ search: '?utm_source=facebook' });
  loadPopupsModule(env);
  env.window.digi2.attribution = { enabled: true, value: () => 'facebook' };
  const warnings = [];
  const orig = console.warn;
  console.warn = (m) => warnings.push(String(m));
  try {
    const el = createElement('div', { class: 'popup__overlay', 'd2-popup-utm': 'utm_source:facebook' });
    env.body.appendChild(el);
    env.window.digi2.popups.create('promo', { animation: 'none', cookieName: null, utmCookie: true });
  } finally { console.warn = orig; }
  assert.ok(warnings.some((w) => /utmCookie \/ utmCookieDays do nothing with d2-attribution/.test(w)), warnings.join('\n'));
});

test('without d2-attribution an explicit utmCookie option does not warn', () => {
  const env = createEnvironment({ search: '?utm_source=facebook' });
  loadPopupsModule(env);
  const warnings = [];
  const orig = console.warn;
  console.warn = (m) => warnings.push(String(m));
  try {
    const el = createElement('div', { class: 'popup__overlay', 'd2-popup-utm': 'utm_source:facebook' });
    env.body.appendChild(el);
    env.window.digi2.popups.create('promo', { animation: 'none', cookieName: null, utmCookie: true });
  } finally { console.warn = orig; }
  assert.equal(warnings.filter((w) => /d2-attribution/.test(w)).length, 0);
});

// Audit 2026-12-09 (CRM 58e56879): page rules look at the path, not at the query or #hash.
test('v1.13: d2-popup-exclude matches the path — a query or #hash carrying the rule does not', () => {
  const at = (href, rule, attr = 'd2-popup-exclude') => {
    const env = createEnvironment();
    env.window.location.href = href;
    loadPopupsModule(env);
    env.body.appendChild(createElement('div', { class: 'popup__overlay', [attr]: rule }));
    return env.window.digi2.popups.create('promo', { animation: 'none', openOnLoad: true, cookieName: null }).isVisible;
  };
  assert.equal(at('https://example.com/kontakt', '/kontakt'), false, 'the path still excludes');
  assert.equal(at('https://example.com/oferta?from=/kontakt', '/kontakt'), true, 'query no longer excludes');
  assert.equal(at('https://example.com/oferta#/kontakt', '/kontakt'), true, 'hash no longer excludes');
  assert.equal(at('https://example.com/oferta?lang=en', 'lang=en'), false, 'a rule with = still looks in the query');
  assert.equal(at('https://example.com/kontakt?utm_source=x', 'https://example.com/kontakt'), false, 'full URL rule ignores the query');
  assert.equal(at('https://example.com/oferta?x=/promo', '/promo', 'd2-popup-include'), false, 'include via query no longer opens it');
  assert.equal(at('https://example.com/promo', '/promo', 'd2-popup-include'), true);
});

test('v1.13: interceptLinks follows the parsed protocol — a disguised javascript: link is never taken over', () => {
  const env = createEnvironment();
  loadPopupsModule(env);
  env.body.appendChild(createElement('div', { class: 'popup__overlay' }));
  const inst = env.window.digi2.popups.create('promo', { animation: 'none', cookieName: null, interceptLinks: true });
  const click = (href, protocol) => {
    const a = createElement('a', { href });
    a.protocol = protocol;
    env.body.appendChild(a);
    return env.dispatchDoc('click', a);
  };
  // A tab or leading space got past the old regex; the browser parses it as javascript:.
  const bad = click('java\tscript:alert(1)', 'javascript:');
  assert.equal(bad.defaultPrevented, false);
  assert.equal(inst.isVisible, false);
  assert.equal(inst._pendingNavigation, undefined);
  const data = click('data:text/html,x', 'data:');
  assert.equal(data.defaultPrevented, false);
  const ok = click('/oferta', 'https:');
  assert.equal(ok.defaultPrevented, true, 'an ordinary page link is intercepted as before');
  assert.equal(inst.isVisible, true);
});
