/**
 * digi2 — Forms Module
 * Loaded automatically by digi2-loader.js when d2-forms is present.
 *
 * Features:
 *   - UTM tracking, click IDs, GA client ID, IP, page meta (auto-injected hidden inputs)
 *   - Validation engine with built-in rules + custom patterns
 *   - On-blur + on-submit validation with CSS class + data-attribute error feedback
 *   - Consent master checkbox for selecting grouped consent checkboxes
 *
 * Setup in Webflow:
 *   Wrap your form in a div with: d2-form="formName"
 *   The module finds the <form> inside and enhances it.
 *
 * API:
 *   digi2.forms.create('contact', { ...options })
 *   digi2.forms.get('contact')
 *   digi2.forms.destroy('contact')
 *   digi2.forms.list()
 *   digi2.forms.validate(value, rules)            — standalone validation utility
 *   digi2.forms.addRule('ruleName', fn)            — register a custom rule globally
 *
 * Validation in create():
 *   digi2.forms.create('contact', {
 *     validation: {
 *       name:  { required: true, minLength: 2, letters: true, spaces: true },
 *       email: { required: true, email: true },
 *       phone: { required: true, phone: true },
 *     },
 *     errorClass:     'd2-error',
 *     errorAttribute: 'd2-error',
 *     errorMessages:  { minLength: 'Too short!', required: 'Fill this in.' },  — optional custom error messages
 *     autoErrorElements: true,         — auto-create [d2-form-error-text] with <label> wrapping + position:absolute
 *     errorFontSize:  '12px',          — font-size for auto-created error text
 *     errorColor:     '#ef4444',       — color for auto-created error text
 *     errorLocation:  'below',         — 'below' | 'above' (relative to input)
 *     errorWrapClass: '',              — CSS class for auto-created <label> wrapper
 *     errorWrapStyle: { marginBottom: '16px' },  — CSS object for <label> wrapper
 *     errorTextStyle: { padding: '2px 0' },      — CSS object for error text (overrides defaults)
 *     validateOn:     'blur',          — 'blur' | 'submit' | 'both' (default: 'both')
 *     onValidationError: null,         — callback(fieldName, errors, inputEl)
 *     onSubmit: null,                  — callback(data, formEl) — fires only if valid
 *   })
 *
 * Standalone:
 *   digi2.forms.validate('hello', { required: true, minLength: 3 })
 *   → { valid: true, errors: [] }
 *
 *   digi2.forms.validate('', { required: true })
 *   → { valid: false, errors: ['required'] }
 *
 * Auto-injected hidden input names:
 *   UTM_CAMPAIGN, UTM_SOURCE, UTM_MEDIUM, UTM_CONTENT, UTM_TERM,
 *   GCLID, FBCLID, MSCLKID, GOOGLE_ANALYTICS_ID,
 *   PAGE_URL, PAGE_TITLE, PAGE_REFERRER, IP_ADDRESS
 *
 * v1.13 (audit 2026-12-09), without d2-attribution: utm_* / gaclientid cookies only
 * with analytics_storage, gclid / fbclid / msclkid with ad_storage (digi2.consent()
 * of the loader); an explicit refusal deletes them. Without consent the fields get
 * this page's UTM from the URL and no click id value. PAGE_URL = origin + path +
 * consented campaign keys + pageUrlParams (d2-form-page-url-params), PAGE_REFERRER
 * without its query. Values cut to 200 characters.
 *
 * With d2-attribution on the loader (v1.11): UTM_* / GCLID / FBCLID / MSCLKID
 * come from digi2.attribution (one consistent set, no cookies, stored only
 * after consent), plus ATTRIBUTION_PATH and ATTRIBUTION_STATUS; refreshed on
 * submit and on attribution:change. README → Attribution.
 *
 * Bot protection (v1.14), off unless asked for. On the form, its wrapper or
 * <body>; "false" on a closer element switches it off there. Works on forms
 * without create() too.
 *   d2-form-honeypot               hidden trap field; value = its name
 *                                  (default "website_confirm"). Filled in = not
 *                                  sent once, a message asks to press the button
 *                                  again, and the next press goes out whatever
 *                                  the trap holds — a person is never stuck
 *   d2-form-min-time="3"           seconds since the form was ready (bare = 3,
 *                                  at most 10). A faster submit is held, the
 *                                  visitor sees "Sending…", and it sends itself
 *   d2-form-spam-message="…"       text of that message
 *   d2-form-wait-message="…"       text while a submit waits
 *   [d2-form-spam-text]            your own element for it (optional)
 *   d2-form-spam-mark              a submit that goes out with the trap filled
 *                                  in again carries a hidden field; value = its
 *                                  name (default "SPAM_SUSPECT"), sent as "yes"
 * create(): honeypot, minTime, spamMessage, waitMessage, spamMark. Event: form:spam
 * { name, formId, reason: 'honeypot' | 'min-time', action: 'blocked' | 'delayed' | 'marked' }.
 *
 * Consent wording (v1.21), off unless asked for. A ticked consent box X sends
 * two hidden fields: X_text, the sentence next to it, and X_text_mode. Consent
 * boxes: d2-consent-item, or a name / data-name starting with "consent" or
 * "zgod". Never for d2-consent-master or a name ending in _ALL / WSZYSTKIE.
 * A field X_text of your own is left alone. No sentence found = no field and a
 * console warning, never a guess.
 *   d2-form-consent-text="visible"  the sentence as it looks when sent (bare = same)
 *                       ="full"     with the part folded under "Rozwiń"
 *                       ="both"     folded: the visible sentence, then the whole
 *                                   wording after CONSENT_FOLDED; else as "full"
 *                       ="false"    off again on a closer element
 *                                   (form, its wrapper or <body>)
 *   d2-consent-text="X"             the element with the sentence of box X, when
 *                                   its label does not hold it
 *   d2-consent-text-skip            inside the wording: leave this element out
 * X_text_mode: "short" = a hidden or skipped part is not in X_text, "full" = the whole
 * wording and all of it was on the screen, "full_folded" = the whole wording,
 * a part of it still folded or cut off by CSS, "both" = the two texts.
 *
 * With d2-phone (v1.16) the `phone` rule of its fields is the module's: errors
 * phoneShort / phoneLong / phoneCode / phoneZero, texts from d2-phone-message-*
 * or errorMessages. Without d2-phone nothing changes.
 */
(function () {
  'use strict';

  window.digi2 = window.digi2 || {};

  // Responsive-aware getAttribute. Falls back to raw read when the loader
  // hasn't installed digi2.attr yet (older builds, standalone usage).
  function attr(el, name) {
    if (!el) return null;
    if (window.digi2 && typeof window.digi2.attr === 'function') {
      return window.digi2.attr(el, name, null);
    }
    return el.getAttribute(name);
  }

  // Read a d2- attribute, falling back to its data- prefixed variant.
  // Webflow users habitually write data-d2-form instead of d2-form.
  function d2attr(el, name) {
    var v = attr(el, name);
    if (v === null || v === '') v = attr(el, 'data-' + name);
    return v;
  }

  // Build a selector that matches both the bare and data- prefixed variant
  // of a d2- attribute (e.g. d2-form and data-d2-form).
  function d2sel(name, value) {
    if (value == null) {
      return '[' + name + '], [data-' + name + ']';
    }
    return '[' + name + '="' + value + '"], [data-' + name + '="' + value + '"]';
  }

  function _log(action, data) {
    if (window.digi2.log) window.digi2.log('forms', action, data);
  }

  // Fire-and-forget bus event. The datalayer module listens to these and maps
  // them onto GA4; a page without it is unaffected.
  function _emitEvent(name, data) {
    try {
      if (window.digi2 && typeof window.digi2.emit === 'function') window.digi2.emit(name, data || {});
    } catch (e) { /* a listener must never break the module */ }
  }

  function _escapeAttrValue(value) {
    return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  // ---------------------------------------------------------------------------
  // Autofill — make a filled-in field look like a typed-in one
  //
  // Chrome and Safari repaint an autofilled field with their own background and
  // text colour, so a dark form suddenly shows pale blue boxes with dark text.
  // The fix is a shadow painted over the background plus -webkit-text-fill-color
  // set to currentColor — the field's OWN colour. (It used to say `inherit`,
  // which takes the parent's colour: a wrapper styled grey turned every
  // autofilled value grey while typing stayed white.)
  //
  // Opt out with d2-form-autofill="false" on the form, a wrapper or <body>.
  // ---------------------------------------------------------------------------
  var _autofillInjected = false;

  function injectAutofillStyles() {
    if (_autofillInjected || !document.head) return;
    if (document.querySelector('[d2-form-autofill="false"], [data-d2-form-autofill="false"]')) return;
    _autofillInjected = true;

    var scopes = ['.w-form', '[d2-form]', '[data-d2-form]', 'form'];
    var fields = ['input', 'textarea', 'select'];
    var states = ['', ':hover', ':focus', ':active'];

    var body =
      '-webkit-box-shadow:0 0 0 1000px transparent inset !important;' +
      '-webkit-text-fill-color:currentColor !important;' +
      'caret-color:currentColor;' +
      'transition:background-color 5000s ease-in-out 0s;';

    // Two blocks, not one list: a browser that does not know the standard
    // :autofill would throw away the whole selector list, prefix included.
    var css = '';
    ['-webkit-autofill', 'autofill'].forEach(function (pseudo) {
      var selectors = [];
      scopes.forEach(function (scope) {
        fields.forEach(function (field) {
          states.forEach(function (state) {
            selectors.push(scope + ' ' + field + ':' + pseudo + state);
          });
        });
      });
      css += selectors.join(',') + '{' + body + '}';
    });

    var style = document.createElement('style');
    style.setAttribute('d2-form-autofill-styles', '');
    style.textContent = css;
    document.head.appendChild(style);
    _log('autofill styles injected');
  }

  function _defer(fn) {
    if (typeof setTimeout === 'function') {
      setTimeout(fn, 0);
    }
  }

  function _findWebflowCheckboxVisual(input) {
    if (!input || typeof input.closest !== 'function') return null;

    var label = input.closest('label');
    if (!label || !label.children) return null;

    for (var i = 0; i < label.children.length; i++) {
      var child = label.children[i];
      if (child === input || !child.classList) continue;
      if (child.classList.contains('w-checkbox-input')) return child;
    }

    return null;
  }

  function _syncWebflowCheckboxVisual(input) {
    var visual = _findWebflowCheckboxVisual(input);
    if (!visual || !visual.classList) return;

    if (input.checked) {
      visual.classList.add('w--redirected-checked');
    } else {
      visual.classList.remove('w--redirected-checked');
    }

    if (input.indeterminate) {
      visual.classList.add('d2-consent-indeterminate');
    } else {
      visual.classList.remove('d2-consent-indeterminate');
    }
  }

  function setupConsentMasters(root, bindings) {
    root = root || document;
    bindings = bindings || [];
    if (!root || typeof root.querySelectorAll !== 'function') return 0;

    var masters = root.querySelectorAll('[d2-consent-master]');
    if (!masters || !masters.length) return 0;

    var initialized = 0;

    masters.forEach(function (master) {
      if (!master || master.type !== 'checkbox' || master._d2ConsentMasterInit) return;

      var group = attr(master, 'd2-consent-master') || '';
      var scope = typeof master.closest === 'function' ? master.closest('form') || root : root;
      var selector = group
        ? '[d2-consent-item="' + _escapeAttrValue(group) + '"]'
        : '[d2-consent-item]';
      var items = Array.prototype.slice.call(scope.querySelectorAll(selector)).filter(function (item) {
        return item && item !== master && item.type === 'checkbox';
      });

      if (!items.length) return;

      var updateMaster = function () {
        var enabledItems = items.filter(function (item) { return !item.disabled; });
        var total = enabledItems.length;
        var checked = enabledItems.filter(function (item) { return item.checked; }).length;

        master.checked = total > 0 && checked === total;
        master.indeterminate = checked > 0 && checked < total;
        _syncWebflowCheckboxVisual(master);
      };

      var applyMaster = function () {
        var checked = master.checked;
        master.indeterminate = false;
        _syncWebflowCheckboxVisual(master);

        items.forEach(function (item) {
          if (item.disabled || item.checked === checked) return;
          item.checked = checked;
          item.indeterminate = false;
          _syncWebflowCheckboxVisual(item);
        });

        updateMaster();
      };

      var masterHandler = function () {
        applyMaster();
        _defer(applyMaster);
      };

      master.addEventListener('change', masterHandler);
      bindings.push({ el: master, handler: masterHandler });

      items.forEach(function (item) {
        var itemHandler = function () {
          updateMaster();
          _defer(updateMaster);
        };
        item.addEventListener('change', itemHandler);
        bindings.push({ el: item, handler: itemHandler });
        _syncWebflowCheckboxVisual(item);
      });

      master._d2ConsentMasterInit = true;
      updateMaster();
      initialized += 1;
      _log('consent master initialized → ' + (group || 'default'), { items: items.length });
    });

    return initialized;
  }

  // ---------------------------------------------------------------------------
  // Cookie helpers — use digi2.cookies if available, fallback to internal
  // ---------------------------------------------------------------------------
  function _setCookie(name, value, days) {
    // Always use direct cookie setting — avoids proxy/Promise issues
    // when the cookies module hasn't loaded yet.
    var date = new Date();
    date.setTime(date.getTime() + days * 864e5);
    try {
      document.cookie = encodeURIComponent(name) + '=' + encodeURIComponent(value) +
        ';expires=' + date.toUTCString() + ';path=/;SameSite=Lax' + _secure();
    } catch (e) { /* cookies blocked — this pageview still has the URL values */ }
  }

  function _deleteCookie(name) {
    try {
      document.cookie = encodeURIComponent(name) + '=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;SameSite=Lax' + _secure();
    } catch (e) { /* cookies blocked */ }
  }

  function _secure() {
    try { return window.location.protocol === 'https:' ? ';Secure' : ''; } catch (e) { return ''; }
  }

  function _getCookie(name) {
    // Always use direct cookie parsing — avoids proxy/Promise issues
    // when the cookies module hasn't loaded yet.
    var match = document.cookie.match(
      new RegExp('(?:^|;\\s*)' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=([^;]*)')
    );
    if (!match) return null;
    // A value that is not valid percent-encoding is still a value.
    try { return decodeURIComponent(match[1]); } catch (e) { return match[1]; }
  }

  // Consent Mode state of one category: 'granted' | 'denied' | 'unknown'
  // (v1.13). Read from the loader's digi2.consent(), the same sources as
  // d2-attribution; a loader without it (older than 1.13, or no loader) means
  // 'unknown' — nothing is stored, the form still gets this pageview's values.
  function _consent(category) {
    var f = window.digi2 && window.digi2.consent;
    if (typeof f !== 'function') return 'unknown';
    try { return f(category); } catch (e) { return 'unknown'; }
  }

  var CAT_UTM = 'analytics_storage';
  var CAT_ADS = 'ad_storage';
  // One campaign value in a cookie and in the lead: long enough for any real
  // campaign name, short enough that a crafted link cannot flood the CRM.
  var MAX_PARAM_LENGTH = 200;

  function _cap(v) {
    return v == null ? '' : String(v).slice(0, MAX_PARAM_LENGTH);
  }

  function _escapeHtml(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // "https://a.pl/x?y=1#z" → "https://a.pl/x"; '' for anything unreadable.
  function _stripUrl(href) {
    if (!href) return '';
    try { var u = new URL(String(href)); return u.origin + u.pathname; } catch (e) { return ''; }
  }

  // d2-attribution on the loader (v1.11): the loader's digi2.attribution is the
  // only source of UTM / click ids — no utm_* cookies. Without the flag: null,
  // and this module keeps its cookie behaviour.
  function _attr() {
    var a = window.digi2 && window.digi2.attribution;
    return a && a.enabled && typeof a.fields === 'function' ? a : null;
  }

  // v1.15: d2-attribution-consent-required on the loader and no
  // analytics_storage yet → no source in the lead: the layer empties UTM_*,
  // click ids and ATTRIBUTION_PATH, this module PAGE_REFERRER, the GA id and
  // the lead context for datalayer. A loader older than 1.15 never blocks.
  function _sourceBlocked(a) {
    if (!a || typeof a.leadSourceAllowed !== 'function') return false;
    try { return !a.leadSourceAllowed(); } catch (e) { return false; }
  }

  // ---------------------------------------------------------------------------
  // UTM & click ID param names
  // ---------------------------------------------------------------------------
  var UTM_PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  var CLICK_IDS = ['gclid', 'fbclid', 'msclkid'];

  // ---------------------------------------------------------------------------
  // Validation Engine
  // ---------------------------------------------------------------------------
  var BUILT_IN_RULES = {
    required: function (val) {
      return val !== null && val !== undefined && String(val).trim().length > 0;
    },
    email: function (val) {
      if (!val) return true; // not required by itself — pair with required
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val));
    },
    phone: function (val) {
      if (!val) return true;
      return /^[\d\s\-\+\(\)\.]{6,20}$/.test(String(val));
    },
    url: function (val) {
      if (!val) return true;
      return /^https?:\/\/.+\..+/.test(String(val));
    },
    number: function (val) {
      if (!val) return true;
      return /^-?\d+(\.\d+)?$/.test(String(val));
    },
    integer: function (val) {
      if (!val) return true;
      return /^-?\d+$/.test(String(val));
    },
    letters: function (val) {
      if (!val) return true;
      // only letters (Unicode-aware via no digits/specials check)
      return /^[a-zA-ZÀ-ÿĀ-žА-яёЁ\s\-']+$/.test(String(val));
    },
    numbers: function (val) {
      if (!val) return true;
      return /^\d+$/.test(String(val));
    },
    alphanumeric: function (val) {
      if (!val) return true;
      return /^[a-zA-Z0-9]+$/.test(String(val));
    },
    noSpaces: function (val) {
      if (!val) return true;
      return !/\s/.test(String(val));
    },
    noSpecialChars: function (val) {
      if (!val) return true;
      return /^[a-zA-Z0-9\s]+$/.test(String(val));
    },
  };

  // Rules that take a parameter value (not just boolean)
  var PARAM_RULES = {
    minLength: function (val, min) {
      if (!val) return true;
      return String(val).length >= min;
    },
    maxLength: function (val, max) {
      if (!val) return true;
      return String(val).length <= max;
    },
    min: function (val, min) {
      if (!val) return true;
      return Number(val) >= min;
    },
    max: function (val, max) {
      if (!val) return true;
      return Number(val) <= max;
    },
    pattern: function (val, regex) {
      if (!val) return true;
      var re = regex instanceof RegExp ? regex : new RegExp(regex);
      return re.test(String(val));
    },
    equals: function (val, other) {
      return String(val) === String(other);
    },
    matchField: function (val, fieldName, _form) {
      // special — resolved at validation time with form context
      if (!_form) return true;
      var otherInput = _form.querySelector('[name="' + fieldName + '"]');
      return otherInput ? String(val) === String(otherInput.value) : true;
    },
  };

  // Custom rules registered via digi2.forms.addRule()
  var customRules = {};

  // ---------------------------------------------------------------------------
  // Default error messages for built-in rules
  // Use {param} placeholder for the rule parameter value.
  // ---------------------------------------------------------------------------
  var DEFAULT_ERROR_MESSAGES = {
    required:        'This field is required.',
    email:           'Please enter a valid email address.',
    phone:           'Please enter a valid phone number.',
    url:             'Please enter a valid URL.',
    number:          'Please enter a valid number.',
    integer:         'Please enter a whole number.',
    letters:         'Only letters are allowed.',
    numbers:         'Only numbers are allowed.',
    alphanumeric:    'Only letters and numbers are allowed.',
    noSpaces:        'Spaces are not allowed.',
    noSpecialChars:  'Special characters are not allowed.',
    minLength:       'Must be at least {param} characters.',
    maxLength:       'Must be no more than {param} characters.',
    min:             'Must be at least {param}.',
    max:             'Must be no more than {param}.',
    pattern:         'Invalid format.',
    equals:          'Values do not match.',
    matchField:      'Fields do not match.',
  };

  // ---------------------------------------------------------------------------
  // Default validation rules for standard field names
  // Auto-applied when autoValidation is true (default).
  // User-provided validation rules override/extend these.
  // ---------------------------------------------------------------------------
  var DEFAULT_FIELD_RULES = {
    'NAME':           { required: true, minLength: 2, letters: true },
    'EMAIL':          { required: true, email: true },
    'PHONE':          { required: true, phone: true },
    'MESSAGE':        { required: true },
    'CONSENT_GDPR':   { required: true },
    'CONSENT_EMAIL':  { required: true },
    'CONSENT_PHONE':  { required: true },
  };

  /**
   * Validate a single value against a rules object.
   * @param {*}      value
   * @param {object} rules  e.g. { required: true, minLength: 3, email: true }
   * @param {Element} [formEl]  optional form element (for matchField)
   * @returns {{ valid: boolean, errors: string[] }}
   */
  function validateValue(value, rules, formEl) {
    var errors = [];
    var val = value !== null && value !== undefined ? String(value) : '';

    for (var ruleName in rules) {
      if (!rules.hasOwnProperty(ruleName)) continue;
      var ruleVal = rules[ruleName];

      // Skip disabled rules
      if (ruleVal === false) continue;

      var passed = true;

      if (BUILT_IN_RULES[ruleName]) {
        // Boolean rules: { required: true, email: true }
        passed = BUILT_IN_RULES[ruleName](val);
      } else if (PARAM_RULES[ruleName]) {
        // Parameterized rules: { minLength: 3 }
        passed = PARAM_RULES[ruleName](val, ruleVal, formEl);
      } else if (customRules[ruleName]) {
        // Custom rules
        passed = customRules[ruleName](val, ruleVal, formEl);
      } else {
        console.warn('[digi2.forms] Unknown validation rule: ' + ruleName);
        continue;
      }

      if (!passed) {
        errors.push(ruleName);
      }
    }

    return { valid: errors.length === 0, errors: errors };
  }

  // ---------------------------------------------------------------------------
  // FormManager (internal)
  // ---------------------------------------------------------------------------
  class FormManager {
    constructor(name, options = {}) {
      this.name = name;

      this.options = {
        formSelector: null,
        utmTracking: true,
        clickIdTracking: true,
        gaClientId: true,
        ipTracking: false,
        pageMeta: true,
        pageUrlParams: null,          // v1.13: extra query keys kept in PAGE_URL, e.g. ['lokal'] or 'lokal|id'
        honeypot: null,               // v1.14: true | 'fieldName' — hidden trap field; false = off despite the attribute
        minTime: null,                // v1.14: seconds — a faster submit waits and then sends itself
        spamMessage: null,            // v1.14: text shown when the trap field was filled in
        waitMessage: null,            // v1.14: text shown while a too-fast submit waits
        spamMark: null,               // true | 'fieldName' — hidden field on a submit that passed with a filled trap
        cookieDurationDays: 365,
        customFields: {},
        ipApiUrl: 'https://api.ipify.org?format=json',
        autoValidation: true,         // auto-detect NAME, EMAIL, PHONE, etc. and apply default rules
        validation: null,             // { fieldName: { rule: value, ... }, ... } — overrides/extends auto rules
        errorClass: 'd2-error',       // CSS class added to invalid fields
        errorAttribute: 'd2-error', // attribute set on invalid fields (value = error names)
        errorSelector: '[d2-form-error-text]', // selector for error message element inside input's parent
        errorDisplay: 'inline',       // 'inline' = per-field errors | 'summary' = one block above submit
        errorMessages: null,          // { ruleName: 'Custom message', ... } — overrides default error messages
        autoErrorElements: false,     // auto-create [d2-form-error-text] elements for each validated field
        errorFontSize: '12px',        // font-size for auto-created error text
        errorColor: '#ef4444',        // color for auto-created error text
        errorLocation: 'below',       // 'below' | 'above' — placement relative to input
        errorWrapClass: '',           // CSS class for auto-created <label> wrapper
        errorWrapStyle: null,         // CSS object for <label> wrapper, e.g. { marginBottom: '16px' }
        errorTextStyle: null,         // CSS object for error text element (overrides default absolute styles)
        inputOnError: null,           // CSS object applied to invalid inputs, e.g. { borderColor: '#ef4444', boxShadow: '0 0 0 2px rgba(239,68,68,0.2)' }
        inputOnValid: null,           // CSS object applied when input becomes valid (resets), e.g. { borderColor: '', boxShadow: '' }
        summarySelector: '[d2-form-summary]', // selector for summary error container (errorDisplay: 'summary')
        summaryMessage: 'Please fix the following errors:', // heading text for summary
        validateOn: 'both',           // 'blur' | 'submit' | 'both'
        liveRevalidate: true,         // re-validate an already-invalid field on every keystroke
        onValidationError: null,      // callback(fieldName, errors, inputEl)
        resetAfterSuccess: null,      // seconds — leave Webflow's "Thank you" state and
                                      // restore the blank form (see watchWebflowForm)
        onSubmit: null,               // callback(data, formEl) — only fires if valid
        onReady: null,
        ...options,
      };

      this.formElement = null;
      this._injectedInputs = [];
      this._autoCreatedElements = [];
      this._autoCreatedWrappers = [];
      this._inputFilters = [];
      this._consentMasterBindings = [];
      this._boundBlurHandler = null;
      this._boundChangeHandler = null;
      this._boundInputHandler = null;
      this._boundSubmitHandler = null;
      this._invalidFields = {};

      this._init();
    }

    // ---- Lifecycle ----------------------------------------------------------

    _init() {
      this.formElement = this._findForm();

      if (!this.formElement) {
        console.warn(`[digi2.forms] "${this.name}" — form not found.`);
        return;
      }

      _log('init → ' + this.name, { errorMessages: !!this.options.errorMessages, options: this.options });

      // 1. Neutralize browser autofill background color
      this._injectAutofillReset();

      // 2. Capture URL params (cookies only with consent)
      this._captureUrlParams();

      // 3. Inject hidden fields
      this._injectTrackingFields();
      if (!_attr()) {
        var selfCk = this;
        // Consent may come after load: values and PAGE_URL follow it.
        this._boundTrackingRefresh = function () {
          if (!selfCk.formElement) return;
          selfCk._persistTracking();
          selfCk._injectCookieTrackingFields();
          if (selfCk.options.pageMeta) selfCk._setTrackingField('PAGE_URL', selfCk._pageUrl(), false);
        };
        this.formElement.addEventListener('submit', this._boundTrackingRefresh, true);
        if (window.digi2.on) window.digi2.on('consent:updated', this._boundTrackingRefresh);
      } else {
        var selfAttr = this;
        this._boundAttributionRefresh = function () {
          var a = _attr();
          if (a && selfAttr.formElement) selfAttr._injectAttributionFields(a);
        };
        // Capture phase, registered before validation: Webflow reads the form after.
        this.formElement.addEventListener('submit', this._boundAttributionRefresh, true);
        // The layer's own subscription (v1.11.2): another listener throwing on
        // the event bus cannot skip this one. Older loaders: the bus.
        var layer = _attr();
        if (layer && typeof layer.onChange === 'function') this._attributionUnsub = layer.onChange(this._boundAttributionRefresh);
        else if (window.digi2.on) window.digi2.on('attribution:change', this._boundAttributionRefresh);
      }

      // 4. Wire consent master checkboxes
      this._setupConsentMasters();

      // 4b. Optional: come back from Webflow's success state after N seconds
      if (this.options.resetAfterSuccess) {
        watchWebflowForm(this.formElement, this.options.resetAfterSuccess);
      }

      // 5. Build validation rules (auto-detect + user overrides)
      this._resolvedValidation = this._buildValidationRules();

      if (this._resolvedValidation && Object.keys(this._resolvedValidation).length > 0) {
        _log('validation setup → ' + this.name, this._resolvedValidation);

        // 5b. Auto-create error text elements if enabled
        this._createAutoErrorElements();

        this._setupValidation();

        // 5c. Attach realtime input filters (e.g. phone fields strip letters)
        this._setupInputFilters();

        // Remove native `required` attributes on fields that digi2 validates.
        // Browser validation fires before JS submit handlers, blocking digi2
        // from showing its own inline errors on the first click.
        var self = this;
        for (var fieldName in this._resolvedValidation) {
          if (!this._resolvedValidation.hasOwnProperty(fieldName)) continue;
          var input = this.formElement.querySelector('[name="' + fieldName + '"]');
          if (input && input.hasAttribute('required')) {
            input.removeAttribute('required');
            _log('removed native required → ' + fieldName);
          }
        }
        // Also disable Webflow's novalidate isn't always set
        this.formElement.setAttribute('novalidate', '');
      }

      // 5d. Optional bot protection (trap field, minimum time)
      armSpamGuard(this.formElement, this.options);

      // 6. IP tracking (async). v1.13 (audit 2026-12-09): the visitor's
      // address goes to the IP service only with analytics_storage granted;
      // consent given later fetches it then (consent:updated).
      if (this.options.ipTracking && _consent(CAT_UTM) === 'granted') {
        this._fetchAndInjectIp(true);
      } else {
        if (this.options.ipTracking) {
          var selfIp = this;
          this._injectField('IP_ADDRESS', '');
          this._boundIpConsent = function () {
            if (!selfIp.formElement || _consent(CAT_UTM) !== 'granted') return;
            if (window.digi2.off) window.digi2.off('consent:updated', selfIp._boundIpConsent);
            selfIp._boundIpConsent = null;
            selfIp._fetchAndInjectIp(false);
          };
          if (window.digi2.on) window.digi2.on('consent:updated', this._boundIpConsent);
        }
        this._fireReady();
      }
    }

    destroy() {
      this._injectedInputs.forEach(function (input) {
        if (input.parentNode) input.parentNode.removeChild(input);
      });
      this._injectedInputs = [];

      // Clean up auto-created error elements
      this._autoCreatedElements.forEach(function (el) {
        if (el.parentNode) el.parentNode.removeChild(el);
      });
      this._autoCreatedElements = [];

      // Unwrap auto-created label wrappers (move input back, remove label)
      this._autoCreatedWrappers.forEach(function (entry) {
        var wrapper = entry.wrapper;
        var input = entry.input;
        var parent = wrapper.parentNode;
        if (!parent) return;
        parent.insertBefore(input, wrapper);
        parent.removeChild(wrapper);
      });
      this._autoCreatedWrappers = [];

      if (this.formElement && this._boundBlurHandler) {
        this.formElement.removeEventListener('focusout', this._boundBlurHandler);
      }
      if (this.formElement && this._boundChangeHandler) {
        this.formElement.removeEventListener('change', this._boundChangeHandler);
      }
      if (this.formElement && this._boundInputHandler) {
        this.formElement.removeEventListener('input', this._boundInputHandler);
      }
      if (this.formElement && this._boundSubmitHandler) {
        this.formElement.removeEventListener('submit', this._boundSubmitHandler);
      }
      if (this._boundAttributionRefresh) {
        if (this.formElement) this.formElement.removeEventListener('submit', this._boundAttributionRefresh, true);
        if (this._attributionUnsub) { this._attributionUnsub(); this._attributionUnsub = null; }
        else if (window.digi2.off) window.digi2.off('attribution:change', this._boundAttributionRefresh);
        this._boundAttributionRefresh = null;
      }
      if (this.formElement && this.formElement._d2Forms === this) this.formElement._d2Forms = null;
      this._attributionNames = null;
      if (this._boundTrackingRefresh) {
        if (this.formElement) this.formElement.removeEventListener('submit', this._boundTrackingRefresh, true);
        if (window.digi2.off) window.digi2.off('consent:updated', this._boundTrackingRefresh);
        this._boundTrackingRefresh = null;
      }
      if (this._boundIpConsent) {
        if (window.digi2.off) window.digi2.off('consent:updated', this._boundIpConsent);
        this._boundIpConsent = null;
      }
      if (this._boundPersist) {
        try { window.removeEventListener('pagehide', this._boundPersist); } catch (e) { /* no window events */ }
        this._boundPersist = null;
      }

      this._inputFilters.forEach(function (entry) {
        entry.input.removeEventListener('input', entry.handler);
      });
      this._inputFilters = [];

      this._consentMasterBindings.forEach(function (entry) {
        entry.el.removeEventListener('change', entry.handler);
      });
      this._consentMasterBindings = [];

      // The JS options go with the instance; attributes on the page stay valid.
      if (this.formElement) {
        disarmSpamGuard(this.formElement);
        armSpamGuard(this.formElement);
      }

      this.formElement = null;
    }

    // ---- Find form ----------------------------------------------------------

    _findForm() {
      // Direct element reference (used by createAll)
      if (this.options._formElement) {
        return this.options._formElement;
      }

      if (this.options.formSelector) {
        return document.querySelector(this.options.formSelector);
      }

      var wrapper = document.querySelector(d2sel('d2-form', this.name));
      if (wrapper) {
        if (wrapper.tagName === 'FORM') return wrapper;
        return wrapper.querySelector('form');
      }

      return null;
    }

    // ---- Autofill background reset -----------------------------------------

    /**
     * Inject a <style> tag that removes the browser autofill background color
     * (Chrome/Safari's yellow/blue :-webkit-autofill highlight).
     * Scoped to this form's inputs only.
     */
    _injectAutofillReset() {
      injectAutofillStyles();
    }

    // ---- Auto-detection of validation rules --------------------------------

    /**
     * Build final validation rules by:
     * 1. Scanning the form for inputs with known names (NAME, EMAIL, etc.)
     * 2. Applying default rules from DEFAULT_FIELD_RULES
     * 3. Merging/overriding with user-provided validation option
     */
    _buildValidationRules() {
      var merged = {};

      // Auto-detect: scan form for inputs matching known field names
      var autoFound = [];
      if (this.options.autoValidation && this.formElement) {
        for (var fieldName in DEFAULT_FIELD_RULES) {
          if (!DEFAULT_FIELD_RULES.hasOwnProperty(fieldName)) continue;
          var input = this.formElement.querySelector('[name="' + fieldName + '"]');
          if (input) {
            merged[fieldName] = Object.assign({}, DEFAULT_FIELD_RULES[fieldName]);
            autoFound.push(fieldName);
          }
        }
        if (autoFound.length > 0) {
          _log('auto-detected fields', autoFound);
        } else {
          _log('no standard fields found (NAME, EMAIL, PHONE, MESSAGE, CONSENT_*)');
        }
      }

      // Auto-detect [required] attribute on any input not already in merged
      var requiredFound = [];
      if (this.options.autoValidation && this.formElement) {
        var allInputs = this.formElement.querySelectorAll('input[required], textarea[required], select[required]');
        allInputs.forEach(function (el) {
          if (!el.name || el.type === 'hidden') return;
          if (!merged[el.name]) {
            merged[el.name] = { required: true };
            requiredFound.push(el.name);
          }
        });
        if (requiredFound.length > 0) {
          _log('auto-detected [required] fields', requiredFound);
        }
      }

      // Log all form fields for debugging
      if (this.formElement) {
        var debugInputs = this.formElement.querySelectorAll('input, textarea, select');
        var inputNames = [];
        debugInputs.forEach(function (el) {
          if (el.name && el.type !== 'hidden') inputNames.push(el.name);
        });
        _log('all form fields found', inputNames);
      }

      // User overrides: merge on top (per-field, per-rule)
      if (this.options.validation) {
        var userFields = [];
        for (var key in this.options.validation) {
          if (!this.options.validation.hasOwnProperty(key)) continue;
          if (merged[key]) {
            Object.assign(merged[key], this.options.validation[key]);
          } else {
            merged[key] = Object.assign({}, this.options.validation[key]);
          }
          userFields.push(key);
        }
        _log('user validation overrides', userFields);
      }

      // Log final resolved rules
      var resolvedNames = Object.keys(merged);
      if (resolvedNames.length > 0) {
        _log('final validation rules', merged);
      } else {
        _log('no validation rules to apply');
      }

      return merged;
    }

    // ---- Consent master checkboxes -----------------------------------------

    _setupConsentMasters() {
      setupConsentMasters(this.formElement, this._consentMasterBindings);
    }

    // ---- Error message resolution -------------------------------------------

    /**
     * Resolve the human-readable error message for a given rule.
     * Priority: user errorMessages > default messages > rule name fallback.
     * @param {string} ruleName   e.g. 'minLength'
     * @param {*}      ruleParam  e.g. 30 (the param value from the rule config)
     * @returns {string}
     */
    _getErrorMessage(ruleName, ruleParam) {
      var userMessages = this.options.errorMessages;
      var isCustom = !!(userMessages && userMessages[ruleName]);
      var msg = (isCustom ? userMessages[ruleName] : null)
        || (this._phoneMessages && this._phoneMessages[ruleName])   // phoneShort / phoneLong / phoneCode / phoneZero
        || DEFAULT_ERROR_MESSAGES[ruleName] || ruleName;
      _log('error message → ' + ruleName, { custom: isCustom, message: msg });
      if (ruleParam !== undefined && ruleParam !== true) {
        msg = msg.replace(/\{param\}/g, String(ruleParam));
      }
      return msg;
    }

    // ---- Auto-create error text elements --------------------------------------

    /**
     * For each validated field, auto-create a [d2-form-error-text] element
     * inside a <label> wrapper with position:absolute so it doesn't affect layout.
     *
     * If the input is already inside a <label>, reuses it.
     * Otherwise creates a new <label> and wraps the input.
     */
    _createAutoErrorElements() {
      if (!this.options.autoErrorElements || !this.formElement) return;
      if (!this._resolvedValidation) return;

      var opts = this.options;
      var created = [];

      for (var fieldName in this._resolvedValidation) {
        if (!this._resolvedValidation.hasOwnProperty(fieldName)) continue;

        var input = this.formElement.querySelector('[name="' + fieldName + '"]');
        if (!input || input.type === 'hidden' || input.type === 'checkbox' || input.type === 'radio') continue;

        // Skip if an error element already exists for this input
        if (this._findErrorElement(input)) continue;

        // --- Ensure input is inside a <label> with position:relative ---
        var existingLabel = input.closest('label');
        var wrapper;

        if (existingLabel) {
          wrapper = existingLabel;
          wrapper.style.position = 'relative';
          wrapper.style.display = 'block';
        } else {
          wrapper = document.createElement('label');
          wrapper.style.position = 'relative';
          wrapper.style.display = 'block';
          if (opts.errorWrapClass) wrapper.className = opts.errorWrapClass;

          input.parentNode.insertBefore(wrapper, input);
          wrapper.appendChild(input);

          this._autoCreatedWrappers.push({ wrapper: wrapper, input: input });
        }

        // Apply custom wrapper styles
        if (opts.errorWrapStyle) {
          Object.assign(wrapper.style, opts.errorWrapStyle);
        }

        // --- Create error text element (absolutely positioned) ---
        var errorEl = document.createElement('div');
        errorEl.setAttribute('d2-form-error-text', '');
        errorEl.style.display = 'none';
        errorEl.style.position = 'absolute';
        errorEl.style.left = '0';
        errorEl.style.width = '100%';
        errorEl.style.fontSize = opts.errorFontSize;
        errorEl.style.color = opts.errorColor;
        errorEl.style.pointerEvents = 'none';

        if (opts.errorLocation === 'above') {
          errorEl.style.bottom = '100%';
        } else {
          errorEl.style.top = '100%';
        }

        // Apply custom error text styles (overrides defaults)
        if (opts.errorTextStyle) {
          Object.assign(errorEl.style, opts.errorTextStyle);
        }

        wrapper.appendChild(errorEl);
        this._autoCreatedElements.push(errorEl);
        created.push(fieldName);
      }

      if (created.length > 0) {
        _log('auto-created error elements', created);
      }
    }

    // ---- Validation ---------------------------------------------------------

    _setupValidation() {
      var self = this;
      var validateOn = this.options.validateOn;
      // d2-phone (v1.16) asks whether this form shows the error of its field.
      this.formElement._d2Forms = this;

      // Blur validation (delegated via focusout)
      if (validateOn === 'blur' || validateOn === 'both') {
        this._boundBlurHandler = function (e) {
          var input = e.target;
          if (!input || !input.name) return;
          var fieldName = input.name;
          if (self._resolvedValidation[fieldName]) {
            self._validateField(fieldName, input);
          }
        };
        this.formElement.addEventListener('focusout', this._boundBlurHandler);

        this._boundChangeHandler = function (e) {
          var input = e.target;
          if (!input || !input.name) return;
          var fieldName = input.name;
          if (!self._resolvedValidation[fieldName]) return;

          var type = String(input.type || '').toLowerCase();
          if (type === 'checkbox' || type === 'radio' || input.tagName === 'SELECT') {
            self._validateField(fieldName, input);
          }
        };
        this.formElement.addEventListener('change', this._boundChangeHandler);

        // Live re-validation while typing — only for fields already marked
        // invalid, so errors clear the moment the value becomes valid but
        // never appear mid-typing on a fresh field.
        if (this.options.liveRevalidate !== false) {
          this._boundInputHandler = function (e) {
            var input = e.target;
            if (!input || !input.name) return;
            var fieldName = input.name;
            if (!self._resolvedValidation[fieldName]) return;
            if (self._invalidFields[fieldName]) {
              self._validateField(fieldName, input);
            }
          };
          this.formElement.addEventListener('input', this._boundInputHandler);
        }
      }

      // Submit validation — use capture phase to run BEFORE Webflow's handler
      if (validateOn === 'submit' || validateOn === 'both') {
        this._boundSubmitHandler = function (e) {
          var allValid = self.validateAll();

          if (!allValid) {
            _emitEvent('form:invalid', { name: self.name, formId: self.formElement && self.formElement.id });
            e.preventDefault();
            e.stopImmediatePropagation();
            return false;
          }

          // After validation (errors show at once), before form:submit (a held
          // submit is not reported twice).
          if (holdSpamSubmit(self.formElement, e)) return false;

          _emitEvent('form:submit', { name: self.name, formId: self.formElement && self.formElement.id });

          // If onSubmit callback exists, prevent default and call it
          if (typeof self.options.onSubmit === 'function') {
            e.preventDefault();
            self.options.onSubmit(self.getData(), self.formElement);
          }
        };
        this.formElement.addEventListener('submit', this._boundSubmitHandler, true);
      }
    }

    // ---- Realtime input filters --------------------------------------------

    /**
     * Attach realtime `input`-event filters that strip disallowed characters
     * from fields based on their validation rules.
     *
     * Currently:
     *   - phone: true  → allow digits, spaces and + - ( ) .
     *                    (kept in sync with the `phone` validation rule so a
     *                    formatted number like "+48 123 123 123" isn't stripped)
     */
    _setupInputFilters() {
      if (!this.formElement || !this._resolvedValidation) return;

      for (var fieldName in this._resolvedValidation) {
        if (!this._resolvedValidation.hasOwnProperty(fieldName)) continue;
        var rules = this._resolvedValidation[fieldName];

        if (rules.phone === true) {
          var input = this.formElement.querySelector('[name="' + fieldName + '"]');
          if (!input || input.type === 'hidden') continue;
          this._attachInputFilter(input, /[^\d\s+\-().]/g, 'phone');
        }
      }
    }

    /**
     * Attach a character-stripping listener to an input. Preserves caret
     * position when characters are removed so typing feels natural.
     */
    _attachInputFilter(inputEl, disallowedRegex, label) {
      var handler = function () {
        var val = inputEl.value;
        var filtered = val.replace(disallowedRegex, '');
        if (val === filtered) return;
        var pos = inputEl.selectionStart;
        var diff = val.length - filtered.length;
        inputEl.value = filtered;
        try {
          inputEl.setSelectionRange(pos - diff, pos - diff);
        } catch (e) { /* unsupported on some input types */ }
      };
      inputEl.addEventListener('input', handler);
      this._inputFilters.push({ input: inputEl, handler: handler });
      _log('input filter attached → ' + (label || 'custom') + ' [' + inputEl.name + ']');
    }

    /**
     * Find the closest [d2-form-error-text] element for a given input.
     * Searches siblings first, then walks up to 3 parent levels.
     */
    _findErrorElement(inputEl) {
      if (!inputEl) return null;
      var parent = inputEl.parentElement;
      for (var i = 0; i < 3 && parent; i++) {
        // Check direct children only — querySelector would search the
        // entire subtree and match error elements belonging to other fields.
        var children = parent.children;
        for (var j = 0; j < children.length; j++) {
          if (children[j].hasAttribute('d2-form-error-text')) return children[j];
        }
        parent = parent.parentElement;
      }
      return null;
    }

    /**
     * Show or hide the error element for a field.
     *
     * Uses a single [d2-form-error-text] element per field.
     * Text content is set from errorMessages (custom or default).
     * Shows the first failed rule's message.
     *
     * Webflow setup:
     *   <label>
     *     <input name="EMAIL">
     *     <div d2-form-error-text style="display:none"></div>
     *   </label>
     */
    _updateErrorElement(errorEl, errors, isValid, fieldRules) {
      if (!errorEl) return;

      if (isValid) {
        errorEl.style.display = 'none';
        errorEl.textContent = '';
        return;
      }

      // Show the first error message
      var firstRule = errors[0];
      var ruleParam = fieldRules ? fieldRules[firstRule] : undefined;
      var msg = this._getErrorMessage(firstRule, ruleParam);
      errorEl.textContent = msg;
      errorEl.style.display = 'block';

      _log('show error → ' + firstRule, msg);
    }

    /**
     * Find the closest element carrying `attrName` for a given input — direct
     * children of up to 3 ancestor levels, so it only matches an element in
     * this field's own wrapper (used for success/error state toggles).
     */
    _findFieldEl(inputEl, attrName) {
      if (!inputEl) return null;
      var parent = inputEl.parentElement;
      for (var i = 0; i < 3 && parent; i++) {
        var children = parent.children;
        for (var j = 0; j < children.length; j++) {
          if (children[j].hasAttribute(attrName)) return children[j];
        }
        parent = parent.parentElement;
      }
      return null;
    }

    /**
     * Toggle a field's state elements (visibility only, no text):
     *   [d2-form-success] — shown when valid AND filled
     *   [d2-form-error]   — shown when invalid (any value)
     * These are separate from [d2-form-error-text], which injects the message
     * text. Use them for icons/badges (e.g. 🟢/🔴) you don't want overwritten.
     * Hiding clears inline display; showing restores the CSS default.
     *
     * Webflow setup (inside the input wrapper):
     *   <span d2-form-success style="display:none">🟢</span>
     *   <span d2-form-error   style="display:none">🔴</span>
     */
    _setStateVisible(el, visible) {
      if (!el) return;
      if (!visible) { el.style.display = 'none'; return; }
      // Clear the inline display first so the author's CSS layout wins.
      el.style.display = '';
      // …but if a CSS rule still hides it (e.g. .icon{display:none}), clearing
      // the inline style is a no-op — force a visible value so it actually shows.
      try {
        if (typeof getComputedStyle === 'function' && getComputedStyle(el).display === 'none') {
          el.style.display = 'inline-flex';
        }
      } catch (e) {}
    }

    _updateStateElements(inputEl, isValid, hasValue) {
      this._setStateVisible(this._findFieldEl(inputEl, 'd2-form-success'), isValid && hasValue);
      this._setStateVisible(this._findFieldEl(inputEl, 'd2-form-error'), !isValid);
    }

    /**
     * Validate a single field by name.
     * @param {string} fieldName
     * @param {Element} [inputEl] — auto-found if not provided
     * @returns {{ valid: boolean, errors: string[] }}
     */
    _validateField(fieldName, inputEl) {
      if (!inputEl) {
        inputEl = this.formElement.querySelector('[name="' + fieldName + '"]');
      }
      if (!inputEl) return { valid: true, errors: [] };

      var rules = this._resolvedValidation[fieldName];
      if (!rules) return { valid: true, errors: [] };

      // For checkboxes, use checked state as the value
      var val = inputEl.type === 'checkbox' ? (inputEl.checked ? 'on' : '') : inputEl.value;

      // A field of the phone module (v1.16, only on pages with d2-phone):
      // checked as the visitor sees it, and the module's verdict on the length
      // and the dialing code replaces the general `phone` rule.
      var phone = inputEl._d2Phone || null;
      if (phone) val = phone.shown();

      var result = validateValue(val, rules, this.formElement);
      if (phone) result = this._withPhone(phone, result);

      _log('validate field → ' + fieldName, { value: val, valid: result.valid, errors: result.errors });

      // Find the closest [d2-form-error-text] element for this input
      var errorEl = this._findErrorElement(inputEl);

      // Determine the target element for error styling.
      // If the input is hidden (checkbox, opacity:0, display:none, type:hidden),
      // apply error styles to the closest <label> parent instead.
      var computedStyle = getComputedStyle(inputEl);
      var isHidden = inputEl.type === 'hidden' ||
        inputEl.type === 'checkbox' ||
        inputEl.type === 'radio' ||
        computedStyle.display === 'none' ||
        computedStyle.visibility === 'hidden' ||
        parseFloat(computedStyle.opacity) < 0.1;

      var styleTarget = isHidden ? inputEl.closest('label') || inputEl : inputEl;

      // Track invalid state for live re-validation on input
      if (result.valid) delete this._invalidFields[fieldName];
      else this._invalidFields[fieldName] = true;

      // Apply/remove error indicators
      if (result.valid) {
        styleTarget.classList.remove(this.options.errorClass);
        styleTarget.removeAttribute(this.options.errorAttribute);
        if (this.options.inputOnValid) {
          Object.assign(styleTarget.style, this.options.inputOnValid);
        }
      } else {
        styleTarget.classList.add(this.options.errorClass);
        styleTarget.setAttribute(this.options.errorAttribute, result.errors.join(','));
        if (this.options.inputOnError) {
          Object.assign(styleTarget.style, this.options.inputOnError);
        }

        if (typeof this.options.onValidationError === 'function') {
          this.options.onValidationError(fieldName, result.errors, inputEl);
        }
      }

      // Update inline error element with message text
      if (this.options.errorDisplay === 'inline') {
        this._updateErrorElement(errorEl, result.errors, result.valid, rules);
      }

      // Toggle the inline success/error state elements (icons, badges…)
      this._updateStateElements(inputEl, result.valid, String(val).trim() !== '');

      return result;
    }

    _withPhone(phone, result) {
      var errors = result.errors.filter(function (name) { return name !== 'phone'; });
      var err = errors.indexOf('required') === -1 ? phone.error() : null;
      if (err) {
        errors.unshift(err.rule);
        this._phoneMessages = this._phoneMessages || {};
        this._phoneMessages[err.rule] = err.message;
      }
      return { valid: errors.length === 0, errors: errors };
    }

    /**
     * Validate all fields defined in the resolved validation rules.
     * @returns {boolean} true if all valid
     */
    validateAll() {
      var allValid = true;
      var validation = this._resolvedValidation;
      var failedFields = [];

      for (var fieldName in validation) {
        if (!validation.hasOwnProperty(fieldName)) continue;
        var result = this._validateField(fieldName);
        if (!result.valid) {
          allValid = false;
          failedFields.push({ name: fieldName, errors: result.errors });
        }
      }

      // Summary mode: update the summary block
      if (this.options.errorDisplay === 'summary') {
        this._updateSummary(failedFields, allValid);
      }

      return allValid;
    }

    // ---- Summary error display ----------------------------------------------

    /**
     * Find or create the summary error container.
     * Looks for [d2-form-summary] inside the form.
     * If not found, creates one and inserts it before the submit button.
     */
    _getSummaryElement() {
      if (!this.formElement) return null;

      var el = this.formElement.querySelector(this.options.summarySelector);
      if (el) return el;

      // Auto-create: insert before submit button
      el = document.createElement('div');
      el.setAttribute('d2-form-summary', '');
      el.style.display = 'none';

      var submitBtn = this.formElement.querySelector('[type="submit"], button:not([type])');
      if (submitBtn) {
        submitBtn.parentNode.insertBefore(el, submitBtn);
      } else {
        this.formElement.appendChild(el);
      }

      _log('summary element auto-created');
      return el;
    }

    /**
     * Update the summary block with failed field names / errors.
     */
    _updateSummary(failedFields, allValid) {
      var summaryEl = this._getSummaryElement();
      if (!summaryEl) return;
      var self = this;

      if (allValid) {
        summaryEl.style.display = 'none';
        summaryEl.innerHTML = '';
        return;
      }

      var html = '<p>' + this.options.summaryMessage + '</p><ul>';
      failedFields.forEach(function (field) {
        var fieldRules = self._resolvedValidation[field.name] || {};
        var messages = field.errors.map(function (ruleName) {
          return self._getErrorMessage(ruleName, fieldRules[ruleName]);
        });
        // Field names and messages as text: a name or a message with markup
        // is shown, never run (audit 2026-12-09). summaryMessage stays HTML.
        html += '<li><strong>' + _escapeHtml(field.name) + '</strong>: ' + _escapeHtml(messages.join(', ')) + '</li>';
      });
      html += '</ul>';

      summaryEl.innerHTML = html;
      summaryEl.style.display = 'flex';

      _log('summary updated', failedFields);
    }

    /**
     * Clear all validation errors from the form.
     */
    clearErrors() {
      if (!this.formElement) return;
      var self = this;
      var errorClass = this.options.errorClass;
      var errorAttr = this.options.errorAttribute;

      // Remove error class, attribute, and restore styles on inputs
      var errorInputs = this.formElement.querySelectorAll('.' + errorClass);
      errorInputs.forEach(function (el) {
        el.classList.remove(errorClass);
        el.removeAttribute(errorAttr);
        if (self.options.inputOnValid) {
          Object.assign(el.style, self.options.inputOnValid);
        }
      });

      // Hide all inline error elements
      var allErrorEls = this.formElement.querySelectorAll('[d2-form-error-text]');
      allErrorEls.forEach(function (el) {
        el.style.display = 'none';
        el.textContent = '';
      });

      // Hide summary block
      var summaryEl = this.formElement.querySelector(this.options.summarySelector);
      if (summaryEl) {
        summaryEl.style.display = 'none';
        summaryEl.innerHTML = '';
      }
    }

    // ---- Capture URL params, store them only with consent ---------------------
    //
    // v1.13 (audit 2026-12-09): utm_* / click ids from the URL are kept in
    // memory for this pageview and go into the form either way, but a cookie is
    // written only with consent: utm_* and gaclientid with analytics_storage,
    // gclid / fbclid / msclkid with ad_storage. An explicit refusal deletes
    // them. Consent that comes later (banner click, then the next page) is
    // caught on consent:updated, on submit and when the page is left
    // (pagehide), so a visitor who accepts still carries the campaign on.

    _captureUrlParams() {
      if (_attr()) { _log('d2-attribution → no utm / click id cookies'); return; }
      var landing = { utm: {}, click: {} };
      try {
        var urlParams = new URLSearchParams(window.location.search);
        UTM_PARAMS.forEach(function (p) { var v = urlParams.get(p); if (v) landing.utm[p] = _cap(v); });
        CLICK_IDS.forEach(function (p) { var v = urlParams.get(p); if (v) landing.click[p] = _cap(v); });
      } catch (e) {
        console.error('[digi2.forms] Error capturing URL params:', e);
      }
      this._landing = landing;
      this._persistTracking();

      var self = this;
      // consent:updated is handled by _boundTrackingRefresh (_init); a banner
      // that speaks only Consent Mode is caught here, before the next page.
      this._boundPersist = function () { self._persistTracking(); };
      try { window.addEventListener('pagehide', this._boundPersist); } catch (e) { /* no window events */ }
    }

    // Write what consent allows, delete what was refused. Safe to call often.
    _persistTracking() {
      var landing = this._landing || { utm: {}, click: {} };
      var days = this.options.cookieDurationDays;
      var utm = _consent(CAT_UTM), ads = _consent(CAT_ADS);
      try {
        if (this.options.utmTracking) {
          UTM_PARAMS.forEach(function (p) {
            if (utm === 'granted' && landing.utm[p]) _setCookie(p, landing.utm[p], days);
            else if (utm === 'denied') _deleteCookie(p);
          });
        }
        if (this.options.clickIdTracking) {
          CLICK_IDS.forEach(function (p) {
            if (ads === 'granted' && landing.click[p]) _setCookie(p, landing.click[p], days);
            else if (ads === 'denied') _deleteCookie(p);
          });
        }
        if (this.options.gaClientId) {
          if (utm === 'granted' && !_getCookie('gaclientid')) {
            var clientId = this._getGAClientId();
            if (clientId) _setCookie('gaclientid', clientId, days);
          } else if (utm === 'denied') {
            _deleteCookie('gaclientid');
          }
        }
      } catch (e) {
        console.error('[digi2.forms] Error storing URL params:', e);
      }
    }

    _getGAClientId() {
      var gaCookie = _getCookie('_ga');
      if (gaCookie) {
        var parts = gaCookie.split('.');
        if (parts.length === 4) return parts[2] + '.' + parts[3];
      }
      return null;
    }

    // ---- Inject hidden fields -----------------------------------------------

    /**
     * Check if the form already has a field with this name (any case).
     * Prevents duplicate tracking fields when the user already placed
     * equivalent fields in Webflow (e.g. UTM_SOURCE vs utm_source_hidden).
     */
    // Cookie mode (no d2-attribution): name and alias only, exactly as up to
    // v1.11.1 — data-input-name never stops an injection here.
    _hasField(name) {
      return !!this._findField(name, false);
    }

    // The input this form already has for a digi2 field: same name in any
    // case, or a known alias (GOOGLE_ADS_ID for GCLID…); with legacy (only the
    // d2-attribution path) also the name of the old inline script
    // (utm_source_hidden, page_url…) in data-input-name or, v1.13.1, in name.
    // null when none.
    _findField(name, legacy) {
      if (!this.formElement) return null;
      // Exact match
      var exact = this.formElement.querySelector('input[name="' + name + '"]');
      if (exact) return exact;

      // Known aliases: digi2 field name → common Webflow equivalents (uppercase)
      var ALIASES = {
        'GCLID':              ['GOOGLE_ADS_ID'],
        'FBCLID':             ['META_ADS_ID'],
        'MSCLKID':            ['BING_ADS_ID'],
        'GOOGLE_ANALYTICS_ID':['GACLIENTID', 'GA_CLIENT_ID'],
        'PAGE_URL':           [],
        'PAGE_TITLE':         [],
        'PAGE_REFERRER':      ['REFERRER'],
        'IP_ADDRESS':         [],
      };

      // Build list of names to check
      var upper = name.toUpperCase();
      var namesToCheck = [upper];
      var aliases = ALIASES[upper];
      if (aliases) {
        namesToCheck = namesToCheck.concat(aliases);
      }

      // Also the convention of the sites' old inline tracking script:
      // data-input-name="utm_source_hidden", "gclid_hidden", "gaclientid_hidden".
      var LEGACY_INPUT_NAMES = {
        'UTM_SOURCE': 'utm_source_hidden', 'UTM_MEDIUM': 'utm_medium_hidden',
        'UTM_CAMPAIGN': 'utm_campaign_hidden', 'UTM_CONTENT': 'utm_content_hidden',
        'UTM_TERM': 'utm_term_hidden', 'GCLID': 'gclid_hidden', 'FBCLID': 'fbclid_hidden',
        'MSCLKID': 'msclkid_hidden', 'GOOGLE_ANALYTICS_ID': 'gaclientid_hidden', 'PAGE_URL': 'page_url',
        'PAGE_TITLE': 'page_title',
      };
      var legacyName = legacy ? LEGACY_INPUT_NAMES[upper] : null;
      if (legacyName) namesToCheck = namesToCheck.concat([legacyName.toUpperCase()]);

      var inputs = this.formElement.querySelectorAll('input');
      for (var i = 0; i < inputs.length; i++) {
        var inputUpper = String(inputs[i].name || '').toUpperCase();
        for (var j = 0; j < namesToCheck.length; j++) {
          if (inputUpper === namesToCheck[j]) return inputs[i];
        }
        if (legacyName && inputs[i].getAttribute && inputs[i].getAttribute('data-input-name') === legacyName) return inputs[i];
      }
      return null;
    }

    _injectTrackingFields() {
      var attribution = _attr();
      if (attribution) this._injectAttributionFields(attribution);
      else this._injectCookieTrackingFields();
      this._injectPageFields();
    }

    // d2-attribution: one consistent set from the loader (the last visit with
    // a source — never fields from two campaigns), the visit history in
    // ATTRIBUTION_PATH and ATTRIBUTION_STATUS, PAGE_URL without what consent
    // does not allow. Same names Make already maps.
    // v1.11.2: a field the form already has (same name in any case, or an alias
    // such as GOOGLE_ADS_ID) gets the layer's value too — with the flag the
    // layer is the only source, and leaving the site's field to an old script
    // reading utm_* cookies (which the layer removes) sent empty UTM to Make.
    // Called again on submit and on attribution:change — consent may come late.
    _injectAttributionFields(attribution) {
      var self = this;
      if (!this._attributionNames) {
        var names = [];
        if (this.options.utmTracking) {
          names.push('UTM_SOURCE', 'UTM_MEDIUM', 'UTM_CAMPAIGN', 'UTM_CONTENT', 'UTM_TERM',
            'ATTRIBUTION_PATH', 'ATTRIBUTION_STATUS');
        }
        if (this.options.clickIdTracking) names.push('GCLID', 'FBCLID', 'MSCLKID');
        if (this.options.gaClientId) names.push('GOOGLE_ANALYTICS_ID');
        if (this.options.pageMeta) names.push('PAGE_URL');
        this._attributionNames = names;
      }
      var f = attribution.fields();
      var blocked = _sourceBlocked(attribution);
      f.GOOGLE_ANALYTICS_ID = blocked || _consent(CAT_UTM) === 'denied' ? '' : (this._getGAClientId() || '');
      // v1.13.1: the layer drops every query key consent does not allow and
      // keeps the ones pageUrlParams / d2-form-page-url-params list.
      f.PAGE_URL = typeof attribution.pageUrl === 'function' ? attribution.pageUrl(this._pageUrlParams()) : this._pageUrl();
      this._attributionNames.forEach(function (n) {
        var v = f[n] || '';
        var own = self._findField(n, true);
        if (own) { own.value = v; return; }
        var optional = n === 'GCLID' || n === 'FBCLID' || n === 'MSCLKID';
        if (optional && !v) return;
        self._injectField(n, v);
      });
      // v1.15: the referrer is a source too — empty until consent, then back.
      if (this.options.pageMeta && this._findField('PAGE_REFERRER', false)) {
        this._setTrackingField('PAGE_REFERRER', this._pageReferrer(), false);
      }
      // A referrer field the site put in the form itself (PAGE_REFERRER,
      // REFERRER) is the site's and normally left alone — but not while
      // consent-required blocks the source (review #115).
      if (blocked) {
        var ownRef = this._findField('PAGE_REFERRER', false);
        if (ownRef) ownRef.value = '';
      }
    }

    // Origin and path only: the query of the previous page is not ours to keep.
    // Empty while d2-attribution-consent-required waits for consent (v1.15).
    _pageReferrer() {
      return _sourceBlocked(_attr()) ? '' : _stripUrl(document.referrer);
    }

    // Without d2-attribution. This pageview's URL wins over a stored cookie;
    // click id values only with ad_storage (as d2-attribution does), so the
    // lead carries nothing the visitor refused. A field the site already has
    // is left alone. Called again on submit and on consent:updated.
    _injectCookieTrackingFields() {
      var self = this;
      var landing = this._landing || { utm: {}, click: {} };
      var ads = _consent(CAT_ADS) === 'granted';

      if (this.options.utmTracking) {
        UTM_PARAMS.forEach(function (p) {
          self._setTrackingField(p.toUpperCase(), landing.utm[p] || _cap(_getCookie(p)), false);
        });
      }
      if (this.options.clickIdTracking) {
        CLICK_IDS.forEach(function (p) {
          var val = ads ? (landing.click[p] || _cap(_getCookie(p))) : '';
          self._setTrackingField(p.toUpperCase(), val, true);
        });
      }
      if (this.options.gaClientId) {
        // analytics_storage refused: no GA client id in the lead, even if an
        // old _ga / gaclientid cookie is still there (review #98).
        var ga = _consent(CAT_UTM) === 'denied' ? '' : (_getCookie('gaclientid') || this._getGAClientId() || '');
        this._setTrackingField('GOOGLE_ANALYTICS_ID', ga, false);
      }
    }

    // A field the site put in the form stays the site's. Ours is updated; an
    // optional one (click ids) is added only once it has a value.
    _setTrackingField(name, value, optional) {
      var own = this._findField(name, false);
      if (own && this._injectedInputs.indexOf(own) === -1) { _log('skip duplicate → ' + name); return; }
      if (own) { own.value = value; return; }
      if (optional && !value) { _log('skip empty click ID → ' + name); return; }
      this._injectField(name, value);
    }

    // PAGE_URL without d2-attribution (v1.13, audit 2026-12-09): the full
    // address could carry an e-mail, a reset token or a magic link into the
    // CRM. Kept: origin and path, utm_* with analytics_storage, click ids with
    // ad_storage, and the keys listed in pageUrlParams / d2-form-page-url-params.
    // No #hash. digi2.attribution.pageUrl() works the same way, with its own
    // longer key lists (utm_id, gbraid, wbraid, dclid, ttclid).
    _pageUrl() {
      var u;
      try { u = new URL(String(window.location.href)); } catch (e) { return ''; }
      // No prototype: ?constructor=… or ?toString=… must not pass as "listed" (review #105).
      var keep = Object.create(null);
      if (_consent(CAT_UTM) === 'granted') UTM_PARAMS.forEach(function (k) { keep[k] = true; });
      if (_consent(CAT_ADS) === 'granted') CLICK_IDS.forEach(function (k) { keep[k] = true; });
      this._pageUrlParams().forEach(function (k) { keep[k] = true; });
      var out = u.origin + u.pathname;
      var parts = [];
      u.searchParams.forEach(function (v, k) {
        if (keep[k] === true) parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(_cap(v)));
      });
      return parts.length ? out + '?' + parts.join('&') : out;
    }

    _pageUrlParams() {
      var raw = this.options.pageUrlParams;
      if (raw == null && this.formElement) {
        var host = this.formElement.closest ? this.formElement.closest('[d2-form-page-url-params], [data-d2-form-page-url-params]') : null;
        if (host) raw = host.getAttribute('d2-form-page-url-params') || host.getAttribute('data-d2-form-page-url-params');
      }
      if (!raw) return [];
      var list = Array.isArray(raw) ? raw : String(raw).split(/[|,]/);
      return list.map(function (k) { return String(k).trim(); }).filter(Boolean);
    }

    _injectPageFields() {
      if (this.options.pageMeta) {
        // With d2-attribution PAGE_URL is the layer's (_injectAttributionFields).
        if (!_attr()) this._setTrackingField('PAGE_URL', this._pageUrl(), false);
        // With d2-attribution the old script's page_title field is filled too
        // (v1.13.1) — without the flag that field stays the site's.
        var title = _attr() ? this._findField('PAGE_TITLE', true) : null;
        if (title && this._injectedInputs.indexOf(title) === -1) title.value = document.title;
        else if (!this._hasField('PAGE_TITLE')) {
          this._injectField('PAGE_TITLE', document.title);
        }
        this._setTrackingField('PAGE_REFERRER', this._pageReferrer(), false);
      }

      var custom = this.options.customFields;
      for (var key in custom) {
        if (custom.hasOwnProperty(key)) {
          this._injectField(key, custom[key]);
        }
      }
    }

    _injectField(name, value) {
      if (!this.formElement) return;

      _log('inject field → ' + name, value);

      var existing = this.formElement.querySelector('input[name="' + name + '"]');
      if (existing) {
        existing.value = value;
        return;
      }

      var input = document.createElement('input');
      input.type = 'hidden';
      input.name = name;
      input.value = value;
      this.formElement.appendChild(input);
      this._injectedInputs.push(input);
    }

    // ---- IP tracking --------------------------------------------------------

    _fetchAndInjectIp(withReady) {
      var self = this;

      fetch(this.options.ipApiUrl)
        .then(function (res) { return res.json(); })
        .then(function (data) {
          var ip = data.ip || data.IP || '';
          self._injectField('IP_ADDRESS', ip);
        })
        .catch(function (err) {
          console.warn('[digi2.forms] IP fetch failed:', err);
          self._injectField('IP_ADDRESS', '');
        })
        .finally(function () {
          if (withReady) self._fireReady();
        });
    }

    // ---- Ready callback -----------------------------------------------------

    _fireReady() {
      if (typeof this.options.onReady === 'function') {
        this.options.onReady(this);
      }
    }

    // ---- Public helpers -----------------------------------------------------

    getData() {
      var data = {};
      this._injectedInputs.forEach(function (input) {
        data[input.name] = input.value;
      });
      return data;
    }

    setField(name, value) {
      this._injectField(name, value);
    }
  }

  // ---------------------------------------------------------------------------
  // Register module on digi2 namespace
  // ---------------------------------------------------------------------------
  var registry = {};

  // ---------------------------------------------------------------------------
  // Context capture — d2-form-data-<field>="value"
  // Put data attributes on any container; a click inside it copies them into
  // the form as hidden fields (named <field>, optionally prefixed). Handy for
  // "which product/plan did they click?" before opening a form popup.
  //
  //   <div d2-form-data-product="Pro plan" d2-form-data-target="lead">
  //     <button d2-show-popup="lead">Ask about this</button>
  //   </div>
  //
  // Reserved suffixes: -target (which form receives the data; defaults to all
  // registered forms) and -prefix (prepended to every field name).
  // Both d2-form-data-* and data-d2-form-data-* are recognised.
  // ---------------------------------------------------------------------------
  var FORM_DATA_RE = /^(?:data-)?d2-form-data-(.+)$/;

  // Iterate an element's attributes across real DOM (NamedNodeMap) and the
  // plain-object shape used by the test harness.
  function _eachAttr(el, cb) {
    var attrs = el && el.attributes;
    if (!attrs) return;
    if (typeof attrs.length === 'number') {
      for (var i = 0; i < attrs.length; i++) cb(attrs[i].name, attrs[i].value);
    } else {
      Object.keys(attrs).forEach(function (k) { cb(k, attrs[k]); });
    }
  }

  function _hasFormData(el) {
    var found = false;
    _eachAttr(el, function (name) {
      if (FORM_DATA_RE.test(name) && !/-(?:target|prefix)$/.test(name)) found = true;
    });
    return found;
  }

  function _readFormData(el) {
    var out = { fields: {}, target: null, prefix: '', count: 0 };
    _eachAttr(el, function (name, value) {
      var m = FORM_DATA_RE.exec(name);
      if (!m) return;
      var key = m[1];
      if (key === 'target') { out.target = value; return; }
      if (key === 'prefix') { out.prefix = value; return; }
      out.fields[key] = value;
      out.count++;
    });
    return out;
  }

  function _findFormDataContainer(node) {
    while (node && node.attributes != null) {
      if (_hasFormData(node)) return node;
      node = node.parentNode;
    }
    return null;
  }

  function _applyFormData(data) {
    if (!data || !data.count) return;
    var targets;
    if (data.target) {
      if (!registry[data.target]) {
        console.warn('[digi2.forms] d2-form-data-target="' + data.target + '" — no such form registered.');
        return;
      }
      targets = [registry[data.target]];
    } else {
      targets = Object.keys(registry).map(function (k) { return registry[k]; });
    }
    targets.forEach(function (form) {
      Object.keys(data.fields).forEach(function (f) {
        form.setField(data.prefix + f, data.fields[f]);
      });
    });
    _log('context capture', { target: data.target || '*', prefix: data.prefix, fields: data.fields });
  }

  function setupFormDataCapture() {
    if (!document.addEventListener) return;
    // Capture phase so the data lands before a popup opens or the page navigates.
    document.addEventListener('click', function (e) {
      var container = _findFormDataContainer(e.target);
      if (container) _applyFormData(_readFormData(container));
    }, true);
  }

  window.digi2.forms = {
    create: function (name, options) {
      if (registry[name]) {
        console.warn('[digi2.forms] "' + name + '" already exists. Destroy it first or use a different name.');
        return registry[name];
      }
      var instance = new FormManager(name, options);
      registry[name] = instance;
      return instance;
    },

    /**
     * Auto-initialize [d2-form] elements on the page.
     *
     * Usage:
     *   createAll({ ...options })               — all [d2-form] elements
     *   createAll('contact-form', { ...opts })  — only [d2-form="contact-form"]
     *
     * Multiple elements with the same name get unique registry keys:
     *   contact-form, contact-form-2, contact-form-3, etc.
     *
     * @param {string} [nameFilter]  — only init elements with this d2-form value
     * @param {object} [options]     — shared options applied to all forms
     * @returns {object[]} array of created FormManager instances
     */
    createAll: function (nameFilter, options) {
      // Allow createAll({ opts }) without name filter
      if (typeof nameFilter === 'object' && nameFilter !== null) {
        options = nameFilter;
        nameFilter = null;
      }
      options = options || {};

      var selector = nameFilter
        ? d2sel('d2-form', nameFilter)
        : d2sel('d2-form');
      var wrappers = document.querySelectorAll(selector);
      var created = [];
      var nameCount = {};

      wrappers.forEach(function (wrapper) {
        var baseName = d2attr(wrapper, 'd2-form');
        if (!baseName) return;

        // Generate unique registry key for duplicates
        nameCount[baseName] = (nameCount[baseName] || 0) + 1;
        var registryKey = nameCount[baseName] === 1
          ? baseName
          : baseName + '-' + nameCount[baseName];

        if (registry[registryKey]) return;

        // Pass the wrapper element directly via formSelector so
        // FormManager doesn't re-query and hit the first match only
        var form = wrapper.tagName === 'FORM' ? wrapper : wrapper.querySelector('form');
        if (!form) {
          _log('createAll: no <form> found in → ' + baseName);
          return;
        }

        // Pass direct element reference — avoids duplicate ID issues
        var opts = Object.assign({}, options, { _formElement: form });
        var instance = new FormManager(registryKey, opts);
        registry[registryKey] = instance;
        created.push(instance);
      });

      _log('createAll → ' + created.length + ' forms', created.map(function (f) { return f.name; }));
      return created;
    },

    get: function (name) {
      return registry[name];
    },

    destroy: function (name) {
      var instance = registry[name];
      if (instance) {
        instance.destroy();
        delete registry[name];
      }
    },

    list: function () {
      return Object.keys(registry);
    },

    /**
     * Set a field on a registered form, creating a hidden input if needed.
     * @param {string} formName
     * @param {string} field
     * @param {*}      value
     */
    setField: function (formName, field, value) {
      var instance = registry[formName];
      if (!instance) {
        console.warn('[digi2.forms] "' + formName + '" not found.');
        return;
      }
      instance.setField(field, value);
    },

    /**
     * Programmatic context capture. Reads d2-form-data-* from `el` (or its
     * nearest ancestor that carries them) and copies the values into the
     * target form(s) as hidden fields — the same thing a click does.
     * @param {Element} el           Container or any element inside it
     * @param {string}  [targetName] Override d2-form-data-target
     * @returns {object} the captured { field: value } map
     */
    captureFrom: function (el, targetName) {
      var container = _findFormDataContainer(el) || el;
      var data = _readFormData(container);
      if (targetName) data.target = targetName;
      _applyFormData(data);
      return data.fields;
    },

    /**
     * Standalone validation utility — validate any value against rules.
     * @param {*}      value
     * @param {object} rules   e.g. { required: true, minLength: 3, email: true }
     * @returns {{ valid: boolean, errors: string[] }}
     */
    validate: function (value, rules) {
      return validateValue(value, rules);
    },

    /**
     * Register a custom validation rule globally.
     * @param {string}   name  Rule name
     * @param {function} fn    (value, ruleParam, formEl) → boolean
     */
    addRule: function (name, fn) {
      if (typeof fn !== 'function') {
        console.warn('[digi2.forms] addRule expects a function.');
        return;
      }
      customRules[name] = fn;
    },

    initConsentMasters: function (root) {
      return setupConsentMasters(root || document, []);
    },

    /**
     * Bring Webflow forms back from their success state after `seconds`
     * (default 30) instead of leaving "Thank you" up until a reload.
     *
     *   digi2.forms.autoReset()        — every .w-form on the page
     *   digi2.forms.autoReset(15)      — after 15 s
     *   digi2.forms.autoReset(15, el)  — only inside `el`
     *
     * Per form, the attribute does the same: <div class="w-form" d2-form-reset="15">
     * Fields are cleared, hidden tracking values survive, and an ERROR state
     * only has its message removed — what the visitor typed stays.
     */
    autoReset: function (seconds, root) {
      var scope = root || document;
      // querySelectorAll only looks INSIDE the root, so passing the .w-form
      // itself (the obvious thing to do) would match nothing. Include it.
      var wraps = [];
      if (scope.classList && scope.classList.contains('w-form')) wraps.push(scope);
      wraps = wraps.concat(Array.prototype.slice.call(scope.querySelectorAll('.w-form')));
      var n = 0;
      for (var i = 0; i < wraps.length; i++) {
        if (watchWebflowForm(wraps[i], seconds)) n++;
      }
      _log('autoReset armed on ' + n + ' form(s)');
      return n;
    },

    /** Restore one form right now (takes the wrapper or the <form>). */
    restore: function (target) {
      return restoreWebflowForm(target);
    },

    /** Re-scan for [d2-form-reset] after injecting markup. */
    refreshResets: function (root) {
      bootFormResets(root);
    },

    /** Re-scan for d2-form-honeypot / d2-form-min-time after injecting markup. */
    refreshSpamGuards: function (root) {
      return bootSpamGuards(root);
    },

    /**
     * Initialize password toggle on all [d2-password-toggle] elements.
     * Clicking toggles the associated input between type="password" and type="text".
     *
     * Webflow setup:
     *   <label>
     *     Password
     *     <input type="password" name="password">
     *     <button type="button" d2-password-toggle>Show</button>
     *   </label>
     *
     * Options:
     *   d2-password-toggle            — toggles sibling/parent input
     *   d2-password-toggle="#my-input" — toggles specific input by selector
     *   d2-password-show="Show"       — text when password is hidden
     *   d2-password-hide="Hide"       — text when password is visible
     */
    initPasswordToggles: function () {
      document.addEventListener('click', function (e) {
        var toggle = e.target.closest('[d2-password-toggle]');
        if (!toggle) return;

        e.preventDefault();

        // Find the target input
        var targetSel = attr(toggle, 'd2-password-toggle');
        var input = null;

        if (targetSel && targetSel !== '') {
          input = document.querySelector(targetSel);
        }

        if (!input) {
          // Look for sibling or parent input
          var parent = toggle.parentElement;
          if (parent) input = parent.querySelector('input[type="password"], input[type="text"][d2-pw]');
        }

        if (!input) return;

        if (input.type === 'password') {
          input.type = 'text';
          input.setAttribute('d2-pw', 'visible');
          var hideText = attr(toggle, 'd2-password-hide');
          if (hideText) toggle.textContent = hideText;
          _log('password toggle → visible');
        } else {
          input.type = 'password';
          input.removeAttribute('d2-pw');
          var showText = attr(toggle, 'd2-password-show');
          if (showText) toggle.textContent = showText;
          _log('password toggle → hidden');
        }
      });

      _log('password toggles initialized');
    },
  };

  // ---------------------------------------------------------------------------
  // Submission outcome — the signal that the SERVER accepted the form
  //
  // The submit handler fires after client-side validation, before Webflow has
  // even sent the request. Treating that as a lead counts spam-guard refusals,
  // plan limits and network failures as conversions, and feeds that back to
  // Google Ads and Meta as training data.
  //
  // Webflow's own success state is the honest signal, so we watch for it and
  // put it on the bus as `form:success` (and `form:failure` for .w-form-fail).
  // What listens to those — if anything — is the datalayer module's business.
  //
  // Deliberately separate from watchWebflowForm(): that one exists to restore
  // the form and only runs where the site asked for auto-reset. Measurement
  // must not depend on, or switch on, an unrelated feature.
  // ---------------------------------------------------------------------------
  function _formNameFor(formEl) {
    for (var name in registry) {
      if (!Object.prototype.hasOwnProperty.call(registry, name)) continue;
      if (registry[name] && registry[name].formElement === formEl) return name;
    }
    return null;
  }

  // Everything the library already knows at the moment a lead lands. Read from
  // the DOM and the first-party cookies — never the values people typed.
  function _outcomeContext(formEl) {
    var ctx = {};
    try { ctx.formLocation = window.location.pathname || '/'; } catch (e) {}
    var attribution = _attr();
    if (_sourceBlocked(attribution)) {
      // v1.15: no consent, no source — not in the lead, not in the dataLayer.
      ctx.leadSource = null;
      ctx.leadMedium = null;
      ctx.leadCampaign = null;
      ctx.hasGclid = false;
      ctx.hasFbclid = false;
    } else if (attribution) {
      try {
        var snap = attribution.get();
        var last = snap.last || {};
        ctx.leadSource = last.utm_source || null;
        ctx.leadMedium = last.utm_medium || null;
        ctx.leadCampaign = last.utm_campaign || null;
        ctx.hasGclid = !!(snap.clicks.gclid || last.click_type === 'gclid');
        ctx.hasFbclid = !!(snap.clicks.fbclid || last.click_type === 'fbclid');
      } catch (e) { /* attribution failed — lead without source */ }
    } else try {
      var params = new URLSearchParams(window.location.search);
      ctx.leadSource = params.get('utm_source') || _getCookie('utm_source') || null;
      ctx.leadMedium = params.get('utm_medium') || _getCookie('utm_medium') || null;
      ctx.leadCampaign = params.get('utm_campaign') || _getCookie('utm_campaign') || null;
      // Booleans, not the ids themselves: a click id is user-identifying and
      // has no business in an analytics payload.
      ctx.hasGclid = !!(params.get('gclid') || _getCookie('gclid'));
      ctx.hasFbclid = !!(params.get('fbclid') || _getCookie('fbclid'));
    } catch (e) { /* URLSearchParams missing, cookies blocked */ }
    try {
      // Consent boxes are marked with d2-consent-item where the site uses the
      // consent groups; otherwise fall back to the CONSENT_* naming this module
      // injects. Filtering in JS rather than in the selector keeps it working
      // for a lowercase name and doesn't depend on attribute-prefix selectors.
      var boxes = formEl.querySelectorAll('input');
      var total = 0, granted = 0;
      for (var i = 0; i < boxes.length; i++) {
        var box = boxes[i];
        if (box.type !== 'checkbox') continue;
        var isConsent = box.hasAttribute('d2-consent-item')
          || box.hasAttribute('data-d2-consent-item')
          || /^consent/i.test(box.name || '');
        if (!isConsent) continue;
        total++;
        if (box.checked) granted++;
      }
      if (total) ctx.consentMarketing = granted === total;
    } catch (e) { /* no consent checkboxes */ }
    return ctx;
  }

  function _emitOutcome(kind, formEl) {
    if (!formEl) return;
    var payload = { name: _formNameFor(formEl), formId: formEl.id || null };
    if (kind === 'success') {
      var ctx = _outcomeContext(formEl);
      for (var k in ctx) {
        if (Object.prototype.hasOwnProperty.call(ctx, k)) payload[k] = ctx[k];
      }
    }
    _log('form ' + kind, payload);
    _emitEvent('form:' + kind, payload);
  }

  /**
   * Watch one .w-form for Webflow's success/error state and report it on the
   * bus. Idempotent per wrapper; independent of the auto-reset observer.
   */
  function observeFormOutcome(target) {
    var parts = _webflowParts(target);
    var wrapper = parts.wrapper;
    if (!wrapper || !parts.form) return false;
    if (wrapper._d2OutcomeBound) return true;
    if (typeof MutationObserver !== 'function') return false;
    wrapper._d2OutcomeBound = true;

    // Seed from the CURRENT state and only report transitions into it. A page
    // whose .w-form-done is visible on load — easy to leave that way in the
    // Designer — must not report a lead on every pageview, which is the exact
    // failure this whole thing exists to remove.
    var wasDone = _isShown(parts.done);
    var wasFail = _isShown(parts.fail);

    var check = function () {
      var isDone = _isShown(parts.done);
      var isFail = _isShown(parts.fail);
      if (isDone && !wasDone) _emitOutcome('success', parts.form);
      if (isFail && !wasFail) _emitOutcome('failure', parts.form);
      wasDone = isDone;
      wasFail = isFail;
    };

    var observer = new MutationObserver(check);
    observer.observe(wrapper, { attributes: true, subtree: true, attributeFilter: ['style'] });
    return true;
  }

  // ---------------------------------------------------------------------------
  // Funnel — where people drop out of a form
  //
  // Submitted / not submitted says nothing about WHY. These three tell you
  // whether anyone starts, which field they stall on, and whether they push
  // the button and get bounced by validation:
  //
  //   form:start        first interaction with the form   (once per visit)
  //   form:field        a field was filled in or changed  (once per field)
  //   form:submitclick  the button was pressed            (before validation)
  //
  // Names and types only — never a value anyone typed. That is a hard line:
  // an email address in a dataLayer push is both a GDPR problem and a breach
  // of the GA4 terms.
  //
  // Volume is why `form:field` fires on the first change of each field rather
  // than on every blur: a 12-field form would otherwise put a dozen events per
  // visitor into GA4. The datalayer module keeps all three in their own
  // `forms-detail` group, so a site can switch them off without losing the
  // submit/lead events.
  // ---------------------------------------------------------------------------
  var FUNNEL_SESSION_PREFIX = 'd2FormStart:';

  function _fieldIdentity(el) {
    if (!el || el.tagName === undefined || el._d2SpamTrap) return null;
    var tag = String(el.tagName).toUpperCase();
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return null;
    var type = String(el.type || (tag === 'SELECT' ? 'select' : 'text')).toLowerCase();
    if (type === 'hidden' || type === 'submit' || type === 'button') return null;
    // The NAME of the field, never its contents.
    var name = el.name || el.getAttribute('name') || el.id || type;
    return { name: name, type: type };
  }

  function _startedThisVisit(key) {
    try { return sessionStorage.getItem(FUNNEL_SESSION_PREFIX + key) === '1'; }
    catch (e) { return false; }
  }

  function _markStarted(key) {
    try { sessionStorage.setItem(FUNNEL_SESSION_PREFIX + key, '1'); } catch (e) { /* private mode */ }
  }

  /**
   * Wire the funnel events on one Webflow form. Idempotent per wrapper.
   */
  function wireFormFunnel(target) {
    var parts = _webflowParts(target);
    var wrapper = parts.wrapper;
    var formEl = parts.form;
    if (!wrapper || !formEl) return false;
    if (wrapper._d2FunnelBound) return true;
    wrapper._d2FunnelBound = true;

    var base = function () {
      return { name: _formNameFor(formEl), formId: formEl.id || null };
    };
    var startKey = formEl.id || _formNameFor(formEl) || 'form';
    var seenFields = {};
    var started = false;

    var markStart = function () {
      if (started) return;
      started = true;
      // Once per visit, not once per pageview: a form in the header would
      // otherwise report a start on every page someone opens.
      if (_startedThisVisit(startKey)) return;
      _markStarted(startKey);
      _emitEvent('form:start', base());
    };

    formEl.addEventListener('focusin', function (e) {
      if (!_fieldIdentity(e.target)) return;
      markStart();
    }, true);

    formEl.addEventListener('change', function (e) {
      var field = _fieldIdentity(e.target);
      if (!field) return;
      markStart();
      var key = field.name + ':' + field.type;
      if (seenFields[key]) return;      // first change per field only
      seenFields[key] = true;
      var payload = base();
      payload.fieldName = field.name;
      payload.fieldType = field.type;
      _emitEvent('form:field', payload);
    }, true);

    // One press, one event. A click on the submit button raises BOTH click and
    // submit, so the two handlers below share a short guard rather than
    // reporting the same attempt twice.
    var lastAttempt = 0;
    var reportAttempt = function () {
      if (formEl._d2SpamResend) return;   // the module's own re-send, nobody pressed anything
      var now = Date.now();
      if (now - lastAttempt < 500) return;
      lastAttempt = now;
      _emitEvent('form:submitclick', base());
    };

    // Capture phase, so it runs before validation refuses anything:
    // form_submit_click minus form_submit is "pressed the button and got
    // bounced by validation". Also covers submitting with Enter.
    formEl.addEventListener('submit', reportAttempt, true);

    // A click that never becomes a submit — the browser's own required-field
    // check, or a handler blocking it — is still someone pressing the button.
    formEl.addEventListener('click', function (e) {
      var t = e.target;
      if (!t) return;
      var type = String(t.type || '').toLowerCase();
      var tag = String(t.tagName || '').toUpperCase();
      if (type === 'submit' || (tag === 'BUTTON' && type !== 'button')) reportAttempt();
    }, true);

    return true;
  }

  // Arm every Webflow form on the page. Cheap (one observer per form, reading
  // only), and it means a confirmed lead is reported whether or not the site
  // registered the form with create().
  function bootFormOutcomes(root) {
    var scope = root || document;
    var wraps = scope.querySelectorAll('.w-form');
    for (var i = 0; i < wraps.length; i++) {
      observeFormOutcome(wraps[i]);
      wireFormFunnel(wraps[i]);
    }
  }

  // ---------------------------------------------------------------------------
  // Auto-reset after a Webflow success
  //
  // Webflow's success state is terminal: it hides the <form> and leaves
  // .w-form-done up until the page is reloaded. On anything people submit more
  // than once — a booking widget, "report another", a form living inside a
  // popup that reopens — that dead end is the wrong resting state.
  //
  //   <div class="w-form" d2-form-reset="30">    <!-- seconds; bare = 30 -->
  //
  // or for every form on the page:  digi2.forms.autoReset(30)
  // or per registered form:         create('contact', { resetAfterSuccess: 30 })
  //
  // A success restores the blank form. An ERROR only clears the error message
  // and leaves every field alone — wiping what somebody typed because the
  // server hiccuped would be its own bug.
  // ---------------------------------------------------------------------------
  var DEFAULT_RESET_SECONDS = 30;

  function _isShown(el) {
    if (!el) return false;
    if (el.style && el.style.display === 'none') return false;
    if (el.style && el.style.display) return true;      // inline block/flex — Webflow's doing
    if (typeof getComputedStyle === 'function') {
      try { return getComputedStyle(el).display !== 'none'; } catch (e) { /* fall through */ }
    }
    return false;
  }

  // Locate Webflow's three parts from either the wrapper or the <form>.
  function _webflowParts(el) {
    if (!el) return {};
    var wrapper = (el.tagName === 'FORM')
      ? (typeof el.closest === 'function' ? el.closest('.w-form') : el.parentElement)
      : el;
    if (!wrapper) wrapper = el.parentElement;
    var form = (el.tagName === 'FORM') ? el : (wrapper && wrapper.querySelector('form'));
    return {
      wrapper: wrapper,
      form: form,
      done: wrapper && wrapper.querySelector('.w-form-done'),
      fail: wrapper && wrapper.querySelector('.w-form-fail'),
    };
  }

  /**
   * Put a submitted Webflow form back to its blank, ready state.
   * Returns whether anything was restored.
   */
  function restoreWebflowForm(target) {
    var parts = _webflowParts(target);
    if (!parts.form) return false;

    // form.reset() restores DOM defaults, and for the tracking fields this
    // module injects (UTM_*, GCLID, IP_ADDRESS…) that default is empty — they
    // were filled by JS, not by markup. Carry the values across the reset so
    // the next submission is still attributed.
    var carried = [];
    var hidden = parts.form.querySelectorAll('input[type="hidden"]');
    for (var i = 0; i < hidden.length; i++) {
      carried.push({ el: hidden[i], value: hidden[i].value });
    }

    if (typeof parts.form.reset === 'function') parts.form.reset();
    carried.forEach(function (item) { item.el.value = item.value; });

    if (parts.done) parts.done.style.display = 'none';
    if (parts.fail) parts.fail.style.display = 'none';
    parts.form.style.display = '';        // Webflow hid it with an inline style

    // Drop any validation state left over from the submission.
    for (var name in registry) {
      if (!Object.prototype.hasOwnProperty.call(registry, name)) continue;
      var inst = registry[name];
      if (inst && inst.formElement === parts.form && typeof inst.clearErrors === 'function') {
        inst.clearErrors();
      }
    }

    rearmSpamGuard(parts.form);
    _log('form restored after success');
    _emitEvent('form:restored', { formId: parts.form.id || null });
    return true;
  }

  /**
   * Watch one Webflow form and restore it `seconds` after a success.
   * Idempotent per wrapper — calling it twice binds one observer.
   */
  function watchWebflowForm(target, seconds) {
    var parts = _webflowParts(target);
    var wrapper = parts.wrapper;
    if (!wrapper || !parts.form) return false;
    if (wrapper._d2ResetBound) return true;
    if (typeof MutationObserver !== 'function') {
      _log('auto-reset needs MutationObserver — skipped');
      return false;
    }
    wrapper._d2ResetBound = true;

    var delay = (typeof seconds === 'number' && seconds > 0) ? seconds : DEFAULT_RESET_SECONDS;
    var timer = null;

    var check = function () {
      var showingDone = _isShown(parts.done);
      var showingFail = _isShown(parts.fail);
      // Compare against null explicitly: a timer id of 0 is falsy, and
      // truthiness here would arm a second timer on every mutation.
      if ((showingDone || showingFail) && timer === null) {
        timer = setTimeout(function () {
          timer = null;
          if (_isShown(parts.done)) {
            restoreWebflowForm(parts.form);
          } else if (parts.fail) {
            // An error leaves the form on screen with the visitor's input in
            // it. Only the message goes.
            parts.fail.style.display = 'none';
            _log('error message cleared');
          }
        }, delay * 1000);
      } else if (!showingDone && !showingFail && timer !== null) {
        // State went away on its own (resubmitted, or restored elsewhere).
        clearTimeout(timer);
        timer = null;
      }
    };

    var observer = new MutationObserver(check);
    observer.observe(wrapper, { attributes: true, subtree: true, attributeFilter: ['style'] });
    check();     // in case the state is already up when we bind
    _log('auto-reset armed', { seconds: delay });
    return true;
  }

  // Bind every [d2-form-reset] on the page. The attribute may sit on the
  // .w-form wrapper or on the <form> itself; a bare attribute means 30 s.
  function bootFormResets(root) {
    var scope = root || document;
    var nodes = scope.querySelectorAll('[d2-form-reset], [data-d2-form-reset]');
    for (var i = 0; i < nodes.length; i++) {
      var raw = attr(nodes[i], 'd2-form-reset');
      if (raw == null) raw = nodes[i].getAttribute('data-d2-form-reset');
      var secs = parseFloat(raw);
      watchWebflowForm(nodes[i], isNaN(secs) ? DEFAULT_RESET_SECONDS : secs);
    }
  }

  // ---------------------------------------------------------------------------
  // Bot protection (v1.14, audit 2026-12-09) — opt-in, see the file header
  //
  // A lead must never vanish without a trace, so neither check throws one away:
  //   trap field — refused ONCE, with a visible message. The next press goes
  //     out whatever the trap holds: a browser or password manager that fills
  //     it again must not lock a person out. A bot that submits once is stopped.
  //   minimum time — measured from the form being ready, not from the first
  //     keystroke. A submit that comes sooner (autofill, prefilled form, quick
  //     hands) is held — the visitor sees "Sending…" — and sent by the module
  //     when the time is up. At most 10 s, so nobody waits long enough to leave.
  // Once a submit passes, the trap leaves the DOM before Webflow reads the
  // fields (webflow.js also sends fields without a name), and the form is not
  // checked again until restoreWebflowForm() brings it back blank.
  //
  // With d2-form-spam-mark a submit that goes out on a filled trap says so in a
  // hidden field, so the inbox or a Make scenario can filter it.
  //
  // This stops simple bots that run the page. It cannot stop a request sent
  // straight to the form's endpoint.
  // ---------------------------------------------------------------------------
  var SPAM_TRAP_NAME = 'website_confirm';
  var SPAM_MARK_NAME = 'SPAM_SUSPECT';
  var SPAM_MIN_SECONDS = 3;
  var SPAM_MAX_SECONDS = 10;
  var SPAM_TEXT = {
    pl: 'Formularz nie został jeszcze wysłany. Naciśnij przycisk ponownie.',
    en: 'The form has not been sent yet. Please press the button again.',
  };
  var SPAM_WAIT_TEXT = {
    pl: 'Wysyłanie…',
    en: 'Sending…',
  };

  // The closest element carrying the attribute (form, wrapper, <body>), either
  // spelling. undefined = nobody set it; '' = a bare attribute.
  function _spamAttr(formEl, name) {
    if (typeof formEl.closest !== 'function') return undefined;
    var host = formEl.closest(d2sel(name));
    if (!host) return undefined;
    var v = attr(host, host.hasAttribute(name) ? name : 'data-' + name);
    return v == null ? '' : String(v).trim();
  }

  function _spamFieldName(raw, formEl, fallback, what) {
    if (raw == null || raw === false || raw === 'false') return '';
    var name = raw === true || raw === '' || raw === 'true' ? fallback : String(raw);
    // Never take over a real field of the form.
    var taken = false;
    Array.prototype.forEach.call(formEl.querySelectorAll('input, textarea, select'), function (el) {
      if (el.name === name) taken = true;
    });
    if (taken) {
      console.warn('[digi2.forms] ' + what + ': the form already has a field "' + name + '" — using "d2_' + name + '".');
      name = 'd2_' + name;
    }
    return name;
  }

  function _spamMinMs(raw) {
    if (raw == null || raw === false || raw === 'false') return 0;
    if (raw === true || raw === '' || raw === 'true') return SPAM_MIN_SECONDS * 1000;
    var sec = Number(raw);
    if (!isFinite(sec) || sec < 0) {
      console.warn('[digi2.forms] min-time "' + raw + '" is not a number of seconds — ignored.');
      return 0;
    }
    if (sec > SPAM_MAX_SECONDS) {
      console.warn('[digi2.forms] min-time is in seconds, at most ' + SPAM_MAX_SECONDS + ' — "' + raw + '" cut.');
      sec = SPAM_MAX_SECONDS;
    }
    return sec * 1000;
  }

  // Out of sight for people, screen readers and the Tab key, but a plain text
  // input for whoever only reads the markup (type="hidden" is skipped by bots).
  function _insertTrap(formEl, name) {
    var box = document.createElement('div');
    box.setAttribute('aria-hidden', 'true');
    box.setAttribute('d2-ma-ignore', '');           // d2-ma: not a field of the form (form_abandon)
    Object.assign(box.style, {
      position: 'absolute', width: '1px', height: '1px', margin: '0', padding: '0',
      overflow: 'hidden', clipPath: 'inset(50%)', opacity: '0', pointerEvents: 'none',
    });
    var input = document.createElement('input');
    input.setAttribute('type', 'text');
    input.setAttribute('name', name);
    input.setAttribute('tabindex', '-1');
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('data-lpignore', 'true');      // LastPass
    input.setAttribute('data-1p-ignore', 'true');     // 1Password
    input.setAttribute('data-bwignore', 'true');      // Bitwarden
    input._d2SpamTrap = true;
    box.appendChild(input);
    formEl.appendChild(box);
    return { box: box, input: input };
  }

  function _removeTrap(guard) {
    if (guard.trap && guard.trap.box.parentNode) guard.trap.box.parentNode.removeChild(guard.trap.box);
    guard.trap = null;
  }

  // A plain hidden input: webflow.js sends it like the UTM fields.
  function _insertMark(formEl, guard) {
    var input = document.createElement('input');
    input.setAttribute('type', 'hidden');
    input.setAttribute('name', guard.markName);
    input.setAttribute('d2-ma-ignore', '');
    input.value = 'yes';
    formEl.appendChild(input);
    guard.mark = input;
  }

  function _removeMark(guard) {
    if (guard.mark && guard.mark.parentNode) guard.mark.parentNode.removeChild(guard.mark);
    guard.mark = null;
  }

  // A form whose instance validates on submit calls holdSpamSubmit() itself,
  // after the validation.
  function _instanceChecksSpam(formEl) {
    for (var name in registry) {
      if (!Object.prototype.hasOwnProperty.call(registry, name)) continue;
      var inst = registry[name];
      if (inst && inst.formElement === formEl && inst._boundSubmitHandler) return true;
    }
    return false;
  }

  function armSpamGuard(formEl, options) {
    if (!formEl) return false;
    var o = options || {};
    var pick = function (opt, name) { return opt != null ? opt : _spamAttr(formEl, name); };
    var honeypot = pick(o.honeypot, 'd2-form-honeypot');
    var minTime = pick(o.minTime, 'd2-form-min-time');
    var old = formEl._d2SpamGuard;
    if (old) {
      // Armed from the attributes at start; create() only changes something
      // when it brings its own options.
      if (!options || (o.honeypot == null && o.minTime == null && o.spamMessage == null && o.waitMessage == null
        && o.spamMark == null)) return true;
      disarmSpamGuard(formEl);
    }
    var trapName = _spamFieldName(honeypot, formEl, SPAM_TRAP_NAME, 'honeypot');
    var minMs = _spamMinMs(minTime);
    var mark = pick(o.spamMark, 'd2-form-spam-mark');
    if (!trapName && mark != null && mark !== false && String(mark).trim().toLowerCase() !== 'false' && !formEl._d2MarkWarned) {
      formEl._d2MarkWarned = true;
      console.warn('[digi2.forms] d2-form-spam-mark does nothing without d2-form-honeypot on the same form.');
    }
    if (!trapName && !minMs) return false;

    var guard = {
      trapName: trapName,
      minMs: minMs,
      message: pick(o.spamMessage, 'd2-form-spam-message') || '',
      waitMessage: pick(o.waitMessage, 'd2-form-wait-message') || '',
      refused: false,
      since: old ? old.since : Date.now(),
      passed: false,
      timer: null,
      trap: trapName ? _insertTrap(formEl, trapName) : null,
      text: null,
      busy: null,
      markName: '',
      mark: null,
    };
    // After the trap: the two never share a name.
    guard.markName = _spamFieldName(mark, formEl, SPAM_MARK_NAME, 'spam-mark');
    guard.onSubmit = function (e) {
      if (!_instanceChecksSpam(formEl)) holdSpamSubmit(formEl, e);
    };
    formEl._d2SpamGuard = guard;
    formEl.addEventListener('submit', guard.onSubmit, true);
    _log('spam guard armed', { formId: formEl.id || null, honeypot: trapName || false, minTime: minMs / 1000 });
    return true;
  }

  function disarmSpamGuard(formEl) {
    var guard = formEl && formEl._d2SpamGuard;
    if (!guard) return;
    _stopWaiting(formEl, guard);
    _hideSpamText(guard);
    if (guard.text && guard.text.own) guard.text.el.parentNode.removeChild(guard.text.el);
    _removeTrap(guard);
    _removeMark(guard);
    formEl.removeEventListener('submit', guard.onSubmit, true);
    formEl._d2SpamGuard = null;
  }

  function rearmSpamGuard(formEl) {
    var guard = formEl && formEl._d2SpamGuard;
    if (!guard) return;
    _stopWaiting(formEl, guard);
    _hideSpamText(guard);
    guard.passed = false;
    guard.refused = false;
    guard.since = Date.now();
    _removeMark(guard);
    if (guard.trapName && !guard.trap) guard.trap = _insertTrap(formEl, guard.trapName);
  }

  function _stopWaiting(formEl, guard) {
    if (guard.timer !== null) clearTimeout(guard.timer);
    guard.timer = null;
    formEl.removeAttribute('d2-form-waiting');
    if (guard.busy) guard.busy.removeAttribute('aria-busy');
    guard.busy = null;
  }

  function _showSpamText(formEl, guard, waiting) {
    if (!guard.text) {
      var el = formEl.querySelector('[d2-form-spam-text]');
      var own = !el;
      if (own) {
        el = document.createElement('div');
        el.setAttribute('d2-form-spam-text', '');
        formEl.appendChild(el);
      }
      if (!el.getAttribute('role')) el.setAttribute('role', 'alert');
      guard.text = { el: el, own: own };
    }
    var t = guard.text.el;
    var lang = String((document.documentElement && document.documentElement.lang) || '').slice(0, 2).toLowerCase();
    if (!guard.text.own && guard.text.designer == null) guard.text.designer = String(t.textContent || '');
    var own = waiting ? guard.waitMessage : guard.message;
    var builtIn = waiting ? (SPAM_WAIT_TEXT[lang] || SPAM_WAIT_TEXT.en) : (SPAM_TEXT[lang] || SPAM_TEXT.en);
    // The site's own element keeps the words put into it in the Designer for
    // the trap message; the wait text is always set (it is a different state).
    if (own) t.textContent = own;
    else if (!waiting && guard.text.designer && guard.text.designer.trim()) t.textContent = guard.text.designer;
    else t.textContent = builtIn;
    if (waiting) t.setAttribute('d2-form-spam-state', 'waiting');
    else t.setAttribute('d2-form-spam-state', 'refused');
    t.style.display = 'block';
  }

  function _hideSpamText(guard) {
    if (guard.text) guard.text.el.style.display = 'none';
  }

  function _reportSpam(formEl, reason, action) {
    var payload = { name: _formNameFor(formEl), formId: formEl.id || null, reason: reason, action: action };
    _log('spam guard → ' + action, payload);
    _emitEvent('form:spam', payload);
  }

  // true = this submit does not go out now.
  function holdSpamSubmit(formEl, e) {
    var guard = formEl && formEl._d2SpamGuard;
    if (!guard || guard.passed) return false;

    var stop = function () {
      e.preventDefault();
      e.stopImmediatePropagation();
      return true;
    };

    // Once only: the next press goes out even if something filled the trap again.
    if (guard.trap && guard.trap.input.value && !guard.refused) {
      guard.refused = true;
      guard.trap.input.value = '';
      _stopWaiting(formEl, guard);
      _showSpamText(formEl, guard);
      console.warn('[digi2.forms] the trap field was filled in — submit refused once, the visitor sees a message.');
      _reportSpam(formEl, 'honeypot', 'blocked');
      return stop();
    }

    // min(): a clock set back must not hold the form longer than asked.
    var left = guard.minMs ? Math.min(guard.minMs, guard.since + guard.minMs - Date.now()) : 0;
    if (left > 0) {
      if (guard.timer === null) {
        var submitter = e.submitter || null;
        formEl.setAttribute('d2-form-waiting', '');
        // On the button, not the form: a screen reader may keep quiet about
        // changes inside a busy element, and "Sending…" is shown in the form.
        guard.busy = submitter || formEl.querySelector('button[type="submit"], input[type="submit"]');
        if (guard.busy) guard.busy.setAttribute('aria-busy', 'true');
        guard.timer = setTimeout(function () {
          _stopWaiting(formEl, guard);
          _hideSpamText(guard);
          guard.since = -Infinity;             // waited in full, the clock is not asked again
          _resend(formEl, submitter);
        }, left);
        _showSpamText(formEl, guard, true);
        _reportSpam(formEl, 'min-time', 'delayed');
      }
      return stop();
    }

    guard.passed = true;
    if (guard.markName && guard.trap && guard.trap.input.value) {
      _insertMark(formEl, guard);
      _reportSpam(formEl, 'honeypot', 'marked');
    }
    _stopWaiting(formEl, guard);
    _hideSpamText(guard);
    _removeTrap(guard);
    return false;
  }

  // Send the form the way a press on its button would: submit event, browser
  // and d2 validation, Webflow's handler.
  function _resend(formEl, submitter) {
    if (formEl.isConnected === false) return;
    formEl._d2SpamResend = true;
    try {
      if (typeof formEl.requestSubmit === 'function') {
        try { formEl.requestSubmit(submitter || undefined); }
        catch (err) { formEl.requestSubmit(); }        // the button is gone by now
      } else {
        var btn = submitter || formEl.querySelector('button[type="submit"], input[type="submit"]');
        if (btn) btn.click();                          // Safari before 16
      }
    } finally {
      formEl._d2SpamResend = false;
    }
  }

  function bootSpamGuards(root) {
    var scope = root || document;
    if (!document.querySelector(d2sel('d2-form-honeypot') + ', ' + d2sel('d2-form-min-time') + ', ' + d2sel('d2-form-spam-mark'))) return 0;
    var forms = Array.prototype.slice.call(scope.querySelectorAll('form'));
    if (scope.tagName === 'FORM') forms.unshift(scope);
    var n = 0;
    forms.forEach(function (f) { if (armSpamGuard(f)) n++; });
    return n;
  }

  // ---------------------------------------------------------------------------
  // Consent wording (v1.21, opt-in): X_text next to a ticked consent box X
  // ---------------------------------------------------------------------------
  var CONSENT_NAME = /^(consent|zgod)/i;
  var CONSENT_ALL_NAME = /(_all|wszystkie)$/i;
  var CONSENT_TEXT_MAX = 2000;                         // longer = not sent, never cut
  var NOT_WORDING = /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|SVG|INPUT|SELECT|TEXTAREA|BUTTON|IFRAME)$/i;
  var CONSENT_FOLDED = ' Pełna treść pod „Rozwiń”: ';
  var CONSENT_FIELD = 'd2-consent-text-field';
  // "full": never part of the whole wording. hide-text, …short: the ending
  // shown only while the sentence is folded.
  var FIELD_STATE = [d2sel('d2-form-error'), d2sel('d2-form-error-text'), d2sel('d2-form-success')].join(', ');
  var FORM_ERROR = /error|invalid/i;
  var FOLD_NOISE = /hide-text|short/i;
  // \p{L} as a string: a literal would break the whole file in an old browser.
  // Without it every character above ASCII counts as a letter.
  var LETTER = (function () {
    try { new RegExp('\\p{L}', 'u'); return '\\p{L}'; } catch (e) { return 'A-Za-z\\u00AA-\\uFFFF'; }
  })();
  var LETTER_FLAGS = LETTER.charAt(0) === '\\' ? 'iu' : 'i';
  var HAS_WORDS = new RegExp('[' + LETTER + ']', LETTER_FLAGS);
  // The whole text of an element that only opens or closes the rest.
  var EXPANDER = new RegExp('^[^' + LETTER + ']*(rozwiń|zwiń|więcej|mniej|(czytaj|pokaż|zobacz) (więcej|mniej|całość)'
    + '|(show|read|see|view) (more|less)|more|less|expand|collapse|mehr|weniger|mehr (anzeigen|lesen)'
    + '|розгорнути|згорнути|докладніше|більше|развернуть|свернуть|подробнее|ещё)[^' + LETTER + ']*$', LETTER_FLAGS);

  function _oneLine(s) {
    return String(s || '').replace(/\s+/g, ' ').trim();
  }

  function _isConsentBox(box) {
    if (box.type !== 'checkbox') return false;
    if (box.hasAttribute('d2-consent-master') || box.hasAttribute('data-d2-consent-master')) return false;
    var names = [box.name || '', box.getAttribute('data-name') || ''];
    if (!names[0] && !names[1]) return false;
    if (names.some(function (n) { return CONSENT_ALL_NAME.test(n); })) return false;
    return box.hasAttribute('d2-consent-item') || box.hasAttribute('data-d2-consent-item')
      || names.some(function (n) { return CONSENT_NAME.test(n); });
  }

  // Hidden on its own account. A form that is hidden as a whole (closed popup,
  // earlier step) does not count: only elements inside the wording are asked.
  function _isHiddenPart(el, style, rootHidden) {
    if (style.display === 'none') return true;
    if (style.visibility === 'hidden' && !rootHidden) return true;
    if (style.opacity === '0') return true;
    if (style.overflow === 'visible' || style.display === 'inline') return false;
    return el.getClientRects().length > 0 && (el.offsetWidth <= 1 || el.offsetHeight <= 1);
  }

  // What can be read inside root, in order. Not innerText: that one returns the
  // hidden parts too when the form is not displayed, and applies text-transform.
  // full: hidden parts count too, but only where something unfolds them.
  // left: gets .out = true when words that may belong to the wording were not
  // taken, so nobody calls the result the whole of it.
  function _seenText(root, full, junk, left) {
    var unfolds = full && Array.prototype.some.call(root.querySelectorAll('*'), function (n) { return EXPANDER.test(n.textContent); });
    var out = '';
    var rootHidden = window.getComputedStyle(root).visibility === 'hidden';
    var leave = function (n) { if (left && HAS_WORDS.test(n.textContent)) left.out = true; };
    (function walk(node) {
      // The content of a closed <details> has no style that says it is hidden.
      var closed = node.tagName === 'DETAILS' && !node.open;
      for (var n = node.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3) {
          if (!closed || unfolds) out += n.nodeValue;
          else leave(n);
          continue;
        }
        if (n.nodeType !== 1) continue;
        if (n.tagName === 'BR') { out += ' '; continue; }
        if (NOT_WORDING.test(n.tagName) || n.matches(FIELD_STATE)) continue;
        if (n.hasAttribute('d2-consent-text-skip')) { leave(n); continue; }
        var style = window.getComputedStyle(n);
        if (EXPANDER.test(n.textContent)) continue;
        var note = n.getAttribute('role') === 'alert' || FORM_ERROR.test(n.getAttribute('class') || '');
        if (unfolds && (note || FOLD_NOISE.test(n.getAttribute('class') || ''))) continue;
        if ((closed && n.tagName !== 'SUMMARY') || _isHiddenPart(n, style, rootHidden)) {
          // A hidden asterisk or field name is not the folded rest.
          if (note || junk.indexOf(_oneLine(n.textContent).toLowerCase()) !== -1 || !HAS_WORDS.test(n.textContent)) continue;
          if (!unfolds) { leave(n); continue; }
        }
        var apart = !/^(inline|contents)$/.test(style.display);
        if (apart) out += ' ';
        walk(n);
        if (apart) out += ' ';
      }
    })(root);
    return _oneLine(out);
  }

  // line-clamp, a fixed height or an ellipsis: the words are in the page, the
  // visitor sees only the beginning.
  function _isCutOff(root) {
    return [root].concat(Array.prototype.slice.call(root.querySelectorAll('*'))).some(function (n) {
      if (!n.clientHeight || !HAS_WORDS.test(n.textContent)) return false;
      if (n.scrollHeight - n.clientHeight <= 2 && n.scrollWidth - n.clientWidth <= 2) return false;
      var style = window.getComputedStyle(n);
      return n.offsetHeight > 1 && n.offsetWidth > 1 && /hidden|clip/.test(style.overflow);
    });
  }

  function _consentTextMode(formEl) {
    var v = _spamAttr(formEl, 'd2-form-consent-text');
    if (v == null) return '';
    v = v.toLowerCase();
    if (v === '' || v === 'true') return 'visible';
    var known = v === 'visible' || v === 'full' || v === 'both';
    if (!known && v !== 'false') console.warn('[digi2.forms] d2-form-consent-text="' + v + '" is not visible, full, both or false — off.');
    return known ? v : '';
  }

  // The element pointed at with d2-consent-text, else the label. Nothing around
  // the field is ever read: a heading there would pass for the consent.
  function _consentSources(formEl, box) {
    var names = [box.getAttribute('data-name'), box.name].filter(Boolean);
    var marked = Array.prototype.slice.call(formEl.querySelectorAll('[d2-consent-text], [data-d2-consent-text]'));
    for (var i = 0; i < names.length; i++) {
      var own = marked.filter(function (el) { return d2attr(el, 'd2-consent-text') === names[i]; });
      if (own.length) return own.slice(0, 1);
    }
    var labels = Array.prototype.slice.call(box.labels || []);
    var around = box.closest('label');
    if (around && labels.indexOf(around) === -1) labels.push(around);
    return labels;
  }

  function _consentWording(formEl, box, mode) {
    var junk = [box.name, box.getAttribute('data-name'), 'checkbox'].map(function (n) { return _oneLine(n).toLowerCase(); });
    var best = { text: '', mode: '', left: false };
    _consentSources(formEl, box).forEach(function (el) {
      var seen = _seenText(el, false, junk);
      var left = {};
      var whole = _seenText(el, true, junk, left);
      var two = mode === 'both' && seen !== whole && !left.out;
      var text = two ? seen + CONSENT_FOLDED + whole : mode === 'visible' || (mode === 'both' && left.out) ? seen : whole;
      if (!HAS_WORDS.test(text) || junk.indexOf(text.toLowerCase()) !== -1) return;
      // Two labels: "Consent" and the sentence. The longer one is the sentence.
      if (text.length <= best.text.length) return;
      best = { text: text, mode: two ? 'both' : text !== whole || left.out ? 'short' : (seen !== whole || _isCutOff(el) ? 'full_folded' : 'full'), left: !!left.out };
    });
    return best;
  }

  function _consentWarn(box, why) {
    if (box._d2ConsentWarned === why) return;
    box._d2ConsentWarned = why;
    console.warn('[digi2.forms] consent text of "' + (box.getAttribute('data-name') || box.name) + '": ' + why);
  }

  function _putConsentField(formEl, ours, keep, name, shown, value) {
    var field = ours.filter(function (f) { return f.name === name && f.getAttribute('data-name') === shown; })[0];
    if (!field) {
      field = document.createElement('input');
      field.type = 'hidden';
      field.name = name;
      if (shown) field.setAttribute('data-name', shown);
      field.setAttribute(CONSENT_FIELD, '');
      formEl.appendChild(field);
    }
    field.value = value;
    keep.push(field);
  }

  function syncConsentTexts(formEl) {
    if (!formEl || formEl.tagName !== 'FORM') return 0;
    var list = function (sel) { return Array.prototype.slice.call(formEl.querySelectorAll(sel)); };
    var ours = list('input[' + CONSENT_FIELD + ']');
    var mode = _consentTextMode(formEl);
    if (!mode && !ours.length) return 0;
    var keep = [];
    var found = [];
    if (mode) {
      var others = list('input, textarea, select').filter(function (f) { return ours.indexOf(f) === -1; });
      others.forEach(function (box) {
        if (!box.checked || box.disabled || !_isConsentBox(box)) return;
        // Webflow sends data-name, a plain form sends name: a box is told apart by both.
        var name = (box.name || box.getAttribute('data-name')) + '_text';
        var shown = box.getAttribute('data-name') ? box.getAttribute('data-name') + '_text' : null;
        var taken = others.some(function (f) {
          var d = f.getAttribute('data-name');
          return shown && d ? d === shown : f.name === name;
        });
        if (taken) return;
        var got = _consentWording(formEl, box, mode);
        if (!got.text) return _consentWarn(box, 'not sent, its label shows no sentence. Put d2-consent-text="' + (box.getAttribute('data-name') || box.name) + '" on the element that does.');
        if (got.text.length > CONSENT_TEXT_MAX) return _consentWarn(box, 'not sent, longer than ' + CONSENT_TEXT_MAX + ' characters.');
        if (got.left) _consentWarn(box, 'hidden or skipped words stayed out, X_text_mode says "short".');
        var twin = found.filter(function (f) { return f.name === name && f.shown === shown; })[0];
        if (!twin) found.push({ box: box, name: name, shown: shown, text: got.text, mode: got.mode });
        else if (twin.text !== got.text) twin.clash = true;
      });
    }
    found.forEach(function (f) {
      if (f.clash) return _consentWarn(f.box, 'not sent, two ticked boxes share this name and say different things.');
      _putConsentField(formEl, ours, keep, f.name, f.shown, f.text);
      _putConsentField(formEl, ours, keep, f.name + '_mode', f.shown && f.shown + '_mode', f.mode);
    });
    ours.forEach(function (f) { if (keep.indexOf(f) === -1) f.parentNode.removeChild(f); });
    return keep.length;
  }

  function _syncConsentsSafely(formEl) {
    // The wording is an extra: whatever goes wrong here, the form is sent.
    try { return syncConsentTexts(formEl); }
    catch (err) { console.warn('[digi2.forms] consent text skipped:', err); return 0; }
  }

  // On the document, capture phase: before any handler of the form reads it,
  // and for forms added later. change: for a script that sends without submit.
  function setupConsentTexts() {
    if (!document.addEventListener) return;
    document.addEventListener('submit', function (e) { _syncConsentsSafely(e.target); }, true);
    document.addEventListener('change', function (e) {
      var form = e.target && e.target.type === 'checkbox' && e.target.form;
      if (form) _defer(function () { _syncConsentsSafely(form); });
    }, true);
    document.addEventListener('reset', function (e) {
      var form = e.target;
      _defer(function () { _syncConsentsSafely(form); });
    }, true);
  }

  function bootConsentMasters() {
    if (window.digi2 && window.digi2.forms) {
      window.digi2.forms.initConsentMasters();
    }
  }

  function bootForms() {
    // Every form on the page, registered or not — an autofilled field looking
    // different from a typed one is never what anyone wanted.
    injectAutofillStyles();
    bootConsentMasters();
    bootFormResets();
    bootFormOutcomes();
    bootSpamGuards();
  }

  if (document.readyState === 'loading' && document.addEventListener) {
    document.addEventListener('DOMContentLoaded', bootForms);
  } else {
    bootForms();
  }

  setupFormDataCapture();
  setupConsentTexts();
})();
