const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const modulePath = path.join(__dirname, '..', 'webflow-scripts', 'modules', 'ab-tests.js');

function createElement(tagName, attrs) {
  const el = {
    tagName: tagName.toUpperCase(),
    attributes: Object.assign({}, attrs || {}),
    children: [],
    parentNode: null,
    style: {},
    _listeners: {},
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null;
    },
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    },
    hasAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attributes, name);
    },
    addEventListener(type, fn) {
      this._listeners[type] = fn;
    },
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
    },
    querySelectorAll(selector) {
      const results = [];
      const selectors = selector.split(',').map((item) => item.trim());

      function matches(node, sel) {
        if (sel === 'a[href]') return node.tagName === 'A' && node.hasAttribute('href');
        if (sel === '[d2-ab-link]') return node.hasAttribute('d2-ab-link');
        return false;
      }

      function walk(node) {
        if (selectors.some((sel) => matches(node, sel))) results.push(node);
        node.children.forEach(walk);
      }

      this.children.forEach(walk);
      return results;
    },
  };

  return el;
}

function createEnvironment(opts) {
  opts = opts || {};
  const body = createElement('body');
  const observers = [];

  class FakeMutationObserver {
    constructor(callback) {
      this.callback = callback;
      this.options = null;
      this.target = null;
      observers.push(this);
    }

    observe(target, options) {
      this.target = target;
      this.options = options;
    }

    disconnect() {
      this.target = null;
    }
  }

  const storage = {};
  const localStorage = {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null;
    },
    setItem(key, value) {
      storage[key] = String(value);
    },
    removeItem(key) {
      delete storage[key];
    },
  };

  function makeStore() {
    const data = {};
    return {
      data,
      getItem(key) { return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null; },
      setItem(key, value) { data[key] = String(value); },
      removeItem(key) { delete data[key]; },
    };
  }
  const sessionStorage = opts.separateSession ? makeStore() : localStorage;
  const docListeners = {};

  const events = [];
  const window = {
    digi2: {
      _abTestsConfigName: 'sitemap',
      log() {},
      emit(event, data) {
        events.push({ event, data });
      },
    },
    sitemap: {
      pricing: {
        base: '/pricing',
        variants: {
          A: '/pricing-a',
          B: '/pricing-b',
        },
      },
    },
    localStorage,
    sessionStorage,
    dataLayer: [],
    location: {
      href: 'https://example.com/landing',
      origin: 'https://example.com',
      pathname: '/landing',
      search: '',
      hash: '',
      replace(url) {
        this.href = url;
      },
    },
    MutationObserver: FakeMutationObserver,
  };

  const document = {
    body,
    readyState: 'complete',
    addEventListener(type, fn) { docListeners[type] = fn; },
    querySelectorAll(selector) {
      return body.querySelectorAll(selector);
    },
    querySelector(selector) {
      // Only the loader-flag lookups need this.
      if (selector.indexOf('d2-ab-datalayer') !== -1 && opts.abDatalayer != null) {
        return { getAttribute: () => String(opts.abDatalayer) };
      }
      return null;
    },
  };

  window.document = document;
  if (opts.consent) {
    const state = opts.consent;
    window.digi2.consent = (c) => state[c] || 'unknown';
  }

  return {
    context: vm.createContext({
      window,
      document,
      localStorage,
      sessionStorage,
      MutationObserver: FakeMutationObserver,
      console,
      setTimeout,
      clearTimeout,
      URL,
    }),
    window,
    body,
    localStorage,
    sessionStorage,
    docListeners,
    observers,
    events,
  };
}

function loadAbTestsModule(env) {
  const code = fs.readFileSync(modulePath, 'utf8');
  vm.runInContext(code, env.context, { filename: modulePath });
}

test('MutationObserver rewrites matching links added after init', () => {
  const env = createEnvironment();
  env.localStorage.setItem('d2ab:pricing', 'B');

  loadAbTestsModule(env);

  assert.equal(env.observers.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(env.observers[0].options)), {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['href', 'd2-ab-link', 'd2-ab-ignore'],
  });

  const link = createElement('a', { href: '/pricing' });
  env.body.appendChild(link);
  env.observers[0].callback([{ type: 'childList', addedNodes: [link] }]);

  assert.equal(link.getAttribute('href'), '/pricing-b');
});

test('assign pushes assignment through GTM when Google module is available', () => {
  const env = createEnvironment();
  const googlePushes = [];

  env.window.digi2._loaded = { google: true };
  env.window.digi2.google = {
    dataLayerPush(data) {
      googlePushes.push(data);
    },
  };

  loadAbTestsModule(env);

  const variant = env.window.digi2.abTests.assign('pricing');

  assert.ok(['A', 'B'].includes(variant));
  assert.deepEqual(JSON.parse(JSON.stringify(googlePushes)), [
    {
      event: 'digi2_ab_assigned',
      ab_test: 'pricing',
      ab_variant: variant,
    },
  ]);
  assert.deepEqual(env.window.dataLayer, []);
  assert.deepEqual(JSON.parse(JSON.stringify(env.events)), [
    {
      event: 'ab:assigned',
      data: {
        event: 'digi2_ab_assigned',
        ab_test: 'pricing',
        ab_variant: variant,
      },
    },
  ]);
});

test('base redirect queues assignment without digi2_ab_viewed event', () => {
  const env = createEnvironment();

  env.window.location.href = 'https://example.com/pricing';
  env.window.location.pathname = '/pricing';
  env.window.sitemap.pricing.weights = { A: 0, B: 1 };

  loadAbTestsModule(env);

  const pending = JSON.parse(env.localStorage.getItem('d2ab:pendingEvents'));

  assert.equal(env.window.location.href, '/pricing-b');
  assert.deepEqual(pending, [
    {
      event: 'digi2_ab_assigned',
      ab_test: 'pricing',
      ab_variant: 'B',
    },
  ]);
  assert.equal(
    JSON.parse(JSON.stringify(env.events)).some((entry) => entry.data && entry.data.event === 'digi2_ab_viewed'),
    false
  );
});

test('the module pushes its own dataLayer event by default', () => {
  const env = createEnvironment();
  loadAbTestsModule(env);
  env.window.digi2.abTests.assign('pricing');

  const events = env.window.dataLayer.map((e) => e && e.event).filter(Boolean);
  assert.ok(events.includes('digi2_ab_assigned'),
    'sites have GTM triggers on this name — it must keep firing unasked');
});

test('d2-ab-datalayer="false" leaves the pushing to the datalayer module', () => {
  // With both modules loaded the same assignment otherwise lands twice, once
  // as digi2_ab_assigned and once as experiment_impression.
  const env = createEnvironment({ abDatalayer: 'false' });
  loadAbTestsModule(env);
  env.window.digi2.abTests.assign('pricing');

  assert.deepEqual(env.window.dataLayer, [], 'no push of its own');
  assert.ok(env.events.some((e) => e.event === 'ab:assigned'),
    'but the bus event still fires, so the bridge can map it');
});

// v1.13 (audit 2026-12-09): assignment kept 90 days, in localStorage only
// with analytics_storage; the click event carries the link without query.

test('v1.13: no consent decision — the variant lives in sessionStorage only', () => {
  const env = createEnvironment({ separateSession: true, consent: {} });
  loadAbTestsModule(env);
  const v = env.window.digi2.abTests.assign('pricing');
  assert.equal(env.localStorage.getItem('d2ab:pricing'), null);
  assert.equal(JSON.parse(env.sessionStorage.getItem('d2ab:pricing')).v, v);
  assert.equal(env.window.digi2.abTests.assign('pricing'), v, 'same variant on the next call');
});

test('v1.13: analytics_storage granted — stored in localStorage with a date, a session one is promoted', () => {
  const env = createEnvironment({ separateSession: true, consent: { analytics_storage: 'granted' } });
  env.sessionStorage.setItem('d2ab:pricing', JSON.stringify({ v: 'B', t: Date.now() }));
  loadAbTestsModule(env);
  assert.equal(env.window.digi2.abTests.assign('pricing'), 'B');
  const stored = JSON.parse(env.localStorage.getItem('d2ab:pricing'));
  assert.equal(stored.v, 'B');
  assert.ok(stored.t > 0);
});

test('v1.13: an explicit refusal deletes the stored variant', () => {
  const env = createEnvironment({ separateSession: true, consent: { analytics_storage: 'denied' } });
  env.localStorage.setItem('d2ab:pricing', 'A');
  env.window.sitemap.pricing.weights = { A: 0, B: 1 };
  loadAbTestsModule(env);
  assert.equal(env.window.digi2.abTests.assign('pricing'), 'B');
  assert.equal(env.localStorage.getItem('d2ab:pricing'), null);
});

test('v1.13: an assignment older than 90 days is drawn again', () => {
  const env = createEnvironment({ separateSession: true, consent: { analytics_storage: 'granted' } });
  env.localStorage.setItem('d2ab:pricing', JSON.stringify({ v: 'A', t: Date.now() - 91 * 86400000 }));
  env.window.sitemap.pricing.weights = { A: 0, B: 1 };
  loadAbTestsModule(env);
  assert.equal(env.window.digi2.abTests.assign('pricing'), 'B');
});

test('v1.13: digi2_ab_click carries the link without query and hash', () => {
  const env = createEnvironment({ consent: { analytics_storage: 'granted' } });
  env.localStorage.setItem('d2ab:pricing', 'B');
  loadAbTestsModule(env);
  const link = createElement('a', { href: '/pricing?email=jan%40x.pl&token=abc#top' });
  env.body.appendChild(link);
  env.docListeners.click({ target: link });
  const click = env.window.dataLayer.find((e) => e && e.event === 'digi2_ab_click');
  assert.ok(click, 'click event pushed');
  assert.equal(click.ab_target_url.indexOf('?'), -1);
  assert.equal(click.ab_target_url.indexOf('#'), -1);
  assert.equal(click.ab_target_url.indexOf('email'), -1);
});
