// d2-country-picker with the site's own toggle (d2-country-picker-toggle): the
// list is a child of that element, so its clicks and keys bubble to the button.
// Built three ways in the Designer — Div Block in a label, Button, Link Block —
// and compared with the module's own layouts. Real browser on purpose: labels,
// the Space key inside a <button> and focus do not exist in the node tests.
const { test, expect } = require('@playwright/test');

const LOCAL = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//;

test.beforeEach(async ({ context, page }, testInfo) => {
  const outside = [];
  const errors = [];
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (LOCAL.test(url) || url.startsWith('data:')) return route.continue();
    outside.push(url);
    return route.abort();
  });
  page.on('pageerror', (err) => errors.push(err.message));
  testInfo.gate = { outside, errors };
  await page.goto('/sandbox/gate-country-picker.html');
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 10000 });
});

test.afterEach(async ({ page }, testInfo) => {
  expect(await page.evaluate(() => [window.__submits, location.hash]), 'no form sent, no jump to the link address').toEqual([0, '']);
  expect(testInfo.gate.outside, 'requests outside localhost').toEqual([]);
  expect(testInfo.gate.errors, 'errors in the page').toEqual([]);
});

const state = (page, form) => page.evaluate((f) => {
  const field = document.querySelector('#' + f + ' input[name=PHONE]');
  const p = window.digi2.countryPicker.get(field);
  const a = document.activeElement;
  return {
    open: p.isOpen(), expanded: p.toggle.getAttribute('aria-expanded'), iso: p.getCountry().iso, search: p.search.value,
    focus: a === p.search ? 'search' : a === field ? 'field' : a === p.toggle ? 'toggle' : 'elsewhere',
  };
}, form);

async function clickToggle(page, form) {
  const toggle = await page.evaluateHandle((f) => window.digi2.countryPicker.get(document.querySelector('#' + f + ' input[name=PHONE]')).toggle, form);
  await toggle.asElement().click({ position: { x: 5, y: 8 } });
}

for (const form of ['div', 'button', 'link', 'inside', 'split']) {
  const at = (s) => '#' + form + ' ' + s;

  test(form + ': a click in the search box keeps the list open', async ({ page }) => {
    await clickToggle(page, form);
    await page.click(at('.d2-cp-search'));
    expect(await state(page, form)).toMatchObject({ open: true, expanded: 'true', focus: 'search' });
    await page.keyboard.type('qqq');
    await page.click(at('.d2-cp-empty'));           // "no such country": text, not a control
    expect(await state(page, form)).toMatchObject({ open: true, search: 'qqq' });
  });

  test(form + ': a name with a space can be typed', async ({ page }) => {
    await clickToggle(page, form);
    await page.keyboard.type('wielka b');
    expect(await state(page, form)).toMatchObject({ open: true, search: 'wielka b', focus: 'search' });
    await expect(page.locator(at('.d2-cp-option'))).toHaveCount(1);
  });

  test(form + ': Enter picks the country, closes the list and goes back to the field', async ({ page }) => {
    await clickToggle(page, form);
    await page.keyboard.type('ukr');
    await page.keyboard.press('Enter');
    expect(await state(page, form)).toMatchObject({ open: false, expanded: 'false', iso: 'UA', focus: 'field' });
  });

  test(form + ': Enter with nothing found picks nothing and sends nothing', async ({ page }) => {
    await clickToggle(page, form);
    await page.keyboard.type('qqq');
    await page.keyboard.press('Enter');
    expect(await state(page, form)).toMatchObject({ open: true, iso: 'PL', focus: 'search' });
    // afterEach: no form sent
  });

  test(form + ': a country picked with the mouse, Space or Enter', async ({ page }) => {
    for (const how of ['click', 'Space', 'Enter']) {
      await clickToggle(page, form);
      await page.keyboard.type(how === 'Space' ? 'niem' : 'ukr');
      const option = page.locator(at('.d2-cp-option'));
      if (how === 'click') await option.click();
      else { await option.focus(); await page.keyboard.press(how); }
      expect(await state(page, form), how).toMatchObject({ open: false, iso: how === 'Space' ? 'DE' : 'UA', focus: 'field' });
    }
  });

  // webflow.js collects every field of the form, empty ones too, and calls one
  // without a name "Field N". The library must not add any.
  test(form + ': no field of ours goes with the form', async ({ page }) => {
    await page.evaluate((f) => {
      const el = document.getElementById(f);
      window.__nameless = () => [...el.querySelectorAll('input, select, textarea, button')]
        .filter((x) => !['submit', 'file', 'button'].includes(x.getAttribute('type')) && !x.name).length;
      el.addEventListener('submit', () => { window.__sent = window.__nameless(); });
    }, form);
    const nameless = () => page.evaluate(() => window.__nameless());
    expect(await nameless(), 'before the first opening').toBe(0);
    await clickToggle(page, form);
    expect(await nameless(), 'open: the search box').toBe(1);
    await page.keyboard.press('Escape');
    expect(await nameless(), 'after Escape').toBe(0);

    for (const how of ['closed', 'Enter in the phone field', 'submit button', 'requestSubmit() of a script']) {
      if (how !== 'closed') { await clickToggle(page, form); await page.keyboard.type('niem'); }
      if (how === 'submit button') await page.evaluate((f) => document.querySelector('#' + f + ' > button').click(), form);
      else if (how.startsWith('requestSubmit')) await page.evaluate((f) => document.getElementById(f).requestSubmit(), form);
      else { await page.click(at('input[name=PHONE]')); await page.keyboard.press('Enter'); }
      expect(await page.evaluate(() => [window.__submits, window.__sent]), how).toEqual([1, 0]);
      expect((await state(page, form)).open, how).toBe(false);
      await page.evaluate(() => { window.__submits = 0; delete window.__sent; });
    }
  });

  test(form + ': the button itself still opens and closes', async ({ page }) => {
    await clickToggle(page, form);
    expect((await state(page, form)).open, 'click').toBe(true);
    await clickToggle(page, form);
    expect((await state(page, form)).open, 'second click').toBe(false);
    for (const key of ['Space', 'Enter']) {
      await page.evaluate((f) => window.digi2.countryPicker.get(document.querySelector('#' + f + ' input[name=PHONE]')).toggle.focus(), form);
      await page.keyboard.press(key);
      expect(await state(page, form), key).toMatchObject({ open: true, focus: 'search' });
      await page.keyboard.press('Escape');
      expect(await state(page, form), key + ', Escape').toMatchObject({ open: false, focus: 'toggle' });
    }
    await clickToggle(page, form);
    await page.click('#' + form + ' h2');
    expect((await state(page, form)).open, 'click outside').toBe(false);
  });
}

test('Escape closes the list, not the window the form stands in', async ({ page }) => {
  await page.click('#otworz');
  await clickToggle(page, 'w-oknie');
  await page.keyboard.type('nie');
  const seen = () => page.evaluate(() => [window.digi2.countryPicker.get(document.querySelector('#w-oknie input[name=PHONE]')).isOpen(), document.getElementById('okno').open, window.__escapes]);
  expect(await seen()).toEqual([true, true, 0]);
  await page.keyboard.press('Escape');
  expect(await seen(), 'the list alone, the page does not hear it').toEqual([false, true, 0]);
  await page.keyboard.press('Escape');
  expect(await seen(), 'the next one is for the window').toEqual([false, false, 1]);
});

test('a screen reader gets the name of the search box and the highlighted country', async ({ page }) => {
  await clickToggle(page, 'inside');
  const box = page.locator('#inside').getByRole('combobox', { name: 'Szukaj kraju' });
  await expect(box).toBeFocused();
  await page.keyboard.type('nie');
  await page.keyboard.press('ArrowDown');
  const id = await box.getAttribute('aria-activedescendant');
  await expect(page.locator('#inside').getByRole('listbox', { name: 'Wybierz kraj' }).locator('#' + id)).toHaveText(/Niemcy/);
  expect(await page.evaluate(() => { const ids = [...document.querySelectorAll('[id]')].map((e) => e.id); return ids.length - new Set(ids).size; }), 'every id once').toBe(0);
});

test('Escape with a list that went away with its window is left for the page', async ({ page }) => {
  await page.click('#otworz');
  await clickToggle(page, 'w-oknie');
  await page.evaluate(() => document.getElementById('okno').close());      // closed by a script, no click
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => [window.__escapes, window.digi2.countryPicker.get(document.querySelector('#w-oknie input[name=PHONE]')).isOpen()])).toEqual([1, false]);
});

// A <label> without "for" belongs to its first field or button: with the list
// inside the label that is the first country.
for (const form of ['div', 'krotka', 'guzik-w-label']) {
  test(form + ': a click on the word in the label goes to the phone field', async ({ page }) => {
    await page.click('#' + form + ' label', { position: { x: 5, y: 8 } });
    const seen = () => page.evaluate((f) => {
      const field = document.querySelector('#' + f + ' input[name=PHONE]');
      const p = window.digi2.countryPicker.get(field);
      return [document.activeElement === field, p.getCountry().iso, p.isOpen()];
    }, form);
    expect(await seen()).toEqual([true, 'PL', false]);
    await expect(page.locator('#' + form).getByRole('textbox', { name: /Telefon/ })).toHaveAttribute('name', 'PHONE');
    await clickToggle(page, form);
    expect((await seen())[2], 'the button still opens the list').toBe(true);
  });
}

test('the label: an id used twice on the page, and destroy()', async ({ page }) => {
  const left = () => page.evaluate(() => {
    const field = document.querySelector('#krotka input[name=PHONE]');
    const label = field.closest('label');
    window.digi2.countryPicker.get(field).destroy();
    return [label.hasAttribute('for'), label.hasAttribute('id'), field.id, field.hasAttribute('aria-labelledby')];
  });
  expect(await left()).toEqual([false, false, '', false]);
  await page.evaluate(() => {                       // the same component in a section and in a popup
    const field = document.querySelector('#krotka input[name=PHONE]');
    window.digi2.countryPicker.get(field)?.destroy();
    field.id = 'telefon';
    document.body.insertAdjacentHTML('afterbegin', '<input id="telefon">');
    window.digi2.countryPicker.create(field, { country: 'PL', only: ['DE', 'PL', 'UA'] });
  });
  const seen = () => page.evaluate(() => {
    const field = document.querySelector('#krotka input[name=PHONE]');
    const p = window.digi2.countryPicker.get(field);
    return [document.activeElement === field, p.getCountry().iso, p.isOpen(), field.id];
  });
  await page.click('#krotka label', { position: { x: 5, y: 8 } });
  expect(await seen(), 'its own field, not the first one with this id').toEqual([true, 'PL', false, 'telefon']);
  await expect(page.locator('#krotka').getByRole('textbox', { name: /Telefon/ })).toHaveAttribute('name', 'PHONE');
  expect(await left()).toEqual([false, false, 'telefon', false]);
});

// Without it d2-ma would count the time in the search box until the form is sent.
test('the search box says it lost the focus before it leaves the page', async ({ page }) => {
  await page.evaluate(() => {
    window.__out = [];
    document.addEventListener('focusout', (e) => { if (e.target.className === 'd2-cp-search') window.__out.push(e.target.isConnected); }, true);
  });
  for (const key of ['Enter', 'Escape']) {
    await clickToggle(page, 'inside');
    await page.keyboard.type('ukr');
    await page.keyboard.press(key);
    expect(await page.evaluate(() => window.__out.splice(0)), key).toEqual([true]);
  }
});

test('two lists: opening one closes the other; destroy() with the list open leaves nothing', async ({ page }) => {
  await clickToggle(page, 'split');                          // from the bottom up: a list covers what is below
  await clickToggle(page, 'inside');
  const boxes = () => page.evaluate(() => [...document.querySelectorAll('.d2-cp-search')].map((x) => x.closest('form').id));
  expect(await boxes()).toEqual(['inside']);
  await clickToggle(page, 'div');
  expect(await boxes()).toEqual(['div']);
  // Read at once: the page observer starts the module again on a field that
  // still has the attribute.
  expect(await page.evaluate(() => {
    window.digi2.countryPicker.get(document.querySelector('#div input[name=PHONE]')).destroy();
    return document.querySelectorAll('.d2-cp-search, #div .d2-cp-list, #div [d2-cp-open]').length;
  })).toBe(0);
});
