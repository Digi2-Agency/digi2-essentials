const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const modulePath = path.join(__dirname, '..', 'webflow-scripts', 'modules', 'forms.js');

function createElement(tagName, attrs) {
  const classes = new Set();
  const el = {
    tagName: tagName.toUpperCase(),
    attributes: Object.assign({}, attrs || {}),
    children: [],
    parentNode: null,
    parentElement: null,
    style: {},
    textContent: '',
    value: '',
    checked: false,
    indeterminate: false,
    type: attrs && attrs.type ? attrs.type : '',
    name: attrs && attrs.name ? attrs.name : '',
    _listeners: {},
    classList: {
      add(name) { classes.add(name); },
      remove(name) { classes.delete(name); },
      contains(name) { return classes.has(name); },
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null;
    },
    setAttribute(name, value) {
      this.attributes[name] = String(value);
      if (name === 'type') this.type = String(value);
      if (name === 'name') this.name = String(value);
    },
    removeAttribute(name) {
      delete this.attributes[name];
    },
    hasAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attributes, name);
    },
    addEventListener(type, fn) {
      this._listeners[type] = this._listeners[type] || [];
      this._listeners[type].push(fn);
    },
    removeEventListener(type, fn) {
      if (!this._listeners[type]) return;
      this._listeners[type] = this._listeners[type].filter((entry) => entry !== fn);
    },
    dispatchEvent(event) {
      event.target = event.target || this;
      const handlers = this._listeners[event.type] || [];
      handlers.slice().forEach((fn) => fn(event));
      if (event.bubbles && this.parentNode && this.parentNode.dispatchEvent) {
        this.parentNode.dispatchEvent(event);
      }
      return true;
    },
    appendChild(child) {
      child.parentNode = this;
      child.parentElement = this;
      this.children.push(child);
      return child;
    },
    insertBefore(child, ref) {
      child.parentNode = this;
      child.parentElement = this;
      const index = this.children.indexOf(ref);
      if (index === -1) this.children.push(child);
      else this.children.splice(index, 0, child);
      return child;
    },
    removeChild(child) {
      this.children = this.children.filter((entry) => entry !== child);
      child.parentNode = null;
      child.parentElement = null;
      return child;
    },
    closest(selector) {
      let current = this;
      while (current) {
        if (matches(current, selector)) return current;
        current = current.parentElement;
      }
      return null;
    },
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    },
    querySelectorAll(selector) {
      const results = [];
      function walk(node) {
        node.children.forEach((child) => {
          if (matches(child, selector)) results.push(child);
          walk(child);
        });
      }
      walk(this);
      return results;
    },
  };

  return el;
}

function matches(node, selector) {
  if (!node || !selector) return false;

  if (selector.indexOf(',') !== -1) {
    return selector.split(',').some((part) => matches(node, part.trim()));
  }

  if (selector.startsWith('.')) return node.classList.contains(selector.slice(1));
  if (selector === 'input[type="hidden"]') return node.tagName === 'INPUT' && node.type === 'hidden';
  if (selector === '[d2-form-reset]') return node.hasAttribute('d2-form-reset');
  if (selector === '[data-d2-form-reset]') return node.hasAttribute('data-d2-form-reset');
  if (selector === 'form') return node.tagName === 'FORM';
  if (selector === 'button[type="submit"]') return node.tagName === 'BUTTON' && node.getAttribute('type') === 'submit';
  if (selector === 'label') return node.tagName === 'LABEL';
  if (selector === '[d2-form]') return node.hasAttribute('d2-form');
  if (selector === '[data-d2-form]') return node.hasAttribute('data-d2-form');
  if (selector === '[d2-consent-master]') return node.hasAttribute('d2-consent-master');
  if (selector === '[d2-consent-item]') return node.hasAttribute('d2-consent-item');
  if (selector === 'input') return node.tagName === 'INPUT';
  if (selector === 'input, textarea, select') {
    return node.tagName === 'INPUT' || node.tagName === 'TEXTAREA' || node.tagName === 'SELECT';
  }

  let match = selector.match(/^\[d2-form="([^"]+)"\]$/);
  if (match) return node.getAttribute('d2-form') === match[1];

  match = selector.match(/^\[data-d2-form="([^"]+)"\]$/);
  if (match) return node.getAttribute('data-d2-form') === match[1];

  match = selector.match(/^input\[name="([^"]+)"\]$/);
  if (match) return node.tagName === 'INPUT' && node.name === match[1];

  match = selector.match(/^\[name="([^"]+)"\]$/);
  if (match) return node.name === match[1];

  match = selector.match(/^\[d2-consent-item="([^"]+)"\]$/);
  if (match) return node.getAttribute('d2-consent-item') === match[1];

  match = selector.match(/^\[d2-consent-master="([^"]+)"\]$/);
  if (match) return node.getAttribute('d2-consent-master') === match[1];

  // Generic attribute selectors — [attr] and [attr="value"].
  match = selector.match(/^\[([\w-]+)="([^"]*)"\]$/);
  if (match) return node.getAttribute(match[1]) === match[2];

  match = selector.match(/^\[([\w-]+)\]$/);
  if (match) return node.hasAttribute(match[1]);

  return false;
}

function createEnvironment(opts) {
  opts = opts || {};
  const body = createElement('body');
  const head = createElement('head');
  const wrapper = createElement('div', { 'd2-form': 'contact' });
  const form = createElement('form');
  const master = createElement('input', { type: 'checkbox', 'd2-consent-master': 'contact' });
  const gdpr = createElement('input', { type: 'checkbox', name: 'CONSENT_GDPR', 'd2-consent-item': 'contact' });
  const email = createElement('input', { type: 'checkbox', name: 'CONSENT_EMAIL', 'd2-consent-item': 'contact' });
  const phone = createElement('input', { type: 'checkbox', name: 'CONSENT_PHONE', 'd2-consent-item': 'contact' });

  form.appendChild(master);
  form.appendChild(gdpr);
  form.appendChild(email);
  form.appendChild(phone);
  wrapper.appendChild(form);
  body.appendChild(wrapper);

  const document = {
    body,
    head,
    title: '',
    referrer: '',
    createElement(tagName) {
      return createElement(tagName);
    },
    querySelector(selector) {
      if (selector === '[d2-form="contact"]') return wrapper;
      return body.querySelector(selector);
    },
    querySelectorAll(selector) {
      return body.querySelectorAll(selector);
    },
  };

  const window = {
    digi2: {
      log() {},
    },
    location: { search: '', href: 'https://example.com/contact' },
  };

  return {
    context: vm.createContext({
      window,
      document,
      console,
      Event,
      setTimeout,
      URLSearchParams,
      URL,
      getComputedStyle: () => ({ display: opts.computedDisplay || '', visibility: '', opacity: '1' }),
      fetch: () => Promise.resolve({ json: () => Promise.resolve({}) }),
    }),
    window,
    master,
    gdpr,
    email,
    phone,
  };
}

function createWebflowCheckbox(input) {
  const label = createElement('label');
  const visual = createElement('div');
  visual.classList.add('w-checkbox-input');
  label.appendChild(visual);
  label.appendChild(input);
  return { label, visual };
}

function createWebflowEnvironment() {
  const env = createEnvironment();
  const form = env.master.parentElement;
  form.children = [];

  const masterWrap = createWebflowCheckbox(env.master);
  const gdprWrap = createWebflowCheckbox(env.gdpr);
  const emailWrap = createWebflowCheckbox(env.email);
  const phoneWrap = createWebflowCheckbox(env.phone);

  form.appendChild(masterWrap.label);
  form.appendChild(gdprWrap.label);
  form.appendChild(emailWrap.label);
  form.appendChild(phoneWrap.label);

  return Object.assign(env, {
    masterVisual: masterWrap.visual,
    gdprVisual: gdprWrap.visual,
    emailVisual: emailWrap.visual,
    phoneVisual: phoneWrap.visual,
  });
}

function loadFormsModule(env) {
  const code = fs.readFileSync(modulePath, 'utf8');
  vm.runInContext(code, env.context, { filename: modulePath });
}

function change(input) {
  input.dispatchEvent({ type: 'change', bubbles: true });
}

function createForm(env) {
  return env.window.digi2.forms.create('contact', {
    utmTracking: false,
    clickIdTracking: false,
    gaClientId: false,
    pageMeta: false,
    autoValidation: false,
  });
}

function tick() {
  return new Promise((resolve) => setTimeout(resolve, 5));
}

test('consent master checkbox toggles all consent items in the same group', () => {
  const env = createEnvironment();
  loadFormsModule(env);
  createForm(env);

  env.master.checked = true;
  change(env.master);

  assert.equal(env.gdpr.checked, true);
  assert.equal(env.email.checked, true);
  assert.equal(env.phone.checked, true);
  assert.equal(env.master.indeterminate, false);

  env.master.checked = false;
  change(env.master);

  assert.equal(env.gdpr.checked, false);
  assert.equal(env.email.checked, false);
  assert.equal(env.phone.checked, false);
});

test('consent items update master checked and indeterminate state', () => {
  const env = createEnvironment();
  loadFormsModule(env);
  createForm(env);

  env.gdpr.checked = true;
  change(env.gdpr);

  assert.equal(env.master.checked, false);
  assert.equal(env.master.indeterminate, true);

  env.email.checked = true;
  change(env.email);
  env.phone.checked = true;
  change(env.phone);

  assert.equal(env.master.checked, true);
  assert.equal(env.master.indeterminate, false);

  env.email.checked = false;
  change(env.email);

  assert.equal(env.master.checked, false);
  assert.equal(env.master.indeterminate, true);
});

test('consent master syncs Webflow custom checkbox checked classes', () => {
  const env = createWebflowEnvironment();
  loadFormsModule(env);
  createForm(env);

  env.master.checked = true;
  change(env.master);

  assert.equal(env.gdpr.checked, true);
  assert.equal(env.gdprVisual.classList.contains('w--redirected-checked'), true);
  assert.equal(env.emailVisual.classList.contains('w--redirected-checked'), true);
  assert.equal(env.phoneVisual.classList.contains('w--redirected-checked'), true);

  env.email.checked = false;
  change(env.email);

  assert.equal(env.master.checked, false);
  assert.equal(env.master.indeterminate, true);
  assert.equal(env.masterVisual.classList.contains('w--redirected-checked'), false);
  assert.equal(env.masterVisual.classList.contains('d2-consent-indeterminate'), true);
});

test('consent masters auto initialize without digi2.forms.create', () => {
  const env = createWebflowEnvironment();
  loadFormsModule(env);

  env.master.checked = true;
  change(env.master);

  assert.equal(env.gdpr.checked, true);
  assert.equal(env.email.checked, true);
  assert.equal(env.phone.checked, true);
  assert.equal(env.gdprVisual.classList.contains('w--redirected-checked'), true);
});

test('consent master re-checks state after delayed Webflow checkbox updates', async () => {
  const env = createWebflowEnvironment();
  loadFormsModule(env);

  env.master.addEventListener('change', () => {
    env.master.checked = true;
  });
  change(env.master);

  await tick();

  assert.equal(env.gdpr.checked, true);
  assert.equal(env.email.checked, true);
  assert.equal(env.phone.checked, true);
  assert.equal(env.gdprVisual.classList.contains('w--redirected-checked'), true);
});

test('consent master does not dispatch child change events that Webflow can invert', async () => {
  const env = createWebflowEnvironment();
  loadFormsModule(env);

  [env.gdpr, env.email, env.phone].forEach((item) => {
    item.addEventListener('change', () => {
      item.checked = !item.checked;
    });
  });

  env.master.checked = true;
  change(env.master);
  await tick();

  assert.equal(env.master.checked, true);
  assert.equal(env.gdpr.checked, true);
  assert.equal(env.email.checked, true);
  assert.equal(env.phone.checked, true);
});

test('checkbox validation error clears when checkbox changes', () => {
  const env = createWebflowEnvironment();
  loadFormsModule(env);

  env.window.digi2.forms.create('contact', {
    utmTracking: false,
    clickIdTracking: false,
    gaClientId: false,
    pageMeta: false,
    autoValidation: false,
    validation: {
      CONSENT_GDPR: { required: true },
    },
    inputOnError: { borderColor: '#cc3300' },
    inputOnValid: { borderColor: '' },
  });

  const form = env.master.closest('form');
  form.dispatchEvent({
    type: 'submit',
    preventDefault() {},
    stopImmediatePropagation() {},
  });

  assert.equal(env.gdpr.parentElement.classList.contains('d2-error'), true);

  env.gdpr.checked = true;
  change(env.gdpr);

  assert.equal(env.gdpr.parentElement.classList.contains('d2-error'), false);
  assert.equal(env.gdpr.parentElement.getAttribute('d2-error'), null);
});

test('createAll binds wrappers using the data-d2-form fallback and injects UTM', () => {
  const body = createElement('body');
  const head = createElement('head');
  const wrapper = createElement('div', { 'data-d2-form': 'contact-form' });
  const form = createElement('form');
  wrapper.appendChild(form);
  body.appendChild(wrapper);

  const document = {
    body,
    head,
    title: '',
    referrer: '',
    cookie: '',
    createElement(tagName) { return createElement(tagName); },
    querySelector(selector) { return body.querySelector(selector); },
    querySelectorAll(selector) { return body.querySelectorAll(selector); },
  };

  const window = {
    digi2: { log() {} },
    location: { search: '?utm_source=newsletter', href: 'https://example.com/contact' },
  };

  const context = vm.createContext({
    window, document, console, Event, setTimeout, URLSearchParams, URL,
    getComputedStyle: () => ({ display: '', visibility: '', opacity: '1' }),
    fetch: () => Promise.resolve({ json: () => Promise.resolve({}) }),
  });

  vm.runInContext(fs.readFileSync(modulePath, 'utf8'), context, { filename: modulePath });

  const created = window.digi2.forms.createAll('contact-form', {
    utmTracking: true,
    clickIdTracking: false,
    gaClientId: false,
    pageMeta: false,
    autoValidation: false,
  });

  assert.equal(created.length, 1);
  const utm = form.querySelector('input[name="UTM_SOURCE"]');
  assert.ok(utm, 'UTM_SOURCE hidden input should be injected');
  assert.equal(utm.value, 'newsletter');
});

test('captureFrom copies d2-form-data values into the form as fields', () => {
  const env = createEnvironment();
  loadFormsModule(env);
  createForm(env);

  const container = createElement('div', { 'd2-form-data-product': 'Pro plan', 'd2-form-data-plan': 'annual' });
  const button = createElement('button', { 'd2-show-popup': 'lead' });
  container.appendChild(button);

  env.window.digi2.forms.captureFrom(button);

  const form = env.master.parentElement;
  const product = form.querySelector('input[name="product"]');
  const plan = form.querySelector('input[name="plan"]');
  assert.ok(product, 'product field injected');
  assert.equal(product.value, 'Pro plan');
  assert.equal(plan.value, 'annual');
});

test('d2-form-data respects target and prefix', () => {
  const env = createEnvironment();
  loadFormsModule(env);
  createForm(env);

  const container = createElement('div', {
    'd2-form-data-product': 'Pro',
    'd2-form-data-target': 'contact',
    'd2-form-data-prefix': 'p_',
  });
  const button = createElement('button', {});
  container.appendChild(button);

  env.window.digi2.forms.captureFrom(button);

  const form = env.master.parentElement;
  assert.equal(form.querySelector('input[name="p_product"]').value, 'Pro');
});

test('captureFrom reads the data-d2-form-data- variant', () => {
  const env = createEnvironment();
  loadFormsModule(env);
  createForm(env);

  const container = createElement('div', { 'data-d2-form-data-product': 'Starter' });
  const button = createElement('button', {});
  container.appendChild(button);

  env.window.digi2.forms.captureFrom(button);

  const form = env.master.parentElement;
  assert.equal(form.querySelector('input[name="product"]').value, 'Starter');
});

test('captureFrom updates an existing field instead of duplicating it', () => {
  const env = createEnvironment();
  loadFormsModule(env);
  createForm(env);

  const c1 = createElement('div', { 'd2-form-data-product': 'A' });
  const c2 = createElement('div', { 'd2-form-data-product': 'B' });
  c1.appendChild(createElement('button', {}));
  c2.appendChild(createElement('button', {}));

  env.window.digi2.forms.captureFrom(c1.children[0]);
  env.window.digi2.forms.captureFrom(c2.children[0]);

  const form = env.master.parentElement;
  const fields = form.querySelectorAll('input[name="product"]');
  assert.equal(fields.length, 1, 'no duplicate field');
  assert.equal(fields[0].value, 'B', 'value updated to the latest click');
});

test('d2-form-success / d2-form-error toggle with field validity', () => {
  const env = createEnvironment();
  loadFormsModule(env);

  const form = env.master.parentElement;
  const wrap = createElement('div', {});
  const input = createElement('input', { type: 'text', name: 'EMAIL' });
  const success = createElement('div', { 'd2-form-success': '' });
  success.style.display = 'none';
  wrap.appendChild(input);
  wrap.appendChild(success);
  form.appendChild(wrap);

  env.window.digi2.forms.create('contact', {
    utmTracking: false,
    clickIdTracking: false,
    gaClientId: false,
    pageMeta: false,
    autoValidation: false,
    validation: { EMAIL: { required: true, email: true } },
  });

  const error = createElement('div', { 'd2-form-error': '' });
  error.style.display = 'none';
  wrap.appendChild(error);

  const blur = (el) => el.dispatchEvent({ type: 'focusout', bubbles: true });

  // Invalid value → success hidden, error shown
  input.value = 'nope';
  blur(input);
  assert.equal(success.style.display, 'none');
  assert.notEqual(error.style.display, 'none');

  // Valid value → success shown, error hidden
  input.value = 'a@b.com';
  blur(input);
  assert.notEqual(success.style.display, 'none');
  assert.equal(error.style.display, 'none');

  // Cleared (required → invalid) → success hidden, error shown
  input.value = '';
  blur(input);
  assert.equal(success.style.display, 'none');
  assert.notEqual(error.style.display, 'none');
});

test('state element hidden by CSS display:none is forced visible on show', () => {
  const env = createEnvironment({ computedDisplay: 'none' }); // simulate .icon{display:none}
  loadFormsModule(env);

  const form = env.master.parentElement;
  const wrap = createElement('div', {});
  const input = createElement('input', { type: 'text', name: 'EMAIL' });
  const success = createElement('div', { 'd2-form-success': '' });
  success.style.display = 'none';
  wrap.appendChild(input);
  wrap.appendChild(success);
  form.appendChild(wrap);

  env.window.digi2.forms.create('contact', {
    utmTracking: false, clickIdTracking: false, gaClientId: false, pageMeta: false,
    autoValidation: false,
    validation: { EMAIL: { required: true, email: true } },
  });

  input.value = 'a@b.com';
  input.dispatchEvent({ type: 'focusout', bubbles: true });

  // '' would be a no-op against CSS display:none → module must force a value
  assert.equal(success.style.display, 'inline-flex');
});

test('phone input filter keeps spaces and + but strips letters', () => {
  const env = createEnvironment();
  loadFormsModule(env);

  const form = env.master.parentElement;
  const input = createElement('input', { type: 'tel', name: 'PHONE' });
  form.appendChild(input);

  env.window.digi2.forms.create('contact', {
    utmTracking: false, clickIdTracking: false, gaClientId: false, pageMeta: false,
    autoValidation: false,
    validation: { PHONE: { required: true, phone: true } },
  });

  input.value = '+48 123 abc 456';
  input.dispatchEvent({ type: 'input', bubbles: true });

  assert.equal(input.value, '+48 123  456'); // letters stripped, spaces + plus kept
});

test('forms.setField sets a field on a registered form', () => {
  const env = createEnvironment();
  loadFormsModule(env);
  createForm(env);

  env.window.digi2.forms.setField('contact', 'source', 'pricing-page');

  const form = env.master.parentElement;
  assert.equal(form.querySelector('input[name="source"]').value, 'pricing-page');
});

test('liveRevalidate clears a field error while typing, without blur', () => {
  const env = createEnvironment();
  loadFormsModule(env);

  const form = env.master.closest('form');
  const name = createElement('input', { type: 'text', name: 'NAME' });
  form.appendChild(name);

  env.window.digi2.forms.create('contact', {
    utmTracking: false,
    clickIdTracking: false,
    gaClientId: false,
    pageMeta: false,
    autoValidation: false,
    validation: { NAME: { required: true, minLength: 2 } },
  });

  // blur na pustym polu → błąd
  name.dispatchEvent({ type: 'focusout', bubbles: true });
  assert.equal(name.classList.contains('d2-error'), true);

  // za krótka wartość wpisana bez blura → błąd zostaje
  name.value = 'J';
  name.dispatchEvent({ type: 'input', bubbles: true });
  assert.equal(name.classList.contains('d2-error'), true);

  // poprawna wartość → błąd znika od razu, bez focusout
  name.value = 'Jan';
  name.dispatchEvent({ type: 'input', bubbles: true });
  assert.equal(name.classList.contains('d2-error'), false);
  assert.equal(name.getAttribute('d2-error'), null);
});

test('liveRevalidate does not flag a fresh field mid-typing', () => {
  const env = createEnvironment();
  loadFormsModule(env);

  const form = env.master.closest('form');
  const name = createElement('input', { type: 'text', name: 'NAME' });
  form.appendChild(name);

  env.window.digi2.forms.create('contact', {
    utmTracking: false,
    clickIdTracking: false,
    gaClientId: false,
    pageMeta: false,
    autoValidation: false,
    validation: { NAME: { required: true, minLength: 2 } },
  });

  // pole nigdy nie było oznaczone jako błędne — wpisywanie
  // niepełnej wartości nie może wywołać komunikatu
  name.value = 'J';
  name.dispatchEvent({ type: 'input', bubbles: true });
  assert.equal(name.classList.contains('d2-error'), false);
});

test('autoValidation gives MESSAGE no minimum length — any non-empty text passes', () => {
  const env = createEnvironment();
  loadFormsModule(env);

  const form = env.master.closest('form');
  const message = createElement('textarea', { name: 'MESSAGE' });
  form.appendChild(message);

  env.window.digi2.forms.create('contact', {
    utmTracking: false,
    clickIdTracking: false,
    gaClientId: false,
    pageMeta: false,
  });

  // krótka wiadomość jest OK — domyślniki nie mogą narzucać minLength
  message.value = 'Cześć';
  message.dispatchEvent({ type: 'focusout', bubbles: true });
  assert.equal(message.classList.contains('d2-error'), false);

  // pusta nadal łapie się na required
  message.value = '';
  message.dispatchEvent({ type: 'focusout', bubbles: true });
  assert.equal(message.classList.contains('d2-error'), true);
  assert.equal(message.getAttribute('d2-error'), 'required');
});

// ---------------------------------------------------------------------------
// Auto-reset after a Webflow success
// ---------------------------------------------------------------------------

// Minimal .w-form markup plus the machinery the feature needs: a controllable
// MutationObserver (fired manually) and captured timers.
function createResetEnvironment({ resetAttr, doneVisibleOnLoad } = {}) {
  const body = createElement('body');
  const wrapperAttrs = { class: 'w-form' };
  if (resetAttr !== undefined) wrapperAttrs['d2-form-reset'] = resetAttr;
  const wrapper = createElement('div', wrapperAttrs);
  wrapper.classList.add('w-form');

  const form = createElement('form');
  const name = createElement('input', { type: 'text', name: 'NAME' });
  const utm = createElement('input', { type: 'hidden', name: 'UTM_SOURCE' });
  utm.value = 'google';                 // injected by the module at init, not by markup
  name.value = 'Anna';
  form.reset = function () {
    // Browsers restore DOM defaults: markup has no value attributes here.
    [name, utm].forEach((el) => { el.value = ''; });
  };
  form.appendChild(name);
  form.appendChild(utm);

  const done = createElement('div', { class: 'w-form-done' });
  done.classList.add('w-form-done');
  const fail = createElement('div', { class: 'w-form-fail' });
  fail.classList.add('w-form-fail');

  wrapper.appendChild(form);
  wrapper.appendChild(done);
  wrapper.appendChild(fail);
  body.appendChild(wrapper);

  const observers = [];
  const timers = [];
  const document = {
    body,
    head: createElement('head'),
    title: '',
    referrer: '',
    readyState: 'complete',
    createElement,
    querySelector(sel) { return body.querySelector(sel); },
    querySelectorAll(sel) { return body.querySelectorAll(sel); },
    addEventListener() {},
  };

  const context = vm.createContext({
    window: { digi2: { log() {} }, location: { search: '', href: 'https://example.com/' } },
    document,
    console,
    Event,
    URLSearchParams,
    getComputedStyle: () => ({ display: 'none', visibility: '', opacity: '1' }),
    fetch: () => Promise.resolve({ json: () => Promise.resolve({}) }),
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length - 1; },
    clearTimeout: (id) => { if (timers[id]) timers[id].cancelled = true; },
    MutationObserver: class {
      constructor(cb) { this.cb = cb; observers.push(this); }
      observe() {}
      disconnect() {}
    },
  });

  // A .w-form-done left visible in the Designer is on screen before the module
  // ever runs — the state it must not mistake for a fresh submission.
  if (doneVisibleOnLoad) done.style.display = 'block';

  vm.runInContext(fs.readFileSync(modulePath, 'utf8'), context, { filename: modulePath });

  return {
    context, wrapper, form, done, fail, name, utm, observers, timers,
    digi2: context.window.digi2,
    // Webflow's success: hide the form, show the done state, then notify.
    succeed() {
      form.style.display = 'none';
      done.style.display = 'block';
      observers.forEach((o) => o.cb([]));
    },
    failSubmit() {
      fail.style.display = 'block';
      observers.forEach((o) => o.cb([]));
    },
    fireTimer() {
      const due = timers.filter((t) => !t.fired && !t.cancelled).pop();
      if (!due) return false;
      due.fired = true;
      due.fn();
      return true;
    },
  };
}

test('d2-form-reset restores the form after Webflow shows its success state', () => {
  const env = createResetEnvironment({ resetAttr: '30' });

  env.succeed();
  assert.equal(env.timers.filter((t) => t.ms === 30000).length, 1, 'a 30 s timer is armed');
  assert.equal(env.form.style.display, 'none', 'still in the success state before it fires');

  env.fireTimer();

  assert.equal(env.form.style.display, '', 'the form is back');
  assert.equal(env.done.style.display, 'none', 'the thank-you is gone');
  assert.equal(env.name.value, '', 'typed fields are cleared');
  assert.equal(env.utm.value, 'google', 'tracking fields survive the reset');
});

test('a bare d2-form-reset defaults to 30 s', () => {
  const env = createResetEnvironment({ resetAttr: '' });
  env.succeed();
  assert.equal(env.timers.filter((t) => t.ms === 30000).length, 1);
});

test('an error state only clears its message — what the visitor typed stays', () => {
  const env = createResetEnvironment({ resetAttr: '10' });

  env.failSubmit();
  env.fireTimer();

  assert.equal(env.fail.style.display, 'none', 'the error message is cleared');
  assert.equal(env.name.value, 'Anna', 'the field is untouched — retyping would be cruel');
});

test('digi2.forms.autoReset() arms every .w-form without an attribute', () => {
  const env = createResetEnvironment();          // no attribute at all
  env.succeed();
  assert.equal(env.timers.length, 0, 'nothing armed on its own');

  const n = env.digi2.forms.autoReset(15);
  assert.equal(n, 1, 'one form armed');

  env.succeed();
  assert.equal(env.timers.filter((t) => t.ms === 15000).length, 1);
  env.fireTimer();
  assert.equal(env.form.style.display, '', 'restored');
});

test('digi2.forms.restore() puts a form back immediately', () => {
  const env = createResetEnvironment();
  env.succeed();
  assert.equal(env.digi2.forms.restore(env.form), true);
  assert.equal(env.form.style.display, '');
  assert.equal(env.done.style.display, 'none');
  assert.equal(env.utm.value, 'google');
});

test('autoReset accepts the .w-form itself as the root, not just an ancestor', () => {
  const env = createResetEnvironment();
  const n = env.digi2.forms.autoReset(5, env.wrapper);   // the wrapper IS the .w-form
  assert.equal(n, 1, 'passing the form wrapper directly arms it');

  env.succeed();
  assert.equal(env.timers.filter((t) => t.ms === 5000).length, 1);
});

test('autofilled fields are painted in the field own colour, not the parent one', () => {
  const env = createEnvironment();
  loadFormsModule(env);

  const style = env.context.document.head.children.find((c) => c.hasAttribute('d2-form-autofill-styles'));
  assert.ok(style, 'styles injected on boot, without needing create()');

  const css = style.textContent;
  assert.ok(css.includes('-webkit-text-fill-color:currentColor !important'),
    'currentColor — inherit would take a differently coloured wrapper');
  assert.ok(css.includes('caret-color:currentColor'));
  assert.ok(css.includes(':-webkit-autofill'), 'prefixed selector');
  assert.ok(css.includes(':autofill'), 'and the standard one');
  assert.ok(css.split('{').length === 3, 'two blocks: an unknown pseudo must not void the prefixed one');
});

test('d2-form-autofill="false" leaves the browser styling alone', () => {
  const env = createEnvironment();
  env.master.parentElement.setAttribute('d2-form-autofill', 'false');
  loadFormsModule(env);

  const style = env.context.document.head.children.find((c) => c.hasAttribute('d2-form-autofill-styles'));
  assert.equal(style, undefined);
});

// ---------------------------------------------------------------------------
// Submission outcome on the bus — the signal generate_lead should ride on
// ---------------------------------------------------------------------------

function outcomeEnv({ cookie = '', search = '', consents = [], attribution = null } = {}) {
  const base = createResetEnvironment();          // .w-form + form + done + fail
  const emitted = [];
  base.context.window.digi2.on = (name, fn) => {
    (base.context.window.digi2._h = base.context.window.digi2._h || {});
    (base.context.window.digi2._h[name] = base.context.window.digi2._h[name] || []).push(fn);
  };
  base.context.window.digi2.emit = (name, data) => emitted.push({ name, data });
  base.context.document.cookie = cookie;
  base.context.window.location = { search, href: 'https://example.com/mieszkania' + search, pathname: '/mieszkania' };
  base.context.URLSearchParams = URLSearchParams;
  if (attribution) base.context.window.digi2.attribution = attribution;

  consents.forEach((checked, i) => {
    const box = createElement('input', { type: 'checkbox', name: 'CONSENT_' + i });
    box.checked = checked;
    base.form.appendChild(box);
  });

  // Re-run the module against this prepared environment.
  vm.runInContext(fs.readFileSync(modulePath, 'utf8'), base.context, { filename: modulePath });
  return Object.assign({}, base, { emitted, of: (n) => emitted.filter((e) => e.name === n) });
}

test('a Webflow success is put on the bus as form:success', () => {
  const env = outcomeEnv();
  env.succeed();
  assert.equal(env.of('form:success').length, 1, 'reported once');
  assert.equal(env.of('form:failure').length, 0);
});

test('a success state already on screen at load is never reported as a lead', () => {
  // Otherwise every pageview of a page whose .w-form-done was left visible in
  // the Designer reports a lead on the first unrelated DOM change — the same
  // class of false signal this whole change exists to remove.
  const env = createResetEnvironment({ doneVisibleOnLoad: true });
  const emitted = [];
  env.context.window.digi2.emit = (name, data) => emitted.push({ name, data });

  // Any mutation inside the wrapper runs the observer.
  env.observers.forEach((o) => o.cb([]));

  assert.equal(emitted.filter((e) => e.name === 'form:success').length, 0,
    'the state was already there — it is not a new submission');

  // And a genuine submission afterwards still reports: hide, then show again.
  env.done.style.display = 'none';
  env.observers.forEach((o) => o.cb([]));
  env.done.style.display = 'block';
  env.observers.forEach((o) => o.cb([]));

  assert.equal(emitted.filter((e) => e.name === 'form:success').length, 1,
    'a real transition into the success state still counts');
});

test('a Webflow error is reported separately and is never a success', () => {
  const env = outcomeEnv();
  env.failSubmit();
  assert.equal(env.of('form:failure').length, 1);
  assert.equal(env.of('form:success').length, 0);
});

test('the success payload carries campaign context but no typed values', () => {
  const env = outcomeEnv({
    search: '?utm_source=facebook&utm_medium=cpc&fbclid=abc123',
    cookie: 'utm_campaign=wiosna',
    consents: [true, true],
  });
  env.succeed();

  const d = env.of('form:success')[0].data;
  assert.equal(d.leadSource, 'facebook');
  assert.equal(d.leadMedium, 'cpc');
  assert.equal(d.leadCampaign, 'wiosna', 'read from the cookie when not in the URL');
  assert.equal(d.hasFbclid, true, 'a boolean, never the click id itself');
  assert.equal(d.hasGclid, false);
  assert.equal(d.consentMarketing, true);
  assert.equal(d.formLocation, '/mieszkania');

  const serialised = JSON.stringify(d);
  assert.ok(!serialised.includes('abc123'), 'the click id value never leaves the page');
  assert.ok(!serialised.includes('Anna'), 'and neither does anything anyone typed');
});

test('consent_marketing is false when a consent box was left unticked', () => {
  const env = outcomeEnv({ consents: [true, false] });
  env.succeed();
  assert.equal(env.of('form:success')[0].data.consentMarketing, false);
});

test('the outcome observer does not switch auto-reset on', () => {
  // Measurement must not drag an unrelated feature in with it: a form without
  // d2-form-reset must still be sitting in its success state afterwards.
  const env = outcomeEnv();
  env.succeed();
  assert.equal(env.timers.filter((t) => t.ms === 30000).length, 0, 'no reset timer armed');
  assert.equal(env.form.style.display, 'none', 'the form stays as Webflow left it');
});

// ---------------------------------------------------------------------------
// Funnel events on the bus
// ---------------------------------------------------------------------------

function funnelEnv() {
  const base = createResetEnvironment();
  const emitted = [];
  base.context.window.digi2.emit = (name, data) => emitted.push({ name, data });

  const store = {};
  base.context.sessionStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  base.context.Date = Date;

  const email = createElement('input', { type: 'email', name: 'EMAIL' });
  const msg = createElement('textarea', { name: 'MESSAGE' });
  msg.tagName = 'TEXTAREA';
  const submit = createElement('input', { type: 'submit' });
  [email, msg, submit].forEach((el) => base.form.appendChild(el));

  vm.runInContext(fs.readFileSync(modulePath, 'utf8'), base.context, { filename: modulePath });

  const fire = (el, type) => {
    const handlers = base.form._listeners[type] || [];
    handlers.slice().forEach((fn) => fn({ target: el, type }));
  };
  return Object.assign({}, base, {
    emitted, email, msg, submit, fire,
    of: (n) => emitted.filter((e) => e.name === n),
    store,
  });
}

test('the first interaction reports form_start, once', () => {
  const env = funnelEnv();
  env.fire(env.email, 'focusin');
  env.fire(env.msg, 'focusin');
  env.fire(env.email, 'focusin');
  assert.equal(env.of('form:start').length, 1, 'one start per form, not per field');
});

test('form_start does not repeat on the next page of the same visit', () => {
  const env = funnelEnv();
  env.fire(env.email, 'focusin');
  assert.equal(env.of('form:start').length, 1);
  assert.ok(Object.keys(env.store).some((k) => k.startsWith('d2FormStart:')), 'remembered for the visit');

  // Same visit, form present again (e.g. a footer form on the next page).
  const second = funnelEnv();
  Object.assign(second.context.sessionStorage, {
    getItem: (k) => (k.startsWith('d2FormStart:') ? '1' : null),
  });
  vm.runInContext(fs.readFileSync(modulePath, 'utf8'), second.context, { filename: modulePath });
  second.emitted.length = 0;
  second.fire(second.email, 'focusin');
  assert.equal(second.of('form:start').length, 0, 'already counted this visit');
});

test('a field reports once, on its first change — not on every blur', () => {
  const env = funnelEnv();
  env.fire(env.email, 'change');
  env.fire(env.email, 'change');
  env.fire(env.email, 'change');
  assert.equal(env.of('form:field').length, 1, 'a 12-field form must not push 12 events per blur');

  env.fire(env.msg, 'change');
  assert.equal(env.of('form:field').length, 2, 'but a different field does report');
});

test('a field reports its name and type, never what was typed', () => {
  const env = funnelEnv();
  env.email.value = 'anna.kowalska@example.com';
  env.fire(env.email, 'change');

  const d = env.of('form:field')[0].data;
  assert.equal(d.fieldName, 'EMAIL');
  assert.equal(d.fieldType, 'email');
  assert.ok(!JSON.stringify(d).includes('anna.kowalska'), 'the value never leaves the page');
});

test('changing a field also starts the form, for someone who pastes straight in', () => {
  const env = funnelEnv();
  env.fire(env.email, 'change');
  assert.equal(env.of('form:start').length, 1);
});

test('hidden and button fields are not interactions', () => {
  const env = funnelEnv();
  const utm = createElement('input', { type: 'hidden', name: 'UTM_SOURCE' });
  env.form.appendChild(utm);
  env.fire(utm, 'change');
  env.fire(env.submit, 'change');
  assert.equal(env.of('form:field').length, 0);
  assert.equal(env.of('form:start').length, 0, 'a hidden field is not a person starting the form');
});

test('pressing the button reports one attempt, not two', () => {
  // A click on a submit button raises click AND submit.
  const env = funnelEnv();
  env.fire(env.submit, 'click');
  env.fire(env.submit, 'submit');
  assert.equal(env.of('form:submitclick').length, 1, 'one press, one event');
});

test('submitting with Enter still reports the attempt', () => {
  const env = funnelEnv();
  env.fire(env.email, 'submit');
  assert.equal(env.of('form:submitclick').length, 1);
});

// ---------------------------------------------------------------------------
// d2-attribution (v1.11): fields from the loader's digi2.attribution, no cookies
// ---------------------------------------------------------------------------

function attributionEnv(fields, cookie = '') {
  const body = createElement('body');
  const wrapper = createElement('div', { 'd2-form': 'lead' });
  const form = createElement('form');
  wrapper.appendChild(form);
  body.appendChild(wrapper);
  const writes = [];
  const document = {
    body, head: createElement('head'), title: '', referrer: '',
    createElement(tagName) { return createElement(tagName); },
    querySelector(selector) { return body.querySelector(selector); },
    querySelectorAll(selector) { return body.querySelectorAll(selector); },
  };
  Object.defineProperty(document, 'cookie', { get: () => cookie, set: (v) => writes.push(v) });
  const current = Object.assign({}, fields);
  const listeners = {};
  const window = {
    digi2: {
      log() {},
      on(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
      off(ev, fn) { listeners[ev] = (listeners[ev] || []).filter((f) => f !== fn); },
      attribution: {
        enabled: true,
        fields: () => Object.assign({}, current),
        get: () => ({ last: { utm_source: current.UTM_SOURCE, click_type: 'gclid' }, clicks: {} }),
      },
    },
    location: { search: '?utm_source=url-value&gclid=zzz', href: 'https://example.com/contact' },
  };
  const context = vm.createContext({
    window, document, console, Event, setTimeout, URLSearchParams, URL,
    getComputedStyle: () => ({ display: '', visibility: '', opacity: '1' }),
    fetch: () => Promise.resolve({ json: () => Promise.resolve({}) }),
  });
  vm.runInContext(fs.readFileSync(modulePath, 'utf8'), context, { filename: modulePath });
  return { window, document, form, writes, current, listeners };
}

const ATTR_FIELDS = {
  UTM_SOURCE: 'newsletter', UTM_MEDIUM: 'email', UTM_CAMPAIGN: 'nov', UTM_CONTENT: '', UTM_TERM: '',
  GCLID: '', FBCLID: '', MSCLKID: '',
  ATTRIBUTION_PATH: '2026-11-16 newsletter/email/nov', ATTRIBUTION_STATUS: 'no-consent',
};

test('d2-attribution: forms take every tracking field from digi2.attribution and write no cookie', () => {
  const env = attributionEnv(ATTR_FIELDS);
  env.window.digi2.forms.create('lead', { pageMeta: false, autoValidation: false, gaClientId: false });
  const val = (n) => { const i = env.form.querySelector(`input[name="${n}"]`); return i ? i.value : undefined; };
  assert.equal(val('UTM_SOURCE'), 'newsletter', 'not the URL value');
  assert.equal(val('UTM_CONTENT'), '');
  assert.equal(val('ATTRIBUTION_PATH'), '2026-11-16 newsletter/email/nov');
  assert.equal(val('ATTRIBUTION_STATUS'), 'no-consent');
  assert.equal(val('GCLID'), undefined, 'no click id value without ad consent');
  assert.deepEqual(env.writes, [], 'no utm_* / gclid cookies');
});

test('d2-attribution: the fields are refreshed on submit and on attribution:change', () => {
  const env = attributionEnv(ATTR_FIELDS);
  env.window.digi2.forms.create('lead', { pageMeta: false, autoValidation: false, gaClientId: false });
  const val = (n) => { const i = env.form.querySelector(`input[name="${n}"]`); return i ? i.value : undefined; };
  env.current.ATTRIBUTION_STATUS = 'stored';
  env.current.GCLID = 'Cj0abc';
  env.form.dispatchEvent({ type: 'submit', preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} });
  assert.equal(val('ATTRIBUTION_STATUS'), 'stored');
  assert.equal(val('GCLID'), 'Cj0abc');
  env.current.UTM_SOURCE = 'meta';
  env.listeners['attribution:change'].forEach((fn) => fn({}));
  assert.equal(val('UTM_SOURCE'), 'meta');
});

test('d2-attribution (v1.11.2): a field the form already has gets the layer value, no duplicate', () => {
  const env = attributionEnv(Object.assign({}, ATTR_FIELDS, { GCLID: 'Cj0abc' }));
  const own = createElement('input', { type: 'hidden', name: 'utm_source' });
  own.value = 'site-script';
  env.form.appendChild(own);
  // Native Webflow form with the old inline script's fields (magicznylukecin.pl, 16.11):
  const ads = createElement('input', { type: 'hidden', name: 'GOOGLE_ADS_ID', 'data-input-name': 'gclid_hidden' });
  const medium = createElement('input', { type: 'hidden', name: 'Medium', 'data-input-name': 'utm_medium_hidden' });
  env.form.appendChild(ads);
  env.form.appendChild(medium);
  env.window.digi2.forms.create('lead', { pageMeta: false, autoValidation: false, gaClientId: false });
  assert.equal(env.form.querySelector('input[name="UTM_SOURCE"]'), null, 'no second UTM_SOURCE');
  assert.equal(own.value, 'newsletter');
  assert.equal(ads.value, 'Cj0abc', 'alias GOOGLE_ADS_ID');
  assert.equal(medium.value, 'email', 'data-input-name of the old inline script');
  assert.equal(env.form.querySelector('input[name="GCLID"]'), null);
});

test('without d2-attribution: PAGE_URL is location.href and a site field is still left alone', () => {
  const env = attributionEnv(ATTR_FIELDS);
  delete env.window.digi2.attribution;
  const own = createElement('input', { type: 'hidden', name: 'UTM_SOURCE' });
  own.value = 'site-script';
  env.form.appendChild(own);
  env.window.digi2.forms.create('lead', { autoValidation: false, gaClientId: false, utmTracking: true });
  assert.equal(env.form.querySelector('input[name="PAGE_URL"]').value, 'https://example.com/contact');
  assert.equal(own.value, 'site-script');
});

test('without d2-attribution: data-input-name never stops an injection (as in v1.11.1)', () => {
  const env = attributionEnv(ATTR_FIELDS);
  delete env.window.digi2.attribution;
  env.window.location.search = '?utm_medium=cpc';
  const medium = createElement('input', { type: 'hidden', name: 'Medium', 'data-input-name': 'utm_medium_hidden' });
  const url = createElement('input', { type: 'hidden', name: 'Adres', 'data-input-name': 'page_url' });
  env.form.appendChild(medium);
  env.form.appendChild(url);
  env.window.digi2.forms.create('lead', { autoValidation: false, gaClientId: false, utmTracking: true });
  assert.ok(env.form.querySelector('input[name="UTM_MEDIUM"]'), 'UTM_MEDIUM injected next to the site field');
  assert.ok(env.form.querySelector('input[name="PAGE_URL"]'), 'PAGE_URL injected next to the site field');
  assert.equal(medium.value, '', 'site field untouched');
  assert.equal(url.value, '');
});

test('d2-attribution: PAGE_URL is refreshed on submit', () => {
  const env = attributionEnv(ATTR_FIELDS);
  let url = 'https://example.com/contact';
  env.window.digi2.attribution.pageUrl = () => url;
  env.window.digi2.forms.create('lead', { autoValidation: false, gaClientId: false });
  url = 'https://example.com/contact?step=2';
  env.form.dispatchEvent({ type: 'submit', preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} });
  assert.equal(env.form.querySelector('input[name="PAGE_URL"]').value, 'https://example.com/contact?step=2');
});

test('d2-attribution: PAGE_URL comes from digi2.attribution.pageUrl() (no click ids without consent)', () => {
  const env = attributionEnv(ATTR_FIELDS);
  env.window.digi2.attribution.pageUrl = () => 'https://example.com/contact?from=layer';
  env.window.digi2.forms.create('lead', { autoValidation: false, gaClientId: false });
  assert.equal(env.form.querySelector('input[name="PAGE_URL"]').value, 'https://example.com/contact?from=layer');
});

test('v1.13.1 d2-attribution: PAGE_URL asks the layer with the keys of pageUrlParams', () => {
  const env = attributionEnv(ATTR_FIELDS);
  const asked = [];
  env.window.digi2.attribution.pageUrl = (keep) => { asked.push(keep); return 'https://example.com/contact?lokal=12'; };
  env.window.digi2.forms.create('lead', { autoValidation: false, gaClientId: false, pageUrlParams: 'lokal|id' });
  assert.equal(JSON.stringify(asked[0]), '["lokal","id"]');
  assert.equal(env.form.querySelector('input[name="PAGE_URL"]').value, 'https://example.com/contact?lokal=12');
});

test('v1.13.1 PAGE_URL: keys of a plain JS object (constructor, toString, __proto__) are not "listed"', () => {
  const env = attributionEnv(ATTR_FIELDS);
  delete env.window.digi2.attribution;
  env.window.location.href = 'https://example.com/contact?constructor=jan%40x.pl&toString=t&__proto__=p&lokal=1';
  env.window.digi2.forms.create('lead', { autoValidation: false, gaClientId: false, pageUrlParams: 'lokal' });
  assert.equal(env.form.querySelector('input[name="PAGE_URL"]').value, 'https://example.com/contact?lokal=1');
});

test('v1.13.1 d2-attribution: a layer without pageUrl() → PAGE_URL by the d2-forms rules, no foreign keys', () => {
  const env = attributionEnv(ATTR_FIELDS);
  env.window.location.href = 'https://example.com/contact?email=a%40b.pl&utm_source=x';
  env.window.digi2.forms.create('lead', { autoValidation: false, gaClientId: false });
  assert.equal(env.form.querySelector('input[name="PAGE_URL"]').value, 'https://example.com/contact');
});

test('v1.13.1 d2-attribution: fields of the old script named in name (utm_source_hidden) get the layer value', () => {
  const env = attributionEnv(ATTR_FIELDS);
  const src = createElement('input', { type: 'hidden', name: 'utm_source_hidden' });
  const url = createElement('input', { type: 'hidden', name: 'page_url' });
  env.form.appendChild(src);
  env.form.appendChild(url);
  env.window.digi2.attribution.pageUrl = () => 'https://example.com/contact';
  env.window.digi2.forms.create('lead', { autoValidation: false, gaClientId: false });
  assert.equal(src.value, 'newsletter');
  assert.equal(url.value, 'https://example.com/contact');
  assert.equal(env.form.querySelector('input[name="UTM_SOURCE"]'), null, 'no second UTM_SOURCE');
  assert.equal(env.form.querySelector('input[name="PAGE_URL"]'), null, 'no second PAGE_URL');
});

test('v1.13.1 d2-attribution: the old page_title field gets the title, no second PAGE_TITLE', () => {
  const env = attributionEnv(ATTR_FIELDS);
  const t1 = createElement('input', { type: 'hidden', name: 'Tytul', 'data-input-name': 'page_title' });
  env.form.appendChild(t1);
  env.document.title = 'Kontakt';
  env.window.digi2.forms.create('lead', { autoValidation: false, gaClientId: false });
  assert.equal(t1.value, 'Kontakt');
  assert.equal(env.form.querySelector('input[name="PAGE_TITLE"]'), null, 'no second PAGE_TITLE');
});

test('v1.13.1 without d2-attribution: the old page_title field stays with the site, PAGE_TITLE injected as before', () => {
  const env = attributionEnv(ATTR_FIELDS);
  delete env.window.digi2.attribution;
  const t1 = createElement('input', { type: 'hidden', name: 'Tytul', 'data-input-name': 'page_title' });
  t1.value = 'site-script';
  env.form.appendChild(t1);
  env.window.digi2.forms.create('lead', { autoValidation: false, gaClientId: false });
  assert.equal(t1.value, 'site-script');
  assert.ok(env.form.querySelector('input[name="PAGE_TITLE"]'));
});

// ---------------------------------------------------------------------------
// v1.13 (audit 2026-12-09): without d2-attribution cookies only with consent,
// PAGE_URL without foreign query keys, PAGE_REFERRER without its query
// ---------------------------------------------------------------------------

function consentEnv({ search = '', href, consent = null, cookie = '', referrer = '', protocol = 'https:' } = {}) {
  const body = createElement('body');
  const wrapper = createElement('div', { 'd2-form': 'lead' });
  const form = createElement('form');
  wrapper.appendChild(form);
  body.appendChild(wrapper);
  const writes = [];
  const fetches = [];
  let jar = cookie;
  const document = {
    body, head: createElement('head'), title: 'Oferta', referrer,
    createElement(tagName) { return createElement(tagName); },
    querySelector(selector) { return body.querySelector(selector); },
    querySelectorAll(selector) { return body.querySelectorAll(selector); },
  };
  Object.defineProperty(document, 'cookie', { get: () => jar, set: (v) => { writes.push(v); } });
  const busListeners = {};
  const winListeners = {};
  const state = Object.assign({}, consent || {});
  const digi2 = {
    log() {},
    on(ev, fn) { (busListeners[ev] = busListeners[ev] || []).push(fn); },
    off(ev, fn) { busListeners[ev] = (busListeners[ev] || []).filter((f) => f !== fn); },
  };
  if (consent) digi2.consent = (c) => state[c] || 'unknown';
  const window = {
    digi2,
    location: { search, href: href || ('https://example.com/oferta' + search), protocol },
    addEventListener(ev, fn) { (winListeners[ev] = winListeners[ev] || []).push(fn); },
    removeEventListener(ev, fn) { winListeners[ev] = (winListeners[ev] || []).filter((f) => f !== fn); },
  };
  const context = vm.createContext({
    window, document, console, Event, setTimeout, URLSearchParams, URL,
    getComputedStyle: () => ({ display: '', visibility: '', opacity: '1' }),
    fetch: (u) => { fetches.push(u); return Promise.resolve({ json: () => Promise.resolve({ ip: '203.0.113.7' }) }); },
  });
  vm.runInContext(fs.readFileSync(modulePath, 'utf8'), context, { filename: modulePath });
  const val = (n) => { const i = form.querySelector(`input[name="${n}"]`); return i ? i.value : undefined; };
  const fire = (ev) => (busListeners[ev] || []).slice().forEach((fn) => fn({}));
  const leave = () => (winListeners.pagehide || []).slice().forEach((fn) => fn({}));
  const submit = () => form.dispatchEvent({ type: 'submit', preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} });
  const written = (name) => writes.filter((w) => w.indexOf(name + '=') === 0 && w.indexOf('1970') === -1);
  const deleted = (name) => writes.filter((w) => w.indexOf(name + '=;') === 0 && w.indexOf('1970') !== -1);
  return { window, form, writes, fetches, state, val, fire, leave, submit, written, deleted, setJar: (v) => { jar = v; } };
}

const LEAD_OPTS = { autoValidation: false };

test('v1.13: no consent decision — the form gets the URL campaign, no cookie is written', () => {
  const env = consentEnv({ search: '?utm_source=meta&utm_campaign=zima&gclid=Cj0abc', consent: {} });
  env.window.digi2.forms.create('lead', LEAD_OPTS);
  assert.equal(env.val('UTM_SOURCE'), 'meta');
  assert.equal(env.val('UTM_CAMPAIGN'), 'zima');
  assert.equal(env.val('GCLID'), undefined, 'no click id value without ad_storage');
  assert.deepEqual(env.writes, [], 'nothing stored before consent');
});

test('v1.13: a loader without digi2.consent (older or none) stores nothing', () => {
  const env = consentEnv({ search: '?utm_source=meta' });
  env.window.digi2.forms.create('lead', LEAD_OPTS);
  assert.equal(env.val('UTM_SOURCE'), 'meta');
  assert.deepEqual(env.writes, []);
  env.leave();
  assert.deepEqual(env.writes, []);
});

test('v1.13: analytics_storage stores utm_* only; ad_storage adds the click ids', () => {
  const env = consentEnv({ search: '?utm_source=meta&gclid=Cj0abc', consent: { analytics_storage: 'granted' } });
  env.window.digi2.forms.create('lead', LEAD_OPTS);
  assert.equal(env.written('utm_source').length, 1);
  assert.match(env.written('utm_source')[0], /;Secure$/, 'Secure on https');
  assert.equal(env.written('gclid').length, 0);
  assert.equal(env.val('GCLID'), undefined);

  const ads = consentEnv({ search: '?gclid=Cj0abc', consent: { analytics_storage: 'granted', ad_storage: 'granted' } });
  ads.window.digi2.forms.create('lead', LEAD_OPTS);
  assert.equal(ads.written('gclid').length, 1);
  assert.equal(ads.val('GCLID'), 'Cj0abc');
});

test('v1.13: consent given after load is stored on consent:updated, on submit and on pagehide', () => {
  const env = consentEnv({ search: '?utm_source=meta&gclid=Cj0abc', consent: {} });
  env.window.digi2.forms.create('lead', LEAD_OPTS);
  assert.deepEqual(env.writes, []);
  env.state.analytics_storage = 'granted';
  env.state.ad_storage = 'granted';
  env.fire('consent:updated');
  assert.equal(env.written('utm_source').length >= 1, true);
  assert.equal(env.val('GCLID'), 'Cj0abc', 'click id joins the form once ad_storage is granted');

  const late = consentEnv({ search: '?utm_source=meta', consent: {} });
  late.window.digi2.forms.create('lead', LEAD_OPTS);
  late.state.analytics_storage = 'granted';   // a GTM banner: no consent:updated
  late.leave();
  assert.equal(late.written('utm_source').length, 1, 'stored before the next page');
});

test('v1.13: an explicit refusal deletes the stored campaign cookies', () => {
  const env = consentEnv({ cookie: 'utm_source=old; gclid=Cj0old; gaclientid=1.2', consent: { analytics_storage: 'denied', ad_storage: 'denied' } });
  env.window.digi2.forms.create('lead', LEAD_OPTS);
  assert.equal(env.deleted('utm_source').length, 1);
  assert.equal(env.deleted('gclid').length, 1);
  assert.equal(env.deleted('gaclientid').length, 1);
  assert.equal(env.val('GCLID'), undefined, 'a stored click id is not sent after refusal');
});

test('v1.13: analytics_storage refused — no GOOGLE_ANALYTICS_ID in the lead, even with an old _ga cookie', () => {
  const env = consentEnv({ cookie: '_ga=GA1.1.111.222; gaclientid=111.222', consent: { analytics_storage: 'denied' } });
  env.window.digi2.forms.create('lead', LEAD_OPTS);
  assert.equal(env.val('GOOGLE_ANALYTICS_ID'), '');

  const ok = consentEnv({ cookie: '_ga=GA1.1.111.222', consent: { analytics_storage: 'granted' } });
  ok.window.digi2.forms.create('lead', LEAD_OPTS);
  assert.equal(ok.val('GOOGLE_ANALYTICS_ID'), '111.222');
});

test('v1.13: a stored campaign from an earlier page still reaches the form', () => {
  const env = consentEnv({ cookie: 'utm_source=newsletter; gclid=Cj0old', consent: { analytics_storage: 'granted', ad_storage: 'granted' } });
  env.window.digi2.forms.create('lead', LEAD_OPTS);
  assert.equal(env.val('UTM_SOURCE'), 'newsletter');
  assert.equal(env.val('GCLID'), 'Cj0old');
});

test('v1.13: PAGE_URL keeps origin, path and consented campaign keys only — no e-mail, token or hash', () => {
  const href = 'https://example.com/oferta?email=jan%40x.pl&token=abc&utm_source=meta&gclid=Cj0&lokal=A12#formularz';
  const none = consentEnv({ search: '?email=jan%40x.pl&token=abc&utm_source=meta&gclid=Cj0&lokal=A12', href, consent: {} });
  none.window.digi2.forms.create('lead', LEAD_OPTS);
  assert.equal(none.val('PAGE_URL'), 'https://example.com/oferta');

  const all = consentEnv({ search: '?email=jan%40x.pl&token=abc&utm_source=meta&gclid=Cj0&lokal=A12', href,
    consent: { analytics_storage: 'granted', ad_storage: 'granted' } });
  all.window.digi2.forms.create('lead', Object.assign({ pageUrlParams: 'lokal' }, LEAD_OPTS));
  assert.equal(all.val('PAGE_URL'), 'https://example.com/oferta?utm_source=meta&gclid=Cj0&lokal=A12');
});

test('v1.13: d2-form-page-url-params on the wrapper keeps the listed keys', () => {
  const env = consentEnv({ search: '?lokal=A12&id=7&email=x', consent: {} });
  env.form.parentElement.setAttribute('d2-form-page-url-params', 'lokal|id');
  env.form.closest = function (sel) {
    return sel.indexOf('d2-form-page-url-params') !== -1 ? this.parentElement : null;
  };
  env.window.digi2.forms.create('lead', LEAD_OPTS);
  assert.equal(env.val('PAGE_URL'), 'https://example.com/oferta?lokal=A12&id=7');
});

test('v1.13: PAGE_REFERRER is origin and path of the previous page', () => {
  const env = consentEnv({ referrer: 'https://example.com/szukaj?q=jan%40x.pl#top', consent: {} });
  env.window.digi2.forms.create('lead', LEAD_OPTS);
  assert.equal(env.val('PAGE_REFERRER'), 'https://example.com/szukaj');
});

test('v1.13: a campaign value is cut to 200 characters in the form and in the cookie', () => {
  const long = 'x'.repeat(5000);
  const env = consentEnv({ search: '?utm_campaign=' + long, consent: { analytics_storage: 'granted' } });
  env.window.digi2.forms.create('lead', LEAD_OPTS);
  assert.equal(env.val('UTM_CAMPAIGN').length, 200);
  assert.ok(env.written('utm_campaign')[0].length < 400);
});

test('v1.13: a cookie with a stray % does not break reading the jar', () => {
  const env = consentEnv({ cookie: 'utm_source=50%off', consent: {} });
  env.window.digi2.forms.create('lead', LEAD_OPTS);
  assert.equal(env.val('UTM_SOURCE'), '50%off');
});

test('v1.13: a site field keeps its own value after consent comes', () => {
  const env = consentEnv({ search: '?utm_source=meta', consent: {} });
  const own = createElement('input', { type: 'hidden', name: 'UTM_SOURCE' });
  own.value = 'site-script';
  env.form.appendChild(own);
  env.window.digi2.forms.create('lead', LEAD_OPTS);
  env.state.analytics_storage = 'granted';
  env.fire('consent:updated');
  env.submit();
  assert.equal(own.value, 'site-script');
  assert.equal(env.form.querySelectorAll('input[name="UTM_SOURCE"]').length, 1);
});

test('v1.13: ipTracking asks the IP service only with analytics_storage granted', async () => {
  const none = consentEnv({ consent: {} });
  let ready = 0;
  none.window.digi2.forms.create('lead', Object.assign({ ipTracking: true, onReady: () => { ready++; } }, LEAD_OPTS));
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(none.fetches, [], 'no request before consent');
  assert.equal(none.val('IP_ADDRESS'), '');
  assert.equal(ready, 1, 'onReady still fires');

  none.state.analytics_storage = 'granted';
  none.fire('consent:updated');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(none.fetches.length, 1, 'fetched once consent comes');
  assert.equal(none.val('IP_ADDRESS'), '203.0.113.7');
  assert.equal(ready, 1, 'onReady not fired twice');

  const denied = consentEnv({ consent: { analytics_storage: 'denied' } });
  denied.window.digi2.forms.create('lead', Object.assign({ ipTracking: true }, LEAD_OPTS));
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(denied.fetches, []);

  const ok = consentEnv({ consent: { analytics_storage: 'granted' } });
  ok.window.digi2.forms.create('lead', Object.assign({ ipTracking: true }, LEAD_OPTS));
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(ok.fetches.length, 1);
  assert.equal(ok.val('IP_ADDRESS'), '203.0.113.7');
});

// ---------------------------------------------------------------------------
// v1.14: bot protection — d2-form-honeypot, d2-form-min-time
// ---------------------------------------------------------------------------
function spamEnvironment(o) {
  o = o || {};
  const env = createEnvironment();
  const clock = { t: 1e6, timers: [] };
  const form = env.master.parentElement;
  const wrapper = form.parentElement;
  const body = wrapper.parentElement;
  const email = createElement('input', { type: 'email', name: 'EMAIL' });
  form.appendChild(email);
  email.value = 'a@b.pl';
  form.id = 'f1';
  const on = { form, wrapper, body };
  Object.keys(o.attrs || {}).forEach((where) => {
    Object.keys(o.attrs[where]).forEach((k) => on[where].setAttribute(k, o.attrs[where][k]));
  });
  const doc = env.context.document;
  const qs = doc.querySelector;
  doc.querySelector = (sel) => (matches(body, sel) ? body : qs.call(doc, sel));   // a real document sees <body> too
  if (o.webflow) wrapper.classList.add('w-form');
  if (o.lang) doc.documentElement = { lang: o.lang };
  const events = [];
  const warnings = [];
  env.window.digi2.emit = (name, data) => events.push([name, data]);
  env.context.console = { log() {}, warn(...a) { warnings.push(a.join(' ')); } };
  env.context.Date = { now: () => clock.t };
  env.context.setTimeout = (fn, ms) => clock.timers.push({ fn, at: clock.t + (ms || 0) });
  env.context.clearTimeout = (id) => { if (clock.timers[id - 1]) clock.timers[id - 1].fn = null; };

  const sent = [];
  // One submit as a browser runs it; what Webflow's bubble handler would read is
  // every field in the form, named or not.
  const submit = (submitter) => {
    let stopped = false;
    const e = { type: 'submit', target: form, submitter, defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; }, stopImmediatePropagation() { stopped = true; } };
    (form._listeners.submit || []).slice().forEach((fn) => { if (!stopped) fn(e); });
    if (!stopped) sent.push(form.querySelectorAll('input').map((i) => i.name));
    return !stopped;
  };
  form.requestSubmit = submit;
  const pass = (ms) => {
    clock.t += ms;
    clock.timers.forEach((x) => { if (x.fn && x.at <= clock.t) { const fn = x.fn; x.fn = null; fn(); } });
  };
  loadFormsModule(env);
  const trap = () => form.querySelectorAll('input').find((i) => i.getAttribute('tabindex') === '-1') || null;
  const text = () => form.querySelector('[d2-form-spam-text]');
  const spam = () => events.filter((x) => x[0] === 'form:spam').map((x) => x[1]);
  const create = (opts) => env.window.digi2.forms.create('contact', Object.assign({
    utmTracking: false, clickIdTracking: false, gaClientId: false, pageMeta: false, autoValidation: false }, opts));
  return { env, form, wrapper, body, email, clock, events, warnings, sent, submit, pass, trap, text, spam, create, forms: env.window.digi2.forms };
}

test('v1.14 spam guard: off by default — no trap, no wait, form sent at once', () => {
  const x = spamEnvironment();
  x.create();
  assert.equal(x.trap(), null);
  assert.equal(x.submit(), true);
  assert.deepEqual(x.spam(), []);
  assert.equal(x.form._d2SpamGuard, undefined);
});

test('v1.14 honeypot: hidden from people, screen readers and Tab, a plain text input in the markup', () => {
  const x = spamEnvironment({ attrs: { wrapper: { 'd2-form-honeypot': '' } } });
  const t = x.trap();
  assert.equal(t.type, 'text');
  assert.equal(t.name, 'website_confirm');
  assert.equal(t.getAttribute('autocomplete'), 'off');
  assert.equal(t.parentNode.getAttribute('aria-hidden'), 'true');
  assert.equal(t.parentNode.style.position, 'absolute');
  assert.equal(t.parentNode.style.opacity, '0');
  assert.notEqual(t.parentNode.style.display, 'none');
});

test('v1.14 honeypot empty: sent, and the trap is gone before Webflow reads the fields', () => {
  const x = spamEnvironment({ attrs: { wrapper: { 'd2-form-honeypot': '' } } });
  assert.equal(x.submit(), true);
  assert.equal(x.sent[0].includes('website_confirm'), false);
  assert.equal(x.sent[0].includes('EMAIL'), true);
  assert.equal(x.trap(), null);
  assert.deepEqual(x.spam(), []);
});

test('v1.14 honeypot filled: refused once with a message, event and console; the second press goes out', () => {
  const x = spamEnvironment({ lang: 'pl-PL', attrs: { wrapper: { 'd2-form-honeypot': '' } } });
  x.trap().value = 'http://spam.example';
  assert.equal(x.submit(), false);
  assert.equal(x.text().style.display, 'block');
  assert.equal(x.text().getAttribute('role'), 'alert');
  assert.match(x.text().textContent, /Naciśnij przycisk ponownie/);
  assert.deepEqual(x.spam().map((e) => [e.formId, e.reason, e.action]), [['f1', 'honeypot', 'blocked']]);
  assert.equal(x.warnings.length, 1);
  assert.equal(JSON.stringify([x.events, x.warnings]).includes('spam.example'), false, 'never the typed value');
  assert.equal(x.email.value, 'a@b.pl', 'what the visitor typed stays');
  assert.equal(x.trap().value, '');

  assert.equal(x.submit(), true);
  assert.equal(x.text().style.display, 'none');
  assert.equal(x.sent.length, 1);
});

test('v1.14 honeypot: refused once only — a trap filled again does not lock the visitor out', () => {
  const x = spamEnvironment({ attrs: { wrapper: { 'd2-form-honeypot': '' } } });
  x.trap().value = 'x';
  assert.equal(x.submit(), false);
  x.trap().value = 'filled again by an extension';
  assert.equal(x.submit(), true);
  assert.equal(x.spam().length, 1);
  assert.equal(x.sent.length, 1);
  assert.equal(x.sent[0].includes('website_confirm'), false);
});

test('v1.14 honeypot: a restored form refuses a filled trap once again', () => {
  const x = spamEnvironment({ webflow: true, attrs: { wrapper: { 'd2-form-honeypot': '' } } });
  x.trap().value = 'x';
  x.submit();
  x.submit();
  x.forms.restore(x.form);
  x.trap().value = 'x';
  assert.equal(x.submit(), false);
  assert.equal(x.spam().length, 2);
});

test('v1.14 honeypot: the trap box carries d2-ma-ignore, so d2-ma does not count it as a form field', () => {
  const x = spamEnvironment({ attrs: { wrapper: { 'd2-form-honeypot': '' } } });
  assert.equal(x.trap().parentNode.hasAttribute('d2-ma-ignore'), true);
});

test('v1.14 honeypot: own name, data- alias, "false" closer to the form, a name the form already uses', () => {
  let x = spamEnvironment({ attrs: { form: { 'data-d2-form-honeypot': 'strona_www' } } });
  assert.equal(x.trap().name, 'strona_www');
  x = spamEnvironment({ attrs: { body: { 'd2-form-honeypot': '' } } });
  assert.equal(x.trap().name, 'website_confirm');
  x = spamEnvironment({ attrs: { body: { 'd2-form-honeypot': '' }, form: { 'd2-form-honeypot': 'false' } } });
  assert.equal(x.trap(), null);
  x = spamEnvironment({ attrs: { form: { 'd2-form-honeypot': 'EMAIL' } } });
  assert.equal(x.trap().name, 'd2_EMAIL');
  assert.equal(x.email.parentNode, x.form);
  assert.equal(x.warnings.length, 1);
});

test('v1.14 honeypot: message from the attribute, the option and the site\'s own element', () => {
  let x = spamEnvironment({ attrs: { wrapper: { 'd2-form-honeypot': '', 'd2-form-spam-message': 'Jeszcze raz; proszę' } } });
  x.trap().value = 'x'; x.submit();
  assert.equal(x.text().textContent, 'Jeszcze raz; proszę');

  x = spamEnvironment();
  x.create({ honeypot: true, spamMessage: 'Z opcji' });
  x.trap().value = 'x'; x.submit();
  assert.equal(x.text().textContent, 'Z opcji');

  x = spamEnvironment({ attrs: { wrapper: { 'd2-form-honeypot': '' } } });
  const own = createElement('div', { 'd2-form-spam-text': '' });
  own.textContent = 'Tekst z Designera';
  x.form.appendChild(own);
  x.trap().value = 'x'; x.submit();
  assert.equal(x.text(), own);
  assert.equal(own.textContent, 'Tekst z Designera');
  assert.equal(x.form.querySelectorAll('[d2-form-spam-text]').length, 1);
});

test('v1.14 min-time: a fast submit waits, then is sent by itself, once, however often it was pressed', () => {
  const x = spamEnvironment({ attrs: { wrapper: { 'd2-form-min-time': '3' } } });
  x.pass(1000);
  assert.equal(x.submit(), false);
  x.pass(500);
  assert.equal(x.submit(), false);
  assert.equal(x.form.getAttribute('aria-busy'), null, 'the waiting text sits in the form: a busy form could silence it');
  assert.equal(x.form.hasAttribute('d2-form-waiting'), true);
  assert.deepEqual(x.spam().map((e) => [e.reason, e.action]), [['min-time', 'delayed']]);
  assert.equal(x.text().style.display, 'block', 'the visitor sees that it is being sent');
  assert.equal(x.text().textContent, 'Sending…');
  assert.equal(x.text().getAttribute('d2-form-spam-state'), 'waiting');
  x.pass(1499);
  assert.equal(x.sent.length, 0);
  x.pass(1);
  assert.equal(x.sent.length, 1);
  assert.equal(x.form.hasAttribute('d2-form-waiting'), false);
  assert.equal(x.form.getAttribute('aria-busy'), null);
  assert.equal(x.text().style.display, 'none');
  x.pass(60000);
  assert.equal(x.sent.length, 1);
});

test('v1.14 min-time: after the time, and with a clock set back, nobody waits longer than asked', () => {
  let x = spamEnvironment({ attrs: { wrapper: { 'd2-form-min-time': '' } } });
  x.pass(3000);
  assert.equal(x.submit(), true);
  assert.deepEqual(x.spam(), []);

  x = spamEnvironment({ attrs: { wrapper: { 'd2-form-min-time': '2' } } });
  x.clock.t -= 3600000;
  assert.equal(x.submit(), false);
  x.pass(2000);
  assert.equal(x.sent.length, 1);
});

test('v1.14 min-time: bad and extreme values — garbage and 0 = off, milliseconds cut to 10 s', () => {
  for (const v of ['abc', '-1', '0', 'false']) {
    const x = spamEnvironment({ attrs: { wrapper: { 'd2-form-min-time': v } } });
    assert.equal(x.submit(), true, v);
  }
  const x = spamEnvironment({ attrs: { wrapper: { 'd2-form-min-time': '3000' } } });
  assert.equal(x.warnings.length, 1);
  assert.equal(x.submit(), false);
  x.pass(9999);
  assert.equal(x.sent.length, 0);
  x.pass(1);
  assert.equal(x.sent.length, 1);
});

test('v1.14 min-time: the waiting text in Polish, from the attribute and from the option', () => {
  let x = spamEnvironment({ lang: 'pl', attrs: { wrapper: { 'd2-form-min-time': '2' } } });
  x.submit();
  assert.equal(x.text().textContent, 'Wysyłanie…');
  x = spamEnvironment({ attrs: { wrapper: { 'd2-form-min-time': '2', 'd2-form-wait-message': 'Chwileczkę' } } });
  x.submit();
  assert.equal(x.text().textContent, 'Chwileczkę');
  x = spamEnvironment();
  x.create({ minTime: 2, waitMessage: 'Z opcji' });
  x.submit();
  assert.equal(x.text().textContent, 'Z opcji');
});

test('v1.14 the site\'s own element: its Designer text for a filled trap comes back after the waiting text', () => {
  const x = spamEnvironment({ attrs: { wrapper: { 'd2-form-honeypot': '', 'd2-form-min-time': '2' } } });
  const own = createElement('div', { 'd2-form-spam-text': '' });
  own.textContent = 'Tekst z Designera';
  x.form.appendChild(own);
  x.trap().value = 'x';
  x.submit();                                   // refused: the Designer text
  assert.equal(own.textContent, 'Tekst z Designera');
  x.submit();                                   // then the wait: the built-in text
  assert.equal(own.textContent, 'Sending…');
  assert.equal(x.form.querySelectorAll('[d2-form-spam-text]').length, 1);
});

test('v1.14 min-time: the press keeps its button; without requestSubmit the button is clicked', () => {
  const x = spamEnvironment({ attrs: { wrapper: { 'd2-form-min-time': '1' } } });
  const btn = createElement('button', { type: 'submit' });
  let got = null;
  x.form.requestSubmit = (b) => { got = b; return x.submit(b); };
  x.submit(btn);
  x.pass(1000);
  assert.equal(got, btn);
  assert.equal(x.sent.length, 1);

  const y = spamEnvironment({ attrs: { wrapper: { 'd2-form-min-time': '1' } } });
  delete y.form.requestSubmit;
  const old = createElement('button', { type: 'submit' });
  old.click = () => { y.submit(old); };
  y.submit(old);
  y.pass(1000);
  assert.equal(y.sent.length, 1);
});

test('v1.14 min-time: a form taken off the page while waiting is not sent', () => {
  const x = spamEnvironment({ attrs: { wrapper: { 'd2-form-min-time': '1' } } });
  x.submit();
  x.form.isConnected = false;
  x.pass(1000);
  assert.equal(x.sent.length, 0);
});

test('v1.14 trap and min-time together: the trap is checked first, then the rest of the time', () => {
  const x = spamEnvironment({ attrs: { wrapper: { 'd2-form-honeypot': '', 'd2-form-min-time': '3' } } });
  x.trap().value = 'x';
  x.submit();
  x.submit();
  assert.deepEqual(x.spam().map((e) => e.reason), ['honeypot', 'min-time']);
  assert.equal(x.text().getAttribute('d2-form-spam-state'), 'waiting', 'the refusal message gives way to the waiting text');
  x.pass(3000);
  assert.equal(x.sent.length, 1);
  assert.equal(x.sent[0].includes('website_confirm'), false);
});

test('v1.14 with create(): validation errors show at once, form:submit is reported once', () => {
  const x = spamEnvironment({ attrs: { wrapper: { 'd2-form-min-time': '3' } } });
  x.create({ validation: { EMAIL: { required: true } } });
  x.email.value = '';
  assert.equal(x.submit(), false);
  assert.deepEqual(x.events.map((e) => e[0]).filter((n) => n !== 'form:submitclick'), ['form:invalid']);
  x.email.value = 'a@b.pl';
  x.submit();
  x.pass(3000);
  const names = x.events.map((e) => e[0]);
  assert.equal(names.filter((n) => n === 'form:submit').length, 1);
  assert.equal(names.filter((n) => n === 'form:spam').length, 1);
  assert.equal(x.spam()[0].name, 'contact');
  assert.equal(x.sent.length, 1);
});

test('v1.14 the waiting text goes away even when the re-send is stopped by validation', () => {
  const x = spamEnvironment({ attrs: { wrapper: { 'd2-form-min-time': '2' } } });
  x.create({ validation: { EMAIL: { required: true } } });
  x.submit();
  x.email.value = '';                           // cleared while waiting
  x.pass(2000);
  assert.equal(x.sent.length, 0);
  assert.equal(x.text().style.display, 'none');
});

test('v1.14 with create() and onSubmit: the callback waits for the guard and gets no trap field', () => {
  const x = spamEnvironment();
  const calls = [];
  x.create({ honeypot: 'pulapka', minTime: 2, validation: { EMAIL: { required: true } }, onSubmit: (d) => calls.push(d) });
  x.submit();
  assert.equal(calls.length, 0);
  x.pass(2000);
  assert.equal(calls.length, 1);
  assert.equal(JSON.stringify(calls).includes('pulapka'), false);
});

test('v1.14 options beat attributes; destroy() leaves what the attributes ask for', () => {
  const x = spamEnvironment({ attrs: { wrapper: { 'd2-form-honeypot': '' } } });
  x.create({ honeypot: false, minTime: 1 });
  assert.equal(x.trap(), null);
  assert.equal(x.submit(), false);
  x.forms.destroy('contact');
  assert.equal(x.form.hasAttribute('d2-form-waiting'), false);
  x.pass(5000);
  assert.equal(x.sent.length, 0, 'the waiting submit went with the instance');
  assert.equal(x.form.querySelectorAll('input').filter((i) => i.name === 'website_confirm').length, 1);
  assert.equal(x.submit(), true);

  const y = spamEnvironment();
  y.create({ honeypot: true });
  y.forms.destroy('contact');
  assert.equal(y.trap(), null);
  assert.equal(y.form._d2SpamGuard, null);
});

test('v1.14 create() without options does not add a second trap or restart the time', () => {
  const x = spamEnvironment({ attrs: { wrapper: { 'd2-form-honeypot': '', 'd2-form-min-time': '3' } } });
  x.pass(3000);
  x.create();
  x.forms.refreshSpamGuards();
  assert.equal(x.form.querySelectorAll('input').filter((i) => i.name === 'website_confirm').length, 1);
  assert.equal(x.submit(), true);
});

test('v1.14 create() with its own options counts the time from the page start, not from create()', () => {
  const x = spamEnvironment({ attrs: { wrapper: { 'd2-form-min-time': '1' } } });
  x.pass(4000);
  x.create({ minTime: 4 });
  assert.equal(x.submit(), true);
});

test('v1.14 refreshSpamGuards(): a form added later gets the guard', () => {
  const x = spamEnvironment({ attrs: { body: { 'd2-form-honeypot': '' } } });
  const late = createElement('form');
  x.body.appendChild(late);
  assert.equal(x.forms.refreshSpamGuards(late), 1);
  assert.equal(late.querySelectorAll('input').length, 1);
});

test('v1.14 restored form: checked again from the start', () => {
  const x = spamEnvironment({ webflow: true, attrs: { wrapper: { 'd2-form-honeypot': '', 'd2-form-min-time': '2' } } });
  x.pass(2000);
  assert.equal(x.submit(), true);
  assert.equal(x.submit(), true, 'a retry after a Webflow error is not checked again');
  x.forms.restore(x.form);
  assert.equal(x.trap().name, 'website_confirm');
  assert.equal(x.submit(), false);
  x.pass(2000);
  assert.equal(x.sent.length, 3);
});

test('v1.14 funnel: the trap is no form:field and the re-send is no second press', () => {
  const x = spamEnvironment({ webflow: true, attrs: { body: { 'd2-form-honeypot': '', 'd2-form-min-time': '3' } } });
  x.form._listeners.change.forEach((fn) => fn({ type: 'change', target: x.trap() }));
  assert.equal(x.events.some((e) => e[0] === 'form:field'), false);
  x.submit();
  x.pass(3000);
  assert.equal(x.sent.length, 1);
  assert.equal(x.events.filter((e) => e[0] === 'form:submitclick').length, 1);
});

test('min-time: aria-busy sits on the pressed button, or on the submit button, only while waiting', () => {
  const x = spamEnvironment({ attrs: { wrapper: { 'd2-form-min-time': '1' } } });
  const first = createElement('button', { type: 'submit' });
  const second = createElement('button', { type: 'submit' });
  x.form.appendChild(first);
  x.form.appendChild(second);
  x.submit(second);
  assert.deepEqual([first, second].map((b) => b.getAttribute('aria-busy')), [null, 'true']);
  x.pass(1000);
  assert.equal(second.getAttribute('aria-busy'), null);

  const y = spamEnvironment({ attrs: { wrapper: { 'd2-form-min-time': '1' } } });
  const only = createElement('button', { type: 'submit' });
  y.form.appendChild(only);
  y.submit();                                    // Enter in an old browser: no submitter
  assert.equal(only.getAttribute('aria-busy'), 'true');
  y.pass(1000);
  assert.equal(only.getAttribute('aria-busy'), null);
});

const markOf = (x, name) => x.form.querySelectorAll('input').filter((i) => i.name === (name || 'SPAM_SUSPECT'));
const TRAP = { 'd2-form-honeypot': '' };
const MARK = { 'd2-form-honeypot': '', 'd2-form-spam-mark': '' };
const twice = (x) => {
  x.trap().value = 'x';
  assert.equal(x.submit(), false);
  x.trap().value = 'http://spam.example';
  assert.equal(x.submit(), true);
};

test('spam-mark: a submit that passes on a filled trap carries the hidden field and an event', () => {
  const x = spamEnvironment({ attrs: { wrapper: MARK } });
  assert.equal(markOf(x).length, 0, 'nothing before');
  twice(x);
  assert.equal(x.sent.length, 1);
  assert.equal(x.sent[0].includes('SPAM_SUSPECT'), true, 'in the form when Webflow reads it');
  assert.equal(x.sent[0].includes('website_confirm'), false);
  const m = markOf(x)[0];
  assert.deepEqual([m.type || m.getAttribute('type'), m.value, m.hasAttribute('d2-ma-ignore')], ['hidden', 'yes', true]);
  assert.deepEqual(x.spam().map((e) => e.action), ['blocked', 'marked']);
  assert.equal(JSON.stringify([x.events, x.warnings]).includes('spam.example'), false, 'never the typed value');
  x.submit();
  assert.equal(markOf(x).length, 1, 'a retry after a Webflow error keeps one mark');
});

test('spam-mark: off by default, off with "false", and never on an ordinary lead', () => {
  let x = spamEnvironment({ attrs: { wrapper: TRAP } });
  twice(x);
  assert.equal(markOf(x).length, 0);
  assert.deepEqual(x.spam().map((e) => e.action), ['blocked']);

  x = spamEnvironment({ attrs: { body: MARK, form: { 'd2-form-spam-mark': 'false' } } });
  twice(x);
  assert.equal(markOf(x).length, 0);

  x = spamEnvironment({ attrs: { wrapper: MARK } });
  assert.equal(x.submit(), true);
  assert.equal(markOf(x).length, 0, 'trap empty');

  x = spamEnvironment({ attrs: { wrapper: MARK } });
  x.trap().value = 'x';
  x.submit();
  assert.equal(x.submit(), true);
  assert.equal(markOf(x).length, 0, 'filled once, empty at the second press: a person');

  x = spamEnvironment({ attrs: { wrapper: { 'd2-form-min-time': '1', 'd2-form-spam-mark': '' } } });
  x.submit();
  x.pass(1000);
  assert.equal(x.sent.length, 1);
  assert.equal(markOf(x).length, 0, 'no trap, no mark');
});

test('spam-mark: without a trap it says so once, and stays quiet when off or complete', () => {
  const said = (y) => y.warnings.filter((w) => w.includes('without d2-form-honeypot')).length;
  let x = spamEnvironment({ attrs: { wrapper: { 'd2-form-spam-mark': '' } } });
  assert.equal(said(x), 1, 'the mark alone on the page');
  x.create({});
  assert.equal(said(x), 1, 'once per form');
  assert.equal(x.submit(), true);
  assert.equal(said(spamEnvironment({ attrs: { wrapper: { 'd2-form-min-time': '1', 'd2-form-spam-mark': '' } } })), 1);
  assert.equal(said(spamEnvironment({ attrs: { wrapper: { 'd2-form-spam-mark': 'false' } } })), 0);
  assert.equal(said(spamEnvironment({ attrs: { wrapper: MARK } })), 0);
});

test('spam-mark: own name, option over attribute, a name the form already uses', () => {
  let x = spamEnvironment({ attrs: { wrapper: Object.assign({}, TRAP, { 'data-d2-form-spam-mark': 'PODEJRZANE' }) } });
  twice(x);
  assert.equal(markOf(x, 'PODEJRZANE').length, 1);

  x = spamEnvironment({ attrs: { wrapper: MARK } });
  x.create({ spamMark: 'Z_OPCJI' });
  twice(x);
  assert.deepEqual([markOf(x).length, markOf(x, 'Z_OPCJI').length], [0, 1]);

  x = spamEnvironment({ attrs: { wrapper: Object.assign({}, TRAP, { 'd2-form-spam-mark': 'EMAIL' }) } });
  twice(x);
  assert.deepEqual([x.email.value, markOf(x, 'd2_EMAIL').length], ['a@b.pl', 1]);
  assert.equal(x.warnings.some((w) => w.includes('spam-mark')), true);
});

test('spam-mark: survives the min-time wait, leaves with a restore and with destroy()', () => {
  const x = spamEnvironment({ webflow: true, attrs: { wrapper: Object.assign({ 'd2-form-min-time': '2' }, MARK) } });
  x.trap().value = 'x';
  x.submit();
  x.trap().value = 'x';
  assert.equal(x.submit(), false);
  assert.equal(markOf(x).length, 0, 'not before it goes out');
  x.pass(2000);
  assert.equal(x.sent[0].includes('SPAM_SUSPECT'), true);
  x.forms.restore(x.form);
  assert.equal(markOf(x).length, 0, 'the next lead starts clean');
  x.pass(2000);
  assert.equal(x.submit(), true);
  assert.equal(x.sent[1].includes('SPAM_SUSPECT'), false);

  const y = spamEnvironment();
  y.create({ honeypot: true, spamMark: true });
  twice(y);
  y.forms.destroy('contact');
  assert.equal(markOf(y).length, 0);
});

// ---------------------------------------------------------------------------
// v1.15: d2-attribution-consent-required — d2-forms adds no source of its own
// ---------------------------------------------------------------------------

const BLANK_FIELDS = {
  UTM_SOURCE: '', UTM_MEDIUM: '', UTM_CAMPAIGN: '', UTM_CONTENT: '', UTM_TERM: '',
  GCLID: '', FBCLID: '', MSCLKID: '', ATTRIBUTION_PATH: '', ATTRIBUTION_STATUS: 'no-consent',
};

function blockedEnv(cookie = '') {
  const env = attributionEnv(BLANK_FIELDS, cookie);
  env.allowed = false;
  env.document.referrer = 'https://www.google.com/search?q=mieszkania';
  env.window.digi2.attribution.leadSourceAllowed = () => env.allowed;
  env.window.digi2.attribution.pageUrl = () => 'https://example.com/contact';
  env.val = (n) => { const i = env.form.querySelector('input[name="' + n + '"]'); return i ? i.value : undefined; };
  return env;
}

test('v1.15 consent-required, no consent: PAGE_REFERRER empty, UTM_* as the layer gives them (empty)', () => {
  const env = blockedEnv();
  env.window.digi2.forms.create('lead', { autoValidation: false, gaClientId: false });
  assert.equal(env.val('PAGE_REFERRER'), '');
  assert.equal(env.val('UTM_SOURCE'), '', 'not the URL value either');
  assert.equal(env.val('ATTRIBUTION_STATUS'), 'no-consent');
  assert.equal(env.val('PAGE_URL'), 'https://example.com/contact');
});

test('v1.15 consent-required: consent later fills PAGE_REFERRER on attribution:change and on submit', () => {
  const env = blockedEnv();
  env.window.digi2.forms.create('lead', { autoValidation: false, gaClientId: false });
  env.allowed = true;
  Object.assign(env.current, { UTM_SOURCE: 'google', ATTRIBUTION_STATUS: 'url' });
  env.listeners['attribution:change'].forEach((fn) => fn({}));
  assert.equal(env.val('PAGE_REFERRER'), 'https://www.google.com/search');
  assert.equal(env.val('UTM_SOURCE'), 'google');
  env.allowed = false;   // withdrawn before sending
  env.form.dispatchEvent({ type: 'submit', preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} });
  assert.equal(env.val('PAGE_REFERRER'), '');
});

test('v1.15 a loader without leadSourceAllowed (older than 1.15): PAGE_REFERRER as before', () => {
  const env = attributionEnv(ATTR_FIELDS);
  env.document.referrer = 'https://www.google.com/search?q=x';
  env.window.digi2.forms.create('lead', { autoValidation: false, gaClientId: false });
  const i = env.form.querySelector('input[name="PAGE_REFERRER"]');
  assert.equal(i.value, 'https://www.google.com/search');
});

test('v1.15 consent-required, no consent: the lead context for datalayer carries no source', () => {
  const env = outcomeEnv({
    search: '?utm_source=facebook&utm_medium=cpc&fbclid=abc123',
    attribution: {
      enabled: true, fields: () => BLANK_FIELDS, leadSourceAllowed: () => false,
      get: () => ({ last: { utm_source: 'facebook', utm_medium: 'cpc', click_type: 'fbclid' }, clicks: {} }),
    },
  });
  env.succeed();
  const d = env.of('form:success')[0].data;
  assert.equal(d.leadSource, null);
  assert.equal(d.leadMedium, null);
  assert.equal(d.hasFbclid, false);
});

test('v1.15 consent-required, no consent: no GA id even with a _ga cookie; back after consent (review #115)', () => {
  const env = blockedEnv('_ga=GA1.1.111.222');
  env.window.digi2.forms.create('lead', { autoValidation: false, pageMeta: false });
  assert.equal(env.val('GOOGLE_ANALYTICS_ID'), '');
  env.allowed = true;
  env.listeners['attribution:change'].forEach((fn) => fn({}));
  assert.equal(env.val('GOOGLE_ANALYTICS_ID'), '111.222');
});

test('v1.15 consent-required, no consent: the site\'s own PAGE_REFERRER / REFERRER field is emptied too (review #115)', () => {
  ['PAGE_REFERRER', 'REFERRER'].forEach((name) => {
    const env = blockedEnv();
    const own = createElement('input', { name });
    own.value = 'https://www.google.com/';
    env.form.appendChild(own);
    env.window.digi2.forms.create('lead', { autoValidation: false, gaClientId: false });
    assert.equal(own.value, '', name);
  });
});

test('v1.15 without consent-required the site\'s own PAGE_REFERRER field stays the site\'s', () => {
  const env = attributionEnv(ATTR_FIELDS);
  const own = createElement('input', { name: 'PAGE_REFERRER' });
  own.value = 'site-value';
  env.form.appendChild(own);
  env.window.digi2.forms.create('lead', { autoValidation: false, gaClientId: false });
  assert.equal(own.value, 'site-value');
});
