const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const loaderPath = path.join(__dirname, '..', 'webflow-scripts', 'digi2-loader.js');
const loaderCode = fs.readFileSync(loaderPath, 'utf8');

const DAY = 864e5;
// Noon UTC: the same calendar day in every time zone the tests may run in.
const T0 = Date.UTC(2026, 9, 2, 12, 0, 0);   // 2026-10-02

function makeStorage(init) {
  const data = Object.assign({}, init || {});
  return {
    data,
    getItem(k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem(k, v) { data[k] = String(v); },
    removeItem(k) { delete data[k]; },
  };
}

function cookieJar(initial) {
  const jar = {};
  (initial || '').split(/;\s*/).filter(Boolean).forEach((p) => {
    const i = p.indexOf('=');
    jar[p.slice(0, i)] = p.slice(i + 1);
  });
  return {
    jar,
    get() { return Object.keys(jar).map((k) => k + '=' + jar[k]).join('; '); },
    set(str) {
      const [pair, ...attrs] = str.split(';');
      const i = pair.indexOf('=');
      const name = pair.slice(0, i).trim();
      if (attrs.some((a) => /expires=Thu, 01 Jan 1970/.test(a))) delete jar[name];
      else jar[name] = pair.slice(i + 1);
    },
  };
}

// One pageview: the loader runs with the given URL, referrer, clock and the
// visitor's localStorage (shared across calls to model the next pageview).
function pageview({
  url = 'https://site.pl/', referrer = '', now = T0, storage = makeStorage(),
  flag = true, scriptAttrs = {}, dataLayer, cookie = '', forms = [],
} = {}) {
  const attrs = Object.assign({}, flag ? { 'd2-attribution': '' } : {}, scriptAttrs);
  const script = {
    src: 'https://cdn.test/dist/digi2-loader.min.js',
    getAttribute: (n) => (n === 'src' ? script.src
      : Object.prototype.hasOwnProperty.call(attrs, n) ? attrs[n] : null),
    hasAttribute: (n) => Object.prototype.hasOwnProperty.call(attrs, n),
    attributes: Object.keys(attrs).map((name) => ({ name })),
  };
  const injected = [];
  const jar = cookieJar(cookie);
  const u = new URL(url);
  const window = {
    innerWidth: 1200,
    addEventListener() {},
    getComputedStyle: () => ({ display: 'block' }),
    location: { href: url, search: u.search },
    localStorage: storage,
    requestAnimationFrame: (cb) => { cb(); return 1; },
  };
  if (dataLayer) window.dataLayer = dataLayer;
  const document = {
    readyState: 'complete',
    referrer,
    addEventListener() {},
    querySelectorAll: (sel) => (/d2-attribution-fill/.test(sel) ? forms : []),
    querySelector: () => null,
    currentScript: script,
    head: { appendChild(el) { injected.push(el.src); } },
    body: { appendChild() {} },
    documentElement: {},
    createElement: () => ({ setAttribute() {}, addEventListener() {} }),
  };
  Object.defineProperty(document, 'cookie', { get: () => jar.get(), set: (v) => jar.set(v) });
  window.document = document;
  class FakeDate extends Date {
    constructor(...a) { if (a.length) super(...a); else super(now); }
    static now() { return now; }
  }
  const quiet = { log() {}, warn() {}, error() {} };
  const context = vm.createContext({
    window, document, console: quiet, navigator: { userAgent: 'node-test' },
    setTimeout, MutationObserver: class { observe() {} }, URL, URLSearchParams, Date: FakeDate,
  });
  vm.runInContext(loaderCode, context, { filename: loaderPath });
  return { window, document, storage, injected, jar: jar.jar, attribution: window.digi2.attribution };
}

const GRANTED = JSON.stringify({ analytics_storage: 'granted', ad_storage: 'denied' });
const ALL = JSON.stringify({ analytics_storage: 'granted', ad_storage: 'granted' });
const DENIED = JSON.stringify({ analytics_storage: 'denied', ad_storage: 'denied' });

function gtagArgs() { return (function () { return arguments; }).apply(null, arguments); }

test('without the flag nothing changes: no digi2.attribution, nothing stored', () => {
  const storage = makeStorage({ consentModeV2: GRANTED });
  const p = pageview({ flag: false, url: 'https://site.pl/?utm_source=a', storage, cookie: 'utm_source=old' });
  assert.equal(p.attribution, undefined);
  assert.equal(storage.getItem('d2_attribution'), null);
  assert.equal(p.jar.utm_source, 'old', 'legacy cookies untouched without the flag');
});

test('the flag is part of the loader, not a module to fetch', () => {
  const p = pageview({ scriptAttrs: { 'd2-attribution-days': '30' } });
  assert.ok(p.attribution && p.attribution.enabled);
  assert.deepEqual(p.injected, [], 'no modules/attribution.min.js request');
});

test('data-d2-attribution works as an alias', () => {
  const p = pageview({ flag: false, scriptAttrs: { 'data-d2-attribution': '' } });
  assert.ok(p.attribution && p.attribution.enabled);
});

test('without consent: this pageview only, in memory — nothing written, old cookies removed', () => {
  const storage = makeStorage();
  const p = pageview({
    url: 'https://site.pl/?utm_source=newsletter&utm_medium=email&utm_campaign=dni-otwarte',
    storage, cookie: 'utm_source=old; utm_content=stale; gclid=x; other=keep',
  });
  const f = p.attribution.fields();
  assert.equal(f.UTM_SOURCE, 'newsletter');
  assert.equal(f.UTM_CAMPAIGN, 'dni-otwarte');
  assert.equal(f.UTM_CONTENT, '', 'never mixed with an old cookie');
  assert.equal(f.ATTRIBUTION_STATUS, 'no-consent');
  assert.equal(f.ATTRIBUTION_PATH, '2026-10-02 newsletter/email/dni-otwarte');
  assert.equal(storage.getItem('d2_attribution'), null, 'nothing stored without consent');
  assert.deepEqual(Object.keys(p.jar), ['other'], 'utm_* / click id cookies of forms and popups removed');
});

test('without consent the next pageview has nothing to go on (MP-D13 a)', () => {
  const storage = makeStorage();
  pageview({ url: 'https://site.pl/?utm_source=newsletter', storage });
  const next = pageview({ url: 'https://site.pl/kontakt', referrer: 'https://site.pl/', now: T0 + 60e3, storage });
  const f = next.attribution.fields();
  assert.equal(f.UTM_SOURCE, '');
  assert.equal(f.ATTRIBUTION_PATH, '2026-10-02 (direct)/(none)/(not set)');
  assert.equal(f.ATTRIBUTION_STATUS, 'no-consent');
});

test('with analytics consent: the visit history survives pageviews and visits', () => {
  const storage = makeStorage({ consentModeV2: GRANTED });
  pageview({ url: 'https://site.pl/?utm_source=google&utm_medium=cpc&utm_campaign=search&utm_content=ad1', storage });
  // Same visit, another page: no new entry.
  pageview({ url: 'https://site.pl/oferta', referrer: 'https://site.pl/', now: T0 + 5 * 60e3, storage });
  // A week later, a newsletter link without utm_content.
  const later = pageview({
    url: 'https://site.pl/?utm_source=newsletter&utm_medium=email&utm_campaign=nov',
    now: T0 + 7 * DAY, storage,
  });
  const f = later.attribution.fields();
  assert.equal(f.UTM_SOURCE, 'newsletter');
  assert.equal(f.UTM_CONTENT, '', 'the whole set is replaced — no ad1 from the old campaign');
  assert.equal(f.ATTRIBUTION_STATUS, 'stored');
  assert.equal(f.ATTRIBUTION_PATH, '2026-10-02 google/cpc/search > 2026-10-09 newsletter/email/nov');
});

test('a direct visit keeps the last source in UTM_* (last non-direct) but shows in the path', () => {
  const storage = makeStorage({ consentModeV2: GRANTED });
  pageview({ url: 'https://site.pl/?utm_source=meta&utm_medium=paid&utm_campaign=lato', storage });
  pageview({ url: 'https://site.pl/', now: T0 + DAY, storage });
  const p = pageview({ url: 'https://site.pl/', now: T0 + DAY + 2 * 3600e3, storage });
  const f = p.attribution.fields();
  assert.equal(f.UTM_SOURCE, 'meta');
  assert.equal(f.ATTRIBUTION_PATH, '2026-10-02 meta/paid/lato > 2026-10-03 (direct)/(none)/(not set) x2');
});

test('a referral is a source of its own, without UTM', () => {
  const storage = makeStorage({ consentModeV2: GRANTED });
  const p = pageview({ url: 'https://site.pl/', referrer: 'https://www.google.com/', storage });
  assert.equal(p.attribution.fields().ATTRIBUTION_PATH, '2026-10-02 www.google.com/(referral)/(not set)');
  assert.equal(p.attribution.fields().ATTRIBUTION_STATUS, 'url');
});

test('click id values only with ad_storage; the kind of click always', () => {
  const url = 'https://site.pl/?utm_source=google&utm_medium=cpc&utm_campaign=s&gclid=Cj0abc';
  const noAds = pageview({ url, storage: makeStorage({ consentModeV2: GRANTED }) });
  assert.equal(noAds.attribution.fields().GCLID, '');
  assert.match(noAds.attribution.fields().ATTRIBUTION_PATH, /google\/cpc\/s \[gclid\]$/);
  assert.equal(JSON.parse(noAds.storage.getItem('d2_attribution')).clicks.gclid, undefined);

  const ads = pageview({ url, storage: makeStorage({ consentModeV2: ALL }) });
  assert.equal(ads.attribution.fields().GCLID, 'Cj0abc');
  assert.deepEqual(Object.assign({}, ads.attribution.get().clicks), { gclid: 'Cj0abc' });

  const none = pageview({ url, storage: makeStorage() });
  assert.equal(none.attribution.fields().GCLID, '', 'no consent at all: no value');
});

test('withdrawing ad_storage drops stored click ids', () => {
  const storage = makeStorage({ consentModeV2: ALL });
  pageview({ url: 'https://site.pl/?gclid=Cj0abc', storage });
  storage.setItem('consentModeV2', GRANTED);
  const p = pageview({ url: 'https://site.pl/', now: T0 + 60e3, storage });
  assert.equal(p.attribution.fields().GCLID, '');
  assert.deepEqual(JSON.parse(storage.getItem('d2_attribution')).clicks, {});
});

test('consent given on the page (gtag update) stores this pageview at once', () => {
  const storage = makeStorage();
  const dl = [];
  const p = pageview({ url: 'https://site.pl/?utm_source=newsletter&utm_medium=email&utm_campaign=x', storage, dataLayer: dl });
  assert.equal(storage.getItem('d2_attribution'), null);
  let seen = null;
  p.window.digi2.on('attribution:change', (s) => { seen = s.status; });
  dl.push(gtagArgs('consent', 'update', { analytics_storage: 'granted' }));
  const stored = JSON.parse(storage.getItem('d2_attribution'));
  assert.equal(stored.touches.length, 1);
  assert.equal(stored.touches[0].utm_source, 'newsletter');
  assert.equal(seen, 'url');
  assert.equal(p.attribution.fields().ATTRIBUTION_STATUS, 'url');
});

test('consent denied on the page deletes the stored history', () => {
  const storage = makeStorage({ consentModeV2: GRANTED });
  const dl = [];
  pageview({ url: 'https://site.pl/?utm_source=a', storage, dataLayer: dl });
  assert.ok(storage.getItem('d2_attribution'));
  const p = pageview({ url: 'https://site.pl/', now: T0 + 60e3, storage, dataLayer: [] });
  p.window.dataLayer.push(gtagArgs('consent', 'update', { analytics_storage: 'denied' }));
  assert.equal(storage.getItem('d2_attribution'), null);
  assert.equal(p.attribution.fields().ATTRIBUTION_STATUS, 'no-consent');
});

test('a saved refusal deletes the history on the next pageview', () => {
  const storage = makeStorage({ consentModeV2: GRANTED });
  pageview({ url: 'https://site.pl/?utm_source=a', storage });
  storage.setItem('consentModeV2', DENIED);
  pageview({ url: 'https://site.pl/', now: T0 + DAY, storage });
  assert.equal(storage.getItem('d2_attribution'), null);
});

test('unknown consent neither reads nor deletes an existing history', () => {
  const storage = makeStorage({ consentModeV2: GRANTED });
  pageview({ url: 'https://site.pl/?utm_source=a', storage });
  const kept = storage.getItem('d2_attribution');
  storage.removeItem('consentModeV2');
  const p = pageview({ url: 'https://site.pl/', now: T0 + DAY, storage });
  assert.equal(storage.getItem('d2_attribution'), kept);
  assert.equal(p.attribution.fields().UTM_SOURCE, '');
  assert.equal(p.attribution.fields().ATTRIBUTION_STATUS, 'no-consent');
});

test('entries older than 13 months are dropped; d2-attribution-days changes it', () => {
  const storage = makeStorage({ consentModeV2: GRANTED });
  pageview({ url: 'https://site.pl/?utm_source=old', storage });
  const p = pageview({ url: 'https://site.pl/', now: T0 + 396 * DAY, storage });
  assert.equal(p.attribution.fields().UTM_SOURCE, '');
  assert.equal(p.attribution.get().touches.length, 1);

  const s2 = makeStorage({ consentModeV2: GRANTED });
  pageview({ url: 'https://site.pl/?utm_source=old', storage: s2, scriptAttrs: { 'd2-attribution-days': '30' } });
  const q = pageview({ url: 'https://site.pl/', now: T0 + 31 * DAY, storage: s2, scriptAttrs: { 'd2-attribution-days': '30' } });
  assert.equal(q.attribution.fields().UTM_SOURCE, '');
});

test('path: last 10 entries, "... > " when cut, ASCII only', () => {
  const storage = makeStorage({ consentModeV2: GRANTED });
  let p;
  for (let i = 0; i < 12; i++) {
    p = pageview({ url: 'https://site.pl/?utm_source=s' + i + '&utm_medium=m&utm_campaign=c', now: T0 + i * DAY, storage });
  }
  const f = p.attribution.fields().ATTRIBUTION_PATH;
  assert.ok(f.startsWith('... > 2026-10-04 s2/m/c > '), f);
  assert.equal(f.split(' > ').length, 11);
  assert.match(f, /^[\x20-\x7e]*$/, 'ASCII only');
});

test('path: at most 500 characters', () => {
  const storage = makeStorage({ consentModeV2: GRANTED });
  const long = 'x'.repeat(90);
  let p;
  for (let i = 0; i < 6; i++) {
    p = pageview({
      url: `https://site.pl/?utm_source=${long}${i}&utm_medium=${long}&utm_campaign=${long}`,
      now: T0 + i * DAY, storage,
    });
  }
  const f = p.attribution.fields().ATTRIBUTION_PATH;
  assert.ok(f.length <= 500, String(f.length));
  assert.ok(f.startsWith('... > '));
});

test('values cannot break the field: "/", "<", ">" replaced, new lines and e-mails dropped', () => {
  const storage = makeStorage({ consentModeV2: GRANTED });
  const p = pageview({
    url: 'https://site.pl/?utm_source=a%2Fb&utm_medium=%3Cx%3E&utm_campaign=line%0Abreak&utm_term=jan%40x.pl',
    storage,
  });
  const f = p.attribution.fields();
  assert.equal(f.ATTRIBUTION_PATH, '2026-10-02 a-b/-x-/(not set)');
  assert.equal(f.UTM_TERM, '', 'an e-mail in a UTM never reaches the lead');
  assert.doesNotMatch(f.ATTRIBUTION_PATH, /[\r\n<]/);
});

test('value(): utm_* from the last source, other keys from this URL only', () => {
  const storage = makeStorage({ consentModeV2: GRANTED });
  pageview({ url: 'https://site.pl/?utm_source=facebook&refID=x', storage });
  const p = pageview({ url: 'https://site.pl/kontakt', referrer: 'https://site.pl/', now: T0 + 60e3, storage });
  assert.equal(p.attribution.value('utm_source'), 'facebook');
  assert.equal(p.attribution.value('refID'), '', 'not remembered (AT-D7)');
});

test('<form d2-attribution-fill> gets the hidden fields, refreshed on submit', () => {
  const inputs = [];
  const listeners = {};
  const form = {
    querySelector(sel) {
      const m = /name="([^"]+)"/.exec(sel);
      return inputs.find((i) => i.name === m[1]) || null;
    },
    appendChild(el) { inputs.push(el); },
    addEventListener(type, fn) { listeners[type] = fn; },
  };
  const storage = makeStorage();
  const dl = [];
  const p = pageview({ url: 'https://site.pl/?utm_source=newsletter', storage, dataLayer: dl, forms: [form] });
  // createElement in the stub DOM returns a bare object; give inputs a name/value.
  const byName = (n) => inputs.find((i) => i.name === n);
  assert.equal(byName('UTM_SOURCE').value, 'newsletter');
  assert.equal(byName('ATTRIBUTION_STATUS').value, 'no-consent');
  assert.equal(byName('GCLID'), undefined, 'empty click ids are not added');
  dl.push(gtagArgs('consent', 'update', { analytics_storage: 'granted' }));
  listeners.submit();
  assert.equal(byName('ATTRIBUTION_STATUS').value, 'url');
  assert.ok(p.attribution);
});

// ---- v1.11.1: review #84 ----------------------------------------------------

test('a ":" in a value becomes "-" (would read as a header in the Vox mail)', () => {
  const p = pageview({ url: 'https://site.pl/?utm_source=promo%3Axmas&utm_medium=email', storage: makeStorage({ consentModeV2: GRANTED }) });
  assert.equal(p.attribution.fields().ATTRIBUTION_PATH, '2026-10-02 promo-xmas/email/(not set)');
});

test('path is ASCII even for Polish letters and emoji (Polish transliterated)', () => {
  const storage = makeStorage({ consentModeV2: GRANTED });
  const p = pageview({
    url: 'https://site.pl/?utm_source=' + encodeURIComponent('Zażółć') + '&utm_medium=' + encodeURIComponent('e🎉mail')
      + '&utm_campaign=' + encodeURIComponent('日本'),
    storage,
  });
  const f = p.attribution.fields().ATTRIBUTION_PATH;
  assert.equal(f, '2026-10-02 Zazolc/e-mail/--');
  assert.match(f, /^[\x20-\x7e]*$/);
});

test('a throwing attribution:change listener stops neither the layer nor dataLayer.push', () => {
  const storage = makeStorage();
  const dl = [];
  const p = pageview({ url: 'https://site.pl/?utm_source=a', storage, dataLayer: dl });
  p.window.digi2.on('attribution:change', () => { throw new Error('site bug'); });
  assert.doesNotThrow(() => dl.push(gtagArgs('consent', 'update', { analytics_storage: 'granted' })));
  assert.ok(storage.getItem('d2_attribution'), 'stored despite the listener');
  assert.equal(dl.length, 1, 'the push itself went through');
});

test('pageUrl(): click ids only with ad_storage, utm_* only with analytics_storage, nothing else (v1.13.1)', () => {
  const url = 'https://site.pl/oferta?utm_source=a&utm_medium=b&gclid=X&fbclid=Y&lokal=12&email=jan%40x.pl';
  const none = pageview({ url, storage: makeStorage() });
  assert.equal(none.attribution.pageUrl(), 'https://site.pl/oferta');
  const stats = pageview({ url, storage: makeStorage({ consentModeV2: GRANTED }) });
  assert.equal(stats.attribution.pageUrl(), 'https://site.pl/oferta?utm_source=a&utm_medium=b');
  const all = pageview({ url, storage: makeStorage({ consentModeV2: ALL }) });
  assert.equal(all.attribution.pageUrl(), 'https://site.pl/oferta?utm_source=a&utm_medium=b&gclid=X&fbclid=Y');
});

// ---- v1.11.2 ------------------------------------------------------------------

test('onChange: a throwing subscriber does not skip the next one', () => {
  const dl = [];
  const p = pageview({ url: 'https://site.pl/?utm_source=a', storage: makeStorage(), dataLayer: dl });
  const got = [];
  p.attribution.onChange(() => { throw new Error('site bug'); });
  const off = p.attribution.onChange((s) => got.push(s.status));
  dl.push(gtagArgs('consent', 'update', { analytics_storage: 'granted' }));
  assert.deepEqual(got, ['url']);
  off();
  dl.push(gtagArgs('consent', 'update', { analytics_storage: 'denied' }));
  assert.deepEqual(got, ['url'], 'unsubscribed');
});

test('pageUrl() reads the address now (pushState), not the one at load', () => {
  const p = pageview({ url: 'https://site.pl/a?gclid=X', storage: makeStorage() });
  p.window.location.href = 'https://site.pl/b?gclid=X&x=1';
  assert.equal(p.attribution.pageUrl(), 'https://site.pl/b');
  assert.equal(p.attribution.pageUrl('x'), 'https://site.pl/b?x=1');
});

test('fill() writes into the fields of the old inline script (alias, data-input-name)', () => {
  const mk = (name, din) => ({ name, value: '', getAttribute: (a) => (a === 'data-input-name' ? din : null) });
  const inputs = [mk('UTM_SOURCE', 'utm_source_hidden'), mk('Kampania', 'utm_campaign_hidden'), mk('GOOGLE_ADS_ID', 'gclid_hidden')];
  const form = {
    querySelector(sel) { const m = /name="([^"]+)"/.exec(sel); return inputs.find((i) => i.name === m[1]) || null; },
    querySelectorAll() { return inputs; },
    appendChild(el) { inputs.push(el); },
    addEventListener() {},
  };
  const p = pageview({
    url: 'https://site.pl/?utm_source=google&utm_campaign=lato&gclid=Cj0',
    storage: makeStorage({ consentModeV2: ALL }),
  });
  p.attribution.fill(form);
  assert.equal(inputs[0].value, 'google');
  assert.equal(inputs[1].value, 'lato', 'by data-input-name');
  assert.equal(inputs[2].value, 'Cj0', 'GOOGLE_ADS_ID alias');
  assert.equal(inputs.filter((i) => i.name === 'GCLID').length, 0, 'no duplicate GCLID');
  assert.ok(inputs.some((i) => i.name === 'ATTRIBUTION_PATH'));
});

test('fill() without ad_storage empties the GOOGLE_ADS_ID field of the site', () => {
  const mk = (name, din, value) => ({ name, value, getAttribute: (a) => (a === 'data-input-name' ? din : null) });
  const ads = mk('GOOGLE_ADS_ID', 'gclid_hidden', 'from-old-cookie');
  const inputs = [ads];
  const form = {
    querySelector(sel) { const m = /name="([^"]+)"/.exec(sel); return inputs.find((i) => i.name === m[1]) || null; },
    querySelectorAll() { return inputs; },
    appendChild(el) { inputs.push(el); },
    addEventListener() {},
  };
  const p = pageview({ url: 'https://site.pl/?gclid=Cj0', storage: makeStorage({ consentModeV2: GRANTED }) });
  p.attribution.fill(form);
  assert.equal(ads.value, '');
});

// ---- v1.13.1 (webflow, b621ffed: d2-attribution on sites with the old inline script)

test('v1.13.1 pageUrl(): the e-mail from the link never reaches PAGE_URL (szkola-mapeciaki, 11.12)', () => {
  const p = pageview({ url: 'https://site.pl/?utm_source=a&email=test%40example.com', storage: makeStorage() });
  assert.equal(p.attribution.pageUrl(), 'https://site.pl/');
});

test('v1.13.1 pageUrl(): keys to keep from d2-attribution-page-url-params and from the argument', () => {
  const url = 'https://site.pl/lokal?lokal=12&id=7&email=a%40b.pl&gclid=X';
  const tag = pageview({ url, storage: makeStorage(), scriptAttrs: { 'd2-attribution-page-url-params': 'lokal' } });
  assert.equal(tag.attribution.pageUrl(), 'https://site.pl/lokal?lokal=12');
  assert.equal(tag.attribution.pageUrl('id'), 'https://site.pl/lokal?lokal=12&id=7', 'tag + argument');
  const arr = pageview({ url, storage: makeStorage() });
  assert.equal(arr.attribution.pageUrl(['lokal', ' id ']), 'https://site.pl/lokal?lokal=12&id=7');
  assert.equal(arr.attribution.pageUrl('lokal|id'), 'https://site.pl/lokal?lokal=12&id=7');
  const alias = pageview({ url, storage: makeStorage(), scriptAttrs: { 'data-d2-attribution-page-url-params': 'id' } });
  assert.equal(alias.attribution.pageUrl(), 'https://site.pl/lokal?id=7', 'data- alias');
});

test('v1.13.1 pageUrl(): keys of a plain JS object (constructor, toString, __proto__) are not "listed"', () => {
  const url = 'https://site.pl/?constructor=jan%40x.pl&toString=t&valueOf=v&hasOwnProperty=h&__proto__=p&email=e';
  const p = pageview({ url, storage: makeStorage({ consentModeV2: ALL }) });
  assert.equal(p.attribution.pageUrl(), 'https://site.pl/');
  assert.equal(p.attribution.pageUrl('__proto__|constructor'), 'https://site.pl/?constructor=jan%40x.pl&__proto__=p', 'only when listed');
});

test('v1.13.1 fill(): GACLIENTID / GA_CLIENT_ID fields get the GA id like in d2-forms', () => {
  const form = legacyForm([['GACLIENTID']]);
  const p = pageview({ url: 'https://site.pl/', storage: makeStorage({ consentModeV2: GRANTED }), cookie: '_ga=GA1.1.111.222' });
  p.attribution.fill(form);
  assert.equal(form.inputs[0].value, '111.222');
});

test('v1.13.1 pageUrl(): no #hash, a long value cut to 200 characters, an unreadable address → empty', () => {
  const long = 'x'.repeat(300);
  const p = pageview({ url: 'https://site.pl/a?utm_campaign=' + long + '#token=abc', storage: makeStorage({ consentModeV2: GRANTED }) });
  assert.equal(p.attribution.pageUrl(), 'https://site.pl/a?utm_campaign=' + 'x'.repeat(200));
  p.window.location.href = 'not a url';
  assert.equal(p.attribution.pageUrl(), '');
});

function legacyForm(list) {
  const inputs = list.map(([name, din, value]) => ({
    name, value: value || '', getAttribute: (a) => (a === 'data-input-name' ? (din || null) : null),
  }));
  return {
    inputs,
    querySelector(sel) { const m = /name="([^"]+)"/.exec(sel); return inputs.find((i) => i.name === m[1]) || null; },
    querySelectorAll() { return inputs; },
    appendChild(el) { inputs.push(el); },
    addEventListener() {},
  };
}

test('v1.13.1 fill(): fields of the old script named in name (utm_source_hidden), no second UTM_SOURCE', () => {
  const form = legacyForm([['utm_source_hidden'], ['UTM_MEDIUM_HIDDEN'], ['gclid_hidden']]);
  const p = pageview({
    url: 'https://site.pl/?utm_source=google&utm_medium=cpc&gclid=Cj0',
    storage: makeStorage({ consentModeV2: ALL }),
  });
  p.attribution.fill(form);
  assert.equal(form.inputs[0].value, 'google');
  assert.equal(form.inputs[1].value, 'cpc', 'any case');
  assert.equal(form.inputs[2].value, 'Cj0');
  ['UTM_SOURCE', 'UTM_MEDIUM', 'GCLID'].forEach((n) => assert.equal(form.inputs.filter((i) => i.name === n).length, 0, 'no ' + n));
});

test('v1.13.1 fill(): PAGE_URL, page_title and the GA id go into the fields the form has', () => {
  const form = legacyForm([['Adres', 'page_url', 'old'], ['page_title'], ['GA', 'gaclientid_hidden'], ['PAGE_URL']]);
  const p = pageview({
    url: 'https://site.pl/kontakt?utm_source=a&email=x%40y.pl',
    storage: makeStorage({ consentModeV2: GRANTED }),
    cookie: '_ga=GA1.1.111.222',
  });
  p.document.title = 'Kontakt';
  p.attribution.fill(form);
  const byName = (n) => form.inputs.find((i) => i.name === n);
  assert.equal(byName('PAGE_URL').value, 'https://site.pl/kontakt?utm_source=a', 'exact name first');
  assert.equal(byName('page_title').value, 'Kontakt', 'page_title in name');
  assert.equal(byName('GA').value, '111.222', 'gaclientid_hidden with analytics_storage');
  assert.equal(byName('Adres').value, 'old', 'PAGE_URL went to the field named PAGE_URL');
  const only = legacyForm([['Adres', 'page_url', 'old']]);
  p.attribution.fill(only);
  assert.equal(only.inputs[0].value, 'https://site.pl/kontakt?utm_source=a', 'data-input-name="page_url"');
});

test('v1.13.1 fill(): no GA id without analytics_storage, and no page fields added to a form without them', () => {
  const form = legacyForm([['GA', 'gaclientid_hidden', 'stale']]);
  const p = pageview({ url: 'https://site.pl/', storage: makeStorage(), cookie: '_ga=GA1.1.111.222' });
  p.attribution.fill(form);
  assert.equal(form.inputs[0].value, '', 'unknown consent → empty');
  const bare = legacyForm([]);
  p.attribution.fill(bare);
  ['PAGE_URL', 'PAGE_TITLE', 'GOOGLE_ANALYTICS_ID'].forEach((n) => assert.equal(bare.inputs.some((i) => i.name === n), false, n + ' not added'));
  assert.ok(bare.inputs.some((i) => i.name === 'UTM_SOURCE'), 'lead fields still added as before');
});

// ---------------------------------------------------------------------------
// v1.15: d2-attribution-consent-required — no consent, no source in the lead
// (Piotr 2026-12-17, CRM 561d7d8e)
// ---------------------------------------------------------------------------

const AD_URL = 'https://site.pl/?utm_source=google&utm_medium=cpc&utm_campaign=search&gclid=Cj0';
const REQ = { 'd2-attribution-consent-required': '' };

test('v1.15 consent-required, no consent: every source field empty, status no-consent', () => {
  const p = pageview({ url: AD_URL, referrer: 'https://www.google.com/', scriptAttrs: REQ });
  const f = p.attribution.fields();
  ['UTM_SOURCE', 'UTM_MEDIUM', 'UTM_CAMPAIGN', 'UTM_CONTENT', 'UTM_TERM', 'GCLID', 'FBCLID', 'MSCLKID', 'ATTRIBUTION_PATH']
    .forEach((n) => assert.equal(f[n], '', n));
  assert.equal(f.ATTRIBUTION_STATUS, 'no-consent', 'the CRM still counts leads without consent');
  assert.equal(p.attribution.path(), '');
  assert.equal(p.attribution.consentRequired, true);
  assert.equal(p.attribution.leadSourceAllowed(), false);
});

test('v1.15 consent-required: a refusal is the same as no answer yet', () => {
  const p = pageview({ url: AD_URL, scriptAttrs: REQ, storage: makeStorage({ consentModeV2: DENIED }) });
  assert.equal(p.attribution.fields().UTM_SOURCE, '');
  assert.equal(p.attribution.fields().ATTRIBUTION_STATUS, 'no-consent');
});

test('v1.15 consent-required: popup rules still see this pageview (get, value) — nothing leaves the browser', () => {
  const p = pageview({ url: AD_URL, scriptAttrs: REQ });
  assert.equal(p.attribution.value('utm_source'), 'google');
  assert.equal(p.attribution.get().page.utm_source, 'google');
});

test('v1.15 consent-required: consent given on the page brings every UTM and the path back', () => {
  const dl = [];
  const p = pageview({ url: AD_URL, scriptAttrs: REQ, dataLayer: dl });
  assert.equal(p.attribution.fields().UTM_SOURCE, '');
  dl.push(gtagArgs('consent', 'update', { analytics_storage: 'granted' }));
  const f = p.attribution.fields();
  assert.equal(f.UTM_SOURCE, 'google');
  assert.equal(f.UTM_CAMPAIGN, 'search');
  assert.equal(f.ATTRIBUTION_PATH, '2026-10-02 google/cpc/search [gclid]');
  assert.equal(f.ATTRIBUTION_STATUS, 'url');
  assert.equal(f.GCLID, '', 'click id value still only with ad_storage');
  assert.equal(p.attribution.leadSourceAllowed(), true);
});

test('v1.15 consent-required, with consent: the stored history as without the option', () => {
  const storage = makeStorage({ consentModeV2: ALL });
  pageview({ url: AD_URL, scriptAttrs: REQ, storage });
  const later = pageview({ url: 'https://site.pl/?utm_source=newsletter&utm_medium=email&utm_campaign=nov', now: T0 + 7 * DAY, scriptAttrs: REQ, storage });
  const f = later.attribution.fields();
  assert.equal(f.UTM_SOURCE, 'newsletter');
  assert.equal(f.GCLID, 'Cj0', 'click id kept from the first visit');
  assert.equal(f.ATTRIBUTION_STATUS, 'stored');
  assert.equal(f.ATTRIBUTION_PATH, '2026-10-02 google/cpc/search [gclid] > 2026-10-09 newsletter/email/nov');
});

test('v1.15 consent-required: fill() empties the fields of the old inline script too', () => {
  const form = legacyForm([['utm_source_hidden', null, 'stale'], ['GOOGLE_ADS_ID', null, 'old'], ['ATTRIBUTION_PATH', null, 'x']]);
  const p = pageview({ url: AD_URL, scriptAttrs: REQ });
  p.attribution.fill(form);
  assert.equal(form.inputs[0].value, '');
  assert.equal(form.inputs[1].value, '');
  assert.equal(form.inputs[2].value, '');
  assert.equal(form.inputs.find((i) => i.name === 'ATTRIBUTION_STATUS').value, 'no-consent');
});

test('v1.15 consent-required="false" and no attribute: this pageview goes into the lead as before', () => {
  ['false', null].forEach((v) => {
    const p = pageview({ url: AD_URL, scriptAttrs: v == null ? {} : { 'd2-attribution-consent-required': v } });
    assert.equal(p.attribution.fields().UTM_SOURCE, 'google', String(v));
    assert.equal(p.attribution.consentRequired, false);
    assert.equal(p.attribution.leadSourceAllowed(), true);
  });
});

test('v1.15 consent-required: Consent Mode default granted (no banner) opens the lead source', () => {
  const p = pageview({ url: AD_URL, scriptAttrs: REQ, dataLayer: [gtagArgs('consent', 'default', { analytics_storage: 'granted' })] });
  assert.equal(p.attribution.leadSourceAllowed(), true);
  assert.equal(p.attribution.fields().UTM_SOURCE, 'google');
});

test('v1.15 consent-required: a GTM template banner (Google tag state only) opens it too', () => {
  const p = pageview({ url: AD_URL, scriptAttrs: REQ });
  p.window.google_tag_data = { ics: { entries: { analytics_storage: { default: false, update: true } } } };
  assert.equal(p.attribution.leadSourceAllowed(), true);
  assert.equal(p.attribution.fields().UTM_SOURCE, 'google');
});

test('v1.15 consent-required: an entry from a page before consent is not kept — only this pageview and later ones', () => {
  const storage = makeStorage();
  pageview({ url: AD_URL, scriptAttrs: REQ, storage });   // page A from the ad, no answer yet
  const dl = [];
  const b = pageview({ url: 'https://site.pl/kontakt', referrer: 'https://site.pl/', now: T0 + 60e3, scriptAttrs: REQ, storage, dataLayer: dl });
  dl.push(gtagArgs('consent', 'update', { analytics_storage: 'granted' }));
  const f = b.attribution.fields();
  assert.equal(f.UTM_SOURCE, '', 'the ad on page A was never stored');
  assert.equal(f.ATTRIBUTION_PATH, '2026-10-02 (direct)/(none)/(not set)');
});

test('v1.15 data-d2-attribution-consent-required works as an alias', () => {
  const p = pageview({ url: AD_URL, scriptAttrs: { 'data-d2-attribution-consent-required': 'true' } });
  assert.equal(p.attribution.fields().UTM_SOURCE, '');
});

// ---------------------------------------------------------------------------
// digi2.consent(category) — v1.13, for forms.js / popups.js (also without the flag)
// ---------------------------------------------------------------------------

test('v1.13 digi2.consent: unknown without any signal, on every site (no flag needed)', () => {
  const p = pageview({ flag: false });
  assert.equal(typeof p.window.digi2.consent, 'function');
  assert.equal(p.window.digi2.consent('analytics_storage'), 'unknown');
  assert.equal(p.window.digi2.consent(), 'unknown', 'analytics_storage by default');
});

test('v1.13 digi2.consent: a default denial is unknown, an update decides, read live', () => {
  const dl = [gtagArgs('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied' })];
  const p = pageview({ flag: false, dataLayer: dl });
  assert.equal(p.window.digi2.consent('analytics_storage'), 'unknown');
  dl.push(gtagArgs('consent', 'update', { analytics_storage: 'granted', ad_storage: 'denied' }));
  assert.equal(p.window.digi2.consent('analytics_storage'), 'granted');
  assert.equal(p.window.digi2.consent('ad_storage'), 'denied');
});

test('v1.13 digi2.consent: the google module saved choice and the Google tag state count', () => {
  const saved = pageview({ flag: false, storage: makeStorage({ consentModeV2: ALL }) });
  assert.equal(saved.window.digi2.consent('ad_storage'), 'granted');
  const tag = pageview({ flag: false });
  tag.window.google_tag_data = { ics: { entries: { ad_storage: { default: false, update: true } } } };
  assert.equal(tag.window.digi2.consent('ad_storage'), 'granted');
  tag.window.google_tag_data.ics.entries.ad_storage.update = false;
  assert.equal(tag.window.digi2.consent('ad_storage'), 'denied');
});

test('v1.13 digi2.consent: a plain array is not a gtag command; a regional default denial stays unknown', () => {
  const p = pageview({ flag: false, dataLayer: [['consent', 'update', { analytics_storage: 'granted' }],
    gtagArgs('consent', 'default', { analytics_storage: 'granted' }),
    gtagArgs('consent', 'default', { analytics_storage: 'denied', region: ['PL'] })] });
  // As in d2-attribution and ma.js: a regional denial beats a general default
  // (without the tag state we cannot tell the visitor is not in that region).
  assert.equal(p.window.digi2.consent('analytics_storage'), 'unknown');
  const g = pageview({ flag: false, dataLayer: [['consent', 'update', { analytics_storage: 'granted' }],
    gtagArgs('consent', 'default', { analytics_storage: 'granted' })] });
  assert.equal(g.window.digi2.consent('analytics_storage'), 'granted', 'the array is ignored, the default counts');
});
