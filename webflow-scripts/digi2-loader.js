/**
 * digi2 Loader — Component Library for Webflow
 * Auto-imports digi2 modules based on d2-* attributes on its own <script> tag.
 *
 * ─── Setup ──────────────────────────────────────────────────────────────────
 *
 *   <script src="https://cdn.jsdelivr.net/gh/YOUR_ORG/digi2@latest/digi2-loader.js"
 *     d2-gtm="GTM-XXXXXXX"
 *     d2-popups
 *     d2-cookies
 *     d2-forms
 *   ></script>
 *
 * ─── Available Modules ──────────────────────────────────────────────────────
 *
 *   d2-gtm="ID" →  modules/google.js    Consent Mode V2 + GTM + consent manager (auto-loaded)
 *   d2-popups   →  modules/popups.js    Popup/modal manager with animations
 *   d2-cookies  →  modules/cookies.js   Cookie get/set/remove helpers
 *   d2-forms    →  modules/forms.js     Form enhancement with UTM, IP, GA tracking
 *                  v1.14: opt-in bot protection on the form or <body>:
 *                  d2-form-honeypot, d2-form-min-time="3" (create(): honeypot, minTime),
 *                  d2-form-wait-message; at most 10 s
 *                  d2-form-spam-mark (create(): spamMark): hidden field on a lead sent with a filled trap
 *                  v1.21: opt-in d2-form-consent-text="visible | full | both": a ticked
 *                  consent X sends X_text with its sentence
 *   d2-ab-tests →  modules/ab-tests.js  A/B redirects and link rewriting
 *   d2-format   →  modules/format.js    Number and price formatting
 *   d2-promo    →  modules/promo.js     Show/hide elements from a running 2destate promotion
 *   d2-phone    →  modules/phone.js     v1.16: phone number layout, length check, dialing code without
 *                  a plus, value to send — for every input[type=tel] of the page
 *   d2-lightbox →  modules/lightbox.js  Image lightbox — custom Designer modal or built-in fallback
 *                                       Optional value picks the built-in bottom UI: d2-lightbox="thumbs" | "counter"
 *   d2-ma="URL" →  modules/ma.js        Marketing automation: unit views → profile in IndexedDB →
 *                                       scenario rules from digi2.app (popup, dataLayer)
 *   d2-booking="pk_…"
 *               →  modules/booking.js   Booking a rental from the page: form, calendar, price,
 *                                       payment, the return from the checkout and the guest's own
 *                                       manage page, answered by the 2destate public site API
 *
 * Only modules this release ships are fetched (KNOWN_MODULES, v1.12.1): an
 * unknown d2-x flag or d2-modules name is skipped with a console.warn.
 *
 * ─── Loader Attributes ──────────────────────────────────────────────────────
 *
 *   d2-gtm="GTM-XXXXXXX"               GTM container ID — auto-loads google module
 *                                      (id only from this tag, GTM-XXXX form; v1.12.1)
 *   d2-attribution                     v1.11, opt-in: digi2.attribution — visit sources (UTM, ad
 *                                      clicks, referrers) for forms / popups; memory only without
 *                                      analytics_storage, localStorage d2_attribution with it;
 *                                      click id values only with ad_storage. Part of the loader,
 *                                      not a module. Alias data-d2-attribution.
 *   d2-attribution-days="395"          How long the visit history lasts (default 13 months)
 *   d2-attribution-page-url-params="lokal|id"   v1.13.1: query keys kept in PAGE_URL besides
 *                                      utm_* (analytics_storage) and click ids (ad_storage)
 *   d2-attribution-consent-required    v1.15: no analytics_storage → no source in the lead: UTM_*,
 *                                      click ids, ATTRIBUTION_PATH and (d2-forms) PAGE_REFERRER
 *                                      empty, ATTRIBUTION_STATUS=no-consent; "false" = off
 *   d2-ab-tests="configName"           A/B test map on window[configName]
 *   d2-ma="URL"                        Scenario envelope JSON (digi2.app /api/ma/scenario/<site>.json;
 *                                      ma.23: only https://digi2.app or https://api.2destate.com)
 *   d2-ma-consent-required="false"     Demo only: switch consent off (v1.13: only this attribute can,
 *                                      an envelope with consentRequired:true still wins; default: required)
 *   d2-ma-consent="analytics_storage"  Consent Mode category that unlocks the d2ma database
 *   d2-ma-highlight                    Highlight the visitor's preferred units on the 2destate map
 *   d2-ma-refresh="30"                 Re-read the envelope every N seconds (demo)
 *   d2-ma-hot-lead="<2destate API>"    ma.12, demo / test leads: visitorId for the 2destate form and
 *                                      the return-visit signal (MA-D38 stage 1, variant D′);
 *                                      ma.34: behaviour events, d2-ma-event / d2-ma-dwell on elements
 *                                      ma.35: visitorId only with consent, also consentRequired:false
 *                                      ma.36: digi2.ma.leadToken / d2:lead-token for a real lead's ma_token
 *   d2-ma-video-consent="ad_storage …" Extra Consent Mode categories before a YouTube / Vimeo
 *                                      embed (ad_storage is always required, ma.5)
 *   d2-phone-format="PL:600-100-200"   v1.16: layout per country, as a sample number
 *   d2-phone-length="PL:9|DE:7-11"     Digits without the dialing code (default: PL 9, others own range)
 *   d2-phone-country="PL"              Country of a number without a code, no country picker
 *   d2-phone-detect-code="false"       Do not read 0048… / 48… as +48…
 *   d2-phone-output="digits"           What is sent: digits | formatted (as shown, default)
 *   d2-phone-message-short / -long / -code   Texts of the errors, {length} = digits needed
 *   d2-booking="pk_…"                  Site key of the booking widget (public, non-secret: the
 *                                      backend protects itself with the key's domain allowlist,
 *                                      rate limits and server-side prices). Read raw, like d2-ma.
 *   d2-booking-api="<base>"            API base address, default https://api.2destate.com/api/v1
 *   d2-booking-product="<uuid|slug>"   Product (apartment) the page books by default
 *   d2-booking-lang="<code>"           The language the guest reads — pl | en | de | uk, and one
 *                                      of the ones the key allows (/config languages); "auto"
 *                                      follows <html lang>; without it the key's
 *                                      default_language decides (<html lang> is not read)
 *
 * ─── Module APIs ────────────────────────────────────────────────────────────
 *
 *   digi2.popups.create('name', options)   Create a named popup instance
 *   digi2.popups.show('name')              Show popup by name
 *   digi2.popups.close('name')             Close popup by name
 *   digi2.popups.get('name')               Get instance
 *   digi2.popups.destroy('name')           Remove instance & cleanup
 *   digi2.popups.list()                    List registered names
 *
 *   digi2.cookies.set(name, value, opts)   Set a cookie ({ days, path, domain, secure, sameSite })
 *   digi2.cookies.get(name)                Get cookie value (null if missing)
 *   digi2.cookies.getAll()                 Get all cookies as { key: value }
 *   digi2.cookies.has(name)                Check if cookie exists
 *   digi2.cookies.remove(name, opts)       Remove a cookie
 *
 *   digi2.forms.create('name', options)    Enhance a form with tracking fields
 *   digi2.forms.get('name')                Get instance
 *   digi2.forms.destroy('name')            Remove injected fields & cleanup
 *   digi2.forms.list()                     List registered names
 *
 *   digi2.phone.init(options)              v1.16: phone settings for the page (country, format, length,
 *                                          detectCode, output, messages)
 *   digi2.phone.create(input, options)     One field with its own settings (.get / .destroy / .list)
 *   digi2.phone.check('+48 600 100 200')   { valid, error, country, national, formatted, value }
 *
 *   digi2.consent('ad_storage')            v1.13, loader: 'granted' | 'denied' | 'unknown' (Consent Mode,
 *                                          any banner; forms / popups store campaign cookies only on 'granted')
 *   digi2.google.consent.get()             Get current consent state
 *   digi2.google.consent.grant('category') Grant a single category
 *   digi2.google.consent.deny('category')  Deny a single category
 *   digi2.google.consent.update({...})     Bulk update consent
 *   digi2.google.consent.grantAll()        Grant all categories
 *   digi2.google.consent.denyAll()         Deny all categories
 *   digi2.google.consent.reset()           Clear saved consent
 *   digi2.google.consent.categories()      List category names
 *   digi2.google.dataLayerPush(data)       Push to dataLayer
 *   digi2.google.getGtmId()               Get configured GTM ID
 *
 *   digi2.abTests.get('pricing')           Current assignment for one test
 *   digi2.abTests.assign('pricing')        Assign or return existing variant
 *   digi2.abTests.rewriteLinks()           Re-apply link rewriting
 *   digi2.abTests.list()                   List active test names
 *
 *   digi2.ma.profile()                     { visitorId, visits, lead, pref, lastUnit, … }
 *   digi2.ma.history()                     Viewed units (unit_view), oldest first
 *   digi2.ma.track(unit)                   Record a unit_view from another source
 *   digi2.ma.lead()                        Mark the visitor as a lead
 *   digi2.ma.load(urlOrEnvelope)           Read a scenario envelope (object, or https URL on
 *                                          digi2.app / api.2destate.com — ma.23)
 *   digi2.ma.reload()                      Re-read it (new revision, CRM call result)
 *   digi2.ma.simulateReturn()              End the visit as if afterHours had passed (demo)
 *   digi2.ma.clear()                       Delete the d2ma database
 *
 *   digi2.booking.config()                 /config of the site key (read once per page)
 *   digi2.booking.request(m, path, opts)   One API call → { ok, data } or a typed refusal
 *   digi2.booking.values(form)             What this booking form would send right now
 *   digi2.booking.validate(form)           Browser-side check of the form, marks the fields
 *   digi2.booking.book(form, stay)         Validate and create the booking
 *   digi2.booking.checkout(form, stay)     Create it and open the payment (what submit does)
 *   digi2.booking.pay(bookingId)           Open the payment of a booking that exists
 *   digi2.booking.select(stay)             The stay the form books
 *   digi2.booking.stay()                   The stay chosen right now (a copy)
 *   digi2.booking.quote()                  Ask for the price of that stay now
 *   digi2.booking.price()                  The last quote answer the module printed
 *   digi2.booking.money(amount, currency)  Amount in whole currency → guest text
 *   digi2.booking.moneyMinor(n, currency)  Amount in minor units → guest text
 *   digi2.booking.message(reason)          Human sentence for a refusal reason
 *   digi2.booking.language()               The language the guest reads right now
 *   digi2.booking.text(key, vars)          One sentence out of the dictionary, placeholders in
 *   digi2.booking.texts(lang)              One language's own table (a copy)
 *   digi2.booking.status(bookingId)        Status of one booking (the return page)
 *   digi2.booking.returned()               The last status the return block printed
 *   digi2.booking.managed()                The last manage answer (never the token)
 *   digi2.booking.apply()                  Re-read the page after a DOM change
 *
 * ─── Popups Options ─────────────────────────────────────────────────────────
 *
 *   popupSelector:        '.popup__overlay'   CSS selector for the popup element
 *   openTriggerSelector:  null                CSS selector — clicks open this popup
 *   closeTriggerSelector: null                CSS selector — clicks close this popup
 *   dataTagTrigger:       true                Listen for d2-show-popup="name" clicks
 *   animation:            'fade'              none | fade | slide-up | slide-down | slide-left | slide-right | zoom
 *   animationDuration:    0.4                 Seconds
 *   openOnLoad:           true                Show immediately on page load
 *   openAfterDelay:       null                Seconds — show after delay
 *   openOnExitIntent:     false               Show on exit intent (mouse/scroll)
 *   openAfterPageViews:   null                Show after N page views (sessionStorage)
 *   startOn:              null                'intro:done' — hold the automatic triggers
 *                                             until that milestone (digi2.signal or a
 *                                             DOM event). { event, timeout } to tune the
 *                                             failsafe, which defaults to 10 s.
 *   cookieName:           'popup_clicked'     Dismissal cookie name
 *   cookieDurationDays:   1                   How long dismissal lasts
 *   excludeUrls:          []                  URL patterns to skip
 *   containsUrls:         ['/']               URL patterns required to show
 *   utm:                  null                'utm_source:facebook|instagram' — only this traffic
 *   utmExclude:           null                'utm_medium:cpc' — never this traffic
 *   utmCookie:            true                Remember the campaign so it survives navigation
 *   utmCookieDays:        365                 How long that memory lasts
 *   manageFocus:          true                Focus to the close button / dialog, Tab trap, focus back
 *                                             on close, role/aria-modal/aria-labelledby where missing
 *   closeOnEsc:           true                Esc closes like the close button
 *   onOpen:               null                Callback(instance) on show
 *   onClose:              null                Callback(instance) on hide
 *
 * ─── Google Options ─────────────────────────────────────────────────────────
 *
 *   Configured via loader attributes (not JS options):
 *
 *     d2-gtm="GTM-XXXXXXX"               Required — set on the loader script tag
 *
 *   Auto-handled:
 *     - Consent Mode V2 defaults (all denied)
 *     - Restores consent from localStorage ('consentModeV2') on return visits
 *     - Injects GTM into <head> + noscript iframe into <body>
 *     - Exposes window.gtag() and window.dataLayer globally
 *
 *   Consent categories managed:
 *     ad_personalization                  Google Ads personalization
 *     ad_storage                          Google Ads cookies
 *     ad_user_data                        Google Ads conversion data
 *     analytics_storage                   Google Analytics cookies
 *     personalization_storage             Recommendation/personalization
 *     functionality_storage               Functionality (language, preferences)
 *     security_storage                    Auth & security
 *
 * ─── Forms Options ──────────────────────────────────────────────────────────
 *
 *   formSelector:         null                CSS selector (alternative to d2-form wrapper)
 *   utmTracking:          true                Capture utm_source, utm_medium, utm_campaign, utm_content, utm_term
 *   clickIdTracking:      true                Capture gclid, fbclid, msclkid
 *   gaClientId:           true                Capture GA4 client ID from _ga cookie
 *   ipTracking:           false               Fetch & inject visitor IP address
 *   pageMeta:             true                Inject page_url, page_title, page_referrer
 *   cookieDurationDays:   365                 How long UTM/click cookies persist
 *                                             (none of these cookies with d2-attribution: fields come
 *                                             from digi2.attribution, + ATTRIBUTION_PATH / _STATUS)
 *   customFields:         {}                  { fieldName: 'value' } — extra hidden fields
 *   ipApiUrl:             'https://api.ipify.org?format=json'
 *   onReady:              null                Callback(instance) after all fields injected
 *
 *   Auto-injected hidden input names:
 *     UTM_CAMPAIGN, UTM_SOURCE, UTM_MEDIUM, UTM_CONTENT, UTM_TERM,
 *     GCLID, FBCLID, MSCLKID, GOOGLE_ANALYTICS_ID,
 *     PAGE_URL, PAGE_TITLE, PAGE_REFERRER, IP_ADDRESS
 *     + ATTRIBUTION_PATH, ATTRIBUTION_STATUS with d2-attribution on the loader
 *
 * ─── Events ─────────────────────────────────────────────────────────────────
 *
 *   digi2.on('loaded', fn)              All modules loaded
 *   digi2.on('module:loaded', fn)       Single module loaded (receives name)
 *   digi2.on('module:error', fn)        Module failed (receives name): not found twice (one
 *                                       retry after 1.5 s), or it ran but threw before
 *                                       registering digi2.<namespace>
 *   digi2.on('consent:updated', fn)     Consent state changed (receives state)
 *   digi2.off('loaded', fn)             Remove listener
 *   digi2.emit('custom', data)          Emit custom event
 *   digi2.signal('intro:done')          Emit AND remember — late listeners still fire
 *   digi2.when('intro:done', fn)        Run fn once: now if signalled, else on arrival
 *   digi2.signalled('intro:done')       Has this signal already fired?
 *   digi2.onReady(fn)                   Alias for digi2.on('loaded', fn)
 *
 * ─── Responsive Attributes ──────────────────────────────────────────────────
 *
 *   Any value-bearing d2-* attribute supports per-breakpoint overrides:
 *
 *     <div d2-animation-direction="left;up@911">           default left, up <=911px
 *     <div d2-animation-distance="12px;24px@1200;40px@600">
 *
 *   Format: entries separated by `;`. Plain "value" is the default; "value@<px>"
 *   applies when innerWidth <= <px>. Smallest matching breakpoint wins.
 *
 *   digi2.parseResponsive(raw)         { default, bps: [{ max, value }] }
 *   digi2.resolveResponsive(p, w?)     string at width w (or innerWidth)
 *   digi2.attr(el, name, fallback?)    resolved string for el+attr
 *   digi2.on('responsive:change', fn)  fires when active bucket flips
 *
 * ─── Module Management ──────────────────────────────────────────────────────
 *
 *   digi2.modules.check('cookies')                   true if loaded
 *   digi2.modules.list()                             ['popups', 'cookies', ...]
 *   digi2.modules.require('cookies')                 Load on the fly, returns Promise
 *   digi2.modules.requireAll(['cookies', 'forms'])   Load multiple, returns Promise
 *
 * ─── Debug Mode ──────────────────────────────────────────────────────────────
 *
 *   Add d2-debug-mode to the loader script tag to log all actions:
 *
 *   <script src="...digi2-loader.min.js" d2-popups d2-debug-mode></script>
 *
 *   digi2.log('module', 'action', data)   — logs only in debug mode
 *   digi2.debug                           — true/false
 *
 * ─── Data Attributes (HTML) ─────────────────────────────────────────────────
 *
 *   d2-show-popup="name"           Click to open a popup by name
 *   d2-form="name"                 Wrapper for form enhancement
 *   d2-debug-mode                       Enable debug logging (on loader script)
 *
 * ─── How It Works ───────────────────────────────────────────────────────────
 *
 *   The loader reads its own src to derive the base URL, scans its attributes
 *   for d2-* entries, and injects <script> tags for each matching module from
 *   the modules/ directory. Works with jsDelivr, any CDN, or self-hosted.
 *
 *   Two loader tags on one page (site-wide @latest + one pinned for d2-booking
 *   in an Embed): the second runs as a guest — it keeps the first one's event
 *   bus, parser and modules API, fetches only its own tag's modules from its
 *   own base URL, and holds the first one's 'loaded' until those are in, so
 *   onReady fires once for the page (ma.46; up to ma.45 it fired twice). The
 *   hold ends after 10 s at the latest. The fix is in the loader that runs
 *   second: keep the site-wide tag in <head>, above the Embed, without async.
 */
(function () {
  'use strict';

  // ---- Namespace -----------------------------------------------------------
  window.digi2 = window.digi2 || {};
  window.digi2._loaded = window.digi2._loaded || {};

  // ---- A loader already on this page? --------------------------------------
  // A page may carry two loader tags: the site-wide one (often @latest) and a
  // second one pinned for a single module (d2-booking in an Embed). The second
  // one must not install its own event bus: listeners registered on the first
  // bus would never hear the second, the first loader's 'loaded' would go
  // through the second bus, and every onReady callback registered after the
  // second tag ran twice. So the second loader ("guest") keeps the host's bus,
  // parser, static-width and modules API, loads only its own modules from its
  // own base URL, and holds the host's 'loaded' until those modules are in —
  // one 'loaded' for the page, after every loader is done. The host may be an
  // older version (v1.8.x on @latest), so only its public surface is relied on.
  var _host = typeof window.digi2.on === 'function'
    && typeof window.digi2.emit === 'function'
    && !!window.digi2.modules;

  // ---- Debug mode ----------------------------------------------------------
  // Detected from d2-debug-mode attribute on the loader script tag.
  // digi2.log(module, action, data) — only outputs when debug is on.
  var _debugDetected = false;
  var _loaderTag = document.currentScript;
  if (_loaderTag) {
    _debugDetected = _loaderTag.hasAttribute('d2-debug-mode');
  }
  window.digi2.debug = _host ? (!!window.digi2.debug || _debugDetected) : _debugDetected;

  var _logStyles = 'color:#7c3aed;font-weight:bold';

  if (!_host || typeof window.digi2.log !== 'function') window.digi2.log = function (module, action, data) {
    if (!window.digi2.debug) return;
    var prefix = '%c[digi2.' + module + ']';
    if (data !== undefined) {
      console.log(prefix + ' ' + action, _logStyles, data);
    } else {
      console.log(prefix + ' ' + action, _logStyles);
    }
  };

  // ---- Event system --------------------------------------------------------
  // A guest loader keeps the host's bus (see "A loader already on this page?").
  if (!_host) {
  var listeners = {};

  window.digi2.on = function (event, fn) {
    if (typeof fn !== 'function') return;
    // If subscribing to 'loaded' after it already fired, call immediately
    if (event === 'loaded' && window.digi2._allLoaded) {
      fn();
      return;
    }
    if (!listeners[event]) listeners[event] = [];
    listeners[event].push(fn);
  };

  window.digi2.off = function (event, fn) {
    if (!listeners[event]) return;
    if (!fn) {
      delete listeners[event];
      return;
    }
    listeners[event] = listeners[event].filter(function (f) { return f !== fn; });
  };

  window.digi2.emit = function (event, data) {
    window.digi2.log('events', 'emit → ' + event, data);
    if (!listeners[event]) return;
    listeners[event].forEach(function (fn) { fn(data); });
  };

  // ---- Backwards-compatible onReady (wraps the event system) ---------------
  window.digi2.onReady = function (fn) {
    window.digi2.on('loaded', fn);
  };

  // ---- Signals — milestones a late listener still hears ---------------------
  // emit() only reaches whoever is already subscribed, which is the wrong shape
  // for a one-off milestone like "the intro animation finished". The module
  // that cares is fetched asynchronously, so on a fast connection it subscribes
  // after the milestone and waits forever; on a slow one it subscribes first
  // and works. signal() records that the thing happened, and when() runs the
  // callback immediately if it already did.
  var signalled = {};

  window.digi2.signal = function (event, data) {
    signalled[event] = { data: data };
    window.digi2.emit(event, data);
  };

  window.digi2.signalled = function (event) {
    return Object.prototype.hasOwnProperty.call(signalled, event);
  };

  // Run fn once, now or when the event arrives. Returns an unsubscribe fn.
  window.digi2.when = function (event, fn) {
    if (typeof fn !== 'function') return function () {};
    if (Object.prototype.hasOwnProperty.call(signalled, event)) {
      fn(signalled[event].data);
      return function () {};
    }
    var done = false;
    function once(data) {
      if (done) return;
      done = true;
      window.digi2.off(event, once);
      fn(data);
    }
    window.digi2.on(event, once);
    return function () { window.digi2.off(event, once); };
  };
  } // end: !_host (event system)

  // ---- Responsive attribute parser -----------------------------------------
  // Any d2-* attribute that takes a value can carry per-breakpoint overrides:
  //
  //   d2-animation-direction="left;up@911"
  //     → "left" by default, "up" when innerWidth <= 911
  //   d2-animation-distance="12px;24px@1200;40px@600"
  //     → 12px default; 24px <=1200; 40px <=600
  //
  // Format: entries separated by `;`. Each entry is either a plain value
  // (the default) or `value@<maxWidthPx>`. The smallest matching breakpoint
  // wins; if none match, the default is used. If no default is given and no
  // breakpoint matches, the fallback passed to digi2.attr() is returned.
  //
  // API:
  //   digi2.parseResponsive(raw)         → { default, bps: [{max, value}] }
  //   digi2.resolveResponsive(p, w?)     → string  (uses innerWidth if w omitted)
  //   digi2.attr(el, name, fallback?)    → resolved string for that el+attr
  //   digi2.on('responsive:change', fn)  → fn(width) when active bucket changes
  var _parseCache = (typeof Map !== 'undefined') ? new Map() : null;
  var _bpKeys = []; // sorted unique breakpoint widths from all parsed values

  function parseResponsive(raw) {
    if (raw == null) return { default: '', bps: [] };
    raw = String(raw);
    if (_parseCache && _parseCache.has(raw)) return _parseCache.get(raw);
    var parts = raw.split(';');
    var defaultValue = '';
    var bps = [];
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i].trim();
      if (!p) continue;
      var at = p.indexOf('@');
      if (at < 0) {
        defaultValue = p;
      } else {
        var v = p.slice(0, at).trim();
        var n = parseInt(p.slice(at + 1).trim(), 10);
        if (!isNaN(n)) {
          bps.push({ max: n, value: v });
          if (_bpKeys.indexOf(n) === -1) {
            _bpKeys.push(n);
            _bpKeys.sort(function (a, b) { return a - b; });
          }
        }
      }
    }
    bps.sort(function (a, b) { return a.max - b.max; });
    var parsed = { default: defaultValue, bps: bps };
    if (_parseCache) _parseCache.set(raw, parsed);
    return parsed;
  }

  function resolveResponsive(parsed, width) {
    if (!parsed) return '';
    if (typeof width === 'undefined') width = window.innerWidth;
    for (var i = 0; i < parsed.bps.length; i++) {
      if (width <= parsed.bps[i].max) return parsed.bps[i].value;
    }
    return parsed.default;
  }

  function digi2Attr(el, name, fallback) {
    if (!el || typeof el.getAttribute !== 'function') {
      return fallback === undefined ? null : fallback;
    }
    var raw = el.getAttribute(name);
    if (raw === null) return fallback === undefined ? null : fallback;
    var v = resolveResponsive(parseResponsive(raw));
    if (v === '' && fallback !== undefined) return fallback;
    return v;
  }

  // One parser per page: the host's resize watcher only knows the breakpoints
  // its own parser has seen, so a guest must not swap the parser out.
  if (!_host || typeof window.digi2.attr !== 'function') {
    window.digi2.parseResponsive = parseResponsive;
    window.digi2.resolveResponsive = resolveResponsive;
    window.digi2.attr = digi2Attr;
  }

  // Emit `responsive:change` only when the active breakpoint *bucket* changes
  // — not on every resize pixel. The bucket is the smallest registered
  // breakpoint >= innerWidth, or Infinity if none. This lets modules cheaply
  // re-render only on meaningful viewport transitions.
  function _activeBucket(w) {
    for (var i = 0; i < _bpKeys.length; i++) {
      if (w <= _bpKeys[i]) return _bpKeys[i];
    }
    return Infinity;
  }
  var _lastBucket = _activeBucket(window.innerWidth);
  var _resizeRaf = null;
  if (!_host) window.addEventListener('resize', function () {
    if (_resizeRaf) return;
    _resizeRaf = (window.requestAnimationFrame || function (cb) { return setTimeout(cb, 16); })(function () {
      _resizeRaf = null;
      var w = window.innerWidth;
      var b = _activeBucket(w);
      if (b !== _lastBucket) {
        _lastBucket = b;
        window.digi2.emit('responsive:change', w);
      }
    });
  });

  // ---- Detect own script tag & base URL ------------------------------------
  var loaderScript = document.currentScript;

  if (!loaderScript) {
    console.error('[digi2] Cannot detect loader script. Use a regular <script> tag (not async/defer with document.currentScript polyfill).');
    return;
  }

  // Derive the base URL from the loader's own src
  // e.g. "https://cdn.jsdelivr.net/gh/org/digi2@latest/digi2-loader.js" → "https://cdn.jsdelivr.net/gh/org/digi2@latest/"
  var src = loaderScript.getAttribute('src');
  var baseUrl = src.substring(0, src.lastIndexOf('/') + 1);

  // Auto-detect minified mode: if the loader itself is loaded as .min.js, load .min.js modules
  var useMin = /\.min\.js(\?|$)/.test(src);

  window.digi2.log('loader', 'initialized', { baseUrl: baseUrl, minified: useMin, debug: window.digi2.debug });

  // ---- digi2.consent(category) — Consent Mode state for modules (v1.13) -----
  // 'granted' | 'denied' | 'unknown'; category defaults to analytics_storage.
  // Same order of sources as d2-attribution and ma.js: the last gtag consent
  // update, the Google tag state, the google module's saved choice
  // (localStorage consentModeV2), then the defaults. Only an explicit choice
  // is 'denied'; a default or regional refusal is 'unknown'. Read fresh on
  // every call (no dataLayer hook), so a banner that answered a moment ago
  // counts. forms.js and popups.js store utm_* / click id cookies only with
  // 'granted' and delete them on 'denied'.
  if (typeof window.digi2.consent !== 'function') {
    window.digi2.consent = function (category) {
      var c = String(category || 'analytics_storage');
      var upd = null, def = null, region = false;
      var dl = window.dataLayer;
      for (var i = 0; dl && i < dl.length; i++) {
        try {
          var e = dl[i];
          if (Object.prototype.toString.call(e) !== '[object Arguments]' || e[0] !== 'consent') continue;
          var st = e[2];
          var v = st && typeof st === 'object' ? st[c] : null;
          if (v !== 'granted' && v !== 'denied') continue;
          if (e[1] === 'update') upd = v;
          else if (e[1] === 'default') { if (st.region != null) { if (v === 'denied') region = true; } else def = v; }
        } catch (x) { /* skip */ }
      }
      if (upd) return upd;
      var t = null;
      try { t = window.google_tag_data.ics.entries[c] || null; } catch (x) { t = null; }
      var raw = t ? (t.update !== undefined ? t.update : t['default']) : undefined;
      var tagV = raw === true ? 'granted' : raw === false ? 'denied' : null;
      if (tagV === 'granted' && t.update !== undefined) return 'granted';
      if (t && t.update === false) return 'denied';
      try {
        var saved = JSON.parse(window.localStorage.getItem('consentModeV2') || 'null');
        if (saved && (saved[c] === 'granted' || saved[c] === 'denied')) return saved[c];
      } catch (x) { /* no storage */ }
      if (tagV === 'granted') return 'granted';
      if (tagV === 'denied' || region) return 'unknown';
      return def === 'granted' ? 'granted' : 'unknown';
    };
  }

  // ---- d2-attribution — sources of visits (UTM, ad clicks) ------------------
  // Opt-in per site: the d2-attribution flag (alias data-d2-attribution) on a
  // loader tag. Without it nothing here runs and forms / popups keep their
  // pre-1.11 behaviour (utm_* cookies). Design: specs/atrybucja-utm.md.
  //
  // One place that knows where the visitor came from, for every module:
  //   - without analytics consent: only this pageview, in memory, nothing stored
  //   - with analytics_storage: localStorage d2_attribution, a history of up to
  //     20 visits, 13 months (d2-attribution-days)
  //   - with ad_storage as well: click id VALUES (gclid, fbclid, …) for offline
  //     conversion imports; without it only the kind of click
  //   - consent denied: the stored history is deleted
  // The old utm_* / click id cookies of forms.js and popups.js are not written
  // and are removed: they were set without asking.
  if (!window.digi2.attribution
    && (loaderScript.hasAttribute('d2-attribution') || loaderScript.hasAttribute('data-d2-attribution'))) {
    try { _installAttribution(loaderScript); } catch (e) { console.warn('[digi2.attribution] not started', e); }
  }

  function _installAttribution(tag) {
    var KEY = 'd2_attribution';
    var CONSENT_KEY = 'consentModeV2';
    var CAT_UTM = 'analytics_storage';   // AT-D3
    var CAT_ADS = 'ad_storage';          // AT-D4
    var DAY_MS = 864e5;
    var VISIT_GAP_MS = 30 * 60 * 1000;   // same visit rule as d2-ma
    var MAX_STORED = 20;
    var PATH_MAX_ENTRIES = 10;
    var PATH_MAX_CHARS = 500;
    var UTM = ['source', 'medium', 'campaign', 'content', 'term', 'id'];
    // Order = precedence when a URL carries several (as touchpoints v1 in ma.js).
    var CLICK_IDS = ['gclid', 'gbraid', 'wbraid', 'dclid', 'fbclid', 'ttclid', 'msclkid'];
    var LEGACY_COOKIES = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term',
      'gclid', 'fbclid', 'msclkid', 'gaclientid'];

    function cfg(name) {
      var v = tag.getAttribute(name);
      return v == null ? tag.getAttribute('data-' + name) : v;
    }
    var days = parseFloat(cfg('d2-attribution-days'));
    if (!(days > 0)) days = 395;   // 13 months (AT-D5)
    // v1.15: d2-attribution-consent-required — without analytics_storage the
    // lead gets no source at all: UTM_*, click ids and ATTRIBUTION_PATH empty,
    // ATTRIBUTION_STATUS still "no-consent" (Piotr 2026-12-17: no consent, no
    // source; with consent every UTM and the visit history). Off by default:
    // other sites keep this pageview's source in the lead. "false" = off.
    var consentRequired = cfg('d2-attribution-consent-required');
    consentRequired = consentRequired != null && String(consentRequired).toLowerCase() !== 'false';
    // May this pageview's source go into a lead (form fields, d2-forms' lead
    // context)? Only an explicit grant opens it when the site asked for consent.
    function leadSourceAllowed() { return !consentRequired || consent(CAT_UTM) === 'granted'; }

    function log(action, data) { window.digi2.log('attribution', action, data); }

    // ---- One entry from a URL + referrer (touchpoints v1, kept in step with ma.js)
    var PHONE_RE = /\+\d{2}[\s-]?\d|\d{3}[\s-]\d{3}[\s-]\d{3}|^\d{9}$/;
    var UNPRINTABLE_RE;
    try { UNPRINTABLE_RE = new RegExp('(?! )[\\p{C}\\p{Z}]', 'u'); } catch (e) { UNPRINTABLE_RE = /[\u0000-\u001f\u007f-\u009f]/; }
    // Personal data in a UTM (an e-mail, a phone number) → null; a value that
    // would break the lead mail (new line, control character) → null.
    function utmValue(v, field) {
      v = v == null ? '' : String(v).replace(/^\s+|\s+$/g, '');
      if (!v || v.indexOf('@') >= 0 || UNPRINTABLE_RE.test(v)) return null;
      if ((field === 'content' || field === 'term') && PHONE_RE.test(v)) return null;
      return v.slice(0, 100);
    }
    var HOST_LABEL = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
    var HOST_RE = new RegExp('^' + HOST_LABEL + '(?:\\.' + HOST_LABEL + ')*$');
    function refHost(h) {
      h = h == null ? '' : String(h).toLowerCase();
      return h && h.length <= 100 && HOST_RE.test(h) ? h : null;
    }
    function siteHost(h) { return String(h || '').toLowerCase().replace(/^www\./, ''); }

    function parseTouchpoint(href, referrer) {
      var u = null;
      try { u = new URL(String(href || ''), 'https://invalid.local/'); } catch (e) { u = null; }
      var web = !!u && u.hostname !== 'invalid.local' && (u.protocol === 'https:' || u.protocol === 'http:');
      var q = u ? u.searchParams : null;
      var e = {};
      UTM.forEach(function (k) { e['utm_' + k] = utmValue(q ? q.get('utm_' + k) : null, k); });
      e.click_type = 'none';
      for (var i = 0; q && i < CLICK_IDS.length; i++) {
        if (q.get(CLICK_IDS[i])) { e.click_type = CLICK_IDS[i]; break; }
      }
      var own = web ? siteHost(u.hostname) : null;
      var ref = null;
      try { ref = referrer ? new URL(String(referrer)).hostname.toLowerCase() : null; } catch (x) { ref = null; }
      e.referrer_internal = !!ref && siteHost(ref) === own;
      e.referrer_host = !e.referrer_internal ? refHost(ref) : null;
      var lp = web ? (u.pathname || '/') : null;
      e.landing_path = lp && !/@|%40/i.test(lp) ? lp.slice(0, 200) : null;
      return e;
    }

    function hasUtm(e) {
      for (var i = 0; i < UTM.length; i++) if (e['utm_' + UTM[i]]) return true;
      return false;
    }
    function hasSource(e) {
      return !!e && (hasUtm(e) || (e.click_type && e.click_type !== 'none') || !!e.referrer_host);
    }
    function utmKey(e) { return [e.utm_source, e.utm_medium, e.utm_campaign].join('|'); }
    // Within a visit only a new campaign makes a new entry (ma.js newCampaign).
    function newCampaign(e, last) {
      var utm = !!(e.utm_source || e.utm_medium || e.utm_campaign);
      if (utm && (!last || utmKey(last) !== utmKey(e))) return true;
      if (e.click_type === 'none' || e.referrer_internal) return false;
      return !last || last.click_type !== e.click_type || utmKey(last) !== utmKey(e);
    }

    // ---- Consent (Consent Mode; same order of sources as ma.js consentState)
    var gtag = { update: {}, def: {}, region: {} };
    function isGtag(entry) {
      return Object.prototype.toString.call(entry) === '[object Arguments]' && entry[0] === 'consent';
    }
    function onGtag(args) {
      var kind = args[1], st = args[2];
      if ((kind !== 'default' && kind !== 'update') || !st || typeof st !== 'object') return;
      [CAT_UTM, CAT_ADS].forEach(function (c) {
        var v = st[c];
        if (v !== 'granted' && v !== 'denied') return;
        if (kind === 'update') gtag.update[c] = v;
        else if (st.region != null) { if (v === 'denied') gtag.region[c] = true; }
        else gtag.def[c] = v;
      });
    }
    function tagEntry(c) {
      try { return window.google_tag_data.ics.entries[c] || null; } catch (e) { return null; }
    }
    function savedConsent(c) {
      var s = null;
      try { s = JSON.parse(window.localStorage.getItem(CONSENT_KEY) || 'null'); } catch (e) { s = null; }
      var v = s && s[c];
      return v === 'granted' || v === 'denied' ? v : null;
    }
    // 'granted' | 'denied' | 'unknown' — only an explicit choice is 'denied'.
    function consent(c) {
      if (gtag.update[c]) return gtag.update[c];
      var e = tagEntry(c);
      var raw = e ? (e.update !== undefined ? e.update : e['default']) : undefined;
      var tagV = raw === true ? 'granted' : raw === false ? 'denied' : null;
      if (tagV === 'granted' && e.update !== undefined) return 'granted';
      if (e && e.update === false) return 'denied';
      var saved = savedConsent(c);
      if (saved) return saved;
      if (tagV === 'granted') return 'granted';
      if (tagV === 'denied' || gtag.region[c]) return 'unknown';
      return gtag.def[c] === 'granted' ? 'granted' : 'unknown';
    }

    // ---- Storage --------------------------------------------------------------
    function store() { try { return window.localStorage || null; } catch (e) { return null; } }
    function readStore() {
      var s = store();
      if (!s) return null;
      try {
        var d = JSON.parse(s.getItem(KEY) || 'null');
        return d && d.v === 1 && Array.isArray(d.touches) ? d : null;
      } catch (e) { return null; }
    }
    function writeStore(d) {
      var s = store();
      if (!s) return false;
      try { s.setItem(KEY, JSON.stringify(d)); return true; } catch (e) { return false; }
    }
    function dropStore() {
      var s = store();
      if (s) { try { s.removeItem(KEY); } catch (e) { /* blocked */ } }
    }
    function dropLegacyCookies() {
      LEGACY_COOKIES.forEach(function (n) {
        try {
          if (new RegExp('(?:^|;\\s*)' + n + '=').test(document.cookie || '')) {
            document.cookie = n + '=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/';
          }
        } catch (e) { /* cookies blocked */ }
      });
    }

    function params() {
      try { return new URLSearchParams((window.location && window.location.search) || ''); } catch (e) { return null; }
    }
    function now() { return Date.now(); }

    // ---- State ------------------------------------------------------------------
    var href = null, referrer = null;
    try { href = window.location && window.location.href; } catch (e) { href = null; }
    try { referrer = document.referrer || null; } catch (e) { referrer = null; }
    var page = parseTouchpoint(href, referrer);   // this pageview, without ts
    var pageTs = now();
    var data = null;          // the stored history — only while consent is granted
    var pageCounted = false;  // this pageview already went into the history

    function entry(t, newVisit) {
      var e = {};
      for (var k in page) if (Object.prototype.hasOwnProperty.call(page, k)) e[k] = page[k];
      e.ts = t;
      // A new visit through an internal link carrying a passed-through gclid is not an ad click.
      if (newVisit && e.referrer_internal) e.click_type = 'none';
      delete e.referrer_internal;
      return e;
    }

    function prune(d) {
      var min = now() - days * DAY_MS;
      d.touches = d.touches.filter(function (e) { return e && e.ts >= min; }).slice(-MAX_STORED);
      if (d.last && !(d.last.ts >= min)) d.last = null;
      var clicks = d.clicks && typeof d.clicks === 'object' ? d.clicks : {};
      Object.keys(clicks).forEach(function (k) { if (!(clicks[k] && clicks[k].ts >= min)) delete clicks[k]; });
      d.clicks = clicks;
    }

    function persist() {
      var d = readStore() || { v: 1, touches: [], last: null, clicks: {}, seen: 0 };
      prune(d);
      if (!pageCounted) {
        pageCounted = true;
        var lastT = d.touches.length ? d.touches[d.touches.length - 1] : null;
        var newVisit = !d.seen || pageTs - d.seen > VISIT_GAP_MS;
        if (newVisit || newCampaign(page, lastT)) {
          var e = entry(pageTs, newVisit);
          d.touches.push(e);
          d.touches = d.touches.slice(-MAX_STORED);
          // A new campaign replaces the whole set — never single UTM fields.
          if (hasSource(e)) d.last = e;
        }
      }
      d.seen = now();
      if (consent(CAT_ADS) === 'granted') {
        var q = params();
        if (q && !page.referrer_internal) {
          CLICK_IDS.forEach(function (k) {
            var v = q.get(k);
            if (v && !UNPRINTABLE_RE.test(v)) d.clicks[k] = { value: String(v).slice(0, 200), ts: pageTs };
          });
        }
      } else {
        d.clicks = {};
      }
      data = writeStore(d) ? d : null;
    }

    var subscribers = [];
    var lastKey = null;
    function refresh() {
      var u = consent(CAT_UTM), a = consent(CAT_ADS), key = u + '|' + a;
      if (key === lastKey) return;
      lastKey = key;
      if (u === 'granted') {
        persist();
      } else {
        if (u === 'denied') { dropStore(); log('consent denied — history deleted'); }
        data = null;
        pageCounted = false;
      }
      log('state', { consent: u, adsConsent: a, stored: !!data });
      // A failing listener must not stop the layer (or the dataLayer push that got us here).
      var snap = snapshot();
      // Own subscribers first, each on its own (v1.11.2): one throwing must
      // not skip the next — d2-forms refreshes the lead fields here.
      subscribers.slice().forEach(function (fn) {
        try { fn(snap); } catch (e) { console.error('[digi2.attribution] onChange listener failed', e); }
      });
      try { window.digi2.emit('attribution:change', snap); } catch (e) { console.error('[digi2.attribution] attribution:change listener failed', e); }
    }

    // ---- Output -----------------------------------------------------------------
    function out(e) {
      if (!e) return null;
      var o = {};
      for (var k in e) if (Object.prototype.hasOwnProperty.call(e, k) && k !== 'referrer_internal') o[k] = e[k];
      return o;
    }

    function history() {
      if (data && data.touches.length) return { touches: data.touches.slice(), last: data.last };
      var pe = entry(pageTs, true);
      return { touches: [pe], last: hasSource(pe) ? pe : null };
    }

    function status(h) {
      if (consent(CAT_UTM) !== 'granted') return 'no-consent';
      var any = h.touches.some(hasSource);
      if (!any) return 'none';
      return data && h.touches.length > 1 ? 'stored' : 'url';
    }

    function snapshot() {
      var h = history();
      var clicks = {};
      if (data && consent(CAT_ADS) === 'granted') {
        Object.keys(data.clicks || {}).forEach(function (k) { clicks[k] = data.clicks[k].value; });
      }
      return {
        v: 1,
        consent: consent(CAT_UTM),
        adsConsent: consent(CAT_ADS),
        status: status(h),
        page: out(entry(pageTs, true)),
        last: out(h.last),
        touches: h.touches.map(out),
        clicks: clicks,
      };
    }

    function pad(n) { return n < 10 ? '0' + n : String(n); }
    function day(ts) {
      var d = new Date(ts);
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    }
    // "/" separates source/medium/campaign and " > " separates entries; a new
    // line or a ":" would break the lead mail parser — none of them may come from a value.
    // ASCII only (v1.11.1, review #84): Polish letters transliterated, anything
    // else outside printable ASCII (emoji, other scripts) → "-".
    var PL = { 'ą': 'a', 'ć': 'c', 'ę': 'e', 'ł': 'l', 'ń': 'n', 'ó': 'o', 'ś': 's', 'ź': 'z', 'ż': 'z',
      'Ą': 'A', 'Ć': 'C', 'Ę': 'E', 'Ł': 'L', 'Ń': 'N', 'Ó': 'O', 'Ś': 'S', 'Ź': 'Z', 'Ż': 'Z' };
    function clean(v) {
      return String(v)
        .replace(/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g, function (c) { return PL[c]; })
        .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '-')
        .replace(/[^\x20-\x7e]/g, '-')
        .replace(/[\/<>:]/g, '-');   // ":" would look like a header line to the Vox mail parser
    }
    function label(e) {
      var s, m, c;
      if (hasUtm(e)) {
        s = e.utm_source || '(not set)';
        m = e.utm_medium || '(not set)';
        c = e.utm_campaign || '(not set)';
      } else {
        s = e.referrer_host || '(direct)';
        m = e.referrer_host ? '(referral)' : '(none)';
        c = '(not set)';
      }
      var l = clean(s) + '/' + clean(m) + '/' + clean(c);
      if (e.click_type && e.click_type !== 'none') l += ' [' + e.click_type + ']';
      return l;
    }
    // "2026-10-02 google/cpc/x [gclid] > 2026-10-09 (direct)/(none)/(not set) x2"
    // Oldest first; the last 10 entries, at most 500 characters, "... > " when cut.
    function path(list) {
      var groups = [];
      list.forEach(function (e) {
        var t = day(e.ts) + ' ' + label(e);
        var g = groups[groups.length - 1];
        if (g && g.t === t) g.n++;
        else groups.push({ t: t, n: 1 });
      });
      var parts = groups.map(function (g) { return g.t + (g.n > 1 ? ' x' + g.n : ''); });
      var cut = parts.length > PATH_MAX_ENTRIES;
      if (cut) parts = parts.slice(-PATH_MAX_ENTRIES);
      var s = parts.join(' > ');
      while (parts.length > 1 && (cut ? 6 : 0) + s.length > PATH_MAX_CHARS) {
        parts.shift();
        cut = true;
        s = parts.join(' > ');
      }
      return (cut ? '... > ' : '') + s;
    }

    // Hidden form fields — the names Make already maps (UTM_*, GCLID…) plus
    // ATTRIBUTION_PATH / ATTRIBUTION_STATUS.
    function fields() {
      if (!leadSourceAllowed()) {
        return { UTM_SOURCE: '', UTM_MEDIUM: '', UTM_CAMPAIGN: '', UTM_CONTENT: '', UTM_TERM: '',
          GCLID: '', FBCLID: '', MSCLKID: '', ATTRIBUTION_PATH: '', ATTRIBUTION_STATUS: 'no-consent' };
      }
      var h = history();
      var L = h.last || {};
      var snap = snapshot();
      return {
        UTM_SOURCE: L.utm_source || '',
        UTM_MEDIUM: L.utm_medium || '',
        UTM_CAMPAIGN: L.utm_campaign || '',
        UTM_CONTENT: L.utm_content || '',
        UTM_TERM: L.utm_term || '',
        GCLID: snap.clicks.gclid || '',
        FBCLID: snap.clicks.fbclid || '',
        MSCLKID: snap.clicks.msclkid || '',
        ATTRIBUTION_PATH: path(h.touches),
        ATTRIBUTION_STATUS: snap.status,
      };
    }

    var OPTIONAL = { GCLID: 1, FBCLID: 1, MSCLKID: 1 };
    // The field a form already has for a lead field: same name in any case, an
    // alias Make scenarios use, or the name of the sites' old inline tracking
    // script (utm_source_hidden, page_url…) — in data-input-name or, on some
    // sites, in name itself (v1.13.1) — same rules as d2-forms.
    var ALIASES = { GCLID: ['GOOGLE_ADS_ID'], FBCLID: ['META_ADS_ID'], MSCLKID: ['BING_ADS_ID'],
      GOOGLE_ANALYTICS_ID: ['GACLIENTID', 'GA_CLIENT_ID'] };
    var LEGACY_NAMES = { PAGE_URL: 'page_url', PAGE_TITLE: 'page_title', GOOGLE_ANALYTICS_ID: 'gaclientid_hidden' };
    function legacyName(name) {
      if (LEGACY_NAMES[name]) return LEGACY_NAMES[name];
      return /^(UTM_[A-Z]+|GCLID|FBCLID|MSCLKID)$/.test(name) ? name.toLowerCase() + '_hidden' : null;
    }
    function findField(form, name) {
      var exact = form.querySelector('input[name="' + name + '"]');
      if (exact) return exact;
      var want = [name].concat(ALIASES[name] || []);
      var legacy = legacyName(name);
      if (legacy) want.push(legacy.toUpperCase());
      var inputs = typeof form.querySelectorAll === 'function' ? form.querySelectorAll('input') : [];
      for (var i = 0; i < inputs.length; i++) {
        var n = String(inputs[i].name || '').toUpperCase();
        if (want.indexOf(n) !== -1) return inputs[i];
        if (legacy && inputs[i].getAttribute && inputs[i].getAttribute('data-input-name') === legacy) return inputs[i];
      }
      return null;
    }
    // GA client id from the _ga cookie ("GA1.1.123.456" → "123.456").
    function gaClientId() {
      var m = /(?:^|;\s*)_ga=([^;]*)/.exec(document.cookie || '');
      var parts = m ? m[1].split('.') : [];
      return parts.length === 4 ? parts[2] + '.' + parts[3] : '';
    }
    // Page fields (v1.13.1): only into a field the form already has — a form
    // without them does not get new fields. The GA client id only with
    // analytics_storage.
    function pageFields() {
      return {
        PAGE_URL: pageUrl(),
        PAGE_TITLE: String(document.title || ''),
        GOOGLE_ANALYTICS_ID: consent(CAT_UTM) === 'granted' ? gaClientId() : '',
      };
    }
    function fill(form) {
      if (!form || typeof form.querySelector !== 'function') return;
      var f = fields();
      Object.keys(f).forEach(function (name) {
        var input = findField(form, name);
        if (!input) {
          if (OPTIONAL[name] && !f[name]) return;
          input = document.createElement('input');
          input.type = 'hidden';
          input.name = name;
          form.appendChild(input);
        }
        input.value = f[name];
      });
      var pf = pageFields();
      Object.keys(pf).forEach(function (name) {
        var input = findField(form, name);
        if (input) input.value = pf[name];
      });
    }

    // Value of one traffic key for d2-popup-utm: utm_* from the last source
    // (this pageview without consent), any other key from this URL only (AT-D7).
    // This page's address for PAGE_URL (v1.11.1, review #84): click ids only
    // with ad_storage, utm_* only with analytics_storage — the same rules as
    // the stored history, so the lead carries nothing the visitor refused.
    // v1.13.1: every other query key is dropped too (an e-mail, a reset token
    // or a magic link must not reach the CRM), unless it is listed in
    // d2-attribution-page-url-params on the loader or in the keep argument
    // ('lokal|id' or ['lokal']). No #hash. Same method as d2-forms' _pageUrl();
    // the key lists are the layer's (utm_id, 7 click ids — UTM and CLICK_IDS above).
    var MAX_URL_PARAM = 200;
    function keepList(raw) {
      if (!raw) return [];
      var list = Array.isArray(raw) ? raw : String(raw).split(/[|,]/);
      return list.map(function (k) { return String(k).replace(/^\s+|\s+$/g, ''); }).filter(Boolean);
    }
    function pageUrl(keepArg) {
      var u;
      // The address now, not at load: a site may change it with pushState.
      var now = href;
      try { now = window.location.href; } catch (e) { now = href; }
      try { u = new URL(String(now || '')); } catch (e) { return ''; }
      // No prototype: ?constructor=… or ?toString=… must not pass as "listed" (review #105).
      var keep = Object.create(null);
      if (consent(CAT_UTM) === 'granted') UTM.forEach(function (k) { keep['utm_' + k] = true; });
      if (consent(CAT_ADS) === 'granted') CLICK_IDS.forEach(function (k) { keep[k] = true; });
      keepList(cfg('d2-attribution-page-url-params')).concat(keepList(keepArg))
        .forEach(function (k) { keep[k] = true; });
      var parts = [];
      u.searchParams.forEach(function (v, k) {
        if (keep[k] === true) parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(v).slice(0, MAX_URL_PARAM)));
      });
      var base = u.origin + u.pathname;
      return parts.length ? base + '?' + parts.join('&') : base;
    }

    function value(key) {
      var k = String(key || '');
      var m = /^utm_(source|medium|campaign|content|term|id)$/i.exec(k);
      if (m) {
        var L = history().last;
        return (L && L['utm_' + m[1].toLowerCase()]) || '';
      }
      var q = params();
      return (q && q.get(k)) || '';
    }

    window.digi2.attribution = {
      enabled: true,
      get: snapshot,
      fields: fields,
      path: function () { return leadSourceAllowed() ? path(history().touches) : ''; },
      status: function () { return status(history()); },
      value: value,
      fill: fill,
      consent: function (category) { return consent(category || CAT_UTM); },
      // v1.15: false while d2-attribution-consent-required waits for
      // analytics_storage. get() and value() still see this pageview (popup
      // rules run in the browser); nothing meant for the lead does.
      consentRequired: consentRequired,
      leadSourceAllowed: leadSourceAllowed,
      onChange: function (fn) {
        if (typeof fn !== 'function') return function () {};
        subscribers.push(fn);
        return function () { subscribers = subscribers.filter(function (f) { return f !== fn; }); };
      },
      clear: function () {
        dropStore();
        data = null;
        pageCounted = false;
        lastKey = null;
        refresh();
      },
      parseTouchpoint: function (h, r) { return out(parseTouchpoint(h, r)); },
      pageUrl: pageUrl,
    };

    // ---- Wiring -----------------------------------------------------------------
    var dl = window.dataLayer = window.dataLayer || [];
    for (var i = 0; i < dl.length; i++) { try { if (isGtag(dl[i])) onGtag(dl[i]); } catch (e) { /* skip */ } }
    if (!dl._d2attrHooked) {
      dl._d2attrHooked = true;
      var original = dl.push;
      dl.push = function () {
        var r = original.apply(dl, arguments);
        var touched = false;
        for (var j = 0; j < arguments.length; j++) {
          var a = arguments[j];
          try {
            if (isGtag(a)) { onGtag(a); touched = true; }
            else if (a && typeof a === 'object' && typeof a.event === 'string') touched = true;
          } catch (e) { /* skip */ }
        }
        // A banner from a GTM template changes consent without a gtag command —
        // it shows only in the Google tag state, so every event re-checks it.
        if (touched) { try { refresh(); } catch (e) { console.error('[digi2.attribution] refresh failed', e); } }
        return r;
      };
    }
    window.digi2.on('consent:updated', refresh);

    dropLegacyCookies();
    refresh();

    // Forms outside d2-forms (WordPress, Shopify, Webstudio, embeds):
    // <form d2-attribution-fill> gets the same hidden fields, refreshed on submit.
    function autoFill() {
      var forms = [];
      try {
        forms = document.querySelectorAll('form[d2-attribution-fill], form[data-d2-attribution-fill], '
          + '[d2-attribution-fill] form, [data-d2-attribution-fill] form');
      } catch (e) { forms = []; }
      for (var n = 0; n < forms.length; n++) {
        var f = forms[n];
        if (f._d2attrFill) continue;
        f._d2attrFill = true;
        fill(f);
        (function (form) {
          form.addEventListener('submit', function () { fill(form); }, true);
        })(f);
      }
    }
    if (document.readyState === 'loading' && document.addEventListener) {
      document.addEventListener('DOMContentLoaded', autoFill);
    } else {
      autoFill();
    }
  }

  // ---- Internal: load a single module by name (returns a Promise) ----------
  var _loadPromises = {};
  var MODULE_LOAD_ATTEMPTS = 2;      // first request + one retry
  var MODULE_RETRY_DELAY_MS = 1500;

  function _requestedElsewhere(moduleName) {
    var found = null;
    try {
      found = document.querySelector('script[src*="/modules/' + moduleName + '.js"], script[src*="/modules/'
        + moduleName + '.min.js"]');
    } catch (e) { found = null; }
    return !!found;
  }

  // Only the modules this release ships are ever fetched. The name goes
  // straight into the script URL, so without this list one attribute on the
  // page (d2-modules="../../../npm/pkg@1/x", from CMS content or an embed)
  // would load any file jsDelivr serves, and an unknown d2-x would load
  // modules/x from a prerelease tag through @latest (see CLAUDE.md).
  // A new module = its file name here (tests/loader-allowlist.test.js
  // fails when a file in webflow-scripts/modules is missing from the list).
  var KNOWN_MODULES = [
    'ab-tests', 'animate', 'booking', 'cms', 'cookies', 'copy', 'countdown',
    'country-picker', 'datalayer', 'dropdowns', 'filter', 'format', 'forms',
    'google', 'interactions', 'lazy', 'lightbox', 'ma', 'phone', 'popups', 'promo',
    'scroll', 'sliders', 'tabs', 'toasts', 'webflow',
  ];
  var _warnedUnknown = Object.create(null);

  function _isKnownModule(name) {
    return typeof name === 'string' && KNOWN_MODULES.indexOf(name) !== -1;
  }

  function _warnUnknownModule(name) {
    var key = String(name);
    if (_warnedUnknown[key]) return;
    _warnedUnknown[key] = true;
    console.warn('[digi2] Unknown module "' + key + '" — not loaded. Known: ' + KNOWN_MODULES.join(', ') + '.');
  }

  function loadModule(moduleName) {
    if (!_isKnownModule(moduleName)) {
      _warnUnknownModule(moduleName);
      return Promise.reject(new Error('[digi2] Unknown module "' + moduleName + '"'));
    }

    // Already loaded
    if (window.digi2._loaded[moduleName]) {
      return Promise.resolve(moduleName);
    }

    // Already loading — return existing promise
    if (_loadPromises[moduleName]) {
      return _loadPromises[moduleName];
    }

    // A guest whose module the host is already fetching waits for it on the
    // bus instead of injecting a second copy.
    if (_host && _requestedElsewhere(moduleName)) {
      _loadPromises[moduleName] = new Promise(function (resolve, reject) {
        function ok(name) { if (name === moduleName) { stop(); resolve(moduleName); } }
        function bad(name) { if (name === moduleName) { stop(); reject(new Error('[digi2] Module "' + moduleName + '" failed to load')); } }
        function stop() { window.digi2.off('module:loaded', ok); window.digi2.off('module:error', bad); }
        window.digi2.on('module:loaded', ok);
        window.digi2.on('module:error', bad);
      });
      _loadPromises[moduleName]._elsewhere = true;
      return _loadPromises[moduleName];
    }

    _loadPromises[moduleName] = new Promise(function (resolve, reject) {
      var ext = useMin ? '.min.js' : '.js';
      var url = baseUrl + 'modules/' + moduleName + ext;
      window.digi2.log('loader', 'loading module → ' + moduleName, url);
      _inject(1);

      // A CDN hiccup (one request in a few hundred) used to leave the module
      // out for the whole visit: its stub stayed on digi2.<namespace> and page
      // code got Promises back from sync calls like forms.list(). The file is
      // asked for once more after MODULE_RETRY_DELAY_MS; only when that fails
      // too is it reported (module:error) and the load rejected.
      function _inject(attempt) {
        var script = document.createElement('script');
        script.src = url;
        script.onload = function () {
          // A script that throws while running still fires onload. If the module
          // never replaced the loader's stub on digi2.<namespace>, it did not
          // start: report it as a failed load, not a loaded one.
          var ns = _namespaceOf(moduleName);
          if (ns && _stubs[ns] && window.digi2[ns] === _stubs[ns]) {
            console.error('[digi2] Module "' + moduleName + '" loaded from ' + url
              + ' but did not register digi2.' + ns + ' (it probably threw while running — see the error above).');
            window.digi2.emit('module:error', moduleName);
            reject(new Error('[digi2] Module "' + moduleName + '" did not register digi2.' + ns));
            return;
          }
          window.digi2._loaded[moduleName] = true;
          window.digi2.log('loader', 'module loaded ✓ ' + moduleName);
          window.digi2.emit('module:loaded', moduleName);
          resolve(moduleName);
        };
        script.onerror = function () {
          if (attempt < MODULE_LOAD_ATTEMPTS) {
            if (script.parentNode) script.parentNode.removeChild(script);
            console.warn('[digi2] Module "' + moduleName + '" did not load from ' + url
              + ' — trying again in ' + MODULE_RETRY_DELAY_MS + ' ms.');
            setTimeout(function () { _inject(attempt + 1); }, MODULE_RETRY_DELAY_MS);
            return;
          }
          console.error('[digi2] Failed to load module "' + moduleName + '" from ' + url
            + ' (' + attempt + ' attempts)');
          window.digi2.emit('module:error', moduleName);
          reject(new Error('[digi2] Module "' + moduleName + '" failed to load'));
        };
        document.head.appendChild(script);
      }
    });

    return _loadPromises[moduleName];
  }

  // ---- digi2.modules — public API ------------------------------------------
  // A guest leaves the host's: digi2.modules.require() on a page keeps loading
  // from the site-wide base URL, not from the pinned one.
  var _modulesApi = {
    /**
     * Check if a module is loaded.
     *   digi2.modules.check('cookies')  →  true / false
     */
    check: function (name) {
      return !!window.digi2._loaded[name];
    },

    /**
     * List all currently loaded module names.
     *   digi2.modules.list()  →  ['popups', 'cookies']
     */
    list: function () {
      return Object.keys(window.digi2._loaded).filter(function (k) {
        return window.digi2._loaded[k];
      });
    },

    /**
     * Require a module — loads it on the fly if not already loaded.
     * Returns a Promise that resolves when the module is ready.
     *   digi2.modules.require('cookies').then(() => { ... })
     *   await digi2.modules.require('cookies')
     */
    require: function (name) {
      return loadModule(name);
    },

    /**
     * Require multiple modules at once. Returns a Promise.
     *   digi2.modules.requireAll(['cookies', 'forms']).then(() => { ... })
     */
    requireAll: function (names) {
      return Promise.all(names.map(function (name) {
        return loadModule(name);
      }));
    },
  };
  if (!_host) window.digi2.modules = _modulesApi;

  // ---- Auto-require proxies ------------------------------------------------
  // If someone calls digi2.popups.create() before the module is loaded,
  // the proxy intercepts it, loads the module, then replays the call.
  // Once the real module loads, it overwrites the proxy on window.digi2.

  var MODULE_MAP = {
    popups: 'popups',
    forms: 'forms',
    cookies: 'cookies',
    google: 'google',
    tabs: 'tabs',
    sliders: 'sliders',
    animate: 'animate',
    toasts: 'toasts',
    scroll: 'scroll',
    lazy: 'lazy',
    countdown: 'countdown',
    filter: 'filter',
    format: 'format',
    copy: 'copy',
    cms: 'cms',
    interactions: 'interactions',
    webflow: 'webflow',
    datalayer: 'datalayer',
    abTests: 'ab-tests',
    lightbox: 'lightbox',
    promo: 'promo',
    ma: 'ma',
    booking: 'booking',
    phone: 'phone',
  };

  // The stub (Proxy or fallback object) each namespace holds until its module
  // replaces it — how onload and the replay tell "module ran" from "it threw".
  var _stubs = {};

  function _namespaceOf(moduleName) {
    for (var key in MODULE_MAP) {
      if (MODULE_MAP.hasOwnProperty(key) && MODULE_MAP[key] === moduleName) return key;
    }
    return null;
  }

  function createProxy(namespace, moduleName, own) {
    // Don't overwrite if the real module already loaded
    if (window.digi2[namespace] && window.digi2._loaded[moduleName]) return;
    // A guest leaves the host's stub alone — a call on it would load the
    // module a second time, from the guest's base URL — except for a module
    // the guest fetches itself (`own`): then a call on the host's stub would
    // fetch it from the host's base URL instead.
    if (_host && window.digi2[namespace] && !own) return;

    var stub; // what sits on digi2[namespace] until the real module replaces it

    // Replay the call on the real module. If the module loaded but never
    // replaced the stub (it threw while running), digi2[namespace] is still
    // the stub: replaying on it would call loadModule() again, resolve at
    // once and replay again — an endless microtask loop that freezes the
    // whole tab. Report it and stop instead.
    function replay(method, args) {
      return loadModule(moduleName).then(function () {
        var real = window.digi2[namespace];
        if (!real || real === stub) {
          // onload already rejects this case; kept as a second line of defence
          // so a replay can never land on the stub again.
          throw new Error('[digi2] ' + namespace + '.' + method + '() was not run: module "'
            + moduleName + '" did not register digi2.' + namespace);
        }
        if (typeof real[method] === 'function') {
          return real[method].apply(real, args);
        }
        console.error('[digi2] ' + namespace + '.' + method + ' not found after loading module.');
      });
    }

    var handler = {
      get: function (_target, method) {
        return function () {
          var args = Array.prototype.slice.call(arguments);
          window.digi2.log('loader', 'auto-require "' + moduleName + '" for ' + namespace + '.' + method + '()');
          return replay(method, args);
        };
      },
    };

    // Use Proxy if available (all modern browsers), fallback to a simple object
    if (typeof Proxy !== 'undefined') {
      stub = new Proxy({}, handler);
      _stubs[namespace] = stub;
      window.digi2[namespace] = stub;
    } else {
      // Basic fallback — cover the most common methods
      var fallback = {};
      ['create', 'get', 'destroy', 'list', 'show', 'close', 'set', 'remove', 'has', 'getAll',
       'validate', 'addRule', 'consent', 'dataLayerPush', 'getGtmId', 'init', 'assign', 'rewriteLinks'].forEach(function (method) {
        fallback[method] = function () {
          var args = Array.prototype.slice.call(arguments);
          window.digi2.log('loader', 'auto-require "' + moduleName + '" for ' + namespace + '.' + method + '()');
          return replay(method, args);
        };
      });
      stub = fallback;
      _stubs[namespace] = fallback;
      window.digi2[namespace] = fallback;
    }
  }

  // Set up proxies for all known modules (only if not already loaded)
  for (var ns in MODULE_MAP) {
    if (MODULE_MAP.hasOwnProperty(ns)) {
      createProxy(ns, MODULE_MAP[ns]);
    }
  }

  // ---- d2-static-width — lock element width to its natural max ------------
  // Any element with [d2-static-width] has its rendered width measured and
  // applied as min-width, so dynamic content swaps don't cause layout shift.
  // The lock tracks the max observed width — if content later needs more
  // space, min-width is bumped up; it never shrinks.
  //
  // The attribute value picks which edge the content stays anchored to when
  // it's narrower than the locked box: d2-static-width="right" | "center"
  // (default/empty = left, the browser's natural flow). Without an anchor
  // the spare space always lands on the right, which visually detaches
  // right-side labels (e.g. a range slider's max value) from their edge.
  //
  // The value takes the same per-breakpoint syntax as every other d2-*
  // attribute, so the anchor can change with the viewport:
  //
  //   d2-static-width="left;right@728"   left normally, right at <= 728px
  //
  // The lock itself is re-measured when the breakpoint bucket flips: a width
  // measured on desktop would otherwise cage the element on mobile, where the
  // same content wraps into a narrower box.
  //
  // API:
  //   digi2.staticWidth.apply(el)   re-measure + lock a single element
  //   digi2.staticWidth.refresh()   scan the DOM + (re)apply to all marked elements
  // Resolve the anchor for the CURRENT viewport. digi2.attr applies the
  // `value;value@max` parser; the raw read is the fallback for the moment
  // before it exists (or a standalone copy of this file).
  function _staticWidthAnchor(el) {
    var raw = (typeof window.digi2.attr === 'function')
      ? window.digi2.attr(el, 'd2-static-width', '')
      : el.getAttribute('d2-static-width');
    return String(raw || '').toLowerCase();
  }

  function _applyStaticWidth(el) {
    if (!el) return;
    var current = parseFloat(el.style.minWidth) || 0;
    el.style.minWidth = '';
    var natural = el.getBoundingClientRect().width;
    var next = Math.max(current, natural);
    if (next > 0) el.style.minWidth = next + 'px';

    var anchor = _staticWidthAnchor(el);
    // Flex containers ignore text-align for element children — anchor via
    // justify-content there instead.
    var display = '';
    try { display = window.getComputedStyle(el).display || ''; } catch (e) {}
    var isFlex = display.indexOf('flex') !== -1;

    if (anchor === 'right' || anchor === 'center' || anchor === 'left') {
      if (isFlex) {
        el.style.justifyContent =
          anchor === 'right' ? 'flex-end' : anchor === 'center' ? 'center' : 'flex-start';
      } else {
        el.style.textAlign = anchor;
      }
    } else if (isFlex) {
      // No anchor at this breakpoint. Clear whatever another one set, or the
      // element keeps an alignment that no longer applies.
      el.style.justifyContent = '';
    } else {
      el.style.textAlign = '';
    }
  }

  function _initStaticWidth() {
    var els = document.querySelectorAll('[d2-static-width]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el._d2StaticWidth) {
        _applyStaticWidth(el);
        continue;
      }
      el._d2StaticWidth = true;
      _applyStaticWidth(el);
      if (typeof MutationObserver !== 'undefined') {
        (function (target) {
          var mo = new MutationObserver(function () { _applyStaticWidth(target); });
          mo.observe(target, { childList: true, characterData: true, subtree: true });
        })(el);
      }
    }
  }

  // The host already measures [d2-static-width]; a guest doing it too would
  // put a second observer on every element.
  var _ownStaticWidth = !_host || !window.digi2.staticWidth;

  if (_ownStaticWidth) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', _initStaticWidth);
    } else {
      _initStaticWidth();
    }
    // Re-measure once web fonts finish loading (text metrics can shift)
    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
      document.fonts.ready.then(_initStaticWidth);
    }
  }

  // A breakpoint flip can change both the anchor and how wide the content
  // wants to be, so drop the locked width and measure again for the new
  // bucket instead of carrying a desktop measurement onto a phone.
  function _relockStaticWidth() {
    var els = document.querySelectorAll('[d2-static-width]');
    for (var i = 0; i < els.length; i++) els[i].style.minWidth = '';
    _initStaticWidth();
  }

  if (_ownStaticWidth) {
    if (typeof window.digi2.on === 'function') {
      window.digi2.on('responsive:change', _relockStaticWidth);
    }

    window.digi2.staticWidth = {
      apply: _applyStaticWidth,
      refresh: _initStaticWidth,
      relock: _relockStaticWidth,
    };
  }

  // ---- Discover requested modules -----------------------------------------
  // Modules can be declared two ways:
  //   1. d2-* flags on the loader <script> tag — global, every page.
  //   2. Per page, via a declaration element in the page's custom code:
  //        <digi2-module d2-forms d2-popups></digi2-module>
  //        <div d2-modules="forms popups"></div>   <!-- list form -->
  //      Use this when the loader lives in the global site <head> but each
  //      page needs a different set of modules — drop the tag in the page.
  //
  // A declaration element placed in the <body> (or page <head> below the
  // loader) isn't parsed yet when the loader first runs, so we re-scan once
  // the DOM is ready.

  function _pushModule(into, name) {
    if (!name || into.indexOf(name) !== -1) return;
    if (!_isKnownModule(name)) { _warnUnknownModule(name); return; }
    into.push(name);
  }

  // Read module flags from one element's d2-* attributes (+ d2-modules list).
  // The GTM container id says which JS Google Tag Manager runs on the page,
  // so it is taken only from the loader tag (site code) and only in the
  // GTM-XXXX form. A d2-gtm on a page declaration still loads the google
  // module (consent manager), but its id is ignored: one attribute in page
  // content must not swap or add a container.
  var GTM_ID_RE = /^GTM-[A-Z0-9]{4,12}$/;

  // The promotion source (d2-promo, d2-promo-state): the loader tag is site
  // code, a page declaration can come from CMS content or an embed. So the
  // loader tag wins, the first loader before a second one, and a declaration
  // only fills in what no loader tag has set.
  var _warnedPromo = Object.create(null); // declarations are read twice (now and at DOM ready)

  function _setPromo(attrName, key, value, fromLoaderTag) {
    var tagKey = key + 'FromTag';
    var current = window.digi2[key];
    if (current && current !== value && (window.digi2[tagKey] || !fromLoaderTag)) {
      var seen = attrName + '|' + value;
      if (_warnedPromo[seen]) return;
      _warnedPromo[seen] = true;
      console.warn('[digi2] ' + attrName + ' on a ' + (fromLoaderTag ? 'second loader' : 'page declaration')
        + ' is ignored — the page already has ' + (window.digi2[tagKey] ? 'one from the loader tag.' : 'another one.'));
      return;
    }
    window.digi2[key] = value;
    if (fromLoaderTag) window.digi2[tagKey] = true;
  }

  function _collectModules(el, into, fromLoaderTag) {
    if (!el || !el.attributes) return;
    var a = el.attributes;
    for (var i = 0; i < a.length; i++) {
      var name = a[i].name;
      if (name === 'd2-gtm') {
        var id = el.getAttribute('d2-gtm');
        // Container ids are upper case; a lower-case entry is the same id.
        id = id === null ? '' : String(id).trim().toUpperCase();
        if (id && !fromLoaderTag) {
          if (id !== window.digi2._gtmId) {
            console.warn('[digi2] d2-gtm="' + id + '" on a page declaration is ignored — the GTM id is read only from the loader tag.');
          }
        } else if (id && !GTM_ID_RE.test(id)) {
          console.warn('[digi2] d2-gtm="' + id + '" is not a GTM container id (GTM-XXXX) — GTM not loaded.');
        } else if (id && _host && window.digi2._gtmId && window.digi2._gtmId !== id) {
          // A second loader (guest) keeps the site loader's container.
          console.warn('[digi2] d2-gtm="' + id + '" on the second loader is ignored — the page already uses ' + window.digi2._gtmId + '.');
        } else if (id) {
          window.digi2._gtmId = id;
        }
        _pushModule(into, 'google');
      } else if (name === 'd2-ab-tests') {
        var cfg = el.getAttribute('d2-ab-tests');
        if (cfg) window.digi2._abTestsConfigName = cfg;
        _pushModule(into, 'ab-tests');
      } else if (name === 'd2-promo') {
        var promoUrl = el.getAttribute('d2-promo');
        if (promoUrl) _setPromo('d2-promo', '_promoEndpoint', promoUrl, fromLoaderTag);
        _pushModule(into, 'promo');
      } else if (name === 'd2-promo-state') {
        // Stan wpisany w stronę - obowiązuje, zanim cokolwiek poleci po sieci.
        var promoState = el.getAttribute('d2-promo-state');
        if (promoState) _setPromo('d2-promo-state', '_promoState', promoState, fromLoaderTag);
        _pushModule(into, 'promo');
      } else if (name === 'd2-ma') {
        // Adres koperty scenariuszy - surowo, bo może mieć ';' i '@'.
        var maUrl = el.getAttribute('d2-ma');
        if (maUrl) window.digi2._maEndpoint = maUrl;
        _pushModule(into, 'ma');
      } else if (name === 'd2-booking') {
        // Site key of the booking widget — raw, because a key is not a
        // responsive value and may carry characters digi2.attr would cut.
        var bookingKey = el.getAttribute('d2-booking');
        if (bookingKey) window.digi2._bookingKey = bookingKey;
        _pushModule(into, 'booking');
      } else if (name === 'd2-debug-mode' || name === 'd2-module' || name === 'd2-modules'
        || name === 'd2-attribution' || name.indexOf('d2-attribution-') === 0
        || name === 'd2-ab-datalayer') {
        // not a module flag (d2-attribution is part of the loader itself,
        // d2-ab-datalayer is an option ab-tests reads from the loader tag)
      } else if (name.indexOf('d2-') === 0) {
        var m = name.substring(3); // "d2-popups" -> "popups"
        if (m.indexOf('format-') === 0) m = 'format'; // format-price/-number/-sum → format
        if (m.indexOf('lightbox-') === 0) m = 'lightbox'; // lightbox-modal/-group → lightbox
        if (m === 'accordion' || m.indexOf('accordion-') === 0) m = 'tabs'; // accordion lives in tabs
        if (m === 'dropdown' || m.indexOf('dropdown-') === 0) m = 'dropdowns'; // singular/parts → module
        if (m.indexOf('country-picker') === 0) m = 'country-picker'; // -only/-preferred/-flags → module
        if (m.indexOf('webflow-') === 0) m = 'webflow'; // webflow-interaction → module
        if (m.indexOf('datalayer-') === 0) m = 'datalayer'; // datalayer-only/-disable → module
        if (m.indexOf('ma-') === 0) m = 'ma'; // ma-consent/-highlight/-refresh → module
        if (m.indexOf('booking-') === 0) m = 'booking'; // booking-api/-product/-form → module
        if (m.indexOf('scroll-') === 0) m = 'scroll'; // scroll-anchors/-offset/-top → module
        if (m.indexOf('phone-') === 0) m = 'phone'; // phone-format/-length/-output → module
        _pushModule(into, m);
      }
    }
    // List form: d2-modules="forms popups, cookies"
    var list = el.getAttribute('d2-modules');
    if (list) {
      list.split(/[\s,]+/).forEach(function (raw) {
        if (!raw) return;
        var m = raw.replace(/^d2-/, '');
        if (m === 'gtm') m = 'google';
        if (m.indexOf('format-') === 0) m = 'format'; // format-price/-number/-sum → format
        if (m.indexOf('lightbox-') === 0) m = 'lightbox'; // lightbox-modal/-group → lightbox
        if (m === 'accordion' || m.indexOf('accordion-') === 0) m = 'tabs';
        if (m === 'dropdown' || m.indexOf('dropdown-') === 0) m = 'dropdowns';
        if (m.indexOf('country-picker') === 0) m = 'country-picker';
        if (m.indexOf('webflow-') === 0) m = 'webflow';
        if (m.indexOf('datalayer-') === 0) m = 'datalayer';
        if (m.indexOf('ma-') === 0) m = 'ma';
        if (m.indexOf('booking-') === 0) m = 'booking';
        if (m.indexOf('scroll-') === 0) m = 'scroll';
        if (m.indexOf('phone-') === 0) m = 'phone';
        _pushModule(into, m);
      });
    }
  }

  // Scan the document for per-page declaration elements.
  function _scanDeclarations(into) {
    var els = document.querySelectorAll('digi2-module, digi2-modules, [d2-module], [d2-modules]');
    for (var i = 0; i < els.length; i++) _collectModules(els[i], into);
  }

  var modules = [];
  _collectModules(loaderScript, modules, true); // loader tag (global)
  // Page declarations are the host's: it scans them too, and two loaders
  // fetching the same declared module would run it twice.
  if (!_host) _scanDeclarations(modules); // declarations already in the DOM

  // A guest's own modules get the guest's stub (see createProxy).
  if (_host) {
    modules.forEach(function (m) {
      var ns = _namespaceOf(m);
      if (ns && !window.digi2._loaded[m] && !_requestedElsewhere(m)) createProxy(ns, m, true);
    });
  }

  // Load whatever is known right now — loader-tag modules start ASAP.
  modules.forEach(function (m) { loadModule(m); });

  // ---- One 'loaded' per page ----------------------------------------------
  // A guest holds the host's 'loaded' until its own modules are in, then lets
  // it out once. If the host already announced the page before the guest ran,
  // there is nothing to hold: its listeners already ran and must not run again
  // (a later onReady runs at once, and calls on the guest's module stub wait
  // for the module like any early call).
  var _holding = false;
  var _heldLoaded = false;
  var _hostEmit = null;
  // A guest module whose request hangs — no onload, no onerror — must not hold
  // the whole page's onReady (forms.create with it) for good: past this the
  // guest lets 'loaded' out anyway. Calls on its stub keep waiting for it.
  var GUEST_LOADED_TIMEOUT_MS = 10000;
  var _guestTimer = null;
  if (_host && !window.digi2._allLoaded) {
    _holding = true;
    _hostEmit = window.digi2.emit;
    window.digi2.emit = function (event, data) {
      if (event === 'loaded' && _holding) {
        _heldLoaded = true;
        window.digi2._allLoaded = false; // a late onReady must wait too
        return;
      }
      return _hostEmit.apply(this, arguments);
    };
  }

  function _announce() {
    if (!_host) {
      window.digi2._allLoaded = true;
      window.digi2.emit('loaded');
      return;
    }
    if (!_holding) return;
    _holding = false;
    if (_guestTimer !== null && typeof clearTimeout === 'function') clearTimeout(_guestTimer);
    _guestTimer = null;
    if (_heldLoaded) {
      window.digi2._allLoaded = true;
      _hostEmit('loaded');
    }
    // else: the host is still loading; its own 'loaded' now passes through.
  }

  function _finalizeLoad() {
    if (!_host) _scanDeclarations(modules); // body / page declarations are now parsed

    if (modules.length === 0) {
      if (!_host) {
        console.warn('[digi2] No modules requested. Add d2-* flags to the loader tag or a <digi2-module> element on the page.');
      }
      _announce();
      return;
    }

    window.digi2.log('loader', 'modules requested', modules);

    // A guest waits only for the modules it fetches itself; one the host is
    // fetching is the host's to wait for.
    var own = modules.map(function (m) { return loadModule(m); }).filter(function (p) { return !p._elsewhere; });
    if (_host && _holding) {
      _guestTimer = setTimeout(function () {
        if (!_holding) return;
        console.warn('[digi2] Modules of the second loader (' + modules.join(', ') + ') not in after '
          + (GUEST_LOADED_TIMEOUT_MS / 1000) + ' s — onReady goes ahead without them.');
        _announce();
      }, GUEST_LOADED_TIMEOUT_MS);
    }
    // Wait for every module to settle, loaded or failed. Promise.all rejects
    // on the first failure, which used to fire onReady while the other modules
    // were still on their way — page code then hit their stubs.
    Promise.all(own.map(function (p) { return p.then(null, function () { return null; }); }))
      .then(_announce);
  }

  if (document.readyState === 'loading' && document.addEventListener) {
    document.addEventListener('DOMContentLoaded', _finalizeLoad);
  } else {
    _finalizeLoad();
  }
})();
