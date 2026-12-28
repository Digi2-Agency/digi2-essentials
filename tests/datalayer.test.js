const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const modulePath = path.join(__dirname, '..', 'webflow-scripts', 'modules', 'datalayer.js');

// Minimal harness: the module only needs an event bus, a dataLayer array and a
// querySelector that can find the flag element.
function createEnvironment(cfg) {
  const listeners = {};
  const attrs = cfg || {};              // { only: '…', disable: '…' }
  const elFor = (attr, value) => (value == null ? null : {
    getAttribute(name) { return name === attr ? value : null; },
  });
  const window = {
    dataLayer: [],
    digi2: {
      log() {},
      on(name, fn) { (listeners[name] = listeners[name] || []).push(fn); },
      emit(name, data) { (listeners[name] || []).forEach((fn) => fn(data)); },
    },
  };
  const document = {
    querySelector(sel) {
      const page = sel.match(/^script\[(d2-datalayer-(?:ecommerce|brand|category))\]$/);
      if (page) return elFor(page[1], attrs[page[1].slice('d2-datalayer-'.length)]);
      const m = sel.match(/\[(d2-datalayer-(?:only|disable|lead))\]/);
      if (!m) return null;
      const key = m[1] === 'd2-datalayer-only' ? 'only'
        : m[1] === 'd2-datalayer-disable' ? 'disable' : 'lead';
      return elFor(m[1], attrs[key]);
    },
  };
  const context = vm.createContext({ window, document, console });
  vm.runInContext(fs.readFileSync(modulePath, 'utf8'), context, { filename: modulePath });
  // vm objects come from another realm, so deepStrictEqual would reject them
  // on prototype identity alone — normalise through JSON when comparing.
  return {
    window, document, emit: window.digi2.emit,
    dl: () => JSON.parse(JSON.stringify(window.dataLayer)),
  };
}

test('popup open/close map onto GA4 promotion events', () => {
  const env = createEnvironment();
  env.emit('popup:open', { name: 'contact' });
  env.emit('popup:close', { name: 'contact' });

  assert.deepEqual(env.dl(), [
    { event: 'view_promotion', promotion_id: 'contact', promotion_name: 'contact', creative_slot: 'popup' },
    { event: 'close_promotion', promotion_id: 'contact', promotion_name: 'contact', creative_slot: 'popup' },
  ]);
});

test('filtering reports view_item_list with a flattened filter string and counts', () => {
  const env = createEnvironment();
  env.emit('cms:filter', {
    list: 'offers',
    filters: { rooms: ['1', '2'], status: 'Dostępne' },
    matching: 7,
    total: 84,
  });

  const [hit] = env.dl();
  assert.equal(hit.event, 'view_item_list');
  assert.equal(hit.item_list_name, 'offers');
  assert.equal(hit.filters, 'rooms:1|2,status:Dostępne');
  assert.equal(hit.filter_count, 2);
  assert.equal(hit.matching, 7);
  assert.equal(hit.total, 84);
});

test('sorting and load-more both report view_item_list with their own params', () => {
  const env = createEnvironment();
  env.emit('cms:sort', { list: 'offers', field: 'price', dir: 'asc' });
  env.emit('cms:items-added', { list: 'offers', count: 12 });

  const [sort, more] = env.dl();
  assert.equal(sort.event, 'view_item_list');
  assert.equal(sort.sort_field, 'price');
  assert.equal(sort.sort_direction, 'asc');
  assert.equal(more.event, 'view_item_list');
  assert.equal(more.loaded, 12);
});

test('expanding a product row reports select_item; forms report lead / error', () => {
  const env = createEnvironment();
  env.emit('tabs:change', { group: 'products', tab: 'b-1-05' });
  env.emit('form:submit', { name: 'contactPopup', formId: 'wf-form-Popup' });
  env.emit('form:invalid', { name: 'contactPopup', formId: 'wf-form-Popup' });

  // form_submit is new alongside generate_lead; the lead itself is untouched.
  const [item, lead, submit, err] = env.dl();
  assert.equal(item.event, 'select_item');
  assert.equal(item.item_id, 'b-1-05');
  assert.equal(item.item_list_name, 'products');
  assert.equal(lead.event, 'generate_lead');
  assert.equal(lead.form_id, 'wf-form-Popup');
  assert.equal(submit.event, 'form_submit');
  assert.equal(submit.form_id, 'wf-form-Popup');
  assert.equal(err.event, 'form_error');
});

test('empty values are dropped so GA4 never gets blank params', () => {
  const env = createEnvironment();
  env.emit('lightbox:open', { index: 0, total: 5 });   // no src
  const [hit] = env.dl();
  assert.equal(hit.event, 'select_content');
  assert.equal(hit.content_type, 'image');
  assert.equal('item_id' in hit, false, 'missing src is not pushed as an empty key');
  assert.equal(hit.total, 5);
  // index 0 is falsy but meaningful — make sure it survived
  assert.equal(hit.index, 0);
});

test('d2-datalayer-disable switches a group off, everything else keeps reporting', () => {
  const env = createEnvironment({ disable: 'lightbox' });
  env.emit('lightbox:open', { index: 1, total: 3 });
  env.emit('popup:open', { name: 'contact' });

  assert.equal(env.dl().length, 1, 'only the popup got through');
  assert.equal(env.dl()[0].event, 'view_promotion');
  assert.equal(env.window.digi2.datalayer.enabled().indexOf('lightbox'), -1);
});

test('d2-datalayer-only limits reporting to the listed groups', () => {
  const env = createEnvironment({ only: 'popups forms' });
  env.emit('cms:filter', { list: 'offers', filters: {}, matching: 1, total: 1 });
  env.emit('tabs:change', { group: 'g', tab: 't' });
  env.emit('popup:open', { name: 'contact' });

  assert.equal(env.dl().length, 1);
  assert.equal(env.dl()[0].event, 'view_promotion');
});

test('runtime disable/enable and manual push', () => {
  const env = createEnvironment();
  env.window.digi2.datalayer.disable('popups');
  env.emit('popup:open', { name: 'x' });
  assert.equal(env.dl().length, 0);

  env.window.digi2.datalayer.enable('popups');
  env.emit('popup:open', { name: 'x' });
  assert.equal(env.dl().length, 1);

  env.window.digi2.datalayer.push({ event: 'custom_thing', foo: 1 });
  assert.equal(env.dl()[1].event, 'custom_thing');
  assert.equal(env.window.digi2.datalayer.push({ foo: 1 }), false, 'push without event is rejected');
});

test('-only and -disable combine: only narrows, disable subtracts from that', () => {
  const env = createEnvironment({ only: 'popups forms cms', disable: 'cms' });
  // enabled() returns a vm-realm array — compare by value, not identity
  assert.equal(env.window.digi2.datalayer.enabled().sort().join(','), 'forms,popups');

  env.emit('cms:filter', { list: 'offers', filters: {}, matching: 1, total: 1 });
  env.emit('popup:open', { name: 'contact' });
  assert.equal(env.dl().length, 1, 'cms was removed even though -only listed it');
  assert.equal(env.dl()[0].event, 'view_promotion');
});

test('an unknown group name warns instead of silently doing nothing', () => {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (msg) => warnings.push(String(msg));
  try {
    createEnvironment({ disable: 'lightbxo' });   // typo
  } finally {
    console.warn = originalWarn;
  }
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /unknown group\(s\): lightbxo/);
});

test('popup video reports GA4 video_complete and video_unmute', () => {
  const env = createEnvironment();
  env.emit('popup:video-end', { name: 'film' });
  env.emit('popup:video-unmute', { name: 'film' });

  assert.deepEqual(env.dl(), [
    { event: 'video_complete', video_title: 'film', video_provider: 'popup' },
    { event: 'video_unmute', video_title: 'film', video_provider: 'popup' },
  ]);
});

test('disabling the popups group silences the video events too', () => {
  const env = createEnvironment({ disable: 'popups' });
  env.emit('popup:video-end', { name: 'film' });
  assert.equal(env.dl().length, 0);
});

// ---------------------------------------------------------------------------
// form_submit / generate_lead / form_submit_error
// ---------------------------------------------------------------------------

const SUCCESS = {
  formId: 'email-form', name: 'kontakt', formLocation: '/mieszkania',
  leadSource: 'facebook', leadMedium: 'cpc', leadCampaign: 'wiosna',
  hasGclid: false, hasFbclid: true, consentMarketing: true,
};

test('by default generate_lead keeps firing exactly where it always did', () => {
  // The whole point of the default: a site with generate_lead marked as a key
  // event in GA4 and imported into Ads sees no change until it opts in.
  const env = createEnvironment();
  env.emit('form:submit', { name: 'kontakt', formId: 'email-form' });

  assert.deepEqual(env.dl(), [
    { event: 'generate_lead', form_id: 'email-form', form_name: 'kontakt' },
    { event: 'form_submit', form_id: 'email-form', form_name: 'kontakt' },
  ]);
});

test('the confirmed submission is reported even on the default setting', () => {
  const env = createEnvironment();
  env.emit('form:success', SUCCESS);

  assert.deepEqual(env.dl(), [{
    event: 'form_submit_success',
    form_id: 'email-form', form_name: 'kontakt', form_location: '/mieszkania',
    lead_source: 'facebook', lead_medium: 'cpc', lead_campaign: 'wiosna',
    has_gclid: false, has_fbclid: true, consent_marketing: true,
  }], 'false survives clean() — "not from Google Ads" is information, not a blank');
});

test('d2-datalayer-lead="success" moves generate_lead onto the server confirmation', () => {
  const env = createEnvironment({ lead: 'success' });

  env.emit('form:submit', { name: 'kontakt', formId: 'email-form' });
  assert.deepEqual(env.dl(), [
    { event: 'form_submit', form_id: 'email-form', form_name: 'kontakt' },
  ], 'the click alone is no longer a lead');

  env.emit('form:success', SUCCESS);
  const events = env.dl().map((e) => e.event);
  assert.deepEqual(events, ['form_submit', 'generate_lead', 'form_submit_success']);

  const lead = env.dl().find((e) => e.event === 'generate_lead');
  assert.equal(lead.lead_source, 'facebook');
  assert.equal(lead.has_fbclid, true);
  assert.equal(lead.form_location, '/mieszkania');
});

test('a refused submission is reported and is never a lead', () => {
  const env = createEnvironment({ lead: 'success' });
  env.emit('form:failure', { name: 'kontakt', formId: 'email-form' });

  assert.deepEqual(env.dl(), [
    { event: 'form_submit_error', form_id: 'email-form', form_name: 'kontakt' },
  ]);
});

test('an unknown d2-datalayer-lead value falls back to the safe default', () => {
  const warnings = [];
  const orig = console.warn;
  console.warn = (m) => warnings.push(String(m));
  let env;
  try { env = createEnvironment({ lead: 'whenever' }); } finally { console.warn = orig; }

  env.emit('form:submit', { name: 'kontakt', formId: 'email-form' });
  assert.ok(env.dl().some((e) => e.event === 'generate_lead'), 'behaves as "submit"');
  assert.ok(warnings.some((w) => w.includes('d2-datalayer-lead')), 'and says so');
});

test('disabling the forms group silences all of it, new events included', () => {
  const env = createEnvironment({ disable: 'forms' });
  env.emit('form:submit', { name: 'kontakt', formId: 'email-form' });
  env.emit('form:success', SUCCESS);
  env.emit('form:failure', { name: 'kontakt', formId: 'email-form' });
  assert.deepEqual(env.dl(), []);
});

test('A/B events carry their parameters instead of arriving empty', () => {
  const env = createEnvironment();
  env.emit('ab:assigned', { ab_test: 'hero', ab_variant: 'B' });
  env.emit('ab:click', { ab_test: 'hero', ab_variant: 'B' });

  assert.deepEqual(env.dl(), [
    { event: 'experiment_impression', experiment_id: 'hero', variant_id: 'B' },
    { event: 'select_promotion', promotion_id: 'hero', creative_name: 'B' },
  ]);
});

test('select_content carries the image it opened', () => {
  const env = createEnvironment();
  env.emit('lightbox:open', { index: 2, total: 9, src: '/img/salon.jpg' });

  assert.deepEqual(env.dl(), [
    { event: 'select_content', content_type: 'image', item_id: '/img/salon.jpg', index: 2, total: 9 },
  ]);
});

// ---------------------------------------------------------------------------
// Funnel — the forms-detail group
// ---------------------------------------------------------------------------

test('the funnel maps onto GA4 form events', () => {
  const env = createEnvironment();
  env.emit('form:start', { name: 'kontakt', formId: 'email-form' });
  env.emit('form:field', { name: 'kontakt', formId: 'email-form', fieldName: 'EMAIL', fieldType: 'email' });
  env.emit('form:submitclick', { name: 'kontakt', formId: 'email-form' });

  assert.deepEqual(env.dl(), [
    { event: 'form_start', form_id: 'email-form', form_name: 'kontakt' },
    {
      event: 'form_field_interaction', form_id: 'email-form', form_name: 'kontakt',
      field_name: 'EMAIL', field_type: 'email',
    },
    { event: 'form_submit_click', form_id: 'email-form', form_name: 'kontakt' },
  ]);
});

test('forms-detail can be switched off without losing the lead events', () => {
  const env = createEnvironment({ disable: 'forms-detail' });
  env.emit('form:start', { name: 'kontakt', formId: 'email-form' });
  env.emit('form:field', { name: 'kontakt', formId: 'email-form', fieldName: 'EMAIL', fieldType: 'email' });
  env.emit('form:submitclick', { name: 'kontakt', formId: 'email-form' });
  assert.deepEqual(env.dl(), [], 'the chatty group is silent');

  env.emit('form:submit', { name: 'kontakt', formId: 'email-form' });
  const events = env.dl().map((e) => e.event);
  assert.ok(events.includes('generate_lead'), 'conversions keep reporting');
  assert.ok(events.includes('form_submit'));
});

test('forms-detail is a known group name', () => {
  const warnings = [];
  const orig = console.warn;
  console.warn = (m) => warnings.push(String(m));
  try { createEnvironment({ disable: 'forms-detail' }); } finally { console.warn = orig; }
  assert.equal(warnings.length, 0, 'no "unknown group" warning');
});

// Just enough DOM for a W27-style search row: an item with inline
// d2-cms-field-* attributes and/or nested [d2-cms-field] spans.
function node(attrs, parent, text) {
  const a = Object.assign({}, attrs || {});
  const kids = [];
  const el = {
    parentElement: parent || null,
    textContent: text || '',
    get attributes() { return Object.keys(a).map((name) => ({ name, value: a[name] })); },
    hasAttribute(n) { return Object.prototype.hasOwnProperty.call(a, n); },
    getAttribute(n) { return Object.prototype.hasOwnProperty.call(a, n) ? a[n] : null; },
    querySelectorAll(sel) {
      const m = sel.match(/^\[([^\]]+)\]$/);
      const out = [];
      const walk = (k) => k.forEach((c) => { if (m && c.hasAttribute(m[1])) out.push(c); walk(c._kids); });
      walk(kids);
      return out;
    },
    _kids: kids,
  };
  if (parent) parent._kids.push(el);
  return el;
}

test('expanding a [d2-cms-item] row pushes select_item with the product fields', () => {
  const env = createEnvironment();
  const list = node({ 'd2-cms-list': 'lokale' });
  const item = node({
    'd2-accordion-item': '', 'd2-cms-item': '',
    'd2-cms-field-name': 'B.1.05',
    'd2-cms-field-floor': '1',
    'd2-cms-field-area': '52,30 m²',
    'd2-cms-field-price': '689 000 zł',
    'd2-cms-field-status': 'Dostępne',
  }, list);
  const trigger = node({ 'd2-accordion-trigger': '' }, item);
  const panel = node({ 'd2-accordion-body': '' }, item);

  env.emit('tabs:change', { group: 'accordion-1', tab: 'accordion-1-5', panel, trigger, initial: false });

  assert.deepEqual(env.dl(), [{
    event: 'select_item',
    item_floor: 1,
    item_area: 52.3,
    item_price: 689000,
    item_status: 'Dostępne',
    item_list_id: 'lokale',
    item_list_name: 'lokale',
    item_id: 'B.1.05',
    item_name: 'B.1.05',
    interaction: 'expand',
  }]);
});

test('product row: id field wins for item_id, nested fields and forced number types work', () => {
  const env = createEnvironment();
  const item = node({ 'd2-cms-item': '', 'd2-cms-field-id': '12', 'd2-cms-field-type-price': 'number',
    'd2-cms-field-price': '1.250.000,00 PLN' });
  node({ 'd2-cms-field': 'title' }, item, '  Mieszkanie 12 ');
  node({ 'd2-cms-field': 'rooms' }, item, '3');
  node({ 'd2-cms-field': 'list_name' }, item, 'hijack');
  const panel = node({}, item);

  env.emit('tabs:change', { group: 'rows', tab: 'rows-1', panel, initial: false });

  const [hit] = env.dl();
  assert.equal(hit.item_id, '12', 'id stays text');
  assert.equal(hit.item_name, 'Mieszkanie 12', 'title stands in for a missing name');
  assert.equal(hit.item_price, 1250000);
  assert.equal(hit.item_rooms, 3);
  assert.equal(hit.item_list_name, 'rows', 'a field cannot overwrite the list name; no d2-cms-list → group');
  assert.equal('item_title' in hit, false);
});

test('product row: the default-open on init is not reported, a plain tab still is', () => {
  const env = createEnvironment();
  const item = node({ 'd2-cms-item': '', 'd2-cms-field-name': 'A1' });
  const panel = node({}, item);
  env.emit('tabs:change', { group: 'g', tab: 'g-1', panel, initial: true });
  assert.equal(env.dl().length, 0, 'nobody clicked');

  env.emit('tabs:change', { group: 'view', tab: 'grid', panel: node({}), initial: false });
  assert.deepEqual(env.dl(), [{ event: 'select_item', item_list_id: 'view', item_list_name: 'view', item_id: 'grid' }]);
});

// ---------------------------------------------------------------------------
// Unit data as ecommerce.items[0] — opt-in, d2-datalayer-ecommerce
// ---------------------------------------------------------------------------

function openRow(cfg, fields, listAttrs, nested) {
  const env = createEnvironment(cfg);
  const list = node(Object.assign({ 'd2-cms-list': 'lokale' }, listAttrs));
  const attrs = { 'd2-cms-item': '' };
  Object.keys(fields).forEach((k) => { attrs['d2-cms-field-' + k] = fields[k]; });
  const item = node(attrs, list);
  (nested || []).forEach((n) => node(n.attrs, item, n.text));
  const panel = node({}, item);
  env.emit('tabs:change', { group: 'g', tab: 'g-1', panel, initial: false });
  return env;
}
const ON = { ecommerce: '' };
const unitOf = (env) => env.dl()[2].ecommerce.items[0];
const unit = (fields, cfg, listAttrs, nested) =>
  unitOf(openRow(Object.assign({}, ON, cfg), Object.assign({ name: 'A1' }, fields), listAttrs, nested));

const FULL = {
  id: '77', name: 'B/4/06', type: 'apartment', price: '1 150 000 zł', 'price-net': '1 064 814,81 zł',
  'price-m2': '12 500 zł/m2', 'price-net-m2': '11 574,07 zł/m²', area: '92,00 m2', floor: '4', rooms: '3 pokoje',
  'promo-active': 'true', status: 'Dostępne', building: 'B', atuty: 'balkon',
};

test('ecommerce: one opening is select_item, a reset, then d2_view_item with the flat keys and the object', () => {
  const env = openRow({ ecommerce: '', brand: 'Osiedle X' }, FULL, { 'd2-datalayer-list-name': 'Mieszkania' });
  const [select, reset, view, ...rest] = env.dl();
  assert.deepEqual(rest, []);

  const { ecommerce_follows: marker, ...flatSelect } = select;
  assert.equal(marker, true);
  const before = openRow({}, FULL, { 'd2-datalayer-list-name': 'Mieszkania' }).dl();
  assert.deepEqual([flatSelect], before, 'the flat push is today\'s push plus the marker');

  assert.deepEqual(reset, { ecommerce: null, ecommerce_follows: null });

  const { ecommerce, ...flatView } = view;
  assert.deepEqual(flatView, { ...before[0], event: 'd2_view_item' }, 'same flat keys, no marker');
  assert.deepEqual(ecommerce, {
    currency: 'PLN',
    items: [{
      item_id: '77', item_name: 'B/4/06', item_brand: 'Osiedle X', item_category: 'apartment',
      item_list_name: 'Mieszkania', price: 1150000, price_net: 1064814.81, price_m2: 12500, price_m2_net: 11574.07,
      area: 92, floor: 4, rooms: 3, rooms_group: '3', is_promo: true, availability: 'available',
    }],
  });
});

test('ecommerce: without the attribute, or with "false", nothing changes', () => {
  [{}, { ecommerce: 'false' }, { ecommerce: 'off' }].forEach((cfg) => {
    const dl = openRow(cfg, FULL).dl();
    assert.equal(dl.length, 1);
    assert.equal(dl[0].event, 'select_item');
    assert.equal('ecommerce_follows' in dl[0], false);
    assert.equal('ecommerce' in dl[0], false);
  });
});

test('ecommerce: a plain tab, the default-open and a disabled group send no object', () => {
  const env = createEnvironment(ON);
  const item = node({ 'd2-cms-item': '', 'd2-cms-field-name': 'A1' });
  env.emit('tabs:change', { group: 'g', tab: 'g-1', panel: node({}, item), initial: true });
  env.emit('tabs:change', { group: 'view', tab: 'grid', panel: node({}), initial: false });
  assert.deepEqual(env.dl(), [{ event: 'select_item', item_list_id: 'view', item_list_name: 'view', item_id: 'grid' }]);
  assert.deepEqual(openRow({ ecommerce: '', disable: 'tabs' }, FULL).dl(), []);
});

test('ecommerce: a sent unit is cleared before the next select_item, of a row, a plain tab or a hidden unit', () => {
  const RESET = { ecommerce: null, ecommerce_follows: null };
  const env = createEnvironment(ON);
  const open = (f) => {
    const item = f && node(Object.assign({ 'd2-cms-item': '' }, f));
    env.emit('tabs:change', { group: 'g', tab: 't', panel: node({}, item), initial: false });
  };
  const names = () => env.dl().map((e) => e.event || 'reset');
  open(null);
  assert.deepEqual(names(), ['select_item'], 'nothing to clear yet');
  open({ 'd2-cms-field-name': 'A1' });
  open({ 'd2-cms-field-name': 'A2' });
  open(null);
  open(null);
  open({ 'd2-cms-field-name': 'A3' });
  open({ 'd2-cms-field-name': 'A4', 'd2-cms-field-type': 'hidden' });
  const unitPushes = ['select_item', 'reset', 'd2_view_item'];
  assert.deepEqual(names(), ['select_item', ...unitPushes, 'reset', ...unitPushes, 'reset', 'select_item',
    'select_item', ...unitPushes, 'reset', 'select_item']);
  env.dl().filter((e) => !e.event).forEach((e) => assert.deepEqual(e, RESET));
});

test('ecommerce: a dataLayer that throws does not stop the other listeners', () => {
  const env = createEnvironment(ON);
  env.window.dataLayer.push = () => { throw new Error('page script'); };
  const item = node({ 'd2-cms-item': '', 'd2-cms-field-name': 'A1' });
  assert.doesNotThrow(() => env.emit('tabs:change', { group: 'g', tab: 't', panel: node({}, item), initial: false }));
});

test('ecommerce: empty and unknown fields stay out of the object, unknown ones stay flat', () => {
  const env = openRow(ON, { name: 'A1', price: '', status: 'W budowie', building: 'B', balcony_area: '8 m²' });
  assert.deepEqual(unitOf(env), { item_id: 'A1', item_name: 'A1', item_list_name: 'lokale' });
  assert.equal(env.dl()[2].item_building, 'B');
  assert.equal(env.dl()[2].item_status, 'W budowie');
});

test('ecommerce: prices and measures are read from formatted text, ambiguous text is left out', () => {
  const price = (v) => unit({ price: v }).price;
  assert.equal(price('1\u00a0150\u202f000 zł'), 1150000);
  assert.equal(price('1.250.000,00 PLN'), 1250000);
  assert.equal(price('1.250.000 zł'), 1250000);
  assert.equal(price('1,250,000.50'), 1250000.5);
  assert.equal(price('450.000 zł'), 450000);
  assert.equal(price('4 500,50 zł'), 4500.5);
  assert.equal(price('1250000,-'), 1250000);
  assert.equal(price('Cena: 689 000 zł'), 689000);
  assert.equal(price('8 552 zł / miesiąc netto'), 8552);
  assert.equal(price('12 500 zł/m² do negocjacji'), undefined, 'when in doubt, no price');
  assert.equal(price('Lokal dodatkowy 45 000 zł'), 45000, '"do" inside a word is not a range');
  ['od 500 000 do 600 000 zł', '500 000 - 600 000', 'Zapytaj o cenę', '-', 'od 500 000 zł', 'Od\u00a0500 000 zł',
    '1,2 mln zł', '850 tys. zł', '850k', '120 000 €', '120 000 EUR', '$ 120 000', '0', '0 zł', '-5'].forEach((v) =>
    assert.equal(price(v), undefined, v));
  ['850 k', '850\u00a0k zł', '850 K', '1.2M', '1,2 M zł', '1.2m', '1.2 bn', '1,2 mil.', '1.2 million', '2 miliony zł',
    '4 500 000 Kč', '4 500 000 kc', '120 000 UAH', '120 000 ₴', '120 000 грн', '120 000 SEK', '120 000 RON'].forEach((v) =>
    assert.equal(price(v), undefined, v));
  ['120 000 Ft', '120 000 kr', '120 000 kr.', '120 000 lei', '120 000 лв', '120 000 BGN', '120 000 TRY', '120 000 AED',
    '120 000 CAD', '120 000 AUD', 'CAD 120 000', 'kr 120 000', '₺120 000', '120 000 XYZ', '120 000 ₿ abc', '1.2 m.', '850 m',
    '1,2mln', '850tys.', '1,2 mio', '2 miliardy zł'].forEach((v) => assert.equal(price(v), undefined, v));
  ['Dom Familijny: 12 500 zł', 'Widok 12 500 zł', 'Eldorado 12 500 zł', 'Oferta premiowa 12 500 zł', 'Lokal artystyczny 12 500 zł', 'Europejska: 12 500 PLN',
    '12 500 zł m. Gdynia', '12500zł', '12 500 PLN brutto', '12 500 /m²', '12 500 zł*', '12 500 + VAT', '12 500 (z VAT)', '12 500 w tym VAT', '12 500 bez VAT', '12 500 VAT'].forEach((v) =>
    assert.equal(price(v), 12500, v));
  assert.equal(price('689 000 zł, 3 piętro'), undefined, 'two numbers');
  ['12 500 zł/m2', '12 500 zł / m²', '12 500 zł/mkw', '12 500 PLN/m2', '12 500 zł miesięcznie', '12 500 za metr',
    'Strona A: 12 500 zł', '12 500 brutto', '12 500 złotych', '12500 koszt całkowity'].forEach((v) =>
    assert.equal(price(v), 12500, v));
  ['price-net', 'price-m2', 'price-net-m2'].forEach((k) => {
    const u = unit({ [k]: '1,2 mln' });
    assert.deepEqual(Object.keys(u), ['item_id', 'item_name', 'item_list_name'], k);
  });

  assert.equal(unit({ area: '52.300 m²' }).area, 52.3, 'a lone dot in an area is a decimal');
  assert.equal(unit({ area: '52 m2' }).area, 52, 'the 2 of m2 is not a digit of the area');
  assert.equal(unit({ sqm: '41,5' }).area, 41.5);
  assert.equal(unit({ floor: '0' }).floor, 0, 'ground floor is not an empty value');
  assert.equal(unit({ floor: '-1' }).floor, -1);
  assert.equal(unit({ floor: '\u22121' }).floor, -1);
  assert.equal(unit({ floor: 'Parter' }).floor, undefined);
});

test('ecommerce: rooms_group is counted from rooms', () => {
  const group = (v) => unit({ rooms: v }).rooms_group;
  assert.deepEqual(['1', '2', '3', '4', '5', '7', '5+'].map(group), ['1', '2', '3', '4', '5+', '5+', '5+']);
  ['0', '2,5', '2+1', 'studio', ''].forEach((v) => assert.equal(group(v), undefined, v));
});

test('ecommerce: status words translate to availability, anything else is left out', () => {
  const words = {
    'Dostępne': 'available', wolne: 'available', 'ZAREZERWOWANE': 'reserved', Rezerwacja: 'reserved',
    Sprzedane: 'sold', available: 'available', PROMOCJA: 'available', 'Wkrótce': undefined,
  };
  Object.keys(words).forEach((w) => assert.equal(unit({ status: w }).availability, words[w], w));
});

test('ecommerce: is_promo comes from promo-active, then from a PROMOCJA status', () => {
  const promo = (f, nested) => unit(f, {}, {}, nested).is_promo;
  ['true', '1', 'Tak', 'yes'].forEach((v) => assert.equal(promo({ 'promo-active': v }), true, v));
  ['false', '0', 'nie', 'No'].forEach((v) => assert.equal(promo({ 'promo-active': v }), false, v));
  assert.equal(promo({}), undefined, 'not marked up, not claimed');
  assert.equal(promo({ status: 'PROMOCJA' }), true);
  assert.equal(promo({ status: 'PROMOCJA', 'promo-active': 'false' }), false, 'the field wins');
  const badge = (cls) => [{ attrs: { 'd2-cms-field': 'promo-active', class: cls }, text: 'true' }];
  assert.equal(promo({}, badge('badge')), true);
  assert.equal(promo({}, badge('badge w-condition-invisible')), false, 'hidden by a Webflow condition');
});

test('ecommerce: category is a dictionary value from the field, the list, then the page', () => {
  const cat = (type, listCat, pageCat) => unit(type ? { type } : {}, { category: pageCat },
    listCat ? { 'd2-datalayer-category': listCat } : {}).item_category;
  assert.equal(cat('commercial', 'apartment', 'office'), 'commercial');
  assert.equal(cat('Mieszkanie', 'apartment', 'office'), 'apartment', 'page text is not a dictionary value');
  assert.equal(cat(null, null, 'office'), 'office');
  assert.equal(cat('Mieszkanie', null, undefined), undefined);

  const warnings = [];
  const orig = console.warn;
  console.warn = (m) => warnings.push(String(m));
  try { assert.equal(cat(null, 'mieszkania', undefined), undefined); } finally { console.warn = orig; }
  assert.equal(warnings.length, 1);
  assert.ok(warnings[0].includes('d2-datalayer-category'));
});

test('ecommerce: brand is the field, the list, then the page', () => {
  const brand = (f, l, p) => unit(f, { brand: p }, l).item_brand;
  assert.equal(brand({ investment: 'Pole' }, { 'd2-datalayer-brand': 'Lista' }, 'Strona'), 'Pole');
  assert.equal(brand({}, { 'data-d2-datalayer-brand': 'Lista' }, 'Strona'), 'Lista');
  assert.equal(brand({}, {}, 'Strona'), 'Strona');
  assert.equal(brand({}, {}, undefined), undefined);
});

test('ecommerce: an unpublished unit keeps the plain select_item only', () => {
  [{ name: 'A1', type: 'hidden' }, { name: 'A1', status: 'Hidden' }].forEach((f) => {
    const dl = openRow(ON, f).dl();
    assert.equal(dl.length, 1);
    assert.equal(dl[0].event, 'select_item');
    assert.equal('ecommerce_follows' in dl[0], false, 'no marker: GTM must not wait for an object');
  });
});
