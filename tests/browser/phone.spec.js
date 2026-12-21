// d2-phone in a real browser, from dist/ (sandbox/gate-phone.html). Nothing is
// sent: a stand-in for webflow.js reads the fields inside its submit handler,
// as Webflow does, and every request outside localhost fails the test.
//
// First of all: a page WITHOUT d2-phone behaves exactly as on v1.14.0, the
// last version before the module. The recording is a fixture; to make it again:
//   D2_PHONE_RECORD=v1.14.0 npx playwright test phone -g "without d2-phone"
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');

const LOCAL = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//;
const RECORD = process.env.D2_PHONE_RECORD || '';
const FIXTURE = path.join(__dirname, '..', 'fixtures', 'phone-defaults-v1.14.0.json');

test.beforeEach(async ({ context, page }, testInfo) => {
  const outside = [];
  const errors = [];
  await context.route('**/*', (route) => {
    const url = route.request().url();
    const dist = /\/(dist\/[\w./-]+)$/.exec(url.split('?')[0]);
    if (RECORD && dist) {
      return route.fulfill({ contentType: 'text/javascript', body: execFileSync('git', ['show', RECORD + ':' + dist[1]], { maxBuffer: 1 << 24 }) });
    }
    if (LOCAL.test(url) || url.startsWith('data:')) return route.continue();
    outside.push(url);
    return route.abort();
  });
  page.on('pageerror', (err) => errors.push('pageerror: ' + err.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push('console.error: ' + msg.text()); });
  testInfo.gate = { outside, errors };
});

test.afterEach(async ({}, testInfo) => {
  expect(testInfo.gate.outside, 'requests outside localhost').toEqual([]);
  expect(testInfo.gate.errors, 'errors in the page').toEqual([]);
});

async function open(page, query) {
  await page.goto('/sandbox/gate-phone.html' + (query || ''));
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 10000 });
}
const tag = (settings) => '?tag=' + encodeURIComponent(JSON.stringify(settings));
const field = (form) => '#' + form + ' input[name=PHONE]';

// Empty field, Poland in the picker, nothing recorded.
async function clear(page, form) {
  await page.evaluate((s) => {
    const x = document.querySelector(s);
    const p = window.digi2.countryPicker.get(x);
    x.blur();
    x.value = '';
    x.dispatchEvent(new Event('input', { bubbles: true }));
    if (p) p.setCountry('PL', { rewrite: false });
    x.value = '';
    window.__sent.length = 0;
  }, field(form));
}

async function enter(page, form, text, how) {
  await clear(page, form);
  if (how === 'type') {
    await page.evaluate((s) => document.querySelector(s).focus(), field(form));
    await page.keyboard.type(text);
  } else {
    // paste: InputEvent of a real paste; fill: what autofill sends, no inputType
    await page.evaluate(([s, t, h]) => {
      const x = document.querySelector(s);
      x.focus();
      x.value = t;
      x.setSelectionRange(t.length, t.length);
      x.dispatchEvent(h === 'paste' ? new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }) : new Event('input', { bubbles: true }));
    }, [field(form), text, how]);
  }
}

// What the field, its picker and its error say; then press the button.
async function outcome(page, form) {
  return page.evaluate(([s, f]) => {
    const x = document.querySelector(s);
    const p = window.digi2.countryPicker.get(x);
    const text = x.closest('.pole').querySelector('.blad');
    const live = x.value;
    x.blur();
    const out = { live, shown: x.value, iso: p ? p.getCountry().iso : null };
    const valid = x.checkValidity();
    x.form.querySelector('button[type=submit]').click();
    const sent = window.__sent.length ? Object.assign({}, window.__sent[0]) : null;
    if (sent) delete sent._form;
    window.__sent.length = 0;
    return Object.assign(out, {
      valid, sent, error: x.getAttribute('d2-error') || x.getAttribute('d2-phone-invalid') || null,
      text: text && text.style.display === 'block' ? text.textContent : null,
    });
  }, [field(form), form]);
}

// ---- without d2-phone ------------------------------------------------------

const NUMBERS = ['600100200', '600 100 200', '+48 600 100 200', '0048600100200', '48600100200', '22 123 45 67', '0601234567',
  '600-10', '6001002003', '+380 67 123 45 67', '00380671234567', '380671234567', '(+380) 67 123-45-67', '+49 1512 3456789',
  '+380671234567, +491512345678', '+380 67', '+', 'abc', ''];

test('without d2-phone: phone fields work exactly as on v1.14.0', async ({ page }) => {
  await open(page, '?phone=off');
  const seen = {};
  for (const form of ['osobno', 'prefiks', 'zwykly', 'natywny', 'wlasny']) {
    seen[form] = {};
    for (const how of ['type', 'paste']) {
      for (const n of NUMBERS) {
        await enter(page, form, n, how);
        seen[form][how + ' ' + n] = await outcome(page, form);
      }
    }
    seen[form].attributes = await page.evaluate((s) => {
      const x = document.querySelector(s);
      return { pattern: x.getAttribute('pattern'), maxlength: x.getAttribute('maxlength'), title: x.getAttribute('title') };
    }, field(form));
  }
  if (RECORD) {
    fs.writeFileSync(FIXTURE, JSON.stringify(seen, null, 1) + '\n');
    return;
  }
  expect(seen).toEqual(JSON.parse(fs.readFileSync(FIXTURE, 'utf8')));
  expect(await page.evaluate(() => window.digi2.modules.check('phone')), 'module not loaded').toBe(false);
  expect(await page.evaluate(() => [...document.querySelectorAll('script[src]')].filter((s) => /phone/.test(s.src)).length)).toBe(0);
});

// ---- with d2-phone ---------------------------------------------------------

// [entered, in the field, country, error, sent]; error null = accepted
const SEPARATE = [
  ['600100200', '600-100-200', 'PL', null, '600100200'], ['600 100 200', '600-100-200', 'PL', null, '600100200'],
  ['+48 600 100 200', '600-100-200', 'PL', null, '600100200'], ['0048600100200', '600-100-200', 'PL', null, '600100200'],
  ['48600100200', '600-100-200', 'PL', null, '600100200'],
  // No zero in front in Poland: this is a Ukrainian number without its code.
  ['0671234567', '0671234567', 'PL', 'phoneZero'], ['067 123 45 67', '0671234567', 'PL', 'phoneZero'], ['+48 0671234567', '0671234567', 'PL', 'phoneZero'],
  ['22 123 45 67', '221-234-567', 'PL', null, '221234567'],
  ['481234567', '481-234-567', 'PL', null, '481234567'],          // Radom, not +48
  ['600-10', '600-10', 'PL', 'phoneShort'], ['+48 600 10', '600-10', 'PL', 'phoneShort'],
  ['6001002003', '6001002003', 'PL', 'phoneLong'], ['380671234567', '380671234567', 'PL', 'phoneLong'],
  ['+380 67 123 45 67', '671234567', 'UA', null, '671234567'], ['00380671234567', '671234567', 'UA', null, '671234567'],
  ['(+380) 67 123-45-67', '671234567', 'UA', null, '671234567'], ['tel. +380 67 123 45 67', '671234567', 'UA', null, '671234567'],
  ['+380 067 123 45 67', '671234567', 'UA', null, '671234567'],
  ['+49 1512 3456789', '15123456789', 'DE', null, '15123456789'], ['+49 (0)1512 3456789', '15123456789', 'DE', null, '15123456789'],
  ['+44 7911 123456', '7911123456', 'GB', null, '7911123456'], ['+39 06 1234 5678', '0612345678', 'IT', null, '0612345678'],
  ['+45 12 34 56 78', '12345678', 'DK', null, '12345678'],
  ['+380671234567, +491512345678', '671234567491512345678', 'UA', 'phoneLong'],
  ['+380 67', '67', 'UA', 'phoneShort'], ['+', '+', 'PL', 'phoneShort'], ['+999 123 456', '+999123456', 'PL', 'phoneCode'],
];

for (const how of ['type', 'paste', 'fill']) {
  test('separate picker + d2-forms: ' + how, async ({ page }) => {
    await open(page);
    for (const [text, shown, iso, error, sent] of SEPARATE) {
      await enter(page, 'osobno', text, how);
      const o = await outcome(page, 'osobno');
      const dial = await page.evaluate((i) => '+' + window.digi2.countryPicker.countries().find((c) => c.iso === i).dial, iso);
      expect({ shown: o.shown, iso: o.iso, error: o.error, sent: o.sent }, how + ' ' + text)
        .toEqual({ shown, iso, error, sent: error ? null : { PHONE: sent, PHONE_DIAL: dial, PHONE_COUNTRY: iso } });
      expect(!!o.text, 'error text for ' + text).toBe(!!error);
      // The layout is back in the field once the form has been read.
      await expect(page.locator(field('osobno'))).toHaveValue(shown);
    }
  });
}

// Without a picker. Two numbers in one field stay whole: never cut, refused.
const PLAIN = [
  ['600100200', '600-100-200', true], ['600 100 200', '600-100-200', true], ['+48 600 100 200', '600-100-200', true],
  ['0048600100200', '600-100-200', true], ['48600100200', '600-100-200', true], ['22 123 45 67', '221-234-567', true],
  ['600-10', '600-10', false], ['+48 600 10', '600-10', false], ['6001002003', '6001002003', false],
  ['+380 67 123 45 67', '+380671234567', true], ['00380671234567', '+380671234567', true], ['(+380) 67 123-45-67', '+380671234567', true],
  ['+49 1512 3456789', '+4915123456789', true], ['+44 7911 123456', '+447911123456', true], ['+420 601 123 456', '+420601123456', true],
  ['tel. +380 67 123 45 67', '+380671234567', true], ['+380671234567, +491512345678', '+380671234567491512345678', false],
  ['380671234567', '380671234567', false], ['+380 67', '+38067', false], ['+380 67 123', '+38067123', false],
  ['+45 12 34 56 78', '+4512345678', true], ['+', '+', false],
];

for (const form of ['zwykly', 'natywny']) {
  test('no picker, ' + (form === 'zwykly' ? 'd2-forms' : 'the browser checks'), async ({ page }) => {
    await open(page);
    for (const how of ['type', 'paste']) {
      for (const [text, shown, ok] of PLAIN) {
        await enter(page, form, text, how);
        const o = await outcome(page, form);
        expect({ live: o.live, shown: o.shown, valid: o.valid, sent: o.sent && o.sent.PHONE }, how + ' ' + text)
          .toEqual({ live: shown, shown, valid: ok, sent: ok ? shown.replace(/-/g, '') : null });
      }
    }
  });
}

test('prefix picker: the code stays in the field, in the layout', async ({ page }) => {
  await open(page);
  for (const [text, shown, iso, ok] of [
    ['600100200', '+48 600-100-200', 'PL', true], ['0048600100200', '+48 600-100-200', 'PL', true], ['48600100200', '+48 600-100-200', 'PL', true],
    ['0671234567', '+48 0671234567', 'PL', false], ['+380 67 123 45 67', '+380 671234567', 'UA', true],
    ['00380671234567', '+380 671234567', 'UA', true], ['600-10', '+48 600-10', 'PL', false], ['6001002003', '+48 6001002003', 'PL', false],
  ]) {
    await enter(page, 'prefiks', text, 'type');
    const o = await outcome(page, 'prefiks');
    expect([o.shown, o.iso, o.sent && o.sent.PHONE], text).toEqual([shown, iso, ok ? shown.replace(/[^\d+]/g, '') : null]);
  }
});

test('correcting a finished number: the caret stays with its digit', async ({ page }) => {
  await open(page);
  const edit = async (form, start, caret, keys) => {
    await enter(page, form, start, 'fill');
    await page.evaluate(([s, c]) => document.querySelector(s).setSelectionRange(c, c), [field(form), caret]);
    for (const k of keys) await page.keyboard.press(k);
    return page.evaluate((s) => { const x = document.querySelector(s); return [x.value, x.selectionStart]; }, field(form));
  };
  for (const form of ['osobno', 'zwykly', 'natywny']) {
    expect(await edit(form, '600100200', 5, ['Backspace', '9']), form).toEqual(['600-900-200', 5]);
    expect(await edit(form, '600100200', 4, ['Backspace', 'Backspace', '5']), form).toEqual(['605-100-200', 3]);   // over the separator
    expect(await edit(form, '600100200', 3, ['Delete', 'Delete', '7']), form).toEqual(['600-700-200', 5]);         // forward over it
    expect(await edit(form, '600100200', 0, ['4', '8']), form).toEqual(['600-100-200', 0]);
  }
  expect((await edit('zwykly', '600100200', 0, ['+', '4', '8']))[0]).toBe('600-100-200');
  expect((await edit('zwykly', '671234567', 0, ['+', '3', '8', '0']))[0]).toBe('+380671234567');
  // With a picker "+6…" in front is not Malaysia: nothing moves until the field is left.
  await edit('osobno', '600100200', 0, ['+', '4', '8']);
  expect(await outcome(page, 'osobno')).toMatchObject({ shown: '600-100-200', iso: 'PL', error: null });
  await edit('osobno', '671234567', 0, ['0', '0', '3', '8', '0']);
  expect(await outcome(page, 'osobno')).toMatchObject({ shown: '671234567', iso: 'UA', error: null });
});

test('another country in the picker: its layout, its length, the error follows', async ({ page }) => {
  await open(page, tag({ 'd2-phone-format': 'PL:600-100-200|UA:00 000 00 00' }));
  const pick = (iso) => page.evaluate(([s, i]) => {
    const p = window.digi2.countryPicker.get(document.querySelector(s));
    p.open();
    p.menu.querySelector('[d2-cp-iso="' + i + '"]').click();
    document.querySelector(s).blur();
    return document.querySelector(s).value;
  }, [field('osobno'), iso]);
  await enter(page, 'osobno', '671234567', 'type');
  expect(await pick('UA')).toBe('67 123 45 67');
  expect(await pick('PL')).toBe('671-234-567');
  await enter(page, 'osobno', '12345678', 'type');
  expect(await outcome(page, 'osobno')).toMatchObject({ error: 'phoneShort', text: 'Numer telefonu jest za krótki. Wymagana liczba cyfr: 9.' });
  expect(await pick('DK')).toBe('12345678');
  await expect(page.locator(field('osobno'))).not.toHaveAttribute('d2-error');
  await expect(page.locator('#osobno .blad')).toBeHidden();

  // The way out of the error for a Ukrainian number typed without its code.
  await enter(page, 'osobno', '0671234567', 'type');
  expect(await outcome(page, 'osobno')).toMatchObject({
    error: 'phoneZero', sent: null, shown: '0671234567',
    text: 'Polski numer nie zaczyna się od zera. Przy numerze z zagranicy wybierz kraj albo wpisz kierunkowy po znaku +.',
  });
  expect(await pick('UA')).toBe('67 123 45 67');
  await expect(page.locator(field('osobno'))).not.toHaveAttribute('d2-error');
  expect((await outcome(page, 'osobno')).sent).toEqual({ PHONE: '671234567', PHONE_DIAL: '+380', PHONE_COUNTRY: 'UA' });
});

// Out of the field in the middle of the number and back. With the zero taken off
// on the way out the rest would make +48 671234567: a correct number, not theirs.
test('0671234567 typed in two goes is refused like the whole one', async ({ page }) => {
  await open(page);
  const x = (form) => page.locator(field(form));
  for (const form of ['osobno', 'prefiks', 'zwykly', 'wlasny']) {
    for (const [first, reason, second] of [['067123', null, '4567'], ['067123456', /^(phoneZ|z)ero$/, '7']]) {
      await enter(page, form, first, 'type');
      if (reason) expect(await outcome(page, form), form + ' ' + first).toMatchObject({ sent: null, error: expect.stringMatching(reason) });
      else await x(form).blur();
      await x(form).focus();
      await page.keyboard.press('End');
      await page.keyboard.type(second);
      expect(await outcome(page, form), form + ' ' + first + ' + ' + second).toMatchObject({ sent: null, error: expect.stringMatching(/^(phoneZ|z)ero$/) });
    }
  }
  await page.evaluate((s) => {
    const p = window.digi2.countryPicker.get(document.querySelector(s));
    p.open();
    p.menu.querySelector('[d2-cp-iso="UA"]').click();
  }, field('osobno'));
  expect((await outcome(page, 'osobno')).sent).toEqual({ PHONE: '671234567', PHONE_DIAL: '+380', PHONE_COUNTRY: 'UA' });
});

test('d2-forms errorMessages win over the module texts', async ({ page }) => {
  await open(page, tag({ 'd2-phone-message-short': 'Z tagu' }));
  await enter(page, 'osobno', '600', 'type');
  expect((await outcome(page, 'osobno')).text).toBe('Z tagu');
  await page.evaluate(() => { document.querySelector('#osobno')._d2Forms.options.errorMessages = { phoneShort: 'Z formularza' }; });
  await enter(page, 'osobno', '600', 'type');
  expect((await outcome(page, 'osobno')).text).toBe('Z formularza');
});

test('your own error text and message, no d2-forms, novalidate', async ({ page }) => {
  await open(page);
  await enter(page, 'wlasny', '600-10', 'type');
  // Read raw: the text holds ; and @.
  expect(await outcome(page, 'wlasny')).toMatchObject({ sent: null, error: 'short', text: 'Za mało cyfr; wpisz 9 @ kontakt.' });
  await expect(page.locator(field('wlasny'))).toBeFocused();
  await page.keyboard.press('End');
  await page.keyboard.type('0200');
  await expect(page.locator('#wlasny .blad')).toBeHidden();
  expect(await outcome(page, 'wlasny')).toMatchObject({ sent: { PHONE: '600100200', PHONE_DIAL: '+48' }, error: null, text: null });
});

test('a form in a popup, sent with Enter; an empty field is nobody\'s business', async ({ page }) => {
  await open(page);
  await page.click('#otworz');
  await expect(page.locator(field('w-popupie'))).toBeVisible();
  await page.click(field('w-popupie'));
  await page.keyboard.type('0048600100200');
  await expect(page.locator(field('w-popupie'))).toHaveValue('600-100-200');
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => window.__sent)).toEqual([{ _form: 'w-popupie', PHONE: '600100200', PHONE_DIAL: '+48', PHONE_COUNTRY: 'PL' }]);
  await expect(page.locator(field('w-popupie'))).toHaveValue('600-100-200');
  await clear(page, 'w-popupie');
  expect(await outcome(page, 'w-popupie')).toMatchObject({ valid: true, sent: { PHONE: '' } });
});

test('formatted output sends what is shown', async ({ page }) => {
  await open(page, tag({ 'd2-phone-output': 'formatted' }));
  await enter(page, 'osobno', '600100200', 'type');
  expect((await outcome(page, 'osobno')).sent.PHONE).toBe('600-100-200');
});

for (const safari of [false, true]) {
  test('leaving the field reports one change, with the number as shown' + (safari ? ' (browser sends none, like Safari)' : ''), async ({ page }) => {
    if (safari) await page.addInitScript(() => window.addEventListener('change', (e) => { if (e.isTrusted) e.stopImmediatePropagation(); }, true));
    await open(page);
    for (const form of ['osobno', 'prefiks', 'zwykly', 'natywny']) {
      await page.evaluate((s) => {
        window.__changes = [];
        document.querySelector(s).addEventListener('change', (e) => window.__changes.push(e.target.value));
      }, field(form));
      for (const n of ['6001', '600100200']) {   // the last key of 6001 makes the layout rewrite the value
        await enter(page, form, n, 'type');
        await page.keyboard.press('Tab');
      }
      const p = form === 'prefiks' ? '+48 ' : '';
      expect(await page.evaluate(() => window.__changes), form).toEqual([p + '600-1', p + '600-100-200']);
    }
  });
}

test('the browser checks, the text goes to your element: no bubble, focus on the field', async ({ page }) => {
  await open(page);
  await page.evaluate((s) => {
    const x = document.querySelector(s);
    const text = document.createElement('div');
    text.setAttribute('d2-phone-error-text', '');
    text.style.display = 'none';
    x.parentElement.appendChild(text);
    document.addEventListener('invalid', (e) => { window.__bubble = !e.defaultPrevented; }, true);
  }, field('natywny'));
  await enter(page, 'natywny', '6001002003', 'type');
  await page.keyboard.press('Enter');
  await expect(page.locator('#natywny [d2-phone-error-text]')).toHaveText('Numer telefonu jest za długi. Wymagana liczba cyfr: 9.');
  await expect(page.locator('#natywny [d2-phone-error-text]')).toBeVisible();
  await expect(page.locator(field('natywny'))).toBeFocused();
  expect(await page.evaluate(() => [window.__bubble, window.__sent.length])).toEqual([false, 0]);
  await enter(page, 'zwykly', '0671234567', 'type');
  expect((await outcome(page, 'zwykly')).error).toBe('phoneZero');
});

test('a number written by a script counts at the submit, not the verdict on the previous one', async ({ page }) => {
  await open(page);
  const press = (value) => page.evaluate(([s, v]) => {
    const x = document.querySelector(s);
    x.value = v;                                  // no event: a page script, a password manager
    x.form.querySelector('button[type=submit]').click();
    return window.__sent.splice(0).map((r) => r.PHONE);
  }, [field('natywny'), value]);
  await enter(page, 'natywny', '600', 'type');
  expect(await press('600100200')).toEqual(['600100200']);
  expect(await press('600')).toEqual([]);
});

// A field nobody can correct must not stop the form: the lead would be lost
// without a word. The same number in a field on the screen still stops it.
const press = (page, form, submit) => page.evaluate(([f, how]) => {
  const el = document.getElementById(f);
  window.__sent.length = 0;
  if (how === 'requestSubmit') el.requestSubmit(); else el.querySelector('button[type=submit]').click();
  return window.__sent.length;
}, [form, submit]);

const OUT_OF_REACH = {
  'display: none': (x) => { x.closest('.pole').style.display = 'none'; },
  'visibility: hidden (a Webflow slide)': (x) => { x.closest('.pole').style.visibility = 'hidden'; },
  readonly: (x) => { x.readOnly = true; },
  'a closed <details>': (x) => {
    const pole = x.closest('.pole');
    const d = document.createElement('details');
    pole.before(d);
    d.append(pole);
  },
  'a disabled fieldset': (x) => {
    const pole = x.closest('.pole');
    const set = document.createElement('fieldset');
    pole.before(set);
    set.append(pole);
    set.disabled = true;
  },
  inert: (x) => { x.closest('.pole').inert = true; },
};

for (const [name, change] of Object.entries(OUT_OF_REACH)) {
  test('a short number out of reach does not stop the form: ' + name, async ({ page }) => {
    await open(page);
    for (const form of ['natywny', 'wlasny', 'osobno', 'prefiks', 'zwykly']) {   // browser check, novalidate, d2-forms
      await enter(page, form, '600', 'type');
      expect(await press(page, form), form + ', on the screen').toBe(0);
      await page.evaluate(([s, fn]) => { new Function('x', 'return (' + fn + ')(x)')(document.querySelector(s)); }, [field(form), String(change)]);
      expect(await press(page, form), form + ', out of reach').toBe(1);
    }
  });
}

test('a second phone field in a closed step: the form goes, and stops again when the step opens', async ({ page }) => {
  await open(page);
  for (const form of ['natywny', 'wlasny']) {
    await enter(page, form, '600100200', 'type');
    await page.evaluate((f) => {
      const step = document.createElement('div');
      step.className = 'krok';
      step.style.display = 'none';
      step.innerHTML = '<input type="tel" name="PHONE2" value="600">';
      document.getElementById(f).prepend(step);
    }, form);
    await page.waitForFunction((f) => !!document.querySelector('#' + f + ' [name=PHONE2]')._d2Phone, form);
    expect(await press(page, form), form).toBe(1);
    await page.evaluate((f) => { document.querySelector('#' + f + ' .krok').style.display = ''; }, form);
    expect(await press(page, form), form + ', open').toBe(0);
  }
});

test('hidden after typing, sent by a script with requestSubmit()', async ({ page }) => {
  await open(page);
  await enter(page, 'natywny', '600', 'type');
  expect(await press(page, 'natywny', 'requestSubmit')).toBe(0);
  await page.evaluate(() => document.activeElement.blur());   // hiding a focused field blurs it, and that alone would help
  await page.evaluate((s) => { document.querySelector(s).closest('.pole').style.display = 'none'; }, field('natywny'));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(await press(page, 'natywny', 'requestSubmit')).toBe(1);
});

test('a button with formnovalidate (Back, Save draft) is not stopped', async ({ page }) => {
  await open(page);
  for (const form of ['natywny', 'wlasny']) {
    await enter(page, form, '600', 'type');
    expect(await page.evaluate((f) => {
      const b = document.createElement('button');
      b.formNoValidate = true;
      document.getElementById(f).append(b);
      b.click();
      return window.__sent.splice(0).map((r) => r.PHONE);
    }, form), form).toEqual(['600']);
    expect(await press(page, form), form + ', the usual button').toBe(0);
  }
});
