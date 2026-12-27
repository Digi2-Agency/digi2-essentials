// d2-phone: the number itself (digi2.phone.check), where settings come from,
// and what stays untouched without the flag. Typing, the caret, pickers and
// sending are in tests/browser/phone.spec.js — they need a real field.
//
// Variants (tests/VARIANTS.md):
//  attributes      none / empty / unknown / data- alias / ; and @      settings…, texts…, data-…
//  where           field, wrapper, loader tag, <digi2-module>, init(), create(); false at any level
//  JS options      objects, numbers, arrays, before and after start
//  responsive      layout per breakpoint through digi2.attr
//  loading         loader flag → one file; no flag → no file             loader…
//  numbers         check(): 9 PL, codes with and without +, trunk zero, too long / short, unknown code
//  other modules   d2-forms with and without the module's field          d2-forms…
//  late fields     MutationObserver, picker that starts later            late field…, a field waiting…
//  browser only    keyboard, paste, autofill, caret, submit, popup, native validation → phone.spec.js
//  not covered     Android composition: no such keyboard in the gate; the handler skips events with
//                  isComposing and reads the field on compositionend
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const PHONE = read('webflow-scripts/modules/phone.js');
const FORMS = read('webflow-scripts/modules/forms.js');
const PICKER = read('webflow-scripts/modules/country-picker.js');
const LOADER = read('webflow-scripts/digi2-loader.js');

// ---- a page small enough to read -------------------------------------------

function matches(el, selector) {
  return selector.split(',').some((part) => {
    const m = /^([\w-]+)?(?:\[([\w-]+)(?:="([^"]*)")?\])?$/.exec(part.trim());
    if (!m) return false;
    if (m[1] && el.tagName.toLowerCase() !== m[1]) return false;
    if (m[2] && !(m[2] in el.attrs)) return false;
    return m[3] === undefined || el.attrs[m[2]] === m[3];
  });
}

function node(tag, attrs, children) {
  const el = {
    tagName: tag.toUpperCase(), attrs: Object.assign({}, attrs), children: [], parentElement: null, style: {}, value: (attrs && attrs.value) || '',
    disabled: false, textContent: '', validity: '',
    get type() { return this.attrs.type || (this.tagName === 'INPUT' ? 'text' : ''); },
    get name() { return this.attrs.name || ''; },
    get attributes() { return Object.keys(this.attrs).map((name) => ({ name, value: this.attrs[name] })); },
    getAttribute(n) { return n in this.attrs ? this.attrs[n] : null; },
    hasAttribute(n) { return n in this.attrs; },
    setAttribute(n, v) { this.attrs[n] = String(v); },
    removeAttribute(n) { delete this.attrs[n]; },
    closest(s) { for (let x = this; x; x = x.parentElement) if (matches(x, s)) return x; return null; },
    append(c) { c.parentElement = this; this.children.push(c); return c; },
    all() { return this.children.flatMap((c) => [c, ...c.all()]); },
    querySelectorAll(s) { return this.all().filter((x) => matches(x, s)); },
    querySelector(s) { return this.querySelectorAll(s)[0] || null; },
    get form() { return this.closest('form'); },
    get elements() { return this.all().filter((x) => /^(INPUT|BUTTON)$/.test(x.tagName)); },
    setCustomValidity(t) { this.validity = t; },
    focus() {}, addEventListener() {}, removeEventListener() {},
  };
  (children || []).forEach((c) => el.append(c));
  return el;
}

function page(opts) {
  const o = opts || {};
  const loaderTag = node('script', o.tag);
  const html = node('html', { lang: o.lang === undefined ? 'pl' : o.lang }, [node('head', {}, [loaderTag, ...(o.decls || [])]), node('body', {}, o.body || [])]);
  const warnings = [];
  const listeners = {};
  const bus = {};
  const observers = [];
  const document = {
    readyState: 'complete', documentElement: html, head: html.children[0], body: html.children[1], activeElement: null,
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    querySelectorAll: (s) => html.querySelectorAll(s), querySelector: (s) => html.querySelector(s),
    createElement: (t) => node(t),
  };
  const digi2 = {
    on(name, fn) { (bus[name] = bus[name] || []).push(fn); },
    emit(name, d) { (bus[name] || []).forEach((fn) => fn(d)); },
    onReady() {}, _allLoaded: o.loaded !== false,
    attr(el, name, fallback) {               // the loader's responsive reading, cut down
      const raw = el.getAttribute(name);
      if (raw === null) return fallback;
      let value = '';
      raw.split(';').forEach((p) => { const [v, max] = p.split('@'); if (max === undefined) value = value || v.trim(); });
      raw.split(';').forEach((p) => { const [v, max] = p.split('@'); if (max !== undefined && (o.width || 1200) <= +max) value = v.trim(); });
      return value || fallback;
    },
  };
  const window = { digi2, location: { pathname: o.path || '/' } };
  const context = vm.createContext({
    window, document, setTimeout, clearTimeout, Object, Array, String, RegExp, Event: undefined,
    console: { warn: (...a) => warnings.push(a.join(' ')), log() {} },
    MutationObserver: class { constructor(fn) { observers.push(fn); } observe() {} },
  });
  vm.runInContext(PHONE, context);
  const fire = (type, target, more) => (listeners[type] || []).forEach((fn) => fn(Object.assign({ target, preventDefault() {}, stopImmediatePropagation() {} }, more)));
  return { digi2, phone: digi2.phone, document, html, body: html.children[1], warnings, fire, mutate: () => observers.forEach((fn) => fn()) };
}

const tel = (attrs) => node('input', Object.assign({ type: 'tel', name: 'PHONE' }, attrs));
const enter = (p, input, text) => { input.value = text; p.fire('input', input); return input.value; };
const SITE = { 'd2-phone': '', 'd2-phone-format': 'PL:600-100-200' };

// ---- the table --------------------------------------------------------------

test('countries: the same ISO codes, dialing codes and owners as the country picker', () => {
  const rows = (src, re) => re.exec(src)[1].split('|');
  const ours = rows(PHONE, /var PACKED = '([^']+)'/).map((r) => /^([A-Z]{2})(\d+):(\d+)(?:-(\d+))?$/.exec(r));
  const theirs = rows(PICKER, /var PACKED = '([^']+)'/).map((r) => r.split(':').slice(0, 2).join(''));
  assert.deepEqual(ours.map((m) => m[1] + m[2]).sort(), theirs.sort());
  ours.forEach((m) => assert.ok(+m[3] > 0 && +(m[4] || m[3]) >= +m[3] && m[2].length + +(m[4] || m[3]) <= 15, m[0]));
  const owners = (s) => s.replace(/['\s]/g, '').split(/[|,]/).sort();
  assert.deepEqual(owners(/var PRIMARY = \{([^}]+)\}/.exec(PHONE)[1]), owners(/var PRIMARY = '([^']+)'/.exec(PICKER)[1]));
});

test('countries: no dialing code is the beginning of another one', () => {
  const dials = [...new Set(/var PACKED = '([^']+)'/.exec(PHONE)[1].split('|').map((r) => /\d+/.exec(r)[0]))];
  dials.forEach((a) => dials.forEach((b) => assert.ok(a === b || !b.startsWith(a), a + ' / ' + b)));
});

// ---- numbers ----------------------------------------------------------------

test('check(): what counts as a number, without a picker', () => {
  const { phone } = page({ tag: SITE });
  const c = (n, o) => { const r = phone.check(n, o); return [r.formatted, r.country, r.error]; };
  for (const [n, want] of [
    ['600100200', ['600-100-200', 'PL', null]], ['+48600100200', ['600-100-200', 'PL', null]], ['0048 600 100 200', ['600-100-200', 'PL', null]],
    ['48600100200', ['600-100-200', 'PL', null]], 
    // Poland dials no zero: a Ukrainian number without its code, not +48 671234567.
    ['0671234567', ['0671234567', 'PL', 'zero']], ['067 123 45 67', ['0671234567', 'PL', 'zero']], ['0600100200', ['0600100200', 'PL', 'zero']],
    ['+48 0671234567', ['0671234567', 'PL', 'zero']], ['48 0671234567', ['480671234567', 'PL', 'long']], ['067123456', ['067-123-456', 'PL', 'zero']],
    ['067123', ['067-123', 'PL', 'zero']], ['0', ['0', 'PL', 'zero']], ['048600100200', ['600-100-200', 'PL', null]],
    ['+48 (0) 600 100 200', ['0600100200', 'PL', 'zero']],
    ['481234567', ['481-234-567', 'PL', null]], ['4812345678', ['4812345678', 'PL', 'long']], ['600', ['600', 'PL', 'short']],
    ['+380 067 123 45 67', ['+380671234567', 'UA', null]], ['+38', ['+38', 'PL', 'short']], ['+48', ['+48', 'PL', 'short']],
    ['+225 0701020304', ['+2250701020304', 'CI', null]], ['+39 06 1234 5678', ['+390612345678', 'IT', null]],
    ['+1 416 555 0123', ['+14165550123', 'US', null]], ['', ['', 'PL', null]], ['abc', ['', 'PL', null]],
    // No such country in the table: whole, and long enough to be a number.
    ['+800 1234 5678', ['+80012345678', 'PL', null]], ['+999 1', ['+9991', 'PL', 'short']],
    ['+883 123 456', ['+883123456', 'PL', 'short']], ['+883 123 456 7', ['+8831234567', 'PL', null]], ['+9991234567890123', ['+9991234567890123', 'PL', 'long']],
  ]) assert.deepEqual(c(n), want, n);
  assert.deepEqual(c('416 555 0123', { country: 'CA' }), ['4165550123', 'CA', null]);
  assert.deepEqual(c('+1 416 555 0123', { country: 'CA' }), ['4165550123', 'CA', null], 'the home country keeps a shared code');
  // Elsewhere the zero is a trunk prefix and still goes.
  assert.deepEqual(c('0671234567', { country: 'UA' }), ['671234567', 'UA', null]);
  assert.deepEqual(c('01512 3456789', { country: 'DE' }), ['15123456789', 'DE', null]);
  assert.deepEqual(c('0671234567', { length: 'PL:9-10' }), ['067-123-4567', 'PL', 'zero'], 'also with a wider length of your own');
  assert.equal(phone.check('').valid, false);
  assert.equal(phone.check('600100200').valid, true);
});

test('too many digits are never cut', () => {
  const { phone } = page({ tag: SITE });
  for (const n of ['6001002003', '60010020030040050060', '+4860010020034', '+380671234567491512345678']) {
    assert.equal(phone.check(n).formatted.replace(/\D/g, '').endsWith(n.replace(/\D/g, '').slice(-10)), true, n);
    assert.equal(phone.check(n).error, 'long', n);
  }
});

test('detect-code off: only a plus means a dialing code', () => {
  const { phone } = page({ tag: Object.assign({ 'd2-phone-detect-code': 'false' }, SITE) });
  assert.equal(phone.check('48600100200').error, 'long');
  assert.equal(phone.check('0048600100200').error, 'zero');
  assert.equal(phone.check('+48600100200').formatted, '600-100-200');
});

test('own code without a plus: read only when the whole does not fit and the rest does', () => {
  const x = tel();
  const p = page({ tag: { 'd2-phone': '', 'd2-phone-country': 'DE', 'd2-phone-length': 'DE:7-11' }, body: [x] });
  const phone = p.phone;
  assert.equal(phone.check('49151234567').national, '49151234567', '11 digits fit as they are');
  assert.equal(phone.check('4915123456789').national, '15123456789', '13 do not, 11 after the code do');
  assert.equal(phone.check('49151234567890').error, 'long', 'nor does the rest');
  x.value = '49151234567';
  p.fire('input', x, { inputType: 'insertText' });
  assert.equal(x.value, '49151234567', 'also while the middle is being corrected');
});

test('value: digits keep the plus of a number that carries its code', () => {
  const { phone } = page({ tag: SITE });
  assert.equal(phone.check('600100200').value, '600-100-200');
  assert.equal(phone.check('600100200', { output: 'digits' }).value, '600100200');
  assert.equal(phone.check('+380 67 123 45 67', { output: 'digits', format: { UA: '00 000 00 00' } }).value, '+380671234567');
});

// ---- settings ---------------------------------------------------------------

test('layout: samples, spaces, brackets, more digits than places, every other country, none', () => {
  const { phone, warnings } = page({ tag: { 'd2-phone': '' } });
  const f = (n, format, more) => phone.check(n, Object.assign({ format }, more)).formatted;
  assert.equal(f('600100200'), '600100200', 'no layout: digits');
  assert.equal(f('600100200', '600 100 200'), '600 100 200', 'no country in the entry = home country');
  assert.equal(f('221234567', 'PL:(##) ###-##-##'), '(22) 123-45-67');
  assert.equal(f('+49 1512 3456789', 'DE:0000 000'), '+49 1512 3456789', 'the rest follows the last group');
  assert.equal(f('+420601123456', 'PL:600-100-200|*:000 000 000'), '+420 601 123 456');
  assert.equal(f('+420601123456', '*:000 000 000|CZ:none'), '+420601123456');
  assert.equal(warnings.length, 0);
  assert.equal(f('600100200', 'PL:600/100/200'), '600100200');
  assert.equal(f('600100200', 'XX:600-100-200'), '600100200');
  assert.equal(warnings.length, 2, 'a separator d2-forms would strip and an unknown country are reported');
});

test('length: number, range, array, per country and *; a bad value is ignored', () => {
  const { phone, warnings } = page({ tag: { 'd2-phone': '' } });
  const e = (n, length) => phone.check(n, { length }).error;
  assert.equal(e('+49 1512345678', 'PL:9|DE:10-11'), null);
  assert.equal(e('+49 151234567', 'PL:9|DE:10-11'), 'short');
  assert.equal(e('+49 151234567890', { DE: [10, 11] }), 'long');
  assert.equal(e('1234567', 7), null);
  assert.equal(e('+420 1234', 'PL:9|*:4-14'), null);
  assert.equal(e('600100200', 'PL:nine'), null);
  assert.equal(e('600100200', { PL: [9, 3] }), null);
  assert.equal(warnings.length, 2);
});

test('settings: create() > closest element > init() > loader tag, per country', () => {
  const field = tel({ 'd2-phone-format': 'PL:600 100 200' });
  const inForm = tel();
  const plain = tel();
  const p = page({
    tag: { 'd2-phone': '', 'd2-phone-format': 'PL:600-100-200|UA:00-000-00-00' },
    body: [node('form', { 'd2-phone-format': 'PL:600.100.200' }, [field, inForm]), plain],
  });
  assert.equal(enter(p, plain, '600100200'), '600-100-200');
  assert.equal(enter(p, inForm, '600100200'), '600.100.200');
  assert.equal(enter(p, field, '600100200'), '600 100 200');
  assert.equal(enter(p, field, '+380671234567'), '+380 67-123-45-67', 'a country the field does not name comes from the page');
  p.phone.init({ format: { PL: '60 01 00 200' } });
  assert.equal(plain.value, '60 01 00 200', 'init() lays out what is already there');
  assert.equal(enter(p, field, '600100200'), '600 100 200');
  p.phone.create(field, { format: 'PL:6001-00200' });
  assert.equal(field.value, '6001-00200');
});

test('which fields: the flag covers input[type=tel]; false anywhere above takes a part out', () => {
  const text = node('input', { type: 'text', name: 'PHONE' });
  const marked = node('input', { type: 'text', name: 'TEL', 'd2-phone': '' });
  const hidden = node('input', { type: 'hidden', name: 'PHONE', 'd2-phone': '' });
  const out = tel({ 'd2-phone': 'false' });
  const inside = tel();
  const p = page({ tag: SITE, body: [tel(), text, marked, hidden, out, node('div', { 'data-d2-phone': 'off' }, [inside])] });
  assert.deepEqual(p.body.all().filter((x) => x.tagName === 'INPUT').map((x) => enter(p, x, '600100200')),
    ['600-100-200', '600100200', '600-100-200', '600100200', '600100200', '600100200']);

  const own = tel({ 'd2-phone': '' });
  const quiet = page({ tag: {}, body: [own, tel()] });
  assert.ok(quiet.phone.list().length === 1 && quiet.phone.list()[0] === own, 'no page flag: only marked fields');
  assert.equal(page({ tag: {}, decls: [node('digi2-module', { 'd2-modules': 'forms, phone' })], body: [tel()] }).phone.list().length, 1);
  assert.equal(page({ tag: SITE, decls: [node('digi2-module', { 'd2-phone': 'false' })], body: [tel()] }).phone.list().length, 0, 'one page switched off');
});

test('data- alias and responsive values', () => {
  const x = tel({ 'data-d2-phone-format': 'PL:600-100-200;600 100 200@767' });
  assert.equal(enter(page({ tag: { 'd2-phone': '' }, body: [x] }), x, '600100200'), '600-100-200');
  const y = tel({ 'data-d2-phone-format': 'PL:600-100-200;600 100 200@767' });
  assert.equal(enter(page({ tag: { 'd2-phone': '' }, body: [y], width: 390 }), y, '600100200'), '600 100 200');
});

test('texts: built-in pl / en, {length}, attribute read whole, messages option', () => {
  const say = (o, n, attrs, more) => {
    const x = tel(attrs);
    const p = page(Object.assign({ tag: SITE, body: [x] }, o));
    if (more) p.phone.init(more);
    enter(p, x, n);
    return x.validity;
  };
  assert.equal(say({}, '600'), 'Numer telefonu jest za krótki. Wymagana liczba cyfr: 9.');
  assert.equal(say({}, '+49 1'), 'Numer telefonu jest za krótki. Wymagana liczba cyfr bez kierunkowego: 5–13.');
  assert.equal(say({ path: '/en/contact' }, '6001002003'), 'The phone number is too long. Digits needed: 9.');
  assert.equal(say({ lang: 'de' }, '600'), 'The phone number is too short. Digits needed: 9.');
  assert.equal(say({ lang: '' }, '600'), 'Numer telefonu jest za krótki. Wymagana liczba cyfr: 9.');
  assert.equal(say({}, '600', { 'd2-phone-message-short': 'Za krótki; {length} cyfr @ PL' }), 'Za krótki; 9 cyfr @ PL');
  assert.equal(say({}, '600', {}, { messages: { short: 'Jeszcze trochę' } }), 'Jeszcze trochę');
  assert.equal(say({}, '600100200'), '');
  // Not "too long, 9 digits": that would make the visitor delete the zero.
  assert.equal(say({}, '0671234567'), 'Polski numer nie zaczyna się od zera. Przy numerze z zagranicy wpisz kierunkowy po znaku +.');
  assert.equal(say({}, '+48 067'), 'Polski numer nie zaczyna się od zera. Przy numerze z zagranicy wpisz kierunkowy po znaku +.');
  assert.equal(say({ lang: 'en' }, '0671234567'), 'A Polish number does not start with a zero. For a number from abroad type the dialing code after a + sign.');
  assert.equal(say({}, '0671234567', { 'd2-phone-message-zero': 'Bez zera' }), 'Bez zera');
  assert.equal(say({}, '0671234567', { 'd2-phone-message-long': 'Za długi' }).includes('Za długi'), false, 'the text for a long number is not for this one');
});

// ---- the field --------------------------------------------------------------

test('pattern and a short maxlength come off; destroy() puts them back and keeps out', () => {
  const x = tel({ pattern: '\\d{9}', maxlength: '20', title: 'Telefon' });
  const wide = tel({ maxlength: '256' });
  const p = page({ tag: SITE, body: [x, wide] });
  assert.deepEqual([x.attrs.pattern, x.attrs.maxlength, x.attrs.title, wide.attrs.maxlength], [undefined, undefined, 'Telefon', '256']);
  p.phone.destroy(x);
  assert.deepEqual([x.attrs.pattern, x.attrs.maxlength], ['\\d{9}', '20']);
  assert.equal(enter(p, x, '600100200'), '600100200');
  assert.ok(!p.phone.list().includes(x));
});

test('a number already in the field is laid out on start; late field after a DOM change', async () => {
  const x = tel({ value: '+48600100200' });
  const p = page({ tag: SITE, body: [x] });
  assert.equal(x.value, '600-100-200');
  const late = p.body.append(tel({ value: '600100200' }));
  p.mutate();
  await new Promise((r) => setTimeout(r, 70));
  assert.equal(late.value, '600-100-200');
});

test('a field waiting for its picker is not touched: the picker reads the country from the number', () => {
  const x = tel({ value: '+380671234567', 'd2-country-picker': 'PL', 'd2-country-picker-mode': 'separate' });
  const p = page({ tag: SITE, body: [x], loaded: false });
  assert.equal(x.value, '+380671234567');
  let iso = 'UA';
  const picker = { mode: 'separate', getCountry: () => ({ iso }), setCountry: (i) => { iso = i; } };
  p.digi2.countryPicker = { get: () => picker };
  p.digi2._allLoaded = true;
  p.digi2.emit('loaded');
  assert.deepEqual([x.value, iso], ['671234567', 'UA']);
});

test('0671234567 with Poland is refused; Ukraine picked from the list makes it right at once', () => {
  for (const [mode, typed, refused, rewritten, right] of [
    ['separate', '0671234567', '0671234567', '0671234567', '671234567'],
    ['prefix', '0671234567', '+48 0671234567', '+380 0671234567', '+380 671234567'],
  ]) {
    const x = tel({ value: '', 'd2-country-picker': 'PL', 'd2-country-picker-mode': mode });
    const p = page({ tag: SITE, body: [x], loaded: false });
    let iso = 'PL';
    p.digi2.countryPicker = { get: () => ({ mode, getCountry: () => ({ iso }), setCountry: (i) => { iso = i; } }) };
    p.digi2._allLoaded = true;
    p.digi2.emit('loaded');
    x.value = typed;
    p.digi2.phone.get(x).refresh();
    assert.deepEqual([x.value, iso, p.digi2.phone.get(x).error().reason], [refused, 'PL', 'zero'], mode);
    assert.match(p.digi2.phone.get(x).error().message, /wybierz kraj albo wpisz kierunkowy/, 'a picker on the field: the list is the way out');
    p.digi2.phone.get(x).refresh();
    assert.equal(p.digi2.phone.get(x).error().reason, 'zero', mode + ': still refused when read again');
    iso = 'UA';
    x.value = rewritten;                    // what the picker writes in this mode
    p.digi2.emit('country-picker:change', { input: x, iso });
    assert.deepEqual([x.value, p.digi2.phone.get(x).error()], [right, null], mode);
  }
});

test('a page without the picker module: its attribute on a field changes nothing', () => {
  const x = tel({ value: '+48600100200', 'd2-country-picker': 'PL' });
  page({ tag: SITE, body: [x] });
  assert.equal(x.value, '600-100-200');
});

// ---- the rest of the library --------------------------------------------------

test('loader: the flag and every d2-phone-* load one file; without them none', () => {
  const load = (attrs) => {
    const srcs = [];
    const SRC = 'https://cdn.jsdelivr.net/gh/x/y@latest/dist/digi2-loader.min.js';
    const window = { innerWidth: 1200, addEventListener() {}, location: { href: 'https://example.com/' }, requestAnimationFrame() {} };
    const document = window.document = {
      readyState: 'complete', addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, body: {}, documentElement: {},
      currentScript: {
        attributes: Object.keys(attrs).map((name) => ({ name })), hasAttribute: (n) => n in attrs,
        getAttribute: (n) => (n === 'src' ? SRC : n in attrs ? attrs[n] : null),
      },
      head: { appendChild: (el) => srcs.push(el.src) }, createElement: () => ({ setAttribute() {} }),
    };
    vm.runInContext(LOADER, vm.createContext({ window, document, console: { warn() {}, error() {}, log() {} }, navigator: {}, setTimeout, clearTimeout, Promise }));
    return srcs.map((s) => s.split('/').pop());
  };
  assert.deepEqual(load({ 'd2-phone': '', 'd2-phone-format': 'PL:600-100-200', 'd2-phone-output': 'digits' }), ['phone.min.js']);
  assert.deepEqual(load({ 'd2-modules': 'phone-format' }), ['phone.min.js']);
  assert.deepEqual(load({ 'd2-forms': '', 'd2-country-picker': '' }), ['forms.min.js', 'country-picker.min.js']);
});

test('d2-forms touches the phone module only through a field that has it', () => {
  // digi2.phone on a page without the flag is the loader's stub: one call on it
  // would fetch the module on every site with d2-forms.
  const code = FORMS.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.equal(/digi2\.phone|digi2\[['"]phone/.test(code), false);
  assert.equal(/digi2\.phone|_d2Phone/.test(PICKER), false, 'the country picker knows nothing of it');
});
