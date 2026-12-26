// Consent banner (dist/consent/d2-cookies-banner.js) in a real Chromium: the
// 365-day validity of a saved choice (moved from the webflow repo,
// baner-zgod/test-waznosc-zgody.cjs) and the shared consentModeV2:savedAt
// format with the d2-gtm module (dist/modules/google.min.js), both orders.
// The page is built per case: "consent default" in head like on client sites
// (reads consentModeV2, then the old consentMode key), a gtm.js event, then
// the banner from dist/. Nothing leaves localhost.
const { test, expect } = require('@playwright/test');

const DAY = 86400000, V2 = 'consentModeV2', AT = 'consentModeV2:savedAt';
const zgoda = (a, r, p) => JSON.stringify({ ad_storage: r, ad_user_data: r, ad_personalization: r, analytics_storage: a, personalization_storage: p, functionality_storage: 'granted', security_storage: 'granted' });
const TAK = zgoda('granted', 'granted', 'granted'), NIE = zgoda('denied', 'denied', 'denied');
const data = (dni, h) => JSON.stringify({ t: Date.now() - dni * DAY, h });
const HEAD = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}
var z=null;try{z=JSON.parse(localStorage.getItem('consentModeV2')||localStorage.getItem('consentMode'))}catch(e){}
gtag('consent','default',z||{ad_storage:'denied',analytics_storage:'denied'});dataLayer.push({event:'gtm.js'});`;
const LOCAL = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//;

// what: 'banner' (default), 'google' (d2-gtm module only), 'banner+google', 'google+banner'
function html(what, lang, attrs) {
  const banner = `<script src="/dist/consent/d2-cookies-banner.js" ${attrs || ''}></script>`;
  const google = '<script>window.digi2={}</script><script src="/dist/modules/google.min.js"></script>';
  const order = { banner: [banner], google: [google], 'banner+google': [banner, google], 'google+banner': [google, banner] }[what];
  return `<!doctype html><html lang="${lang || 'pl'}"><head><meta name="viewport" content="width=device-width"><script>${HEAD}</script>${order.join('')}<script>window.poSkrypcie=dataLayer.length</script></head><body><main>x</main></body></html>`;
}

async function start(browser, baseURL, ls, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ baseURL, ...opts.ctx }), page = await ctx.newPage(), err = [], outside = [];
  page.on('pageerror', (e) => err.push(e.message));
  await ctx.route('**/*', (r) => {
    const url = r.request().url();
    if (!LOCAL.test(url)) { outside.push(url); return r.abort(); }
    if (url.endsWith('/consent-test.html')) return r.fulfill({ contentType: 'text/html; charset=utf-8', body: page.__html || '<!doctype html><body>start</body>' });
    return r.continue();
  });
  await page.goto('/consent-test.html');
  await page.evaluate((o) => { localStorage.clear(); for (const k in o) localStorage.setItem(k, o[k]); }, ls);
  if (opts.block) await page.addInitScript((b) => {
    const rzuca = () => { throw new DOMException('zablokowane', 'SecurityError'); };
    if (b === 'wszystko') Object.defineProperty(window, 'localStorage', { get: rzuca });
    else Storage.prototype[b === 'zapis' ? 'setItem' : 'removeItem'] = rzuca;
  }, opts.block);
  page.__html = html(opts.what || 'banner', opts.lang, opts.attrs);
  const stan = () => page.evaluate(() => {
    let ls = null; try { ls = { ...localStorage }; } catch (e) {}
    const el = document.querySelector('.d2c');
    return { ls, dl: dataLayer.map((e) => (e.event ? e : [...e])), poSkrypcie: window.poSkrypcie, baner: !!el && !el.hidden };
  });
  const wejdz = async () => {
    await page.goto('/consent-test.html');
    if (page.__html.indexOf('d2-cookies-banner') !== -1) await page.waitForSelector('.d2c', { state: 'attached' });
    return stan();
  };
  return { page, stan, wejdz, koniec: async () => { expect(err, 'JS errors').toEqual([]); expect(outside, 'requests outside localhost').toEqual([]); await ctx.close(); } };
}
const upd = (s) => s.dl.filter((e) => e[0] === 'consent' && e[1] === 'update').map((e) => e[2]);
const ev = (s) => s.dl.filter((e) => e.event === 'd2_consent_update');
const swieza = (s) => { const d = JSON.parse(s.ls[AT] || 'null'); return !!d && d.h === s.ls[V2] && Math.abs(Date.now() - d.t) < 60000; };

test.describe('consent banner: 365 days', () => {
  for (const [n, d] of [['no date', null], ['date: bad JSON', '{zepsute'], ['date: null', 'null'], ['date: a number', '5'], ['date: t not a number', JSON.stringify({ t: 'abc', h: TAK })], ['date: no t', JSON.stringify({ h: TAK })], ['date of another choice, 366 days', data(366, NIE)], ['date in the future, 30 days', data(-30, TAK)]]) {
    test(`${n}: the choice stays, counted from now`, async ({ browser, baseURL }) => {
      const x = await start(browser, baseURL, d === null ? { [V2]: TAK } : { [V2]: TAK, [AT]: d }), s = await x.wejdz();
      expect(s.baner).toBe(false); expect(s.ls[V2]).toBe(TAK); expect(swieza(s), s.ls[AT]).toBe(true);
      expect(upd(s)).toEqual([]); expect(ev(s)).toEqual([]);
      await x.koniec();
    });
  }

  test('364 days: nothing changes, the date neither', async ({ browser, baseURL }) => {
    const d = data(364, TAK), x = await start(browser, baseURL, { [V2]: TAK, [AT]: d }), s = await x.wejdz();
    expect(s.baner).toBe(false); expect(s.ls[V2]).toBe(TAK); expect(s.ls[AT]).toBe(d); expect(upd(s)).toEqual([]); expect(ev(s)).toEqual([]);
    await x.koniec();
  });

  test('366 days: refusal, banner, the old consentMode key goes too, then a new choice', async ({ browser, baseURL }) => {
    const x = await start(browser, baseURL, { [V2]: TAK, [AT]: data(366, TAK), consentMode: TAK, inny: '1' });
    let s = await x.wejdz();
    expect(s.baner).toBe(true); expect(s.ls).toEqual({ inny: '1' });
    const u = upd(s), e = ev(s);
    expect(u.length).toBe(1);
    for (const k of ['ad_storage', 'ad_user_data', 'ad_personalization', 'analytics_storage', 'personalization_storage']) expect(u[0][k]).toBe('denied');
    expect(e.length).toBe(1);
    expect(e[0]).toMatchObject({ consent_ad_storage: 'denied', consent_analytics_storage: 'denied', consent_personalization_storage: 'denied', consent_source: 'd2-cookies-expired' });
    const i = (k) => s.dl.findIndex(k);
    expect(i((q) => q[1] === 'default')).toBeLessThan(i((q) => q[1] === 'update'));
    expect(i((q) => q[1] === 'update')).toBeLessThan(i((q) => q.event === 'd2_consent_update'));
    expect(i((q) => q.event === 'd2_consent_update'), 'refusal in head, not after DOMContentLoaded').toBeLessThan(s.poSkrypcie);
    expect(i((q) => q.event === 'gtm.js'), 'known limit: the update comes after gtm.js').toBeLessThan(i((q) => q[1] === 'update'));
    s = await x.wejdz();
    expect(s.dl[0][2].ad_storage).toBe('denied'); expect(s.baner).toBe(true); expect(ev(s)).toEqual([]);
    await x.page.click('[data-d2c=all]'); s = await x.stan();
    expect(swieza(s)).toBe(true); expect(ev(s).length).toBe(1); expect(ev(s)[0]).toMatchObject({ consent_ad_storage: 'granted', consent_source: 'd2-cookies' }); expect(s.baner).toBe(false);
    s = await x.wejdz(); expect(s.baner).toBe(false); expect(s.dl[0][2].ad_storage).toBe('granted');
    await x.koniec();
  });

  test('366 days of a refusal: banner, no d2_consent_update', async ({ browser, baseURL }) => {
    const x = await start(browser, baseURL, { [V2]: NIE, [AT]: data(366, NIE) }), s = await x.wejdz();
    expect(s.baner).toBe(true); expect(ev(s)).toEqual([]); expect(upd(s).length).toBe(1);
    await x.koniec();
  });

  test('every choice writes the date, also the same choice again', async ({ browser, baseURL }) => {
    const x = await start(browser, baseURL, {}); let s = await x.wejdz();
    expect(s.baner).toBe(true); expect(upd(s)).toEqual([]); expect(s.ls[AT]).toBeUndefined();
    await x.page.click('[data-d2c=all]'); s = await x.stan(); expect(swieza(s)).toBe(true);
    await x.page.evaluate(([k, d]) => { const o = JSON.parse(localStorage[k]); o.t -= 100 * d; localStorage[k] = JSON.stringify(o); d2Cookies.open(); }, [AT, DAY]);
    await x.page.click('[data-d2c=save]'); s = await x.stan(); expect(swieza(s)).toBe(true); expect(ev(s).length).toBe(1);
    await x.koniec();
  });

  test('a broken saved choice: banner, no date', async ({ browser, baseURL }) => {
    const x = await start(browser, baseURL, { [V2]: '{zepsute' }), s = await x.wejdz();
    expect(s.baner).toBe(true); expect(s.ls[AT]).toBeUndefined();
    await x.koniec();
  });

  test('an empty or incomplete record is no choice: banner, no events; an object gets a date', async ({ browser, baseURL }) => {
    const x = await start(browser, baseURL, {}); await x.wejdz();
    const set = (v) => x.page.evaluate(([k, raw]) => { localStorage.clear(); localStorage.setItem(k, raw); }, [V2, v]);
    for (const [raw, asks] of [
      ['{}', true], ['[]', true], ['5', true], ['"granted"', true], ['null', true],
      ['{"analytics_storage":"granted"}', true], ['{"ad_storage":"denied"}', true], ['{"analytics_storage":"granted","ad_storage":"yes"}', true],
      ['{"analytics_storage":"granted","ad_storage":"denied"}', false], [NIE, false], [TAK, false],
    ]) {
      await set(raw); const s = await x.wejdz();
      expect(s.baner, raw).toBe(asks);
      if (/^[{[]/.test(raw)) expect(swieza(s), raw).toBe(true); else expect(s.ls[AT], raw).toBeUndefined();
      expect(upd(s), raw).toEqual([]); expect(ev(s), raw).toEqual([]);
    }
    await set('{"analytics_storage":"granted"}'); await x.wejdz();
    await x.page.click('[data-d2c=all]'); const s = await x.stan();
    expect(s.ls[V2]).toBe(TAK); expect(swieza(s)).toBe(true); expect(ev(s).length).toBe(1);
    await x.koniec();
  });

  test('366 days of an incomplete record: refusal, keys removed, banner', async ({ browser, baseURL }) => {
    const x = await start(browser, baseURL, {}); await x.wejdz();
    for (const [raw, granted] of [['{"analytics_storage":"granted"}', true], ['{"ad_storage":"granted"}', true], ['{"analytics_storage":"denied"}', false], ['{}', false]]) {
      await x.page.evaluate((o) => { localStorage.clear(); for (const k in o) localStorage.setItem(k, o[k]); }, { [V2]: raw, [AT]: data(366, raw), consentMode: TAK });
      const s = await x.wejdz();
      expect(s.baner, raw).toBe(true); expect(s.ls, raw).toEqual({});
      expect(upd(s).length, raw).toBe(1); expect(upd(s)[0], raw).toMatchObject({ analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
      expect(ev(s).map((e) => e.consent_source), raw).toEqual(granted ? ['d2-cookies-expired'] : []);
    }
    await x.koniec();
  });

  test('d2-gtm: a category missing from the record is denied in consent default', async ({ browser, baseURL }) => {
    const x = await start(browser, baseURL, {}, { what: 'google' }); await x.wejdz();
    const all = (g) => Object.fromEntries(Object.keys(JSON.parse(TAK)).map((k) => [k, g.includes(k) ? 'granted' : 'denied']));
    for (const [raw, granted] of [['{}', []], ['[]', []], ['5', []], ['{"analytics_storage":"granted"}', ['analytics_storage']], ['{"ad_storage":"yes"}', []], [TAK, Object.keys(JSON.parse(TAK))]]) {
      await x.page.evaluate(([k, v]) => { localStorage.clear(); localStorage.setItem(k, v); }, [V2, raw]);
      const s = await x.wejdz(), d = s.dl.filter((e) => e[0] === 'consent' && e[1] === 'default').map((e) => e[2]);
      expect(d[d.length - 1], raw).toEqual(all(granted));
      expect(await x.page.evaluate(() => digi2.google.consent.get()), raw).toEqual(all(granted));
    }
    await x.koniec();
  });

  test('blocked storage: banner, the choice works on this page; blocked write keeps the choice; blocked delete still refuses', async ({ browser, baseURL }) => {
    let x = await start(browser, baseURL, { [V2]: TAK }, { block: 'wszystko' }); let s = await x.wejdz();
    expect(s.baner).toBe(true);
    await x.page.click('[data-d2c=all]'); s = await x.stan(); expect(s.baner).toBe(false); expect(upd(s).length).toBe(1); expect(ev(s).length).toBe(1);
    await x.koniec();
    x = await start(browser, baseURL, { [V2]: TAK }, { block: 'zapis' }); s = await x.wejdz();
    expect(s.baner).toBe(false); expect(s.ls[V2]).toBe(TAK); await x.koniec();
    x = await start(browser, baseURL, { [V2]: TAK, [AT]: data(366, TAK) }, { block: 'usuwanie' }); s = await x.wejdz();
    expect(s.baner).toBe(true); expect(upd(s).length).toBe(1); await x.koniec();
  });
});

// 0.1.11: refusal on the first screen, German window only (Piotr 2026-12-25).
test.describe('consent banner: "Alle ablehnen"', () => {
  const buttons = (page) => page.locator('.d2c__foot button').evaluateAll((l) => l.map((b) => b.getAttribute('data-d2c')));
  // One page for all languages and one for all widths: the gate has 120 s for everything.
  test('only in the German window; data-lang wins; second screen unchanged', async ({ browser, baseURL }) => {
    const x = await start(browser, baseURL, {});
    for (const [lang, attrs, want] of [
      ['de', '', true], ['de-DE', '', true], ['pl', 'data-lang="de"', true],
      ['pl', '', false], ['en', '', false], ['fr', '', false], ['de', 'data-lang="pl"', false], ['de', 'data-lang="en"', false],
    ]) {
      const name = `html lang=${lang} ${attrs}`;
      x.page.__html = html('banner', lang, attrs); await x.wejdz();
      expect(await buttons(x.page), name).toEqual(want ? ['settings', 'reject', 'all'] : ['settings', 'all']);
      await x.page.click('[data-d2c=settings]');
      expect(await buttons(x.page), name + ', second screen').toEqual(['save', 'all']);
    }
    await x.koniec();
  });

  test('one click: refusal saved with a date, events, no banner on the next page', async ({ browser, baseURL }) => {
    const x = await start(browser, baseURL, {}, { lang: 'de' }); await x.wejdz();
    await x.page.click('[data-d2c=reject]'); let s = await x.stan();
    expect(s.baner).toBe(false); expect(s.ls[V2]).toBe(NIE); expect(swieza(s)).toBe(true);
    expect(upd(s)).toEqual([JSON.parse(NIE)]);
    expect(ev(s).length).toBe(1);
    expect(ev(s)[0]).toMatchObject({ consent_ad_storage: 'denied', consent_analytics_storage: 'denied', consent_personalization_storage: 'denied', consent_source: 'd2-cookies' });
    s = await x.wejdz(); expect(s.baner).toBe(false); expect(s.dl[0][2]).toEqual(JSON.parse(NIE));
    await x.koniec();
  });

  test('reopened after "accept all": back, then refusal, everything goes off', async ({ browser, baseURL }) => {
    const x = await start(browser, baseURL, { [V2]: TAK, [AT]: data(1, TAK) }, { lang: 'de' }); await x.wejdz();
    await x.page.evaluate(() => d2Cookies.open());
    await x.page.click('[data-d2c=back]'); await x.page.click('[data-d2c=reject]');
    const s = await x.stan(); expect(s.baner).toBe(false); expect(s.ls[V2]).toBe(NIE); expect(ev(s).length).toBe(1);
    await x.koniec();
  });

  test('layout: same look and size as accept, one row above 640 px, nothing cut', async ({ browser, baseURL }, info) => {
    const x = await start(browser, baseURL, {}, { lang: 'de' });
    for (const [width, height] of [[1280, 800], [641, 800], [390, 780], [320, 568]]) {
      await x.page.setViewportSize({ width, height }); await x.wejdz();
      await x.page.waitForFunction(() => document.querySelector('.d2c__card').getAnimations().every((a) => a.playState === 'finished'));
      await x.page.screenshot({ path: info.outputPath(`de-${width}.png`) });
      const b = await x.page.evaluate(() => ['settings', 'reject', 'all'].map((k) => { const e = document.querySelector(`[data-d2c=${k}]`), r = e.getBoundingClientRect(), c = getComputedStyle(e); return { x: r.x, y: r.y, r: r.right, b: r.bottom, w: Math.round(r.width), h: Math.round(r.height), bg: c.backgroundColor, color: c.color, cut: e.scrollWidth > e.clientWidth }; }));
      const [set, rej, all] = b, at = width + ' px';
      expect([rej.w, rej.h, rej.bg, rej.color], at).toEqual([all.w, all.h, all.bg, all.color]);
      for (const q of b) { expect(q.cut, at).toBe(false); expect(q.x, at).toBeGreaterThanOrEqual(0); expect(q.r, at).toBeLessThanOrEqual(width); expect(q.b, at).toBeLessThanOrEqual(height); }
      if (width > 640) { expect(rej.y, at).toBe(all.y); expect(set.y, at).toBe(all.y); } else { expect(all.y, at).toBeLessThan(rej.y); expect(rej.y, at).toBeLessThan(set.y); }
    }
    await x.koniec();
  });
});

// 0.1.14: the look comes from the attribute, then the CSS variable, then the default.
test.describe('consent banner: look from the page', () => {
  const WHITE = 'rgb(255, 255, 255)', DARK_INK = 'rgb(20, 20, 20)';
  // late: a stylesheet that comes after the banner script
  async function look(browser, baseURL, attrs, late) {
    const x = await start(browser, baseURL, {});
    x.page.__html = html('banner', 'pl', attrs).replace('</head>', () => `<style>body{font-family:Georgia,serif}${late || ''}</style></head>`);
    await x.wejdz();
    const s = await x.page.evaluate(() => {
      const c = (q) => getComputedStyle(document.querySelector(q)), all = c('[data-d2c=all]'), set = c('[data-d2c=settings]'), card = c('.d2c__card'), head = document.querySelector('.d2c__head');
      return { main: all.backgroundColor, mainInk: all.color, mainFont: all.fontFamily, btnR: all.borderTopLeftRadius, second: set.color, edge: set.borderTopColor, font: c('.d2c').fontFamily, bg: card.backgroundColor, r: card.borderTopLeftRadius, ink: c('.d2c__t').color, head: head && getComputedStyle(head).backgroundColor };
    });
    await x.page.click('[data-d2c=settings]'); await x.page.click('[data-d2c-cat=statistics]');
    s.knob = await x.page.evaluate(() => { const k = getComputedStyle(document.querySelector('[data-d2c-cat=statistics]'), '::after'); return [k.backgroundColor, k.color]; });
    await x.koniec();
    return s;
  }
  const LOGO = `data-logo="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='9' height='9'/%3E"`;

  test('no settings: the look of 0.1.13', async ({ browser, baseURL }) => {
    const s = await look(browser, baseURL, '');
    expect(s).toMatchObject({ main: 'rgb(29, 78, 216)', mainInk: WHITE, btnR: '8px', second: 'rgb(29, 78, 216)', edge: 'rgb(29, 78, 216)', bg: WHITE, r: '14px', ink: DARK_INK, knob: [WHITE, 'rgb(29, 78, 216)'] });
    expect(s.font).toMatch(/^system-ui/);
  });

  test('CSS variables of the page, also from a stylesheet after the script', async ({ browser, baseURL }) => {
    const css = ':root{--d2-cookies-accent:#7a1fa2;--d2-cookies-accent-ink:#ff0;--d2-cookies-font:Courier,monospace;--d2-cookies-radius:0px;--d2-cookies-btn-radius:3px;--d2-cookies-bg:#fff8ee;--d2-cookies-ink:#012}';
    expect(await look(browser, baseURL, '', css)).toMatchObject({ main: 'rgb(122, 31, 162)', mainInk: 'rgb(255, 255, 0)', font: 'Courier, monospace', mainFont: 'Courier, monospace', r: '0px', btnR: '3px', bg: 'rgb(255, 248, 238)', ink: 'rgb(0, 17, 34)' });
    // the attribute wins
    expect(await look(browser, baseURL, 'data-accent="#0a0a0a" data-font="inherit" data-radius="20px" data-btn-radius="999px" data-accent-ink="#eee"', css)).toMatchObject({ main: 'rgb(10, 10, 10)', mainInk: 'rgb(238, 238, 238)', font: 'Georgia, serif', r: '20px', btnR: '999px' });
  });

  test('a light accent: dark text on both buttons and a visible switch; a dark one stays white', async ({ browser, baseURL }) => {
    for (const a of ['#ffd84d', '#FD4']) expect(await look(browser, baseURL, `data-accent="${a}"`), a).toMatchObject({ mainInk: DARK_INK, second: DARK_INK, edge: DARK_INK, knob: [DARK_INK, a === '#FD4' ? 'rgb(255, 221, 68)' : 'rgb(255, 216, 77)'] });
    // the accents client pages use today
    for (const a of ['#003a68', '#9c5f36', '#2f3294']) expect((await look(browser, baseURL, `data-accent="${a}"`)).mainInk, a).toBe(WHITE);
  });

  test('dark window: light text, readable buttons, the logo bar per data-head', async ({ browser, baseURL }) => {
    expect(await look(browser, baseURL, 'data-theme="dark" data-accent="#2a368e" data-head="dark" ' + LOGO)).toMatchObject({ bg: 'rgb(17, 17, 19)', ink: WHITE, second: WHITE, main: 'rgb(42, 54, 142)', head: 'rgb(26, 26, 29)' });
    expect((await look(browser, baseURL, 'data-theme="dark" data-head="light" ' + LOGO)).head).toBe(WHITE);
    expect((await look(browser, baseURL, 'data-head="light" ' + LOGO)).head).toBe('rgba(0, 0, 0, 0)');
  });

  test('an attribute cannot break out of its declaration', async ({ browser, baseURL }) => {
    const s = await look(browser, baseURL, 'data-radius="5px;}body{display:none}" data-accent="#0a0a0a;color:red"');
    expect(s.ink).toBe(DARK_INK); expect(s.bg).toBe(WHITE);
  });

  test('a wrong or empty value gives the default, not an invisible button', async ({ browser, baseURL }) => {
    const std = { main: 'rgb(29, 78, 216)', mainInk: WHITE, second: 'rgb(29, 78, 216)', bg: WHITE, r: '14px', btnR: '8px', ink: DARK_INK };
    for (const v of ['#12', 'niebieski', ' ', '"', '/*', 'rgb(1,2,3', 'red}', '\\']) {
      const q = v.includes('"') ? "'" : '"';
      expect(await look(browser, baseURL, ['accent', 'accent-ink', 'font', 'radius', 'btn-radius'].map((k) => `data-${k}=${q}${k === 'font' && /^[#n]/.test(v) ? '1' : v}${q}`).join(' ')), v).toMatchObject(std);
    }
    for (const v of ['', ' niebieski', '#12']) expect(await look(browser, baseURL, '', `:root{--d2-cookies-accent:${v};--d2-cookies-accent-ink:${v};--d2-cookies-bg:${v};--d2-cookies-ink:${v}}`), 'variable: ' + v).toMatchObject(std);
    expect(await look(browser, baseURL, 'data-theme="dark"', ':root{--d2-cookies-bg:;--d2-cookies-ink:}')).toMatchObject({ bg: 'rgb(17, 17, 19)', ink: WHITE });
  });
});

// 0.1.14: 0.1.7 to 0.1.13 left a bright strip of the scrollbar's width next to the dim.
test.describe('consent banner: scroll lock', () => {
  const size = (p) => p.evaluate(() => ({ dim: document.querySelector('.d2c').getBoundingClientRect().width, main: document.querySelector('main').getBoundingClientRect().width, win: innerWidth, lock: getComputedStyle(document.documentElement).overflowY, pad: getComputedStyle(document.documentElement).paddingRight }));
  const long = (attrs, css) => html('banner', 'pl', attrs).replace('</head>', () => `<style>body{margin:0}main{height:4000px}${css || ''}</style></head>`);

  test('desktop: the dim covers the whole width and the page does not jump', async ({ playwright, launchOptions, baseURL }) => {
    // Playwright hides scrollbars by default; the ::-webkit-scrollbar rule makes one that takes place on every system.
    const browser = await playwright.chromium.launch({ ...launchOptions, ignoreDefaultArgs: ['--hide-scrollbars'] });
    const x = await start(browser, baseURL, {}); x.page.__html = long('', '::-webkit-scrollbar{width:12px}'); await x.wejdz();
    const a = await size(x.page); await x.page.click('[data-d2c=all]');
    const b = await size(x.page);
    expect(b.main, 'this browser has a scrollbar that takes place').toBeLessThan(b.win);
    expect(a.dim).toBe(a.win); expect(a.lock).toBe('hidden'); expect(a.main).toBe(b.main);
    expect(b.lock).not.toBe('hidden'); expect(b.pad).toBe('0px');
    await x.page.evaluate(() => d2Cookies.open()); await x.page.evaluate(() => d2Cookies.open());
    const c = await size(x.page); expect(c.dim).toBe(c.win); expect(c.main, 'opened twice').toBe(b.main);
    await x.koniec(); await browser.close();
  });

  test('a page with its own scrollbar-gutter: no strip, no jump', async ({ playwright, launchOptions, baseURL }) => {
    const browser = await playwright.chromium.launch({ ...launchOptions, ignoreDefaultArgs: ['--hide-scrollbars'] });
    for (const main of ['', 'main{height:10px}']) {
      const x = await start(browser, baseURL, {}); x.page.__html = long('', '::-webkit-scrollbar{width:12px}html{scrollbar-gutter:stable}' + main); await x.wejdz();
      const a = await size(x.page); await x.page.click('[data-d2c=all]'); const b = await size(x.page);
      expect(b.main).toBeLessThan(b.win); expect(a.dim).toBe(a.win); expect(a.main).toBe(b.main);
      await x.koniec();
    }
    await browser.close();
  });

  test('short page: no place kept; data-scroll-lock="0": nothing touched', async ({ browser, baseURL }) => {
    const x = await start(browser, baseURL, {}); x.page.__html = long('', 'main{height:10px}'); await x.wejdz();
    expect((await size(x.page)).pad).toBe('0px'); await x.koniec();
    const y = await start(browser, baseURL, {}); y.page.__html = long('data-scroll-lock="0"'); await y.wejdz();
    expect(await size(y.page)).toMatchObject({ pad: '0px', lock: 'visible' }); await y.koniec();
  });

  test('phone with content wider than the screen: no padding', async ({ browser, baseURL }) => {
    const ctx = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
    const x = await start(browser, baseURL, {}, { ctx }); x.page.__html = long('', 'main{width:460px}'); await x.wejdz();
    expect(await size(x.page)).toMatchObject({ pad: '0px', lock: 'hidden' });
    await x.koniec();
  });
});

// The consent default script from the docs, then gtm.js, then the banner.
test.describe('consent default in the head + banner', () => {
  const SNIPPET = require('fs').readFileSync(require('path').join(__dirname, '../../webflow-scripts/consent/head-consent-default.html'), 'utf8');
  const page = () => html('banner').replace(`<script>${HEAD}</script>`, () => SNIPPET + "<script>dataLayer.push({event:'gtm.js'})</script>");
  const def = (s) => s.dl[0][2];

  test('366 days: denied before gtm.js, the banner clears the record and asks', async ({ browser, baseURL }) => {
    const x = await start(browser, baseURL, { [V2]: TAK, [AT]: data(366, TAK), consentMode: TAK });
    x.page.__html = page(); const s = await x.wejdz();
    expect(s.dl[0].slice(0, 2)).toEqual(['consent', 'default']); expect(s.dl[1].event).toBe('gtm.js');
    expect(Object.values(def(s))).toEqual(Array(7).fill('denied'));
    expect(s.baner).toBe(true); expect(s.ls).toEqual({}); expect(ev(s).length).toBe(1);
    await x.koniec();
  });

  test('valid choice: granted before gtm.js, no banner; broken or incomplete: denied and the banner', async ({ browser, baseURL }) => {
    for (const [raw, ok] of [[TAK, true], ['{zepsute', false], ['{"analytics_storage":"granted"}', false]]) {
      const x = await start(browser, baseURL, { [V2]: raw, [AT]: data(10, raw) });
      x.page.__html = page(); const s = await x.wejdz();
      expect(def(s).analytics_storage, raw).toBe(ok ? 'granted' : 'denied'); expect(s.baner, raw).toBe(!ok);
      await x.koniec();
    }
  });
});

// consentModeV2:savedAt = { t, h } in both codes: a date written by one is
// honoured by the other (same expiry, no reset of a fresh date).
test.describe('consent banner and d2-gtm: one savedAt format', () => {
  test('banner saves, d2-gtm reads it: a fresh date stays, 366 days expire', async ({ browser, baseURL }) => {
    const x = await start(browser, baseURL, {});
    await x.wejdz(); await x.page.click('[data-d2c=all]'); let s = await x.stan();
    const saved = s.ls[AT]; expect(swieza(s)).toBe(true);
    x.page.__html = html('google'); s = await x.wejdz();
    expect(s.ls[AT], 'd2-gtm keeps the banner date').toBe(saved);
    expect(await x.page.evaluate(() => digi2.google.consent.get().ad_storage)).toBe('granted');
    await x.page.evaluate(([k, d]) => { const o = JSON.parse(localStorage[k]); o.t -= 366 * d; localStorage[k] = JSON.stringify(o); }, [AT, DAY]);
    s = await x.wejdz();
    expect(s.ls[V2], 'd2-gtm expires a banner choice after 365 days').toBeUndefined();
    expect(s.ls[AT]).toBeUndefined();
    await x.koniec();
  });

  test('d2-gtm saves, the banner reads it: a fresh date stays, 366 days expire', async ({ browser, baseURL }) => {
    const x = await start(browser, baseURL, {}, { what: 'google' });
    await x.wejdz(); await x.page.evaluate(() => digi2.google.consent.grantAll()); let s = await x.stan();
    const saved = s.ls[AT]; expect(swieza(s)).toBe(true);
    x.page.__html = html('banner'); s = await x.wejdz();
    expect(s.baner).toBe(false); expect(s.ls[AT], 'the banner keeps the d2-gtm date').toBe(saved);
    await x.page.evaluate(([k, d]) => { const o = JSON.parse(localStorage[k]); o.t -= 366 * d; localStorage[k] = JSON.stringify(o); }, [AT, DAY]);
    s = await x.wejdz();
    expect(s.baner).toBe(true); expect(s.ls[V2]).toBeUndefined(); expect(s.ls[AT]).toBeUndefined();
    await x.koniec();
  });

  test('d2-gtm: 366 days of a granted choice: refusal before GTM, the old consentMode key goes too', async ({ browser, baseURL }) => {
    const x = await start(browser, baseURL, { [V2]: TAK, [AT]: data(366, TAK), consentMode: TAK, inny: '1' }, { what: 'google' });
    let s = await x.wejdz();
    expect(s.dl[0][2].ad_storage, 'the page head passed the old choice').toBe('granted');
    expect(s.ls).toEqual({ inny: '1' });
    expect(upd(s).length).toBe(1);
    expect(Object.values(upd(s)[0])).toEqual(Array(7).fill('denied'));
    expect(ev(s).length).toBe(1);
    expect(ev(s)[0]).toMatchObject({ consent_ad_storage: 'denied', consent_analytics_storage: 'denied', consent_personalization_storage: 'denied', consent_source: 'd2-gtm-expired' });
    s = await x.wejdz();
    expect(s.dl[0][2].ad_storage).toBe('denied'); expect(upd(s)).toEqual([]); expect(ev(s)).toEqual([]);
    await x.koniec();
  });

  test('d2-gtm: 366 days of a refusal: no d2_consent_update; blocked delete refuses once', async ({ browser, baseURL }) => {
    let x = await start(browser, baseURL, { [V2]: NIE, [AT]: data(366, NIE) }, { what: 'google' }), s = await x.wejdz();
    expect(upd(s).length).toBe(1); expect(ev(s)).toEqual([]);
    await x.koniec();
    x = await start(browser, baseURL, { [V2]: TAK, [AT]: data(366, TAK) }, { what: 'google', block: 'usuwanie' }); await x.wejdz();
    await x.page.evaluate(() => { digi2.google.consent.get(); digi2.google.consent.get(); }); s = await x.stan();
    expect(upd(s).length).toBe(1); expect(ev(s).length).toBe(1);
    await x.koniec();
  });

  test('d2-gtm: a date in the future counts from now, the choice stays', async ({ browser, baseURL }) => {
    const x = await start(browser, baseURL, { [V2]: TAK, [AT]: data(-30, TAK) }, { what: 'google' }), s = await x.wejdz();
    expect(s.ls[V2]).toBe(TAK); expect(swieza(s)).toBe(true); expect(upd(s)).toEqual([]);
    await x.koniec();
  });

  for (const what of ['banner+google', 'google+banner']) {
    test(`both on one page (${what}), 366 days: one refusal event, the banner shows`, async ({ browser, baseURL }) => {
      const x = await start(browser, baseURL, { [V2]: TAK, [AT]: data(366, TAK) }, { what }), s = await x.wejdz();
      expect(s.baner).toBe(true); expect(upd(s).length).toBe(1); expect(ev(s).length).toBe(1);
      await x.koniec();
    });
    test(`both on one page (${what}): one date, no reset`, async ({ browser, baseURL }) => {
      const d = data(100, TAK), x = await start(browser, baseURL, { [V2]: TAK, [AT]: d }, { what }), s = await x.wejdz();
      expect(s.baner).toBe(false); expect(s.ls[V2]).toBe(TAK); expect(s.ls[AT]).toBe(d);
      await x.koniec();
    });
  }
});
