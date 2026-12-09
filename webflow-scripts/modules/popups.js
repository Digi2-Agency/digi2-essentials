/**
 * digi2 — Popups Module
 * Loaded automatically by digi2-loader.js when d2-popups is present.
 *
 * API:
 *   window.digi2.popups.create('name', { ...options })
 *   window.digi2.popups.get('name')
 *   window.digi2.popups.destroy('name')
 *   window.digi2.popups.list()
 *
 * Options:
 *   openTriggerSelector:  '.my-open-btn'        — any CSS selector, clicks open this popup
 *   closeTriggerSelector: '.my-close-btn'        — any CSS selector, clicks close this popup
 *   animation:            'fade'                 — none | fade | slide-up | slide-down | slide-left | slide-right | zoom
 *   animationDuration:    0.4                    — seconds
 *   utm:                  'utm_source:facebook'  — only show to traffic carrying it
 *   utmExclude:           'utm_medium:cpc'       — never show to this traffic
 *                         with d2-attribution on the loader both read digi2.attribution
 *                         (no utm cookie; utmCookie / utmCookieDays ignored)
 *                         v1.13: the utm cookie only with consent (click ids: ad_storage,
 *                         other keys: analytics_storage); a refusal deletes it
 *   startOn:              'intro:done'           — hold automatic triggers until this milestone
 *
 * Start gate (see _openWhen):
 *   startOn: 'intro:done' + openAfterDelay: 7 = seven seconds after the intro
 *   animation ends, not seven seconds after the page loaded. The milestone may
 *   come from digi2.signal('intro:done') or a DOM event of that name on
 *   window/document; a failsafe timer opens the gate if it never arrives.
 *
 * Traffic targeting (see the "Traffic targeting" section below):
 *   <div class="popup" d2-popup-utm="utm_source:facebook|instagram">
 *   The value survives navigation — the module remembers the campaign in a
 *   cookie on the landing page, so the gate still matches on page 3 of a visit.
 *
 * One popup at a time (see show()):
 *   Nothing ever opens on top of what is already on screen. A popup the PAGE
 *   opened (delay, exit-intent, scroll, idle, a sequence step) waits and takes
 *   its turn once the screen is free; a popup the VISITOR asked for wins, and
 *   the one on screen closes before it appears. An open lightbox counts as a
 *   busy screen for automatic opens; they come after lightbox:close.
 *   So does a modal this module does not own: the cookie banner
 *   (#consentsBanner / .d2c) and anything marked [d2-popups-modal] / [data-d2-popups-modal]
 *   for as long as they are up; a visible [aria-modal="true"] or open <dialog>
 *   for at most 45 s (then a console warning). An automatic popup parks and
 *   comes ~2 s after the modal is gone (checked every 1 s, every 5 s after a
 *   minute). digi2.popups.isScreenBusy() answers the same question for the
 *   page's own scripts.
 *
 * Scroll lock (see _installScrollLock):
 *   window.digi2.scrollLock.acquire(owner) / .release(owner) / .isLocked() / .owners()
 *   One lock shared with the lightbox; the last owner out restores the page's
 *   own overflow, whatever the closing order.
 */
(function () {
  'use strict';

  window.digi2 = window.digi2 || {};

  // ---------------------------------------------------------------------------
  // Animation presets — each returns { setup, in, out } style objects
  // setup:  applied immediately when showing (before reflow)
  // in:     applied after reflow to trigger the transition
  // out:    applied to start the hide transition
  // reset:  applied after hide completes to clean up
  // ---------------------------------------------------------------------------
  const ANIMATIONS = {
    none: {
      setup: () => ({}),
      in:    () => ({}),
      out:   () => ({}),
      reset: () => ({}),
    },
    fade: {
      setup: (d) => ({ opacity: '0', transition: `opacity ${d}s ease` }),
      in:    ()  => ({ opacity: '1' }),
      out:   (d) => ({ opacity: '0', transition: `opacity ${d}s ease` }),
      reset: ()  => ({ opacity: '', transition: '' }),
    },
    'slide-up': {
      setup: (d) => ({ opacity: '0', transform: 'translateY(30px)', transition: `opacity ${d}s ease, transform ${d}s ease` }),
      in:    ()  => ({ opacity: '1', transform: 'translateY(0)' }),
      out:   (d) => ({ opacity: '0', transform: 'translateY(30px)', transition: `opacity ${d}s ease, transform ${d}s ease` }),
      reset: ()  => ({ opacity: '', transform: '', transition: '' }),
    },
    'slide-down': {
      setup: (d) => ({ opacity: '0', transform: 'translateY(-30px)', transition: `opacity ${d}s ease, transform ${d}s ease` }),
      in:    ()  => ({ opacity: '1', transform: 'translateY(0)' }),
      out:   (d) => ({ opacity: '0', transform: 'translateY(-30px)', transition: `opacity ${d}s ease, transform ${d}s ease` }),
      reset: ()  => ({ opacity: '', transform: '', transition: '' }),
    },
    'slide-left': {
      setup: (d) => ({ opacity: '0', transform: 'translateX(30px)', transition: `opacity ${d}s ease, transform ${d}s ease` }),
      in:    ()  => ({ opacity: '1', transform: 'translateX(0)' }),
      out:   (d) => ({ opacity: '0', transform: 'translateX(30px)', transition: `opacity ${d}s ease, transform ${d}s ease` }),
      reset: ()  => ({ opacity: '', transform: '', transition: '' }),
    },
    'slide-right': {
      setup: (d) => ({ opacity: '0', transform: 'translateX(-30px)', transition: `opacity ${d}s ease, transform ${d}s ease` }),
      in:    ()  => ({ opacity: '1', transform: 'translateX(0)' }),
      out:   (d) => ({ opacity: '0', transform: 'translateX(-30px)', transition: `opacity ${d}s ease, transform ${d}s ease` }),
      reset: ()  => ({ opacity: '', transform: '', transition: '' }),
    },
    zoom: {
      setup: (d) => ({ opacity: '0', transform: 'scale(0.85)', transition: `opacity ${d}s ease, transform ${d}s ease` }),
      in:    ()  => ({ opacity: '1', transform: 'scale(1)' }),
      out:   (d) => ({ opacity: '0', transform: 'scale(0.85)', transition: `opacity ${d}s ease, transform ${d}s ease` }),
      reset: ()  => ({ opacity: '', transform: '', transition: '' }),
    },
    'zoom-in': {
      setup: (d) => ({ opacity: '0', transform: 'scale(1.15)', transition: `opacity ${d}s ease, transform ${d}s ease` }),
      in:    ()  => ({ opacity: '1', transform: 'scale(1)' }),
      out:   (d) => ({ opacity: '0', transform: 'scale(1.15)', transition: `opacity ${d}s ease, transform ${d}s ease` }),
      reset: ()  => ({ opacity: '', transform: '', transition: '' }),
    },
    'flip': {
      setup: (d) => ({ opacity: '0', transform: 'perspective(800px) rotateX(-15deg)', transition: `opacity ${d}s ease, transform ${d}s ease` }),
      in:    ()  => ({ opacity: '1', transform: 'perspective(800px) rotateX(0)' }),
      out:   (d) => ({ opacity: '0', transform: 'perspective(800px) rotateX(15deg)', transition: `opacity ${d}s ease, transform ${d}s ease` }),
      reset: ()  => ({ opacity: '', transform: '', transition: '' }),
    },
    'flip-y': {
      setup: (d) => ({ opacity: '0', transform: 'perspective(800px) rotateY(-15deg)', transition: `opacity ${d}s ease, transform ${d}s ease` }),
      in:    ()  => ({ opacity: '1', transform: 'perspective(800px) rotateY(0)' }),
      out:   (d) => ({ opacity: '0', transform: 'perspective(800px) rotateY(15deg)', transition: `opacity ${d}s ease, transform ${d}s ease` }),
      reset: ()  => ({ opacity: '', transform: '', transition: '' }),
    },
    'rotate': {
      setup: (d) => ({ opacity: '0', transform: 'scale(0.8) rotate(-8deg)', transition: `opacity ${d}s ease, transform ${d}s ease` }),
      in:    ()  => ({ opacity: '1', transform: 'scale(1) rotate(0)' }),
      out:   (d) => ({ opacity: '0', transform: 'scale(0.8) rotate(8deg)', transition: `opacity ${d}s ease, transform ${d}s ease` }),
      reset: ()  => ({ opacity: '', transform: '', transition: '' }),
    },
    'blur': {
      setup: (d) => ({ opacity: '0', filter: 'blur(12px)', transition: `opacity ${d}s ease, filter ${d}s ease` }),
      in:    ()  => ({ opacity: '1', filter: 'blur(0)' }),
      out:   (d) => ({ opacity: '0', filter: 'blur(12px)', transition: `opacity ${d}s ease, filter ${d}s ease` }),
      reset: ()  => ({ opacity: '', filter: '', transition: '' }),
    },
    'bounce': {
      setup: (d) => ({ opacity: '0', transform: 'scale(0.4)', transition: `opacity ${d * 0.4}s ease, transform ${d}s cubic-bezier(0.34, 1.56, 0.64, 1)` }),
      in:    ()  => ({ opacity: '1', transform: 'scale(1)' }),
      out:   (d) => ({ opacity: '0', transform: 'scale(0.4)', transition: `opacity ${d * 0.6}s ease, transform ${d}s cubic-bezier(0.36, 0, 0.66, -0.56)` }),
      reset: ()  => ({ opacity: '', transform: '', transition: '' }),
    },
    'elastic': {
      setup: (d) => ({ opacity: '0', transform: 'scale(0.6) translateY(20px)', transition: `opacity ${d * 0.5}s ease, transform ${d}s cubic-bezier(0.68, -0.55, 0.265, 1.55)` }),
      in:    ()  => ({ opacity: '1', transform: 'scale(1) translateY(0)' }),
      out:   (d) => ({ opacity: '0', transform: 'scale(0.6) translateY(20px)', transition: `opacity ${d * 0.5}s ease, transform ${d}s ease-in` }),
      reset: ()  => ({ opacity: '', transform: '', transition: '' }),
    },
    'drop': {
      setup: (d) => ({ opacity: '0', transform: 'translateY(-60px) scale(0.9)', transition: `opacity ${d * 0.5}s ease, transform ${d}s cubic-bezier(0.34, 1.56, 0.64, 1)` }),
      in:    ()  => ({ opacity: '1', transform: 'translateY(0) scale(1)' }),
      out:   (d) => ({ opacity: '0', transform: 'translateY(-60px) scale(0.9)', transition: `opacity ${d * 0.4}s ease, transform ${d}s ease-in` }),
      reset: ()  => ({ opacity: '', transform: '', transition: '' }),
    },
    'swing': {
      setup: (d) => ({ opacity: '0', transform: 'perspective(600px) rotateX(-30deg)', transformOrigin: 'top center', transition: `opacity ${d * 0.4}s ease, transform ${d}s cubic-bezier(0.34, 1.56, 0.64, 1)` }),
      in:    ()  => ({ opacity: '1', transform: 'perspective(600px) rotateX(0)' }),
      out:   (d) => ({ opacity: '0', transform: 'perspective(600px) rotateX(-30deg)', transition: `opacity ${d * 0.4}s ease, transform ${d}s ease-in` }),
      reset: ()  => ({ opacity: '', transform: '', transformOrigin: '', transition: '' }),
    },
    'slide-full-up': {
      setup: (d) => ({ opacity: '0', transform: 'translateY(100%)', transition: `opacity ${d * 0.3}s ease, transform ${d}s cubic-bezier(0.22, 1, 0.36, 1)` }),
      in:    ()  => ({ opacity: '1', transform: 'translateY(0)' }),
      out:   (d) => ({ opacity: '0', transform: 'translateY(100%)', transition: `opacity ${d * 0.3}s ease, transform ${d}s ease-in` }),
      reset: ()  => ({ opacity: '', transform: '', transition: '' }),
    },
    'slide-full-down': {
      setup: (d) => ({ opacity: '0', transform: 'translateY(-100%)', transition: `opacity ${d * 0.3}s ease, transform ${d}s cubic-bezier(0.22, 1, 0.36, 1)` }),
      in:    ()  => ({ opacity: '1', transform: 'translateY(0)' }),
      out:   (d) => ({ opacity: '0', transform: 'translateY(-100%)', transition: `opacity ${d * 0.3}s ease, transform ${d}s ease-in` }),
      reset: ()  => ({ opacity: '', transform: '', transition: '' }),
    },
    'slide-full-left': {
      setup: (d) => ({ opacity: '0', transform: 'translateX(100%)', transition: `opacity ${d * 0.3}s ease, transform ${d}s cubic-bezier(0.22, 1, 0.36, 1)` }),
      in:    ()  => ({ opacity: '1', transform: 'translateX(0)' }),
      out:   (d) => ({ opacity: '0', transform: 'translateX(100%)', transition: `opacity ${d * 0.3}s ease, transform ${d}s ease-in` }),
      reset: ()  => ({ opacity: '', transform: '', transition: '' }),
    },
    'slide-full-right': {
      setup: (d) => ({ opacity: '0', transform: 'translateX(-100%)', transition: `opacity ${d * 0.3}s ease, transform ${d}s cubic-bezier(0.22, 1, 0.36, 1)` }),
      in:    ()  => ({ opacity: '1', transform: 'translateX(0)' }),
      out:   (d) => ({ opacity: '0', transform: 'translateX(-100%)', transition: `opacity ${d * 0.3}s ease, transform ${d}s ease-in` }),
      reset: ()  => ({ opacity: '', transform: '', transition: '' }),
    },
    'unfold': {
      setup: (d) => ({ opacity: '0', transform: 'scaleY(0)', transformOrigin: 'top center', transition: `opacity ${d * 0.3}s ease, transform ${d}s cubic-bezier(0.22, 1, 0.36, 1)` }),
      in:    ()  => ({ opacity: '1', transform: 'scaleY(1)' }),
      out:   (d) => ({ opacity: '0', transform: 'scaleY(0)', transition: `opacity ${d * 0.3}s ease, transform ${d}s ease-in` }),
      reset: ()  => ({ opacity: '', transform: '', transformOrigin: '', transition: '' }),
    },
    'reveal': {
      setup: (d) => ({ opacity: '0', transform: 'scaleX(0)', transformOrigin: 'left center', transition: `opacity ${d * 0.3}s ease, transform ${d}s cubic-bezier(0.22, 1, 0.36, 1)` }),
      in:    ()  => ({ opacity: '1', transform: 'scaleX(1)' }),
      out:   (d) => ({ opacity: '0', transform: 'scaleX(0)', transition: `opacity ${d * 0.3}s ease, transform ${d}s ease-in` }),
      reset: ()  => ({ opacity: '', transform: '', transformOrigin: '', transition: '' }),
    },
    'zoom-blur': {
      setup: (d) => ({ opacity: '0', transform: 'scale(0.85)', filter: 'blur(8px)', transition: `opacity ${d}s ease, transform ${d}s ease, filter ${d}s ease` }),
      in:    ()  => ({ opacity: '1', transform: 'scale(1)', filter: 'blur(0)' }),
      out:   (d) => ({ opacity: '0', transform: 'scale(0.85)', filter: 'blur(8px)', transition: `opacity ${d}s ease, transform ${d}s ease, filter ${d}s ease` }),
      reset: ()  => ({ opacity: '', transform: '', filter: '', transition: '' }),
    },
  };

  // Helper — apply a style object to an element
  function applyStyles(el, styles) {
    Object.assign(el.style, styles);
  }

  // Run `done` when the popup's own fade/slide has finished — exactly once, and
  // whatever the browser does with the transition.
  //
  // Waiting on a bare transitionend gets this wrong twice over. The event
  // bubbles, so a button hovering inside the popup finishes ITS transition and
  // the popup mistakes it for its own: hide() then tears the popup down mid-fade
  // and, worse, show() marks itself settled while it is still animating. And the
  // event may never arrive at all — display:none, prefers-reduced-motion, a
  // transition the site's CSS overrode, a tab in the background. Then the popup
  // stays `_animating` forever: hide() refuses to run, the scroll lock is never
  // released and the visitor is left on a page that will not scroll and a close
  // button that does nothing. Only the popup's own event counts, and a timer a
  // touch longer than the animation guarantees the rest.
  //
  // Returns a `finish` fn: call it to settle the animation early (a close
  // arriving mid-open must not leave the bookkeeping half-done).
  function _afterTransition(el, durationSec, done) {
    var settled = false;
    var timer = null;

    function finish() {
      if (settled) return;
      settled = true;
      el.removeEventListener('transitionend', onEnd);
      if (timer !== null) clearTimeout(timer);
      done();
    }

    function onEnd(e) {
      // Not ours — a child element's transition on its way up the tree.
      if (e && e.target && e.target !== el) return;
      finish();
    }

    el.addEventListener('transitionend', onEnd);
    timer = setTimeout(finish, (Number(durationSec) || 0) * 1000 + 80);
    // Drop the animation without its bookkeeping — destroy() does its own.
    finish.cancel = function () {
      if (settled) return;
      settled = true;
      el.removeEventListener('transitionend', onEnd);
      if (timer !== null) clearTimeout(timer);
    };
    return finish;
  }

  // Debug helper
  function _log(action, data) {
    if (window.digi2.log) window.digi2.log('popups', action, data);
  }

  // Fire-and-forget bus event. The datalayer module listens to these and maps
  // them onto GA4; a page without it is unaffected.
  function _emitEvent(name, data) {
    try {
      if (window.digi2 && typeof window.digi2.emit === 'function') window.digi2.emit(name, data || {});
    } catch (e) { /* a listener must never break the module */ }
  }

  // Run a site-supplied callback without letting it take the module down with
  // it. A typo in onClose/canShow used to throw straight through show()/hide(),
  // which silently disabled the popup for every visitor — the only trace being
  // an uncaught error nobody reads. Now it warns, names the callback and the
  // popup, and carries on.
  //   Returns `fallback` when the callback throws (or isn't a function), so a
  //   broken canShow() can default to "allowed" rather than muting the popup.
  // Broad selector, filtered in _focusables() (disabled, hidden inputs, tabindex -1).
  var FOCUSABLE = 'a[href], button, input, select, textarea, iframe, [tabindex], [contenteditable="true"]';

  // Open popups, oldest first: only the top one handles Esc / Tab.
  var _openStack = [];
  // How long after opening focus moved away by the page is brought back.
  var FOCUS_GUARD_MS = 2000;

  // Focus sitting in another modal layer (a lightbox, another aria-modal
  // dialog) belongs to that layer - the trap must not pull it back.
  function _inOtherModal(active, own) {
    if (!active.closest) return false;
    if (active.closest('[d2-lightbox-modal]')) return true;
    var modal = active.closest('[aria-modal="true"]');
    return !!modal && !(own && own.contains && own.contains(modal)) && modal !== own;
  }

  // focus() without scrolling the page to the element; old browsers ignore the option.
  function _focus(el) {
    if (!el || typeof el.focus !== 'function') return;
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) { /* no-op */ } }
  }

  // d2-ma-show-* / d2-ma-hide-* (or data-d2-ma-*) on the overlay.
  function _hasMaCondition(el) {
    var a = el.attributes;
    if (!a) return false;
    var names = [];
    if (typeof a.length === 'number') {
      for (var i = 0; i < a.length; i++) names.push(a[i].name);
    } else {
      names = Object.keys(a);                     // plain map (test DOM)
    }
    for (var j = 0; j < names.length; j++) {
      var n = names[j];
      if (n.indexOf('d2-ma-') === 0 || n.indexOf('data-d2-ma-') === 0) return true;
    }
    return false;
  }

  function _safeCall(fn, popupName, label, arg, fallback) {
    if (typeof fn !== 'function') return fallback;
    try {
      return fn(arg);
    } catch (e) {
      console.warn('[digi2.popups] "' + popupName + '" — ' + label + '() threw; ignoring it. '
        + 'Fix the callback: ' + (e && e.message ? e.message : e));
      _log(label + '() threw → ' + popupName, { error: e && e.message });
      return fallback;
    }
  }

  // Responsive-value resolver. If `raw` is a string with the responsive
  // syntax ("value;value@maxWidth"), pick the bucket that matches the current
  // viewport. Non-strings (numbers, null, etc.) pass through untouched so
  // existing JS-API options keep working.
  function resolveResponsiveValue(raw) {
    if (typeof raw !== 'string') return raw;
    if (window.digi2 && typeof window.digi2.parseResponsive === 'function') {
      var parsed = window.digi2.parseResponsive(raw);
      if (parsed.bps.length === 0) return raw; // not a responsive string
      var v = window.digi2.resolveResponsive(parsed);
      return v === '' ? raw : v;
    }
    return raw;
  }

  // Responsive-aware getAttribute. Falls back to raw read when the loader
  // hasn't installed digi2.attr yet (older builds, standalone usage).
  function attr(el, name) {
    if (!el) return null;
    if (window.digi2 && typeof window.digi2.attr === 'function') {
      return window.digi2.attr(el, name, null);
    }
    return el.getAttribute(name);
  }

  // ---- Start gate (startOn) ------------------------------------------------
  // Hold the automatic triggers until the page says it is ready — in practice
  // until an intro/loader animation has finished covering the screen. Without
  // it, "four seconds after arrival" lands the popup in the middle of the intro,
  // and openOnLoad fires against a screen the visitor cannot even see yet.
  //
  // The milestone is accepted from three places, because whoever owns the
  // animation is rarely whoever owns the popup:
  //   digi2.signal('intro:done')                          the digi2 bus
  //   window.dispatchEvent(new CustomEvent('intro:done'))
  //   document.dispatchEvent(new CustomEvent('intro:done'))
  // digi2.signal() is the one to prefer: it is remembered, so an intro that
  // finishes before this module is fetched still opens the gate.
  //
  // A failsafe timer opens the gate anyway. An animation that throws, a plugin
  // that fails to load, a reduced-motion visitor whose intro never runs — none
  // of them should cost the site every automatic popup on the page.
  var START_GATE_TIMEOUT = 10;   // seconds

  function _openWhen(spec, cb) {
    if (!spec) { cb(); return function () {}; }

    var cfg = (typeof spec === 'object') ? spec : { event: spec };
    var name = cfg.event || cfg.name;
    if (!name) { cb(); return function () {}; }

    var timeout = Object.prototype.hasOwnProperty.call(cfg, 'timeout')
      ? cfg.timeout
      : START_GATE_TIMEOUT;
    var done = false;
    var offBus = null;
    var timerId = null;

    function detach() {
      if (offBus) { try { offBus(); } catch (e) { /* ignore */ } offBus = null; }
      if (timerId !== null) { clearTimeout(timerId); timerId = null; }
      if (typeof window.removeEventListener === 'function') window.removeEventListener(name, onDom);
      if (typeof document.removeEventListener === 'function') document.removeEventListener(name, onDom);
    }

    function open(via) {
      if (done) return;
      done = true;
      detach();
      _log('start gate open (' + via + ') → ' + name);
      cb();
    }

    function onDom() { open('event'); }

    if (window.digi2 && typeof window.digi2.when === 'function') {
      offBus = window.digi2.when(name, function () { open('signal'); });
    }
    // Already signalled: when() ran the callback synchronously and the gate is
    // open — nothing left to attach or cancel.
    if (done) return function () {};

    if (typeof window.addEventListener === 'function') window.addEventListener(name, onDom);
    if (typeof document.addEventListener === 'function') document.addEventListener(name, onDom);

    var secs = parseFloat(timeout);
    if (timeout !== false && timeout !== null && !isNaN(secs)) {
      timerId = setTimeout(function () { open('timeout'); }, secs * 1000);
    }

    return function () { if (!done) { done = true; detach(); } };
  }

  function _pad2(v) {
    v = String(v);
    return v.length < 2 ? '0' + v : v;
  }

  // Parse one side of a schedule range ("YYYY-MM-DD[ HH:MM[:SS]]").
  // Returns a local-time timestamp (number), null for a blank/omitted bound,
  // or undefined when a value is present but cannot be parsed.
  function _parseScheduleDate(str, isEnd) {
    if (str == null) return null;
    var s = String(str).trim();
    if (!s) return null;

    // Accept a space or ISO "T" between date and time.
    var m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
    if (!m) return undefined;

    var hh = m[4], mm = m[5], ss = m[6];
    if (hh == null) {
      // Date only → start of day, or end of day for the upper bound.
      hh = isEnd ? '23' : '00';
      mm = isEnd ? '59' : '00';
      ss = isEnd ? '59' : '00';
    }
    // Date-time forms without an offset are parsed as local time (per spec).
    var iso = m[1] + '-' + m[2] + '-' + m[3] + 'T' +
      _pad2(hh) + ':' + mm + ':' + (ss != null ? ss : '00');
    var t = new Date(iso).getTime();
    return isNaN(t) ? undefined : t;
  }

  // ---------------------------------------------------------------------------
  // PopupManager (internal)
  // ---------------------------------------------------------------------------
  class PopupManager {
    constructor(name, options = {}) {
      this.name = name;
      // Kept so defaults can tell "not set" from "set to the default value".
      this._rawOptions = options || {};

      this.options = {
        popupSelector: '.popup__overlay',
        openTriggerSelector: null,   // CSS selector — clicks open this popup
        closeTriggerSelector: null,   // CSS selector — clicks close this popup (in addition to overlay click)
        dataTagTrigger: true,         // listen for d2-show-popup="name" clicks globally
        cookieName: 'popup_clicked',
        cookieDurationDays: 1,
        setCookieOnClose: true,       // false → closing does NOT suppress the popup;
                                      // call instance.markSeen() when the goal is met
                                      // (video watched to the end, offer claimed, …)
        openOnLoad: false,
        animation: 'fade',           // none | fade | slide-up | slide-down | slide-left | slide-right | zoom
        animationDuration: 0.4,
        excludeUrls: [],
        containsUrls: ['/'],
        openAfterDelay: null,
        openOnExitIntent: false,
        openAfterPageViews: null,
        // Gate, not a trigger: never open automatically before the visitor has
        // seen this many pages this session. Combines with any trigger, which
        // openAfterPageViews cannot — that one IS the trigger and fires the
        // moment the count is reached. A click always gets through.
        // Also read from d2-popup-min-pageviews on the popup element.
        minPageViews: null,
        sessionStorageKey: 'popupPageViews',
        lockScrollOnShow: true,       // lock body scroll when popup is visible
        schedule: null,               // { from, to } or "YYYY-MM-DD HH:MM, YYYY-MM-DD HH:MM" — only show within this window (either bound may be blank for open-ended). Also read from d2-popup-schedule / data-d2-popup-schedule on the popup element.
        // ---- Start gate ----------------------------------------------------
        // Hold every automatic trigger until this milestone arrives — typically
        // an intro/loader animation finishing. Clicks and hovers are unaffected.
        //   startOn: 'intro:done'
        //   startOn: { event: 'intro:done', timeout: 12 }   failsafe, seconds
        //   startOn: { event: 'intro:done', timeout: false } wait forever
        // Also read from d2-popup-start-on / d2-popup-start-timeout on the element.
        startOn: null,
        // ---- Traffic targeting ---------------------------------------------
        // Show only to visitors carrying a campaign parameter:
        //   utm: 'utm_source:facebook|instagram'   whitelist (OR within the key)
        //   utm: 'utm_source'                      any non-empty utm_source
        //   utmExclude: 'utm_medium:cpc'           never show to this traffic
        // Also read from d2-popup-utm / d2-popup-utm-exclude on the element.
        utm: null,
        utmExclude: null,
        // Remember the value in a cookie on the landing page, so the gate still
        // matches on page 3 of the visit where the query string is long gone.
        utmCookie: true,
        utmCookieDays: 365,
        // ---- New triggers --------------------------------------------------
        openOnOutsideClick: null,         // CSS selector — clicks anywhere outside this element open popup
        openOnElementMouseLeave: null,    // CSS selector — mouse leaving this element opens popup
        openOnElementHover: null,         // CSS selector — mouse entering this element opens popup
        openOnTabBlur: false,             // boolean — open when user switches away from the tab
        openAfterScrollPercent: null,     // number 0-100 — open after scrolling this % of the page
        openAfterScrollPastElement: null, // CSS selector — open when this element enters viewport
        openAfterIdle: null,              // number (seconds) — open after this many seconds of no user activity
        openOnRageClick: null,            // boolean | number — open on N rapid clicks (default 3) within 1s
        rageClickWindow: 1000,            // ms window for rage-click detection
        openOnSelectAbandon: null,        // CSS selector for a form/container — open if user focuses a <select> inside, doesn't change it to a non-default value, and then mouses out of the container
        openOnScrollSpeed: null,          // number (px/sec) or { speed, direction: 'up'|'down'|'any' } — open when scroll velocity exceeds threshold
        interceptLinks: false,            // boolean | CSS selector | { device: 'mobile'|'desktop'|'both', selector } — intercept link clicks, show popup first, navigate on close (skips #hash, mailto:, tel:, javascript:, target=_blank, modifier-key clicks)
        // ---- Video ---------------------------------------------------------
        // true → wire the first <video> in the popup. Or pass a selector, or
        // { selector, unmuteSelector, autoplay, resetOnClose, cookieOnEnd,
        //   closeOnEnd }. See _setupVideo() for what each one does.
        video: null,
        // ---- Sequence ------------------------------------------------------
        // Show THIS popup several times across the visit. Numbers are seconds
        // between showings (the first counts from arrival), and any entry may
        // be an object for more control:
        //   sequence: [4, { after: 60, afterPageChange: true }, 180, 180]
        // Implies setCookieOnClose:false — see _setupSequence. For a chain of
        // DIFFERENT popups use digi2.popups.sequence([...]) instead.
        sequence: null,
        // ---- Accessibility -------------------------------------------------
        // Focus moves into the popup on open (close button / first field), Tab
        // stays inside, Esc closes like the X, focus returns on close. The
        // dialog gets role/aria-modal/aria-labelledby unless the page set them.
        manageFocus: true,
        closeOnEsc: true,
        // ---- Callbacks -----------------------------------------------------
        canShow: null,                // () => boolean — vetoes show() from any
                                      // trigger. Returning false parks the request;
                                      // showIfPending() replays it later. Use it to
                                      // sequence popups: canShow: () => !other.isVisible
        onOpen: null,
        onClose: null,
        ...options,
      };

      this.popupElement = null;
      this.shown = false;
      this.isVisible = false;
      this.pendingShow = false;
      this._video = null;
      this._animating = false;
      // On screen from the first frame of the open animation to the last frame
      // of the close one. `isVisible` flips at the START of hide(), so it alone
      // would let a second popup slide in underneath one still fading out.
      this._onScreen = false;
      // This instance's key in digi2.scrollLock — unique, so a popup re-created
      // under the same name never releases the old one's hold.
      this._holdsScrollLock = false;
      this._scrollOwner = 'popup:' + name + '#' + (++_scrollOwnerSeq);
      // Settles the animation currently running (open or close) — see
      // _afterTransition. Called when the other direction interrupts it.
      this._finishAnimation = null;

      // Mobile exit-intent state
      this.isMobile = false;
      this.lastScrollY = 0;
      this.throttleTimer = null;
      this.scrollTriggered = false;

      // Bound references for cleanup
      this._boundHandleMouseOut = null;
      this._boundHandleScroll = null;
      this._boundOpenHandler = null;
      this._boundCloseHandler = null;
      this._delayTimerId = null;
      this._cancelStartGate = null;

      // Cleanup registry for new triggers — each entry is a fn that detaches its trigger
      this._cleanupFns = [];
      // Internal close listeners (used by sequences). Kept apart from the
      // site's onClose so neither can silence the other.
      this._closeHooks = [];
      this._idleTimerId = null;
      this._rageClicks = [];
      this._intersectionObserver = null;

      // Seed the active animation/duration from current options so any
      // pre-show inspection sees a sensible value.
      this._refreshResponsiveOpts();

      this._init();
    }

    // ---- Lifecycle ----------------------------------------------------------

    _init() {
      this.popupElement = document.querySelector(this.options.popupSelector);

      // create() called from <head>, before the markup exists? digi2.onReady()
      // only means "modules loaded" — the loader fetches them asynchronously and
      // regularly finishes before <body> is parsed. Wait for the DOM and retry
      // instead of leaving the popup permanently dead.
      if (!this.popupElement && document.readyState === 'loading' && !this._awaitingDom) {
        this._awaitingDom = true;
        var self = this;
        document.addEventListener('DOMContentLoaded', function () {
          self._awaitingDom = false;
          self._init();
        }, { once: true });
        return;
      }

      // Element-level URL filters must merge BEFORE the URL gate below.
      if (this.popupElement) this._mergeUrlFilterAttributes();

      this._parseTrafficOptions();

      if (this._shouldExcludeUrl() || !this._shouldContainUrl()) {
        // Hard-block every entry point on this URL — including direct show()
        // calls and d2-show-popup click triggers.
        this._urlBlocked = true;
        return;
      }

      if (!this.popupElement) {
        console.warn(
          `[digi2.popups] "${this.name}" — element not found: ${this.options.popupSelector}`
          + ' (if the markup exists, move this create() call to Before </body> —'
          + ' from <head> it can run before the element is parsed)'
        );
        return;
      }

      this.isMobile = /Mobi|Android/i.test(navigator.userAgent);
      this.lastScrollY = window.scrollY;

      this._parseScheduleOption();
      this._parseStartOnOption();
      this._parseMinPageViewsOption();

      // A popup that repeats can't treat "closed" as "done with it": the
      // dismissal flag would make the sequence skip every later showing, and
      // the site would see exactly one popup. Same reasoning as video's
      // cookieOnEnd — assume the intent, unless the site said otherwise.
      if (this.options.sequence && !('setCookieOnClose' in this._rawOptions)) {
        this.options.setCookieOnClose = false;
      }

      _log('init → ' + this.name, this.options);

      this._attachTriggers();
      this._updatePageViews();

      this.shown = this._isCookieSet();
      if (this.shown) return;

      // New triggers — additive, each guards via _canTrigger() so they can combine safely.
      // These are the ones the VISITOR reaches for: a hover, a click, a rage
      // click, leaving a form, following a link. They stay live even behind a
      // start gate — somebody who acts has asked for the popup, and an intro
      // covering the screen is exactly when nobody is clicking anything anyway.
      if (this.options.openOnOutsideClick) this._setupOutsideClickTrigger();
      if (this.options.openOnElementMouseLeave) this._setupElementMouseLeaveTrigger();
      if (this.options.openOnElementHover) this._setupElementHoverTrigger();
      if (this.options.openOnRageClick) this._setupRageClickTrigger();
      if (this.options.openOnSelectAbandon) this._setupSelectAbandonTrigger();
      if (this.options.interceptLinks) this._setupLinkInterceptTrigger();

      // Everything the PAGE decides on its own waits for the start gate. With
      // no startOn the gate is already open and this runs synchronously, so the
      // wiring order above and below is unchanged for every existing site.
      this._cancelStartGate = _openWhen(this.options.startOn, () => {
        this._cancelStartGate = null;
        if (this._isCookieSet() || this.isVisible) return;

        if (this.options.openOnExitIntent) {
          this._setupExitIntent();
        } else if (this.options.openAfterDelay !== null) {
          this._setupDelayTrigger();
        } else if (this.options.openAfterPageViews !== null) {
          this._setupPageViewsTrigger();
        } else if (this.options.openOnLoad) {
          this.show({ auto: true });
        }

        if (this.options.openOnTabBlur) this._setupTabBlurTrigger();
        if (this.options.openAfterScrollPercent !== null) this._setupScrollPercentTrigger();
        if (this.options.openAfterScrollPastElement) this._setupScrollPastElementTrigger();
        if (this.options.openAfterIdle !== null) this._setupIdleTrigger();
        if (this.options.openOnScrollSpeed) this._setupScrollSpeedTrigger();
      });

      if (this.options.video) this._setupVideo();
    }

    // ---- Video --------------------------------------------------------------
    // A popup holding a <video> has to do four things nobody wants to rewrite
    // per site: start on open, stop and rewind on close, survive an autoplay
    // rejection, and (optionally) treat "watched to the end" as the real goal
    // rather than "dismissed".

    _setupVideo() {
      var opt = this.options.video;
      var cfg = (typeof opt === 'object' && opt !== null) ? opt : {};
      if (typeof opt === 'string') cfg = { selector: opt };

      this._video = {
        autoplay:     cfg.autoplay !== false,
        resetOnClose: cfg.resetOnClose !== false,
        cookieOnEnd:  cfg.cookieOnEnd === true,
        closeOnEnd:   cfg.closeOnEnd === true,
      };

      // "Cookie when the film ends" and "cookie when they close it" contradict
      // each other — closing always happens first, so the end-of-film rule would
      // never fire. Assume the intent unless the site said otherwise explicitly.
      if (this._video.cookieOnEnd && !('setCookieOnClose' in this._rawOptions)) {
        this.options.setCookieOnClose = false;
      }

      var el = cfg.selector
        ? this.popupElement.querySelector(cfg.selector)
        : this.popupElement.querySelector('video');

      if (!el) {
        console.warn('[digi2.popups] "' + this.name + '" — video: no <video> found in '
          + this.options.popupSelector);
        this._video = null;
        return;
      }
      this._video.el = el;

      // Muting is what makes autoplay legal, so an unmute affordance matters —
      // on iOS the native controls hide during playback and there is no other
      // way back to sound.
      var unmuteSel = cfg.unmuteSelector || '[d2-popup-unmute], [data-popup="unmute"]';
      var unmute = this.popupElement.querySelector(unmuteSel);
      if (unmute) {
        this._video.unmute = unmute;
        var onUnmute = () => {
          el.muted = false;
          el.volume = 1;
          var p = el.play();
          if (p && p.catch) p.catch(() => {});
          unmute.style.display = 'none';
          _emitEvent('popup:video-unmute', { name: this.name });
        };
        unmute.addEventListener('click', onUnmute);
        this._cleanupFns.push(() => unmute.removeEventListener('click', onUnmute));
      }

      var onEnded = () => {
        _emitEvent('popup:video-end', { name: this.name });
        if (this._video.cookieOnEnd) this._setCookie();
        if (this._video.closeOnEnd) this.hide();
      };
      el.addEventListener('ended', onEnded);
      this._cleanupFns.push(() => el.removeEventListener('ended', onEnded));

      _log('video wired → ' + this.name, { cookieOnEnd: this._video.cookieOnEnd });
    }

    _videoPlay() {
      var v = this._video;
      if (!v || !v.el) return;
      // preload="none" + data-src: don't fetch the file until it's actually needed.
      var lazy = v.el.getAttribute('data-src');
      if (!v.el.getAttribute('src') && lazy) v.el.setAttribute('src', lazy);
      if (v.unmute) v.unmute.style.display = v.el.muted ? '' : 'none';
      if (!v.autoplay) return;
      try {
        var p = v.el.play();
        // Safari/iOS can still refuse — fall back to the native controls.
        if (p && p.catch) p.catch(() => {});
      } catch (e) { /* no-op */ }
    }

    _videoStop() {
      var v = this._video;
      if (!v || !v.el || !v.resetOnClose) return;
      try {
        v.el.pause();
        v.el.currentTime = 0;
        v.el.muted = true;            // next open starts silent and autoplayable
      } catch (e) { /* no-op */ }
      if (v.unmute) v.unmute.style.display = '';
    }

    _canTrigger() {
      return !this._isCookieSet() && !this.isVisible && !this._animating
        && this._isTrafficAllowed() && this._isWithinSchedule() && this._isPromoAllowed();
    }

    // ---- Traffic targeting --------------------------------------------------
    // Reads `utm` / `utmExclude` from options, falling back to the element's
    // d2-popup-utm / d2-popup-utm-exclude (with the data- prefix as an alias).
    //
    // These two attributes are read RAW rather than through attr(): a campaign
    // value can legitimately contain ';' or '@', which the responsive parser
    // would eat. Same call the lightbox makes for group identity. Nothing about
    // a traffic source depends on viewport width, so nothing is lost.
    _parseTrafficOptions() {
      var el = this.popupElement;
      var rawInclude = this.options.utm;
      var rawExclude = this.options.utmExclude;
      if (rawInclude == null && el) {
        rawInclude = el.getAttribute('d2-popup-utm') || el.getAttribute('data-d2-popup-utm');
      }
      if (rawExclude == null && el) {
        rawExclude = el.getAttribute('d2-popup-utm-exclude') || el.getAttribute('data-d2-popup-utm-exclude');
      }

      this._utm = _parseTrafficFilter(rawInclude, this.name);
      this._utmExclude = _parseTrafficFilter(rawExclude, this.name);

      // First touch: if the key this popup cares about is in the URL right now,
      // remember it, or the gate goes dark as soon as the visitor clicks
      // through to the next page.
      // d2-attribution on the loader: the loader remembers the source (after
      // consent only), so no cookie here — utmCookie / utmCookieDays do nothing.
      if (_attribution() && ('utmCookie' in this._rawOptions || 'utmCookieDays' in this._rawOptions)) {
        console.warn('[digi2.popups] "' + this.name + '" — utmCookie / utmCookieDays do nothing with d2-attribution:'
          + ' the loader remembers the source, after consent only.');
      }
      // v1.13 (audit 2026-12-09): the cookie only with consent — click ids
      // with ad_storage, any other key with analytics_storage; an explicit
      // refusal deletes it. Without consent the gate still works on this
      // pageview from the URL. Consent that comes later is stored on
      // consent:updated and when the page is left (pagehide).
      if (this.options.utmCookie && !_attribution()) {
        var self = this;
        var keys = [];
        [this._utm, this._utmExclude].forEach(function (f) {
          if (!f) return;
          var fresh = _urlParam(f.key);
          keys.push({ key: f.key, value: fresh ? String(fresh).slice(0, 200) : '' });
        });
        if (!keys.length) return;
        this._persistTraffic = function () {
          keys.forEach(function (k) {
            var c = _trafficConsent(k.key);
            if (c === 'granted' && k.value) _writeCookieRaw(k.key, k.value, self.options.utmCookieDays);
            else if (c === 'denied') _writeCookieRaw(k.key, '', -1);
          });
        };
        this._persistTraffic();
        if (window.digi2.on) window.digi2.on('consent:updated', this._persistTraffic);
        try { window.addEventListener('pagehide', this._persistTraffic); } catch (e) { /* no window events */ }
      }
    }

    /**
     * Does this visitor's traffic match what the popup targets? An exclude
     * filter wins over an include one, and no filters at all means "everyone".
     */
    _isTrafficAllowed() {
      if (!this._utm && !this._utmExclude) return true;
      if (this._utmExclude && _trafficMatches(this._utmExclude)) return false;
      if (this._utm && !_trafficMatches(this._utm)) return false;
      return true;
    }

    // ---- Scheduling ---------------------------------------------------------
    // Reads `schedule` from options, falling back to the popup element's
    // d2-popup-schedule / data-d2-popup-schedule attribute. Accepted forms:
    //   { from: "YYYY-MM-DD HH:MM", to: "YYYY-MM-DD HH:MM" }   (JS API)
    //   "YYYY-MM-DD HH:MM, YYYY-MM-DD HH:MM"                   (string / attribute)
    // Only shows within [from, to]. Either bound may be blank/omitted for an
    // open-ended window:
    //   { from: "2026-06-29 18:00" }   → from this moment on
    //   ",2026-07-01 23:59"            → until this moment
    // Parsed in the visitor's local timezone. A date with no time defaults to
    // 00:00 for the start bound and 23:59:59 for the end bound of that day.
    // minPageViews may also be set on the element: d2-popup-min-pageviews="2".
    _parseMinPageViewsOption() {
      if (!this.popupElement || this.options.minPageViews != null) return;
      var raw = attr(this.popupElement, 'd2-popup-min-pageviews');
      if (raw == null) raw = this.popupElement.getAttribute('data-d2-popup-min-pageviews');
      if (raw == null || String(raw).trim() === '') return;
      var n = parseInt(String(raw).trim(), 10);
      if (isNaN(n)) {
        console.warn(`[digi2.popups] "${this.name}" — d2-popup-min-pageviews="${raw}" is not a `
          + 'number; ignoring it.');
        return;
      }
      this.options.minPageViews = n;
    }

    // Enough of the visit seen? Pages are counted once per document, not once
    // per popup — see _updatePageViews.
    _hasEnoughPageViews() {
      if (this.options.minPageViews == null) return true;
      return this._getPageViews() >= this.options.minPageViews;
    }

    // startOn may also be set on the element, so a Designer-built popup can
    // wait for the intro without anyone touching the site's JS:
    //   d2-popup-start-on="intro:done"
    //   d2-popup-start-timeout="12"     seconds, or "never" to wait indefinitely
    // The timeout attribute is read on its own so it can tune a startOn that
    // came from JS, and it is ignored when nothing is being waited for.
    _parseStartOnOption() {
      if (!this.popupElement) return;

      if (this.options.startOn == null) {
        var raw = attr(this.popupElement, 'd2-popup-start-on');
        if (raw == null) raw = this.popupElement.getAttribute('data-d2-popup-start-on');
        if (raw != null && String(raw).trim() !== '') this.options.startOn = String(raw).trim();
      }
      if (!this.options.startOn) return;

      var t = attr(this.popupElement, 'd2-popup-start-timeout');
      if (t == null) t = this.popupElement.getAttribute('data-d2-popup-start-timeout');
      if (t == null) return;
      t = String(t).trim();
      if (t === '') return;

      var spec = (typeof this.options.startOn === 'object')
        ? this.options.startOn
        : { event: this.options.startOn };
      if (t === 'never' || t === 'false') spec.timeout = false;
      else if (!isNaN(parseFloat(t))) spec.timeout = parseFloat(t);
      else {
        console.warn(`[digi2.popups] "${this.name}" — d2-popup-start-timeout="${t}" is not a `
          + 'number of seconds (or "never"); keeping the default failsafe.');
        return;
      }
      this.options.startOn = spec;
    }

    _parseScheduleOption() {
      var raw = this.options.schedule;
      if (raw == null && this.popupElement) {
        raw = attr(this.popupElement, 'd2-popup-schedule');
        if (raw == null) raw = this.popupElement.getAttribute('data-d2-popup-schedule');
      }

      this._schedule = null;
      if (raw == null) return;

      var fromRaw, toRaw;
      if (typeof raw === 'object') {
        fromRaw = raw.from;
        toRaw = raw.to;
      } else {
        if (String(raw).trim() === '') return;
        var parts = String(raw).split(',');
        fromRaw = parts[0];
        toRaw = parts.length > 1 ? parts[1] : null;
      }

      var start = _parseScheduleDate(fromRaw, false);
      var end = _parseScheduleDate(toRaw, true);

      if (start === undefined || end === undefined) {
        console.warn('[digi2.popups] "' + this.name + '" — invalid schedule: ' + JSON.stringify(raw));
      }
      // `undefined` = present but unparseable → ignore that bound rather than
      // suppressing the popup forever.
      start = typeof start === 'number' ? start : null;
      end = typeof end === 'number' ? end : null;
      if (start === null && end === null) return;

      this._schedule = { start: start, end: end };
    }

    // A popup carrying d2-promo-when defers to the promo module: the newsletter
    // prompt has no business interrupting someone who came for the sale. With no
    // attribute, or with the module absent, nothing is blocked — an unloaded
    // module must never silence a popup that was configured to appear.
    _isPromoAllowed() {
      var el = this.popupElement;
      if (!el || !el.hasAttribute || !el.hasAttribute('d2-promo-when')) return true;
      var promo = window.digi2 && window.digi2.promo;
      if (!promo || typeof promo.allows !== 'function') return true;
      return promo.allows(el);
    }

    // ---- Accessibility -----------------------------------------------------

    _focusables() {
      var el = this.popupElement;
      if (!el || !el.querySelectorAll) return [];
      var list = el.querySelectorAll(FOCUSABLE);
      var out = [];
      for (var i = 0; i < list.length; i++) {
        var f = list[i];
        var ga = function (n) { return f.getAttribute ? f.getAttribute(n) : null; };
        if (f.disabled || ga('disabled') !== null || ga('aria-hidden') === 'true' || ga('tabindex') === '-1') continue;
        if (f.tagName === 'INPUT' && String(ga('type') || '').toLowerCase() === 'hidden') continue;
        // Hidden by CSS (display:none on it or an ancestor) - not reachable by Tab.
        if (typeof f.getClientRects === 'function' && !f.getClientRects().length) continue;
        if (f.style && f.style.display === 'none') continue;
        out.push(f);
      }
      return out;
    }

    // The dialog box itself: the page's [role=dialog] inside the overlay, else
    // the overlay. Labelled by its first heading when the page didn't say.
    _labelDialog() {
      var el = this.popupElement;
      if (!el || !el.querySelector) return el;
      var dialog = el.querySelector('[role="dialog"]') || el;
      if (!dialog.getAttribute('role')) dialog.setAttribute('role', 'dialog');
      if (!dialog.getAttribute('aria-modal')) dialog.setAttribute('aria-modal', 'true');
      if (!dialog.getAttribute('aria-label') && !dialog.getAttribute('aria-labelledby')) {
        var h = el.querySelector('h1, h2, h3, h4, h5, h6');
        if (h) {
          if (!h.id) h.id = 'd2-popup-title-' + this.name.replace(/[^A-Za-z0-9_-]/g, '-');
          dialog.setAttribute('aria-labelledby', h.id);
        }
      }
      return dialog;
    }

    // Esc (closeOnEsc) and the focus handling (manageFocus) are independent:
    // either one alone binds the key handler, each part runs only when its option is on.
    _focusIn() {
      if (this._boundKeys) { document.removeEventListener('keydown', this._boundKeys); this._boundKeys = null; }
      if (this._boundFocusGuard) { document.removeEventListener('focusin', this._boundFocusGuard, true); this._boundFocusGuard = null; }
      if (!this.options.manageFocus && !this.options.closeOnEsc) return;
      _openStack = _openStack.filter(function (p) { return p !== this; }, this);
      _openStack.push(this);
      var self = this;
      this._boundKeys = function (e) { self._onKey(e); };
      document.addEventListener('keydown', this._boundKeys);
      if (!this.options.manageFocus) return;
      var dialog = this._labelDialog();
      this._returnFocus = document.activeElement || null;
      // The close button, else the dialog itself — never a form field: on a phone
      // focusing an input pops the keyboard over the popup the visitor didn't ask for.
      var list = this._focusables();
      var sel = this.options.closeTriggerSelector;
      var target = null;
      for (var i = 0; i < list.length && sel; i++) {
        if (list[i].matches && list[i].matches(sel)) { target = list[i]; break; }
        if (!list[i].matches && list[i].closest && list[i].closest(sel) === list[i]) { target = list[i]; break; }
      }
      if (!target && dialog) {
        if (dialog.getAttribute('tabindex') === null) dialog.setAttribute('tabindex', '-1');
        target = dialog;
      }
      _focus(target);
      // A click that opened the popup can still be followed by the page's own
      // handler moving focus (Webflow's anchor scroll focuses the #section after
      // its animation). For a short while after opening, focus that lands outside
      // the popup — and not in another modal layer — is brought back (#14).
      var opened = Date.now();
      this._focusTarget = target;
      this._boundFocusGuard = function (e) {
        if (!self.isVisible || Date.now() - opened > FOCUS_GUARD_MS) return;
        var t = e && e.target;
        var el = self.popupElement;
        if (!t || !el || (el.contains && el.contains(t)) || _inOtherModal(t, el)) return;
        if (_openStack[_openStack.length - 1] !== self) return;
        _focus(self._focusTarget);
      };
      document.addEventListener('focusin', this._boundFocusGuard, true);
    }

    _onKey(e) {
      // Only the top window answers keys; one another layer (lightbox, a
      // second modal) already handled is left alone.
      if (!this.isVisible || e.defaultPrevented || _openStack[_openStack.length - 1] !== this) return;
      // Hidden by the page (CSS / Webflow) without hide(): not ours to trap.
      var el = this.popupElement;
      if (el && typeof el.getClientRects === 'function' && !el.getClientRects().length) return;
      var active = document.activeElement;
      if (active && _inOtherModal(active, el)) return;
      if (e.key === 'Escape' || e.key === 'Esc') {
        if (!this.options.closeOnEsc) return;
        e.preventDefault && e.preventDefault();
        this._closeByUser();
        return;
      }
      if (e.key !== 'Tab' || !this.options.manageFocus) return;
      var items = this._focusables();
      if (!items.length) { e.preventDefault && e.preventDefault(); return; }
      var first = items[0];
      var last = items[items.length - 1];
      var inside = active && this.popupElement.contains && this.popupElement.contains(active);
      if (e.shiftKey && (active === first || !inside)) { e.preventDefault && e.preventDefault(); _focus(last); }
      else if (!e.shiftKey && (active === last || !inside)) { e.preventDefault && e.preventDefault(); _focus(first); }
    }

    _focusOut() {
      if (this._boundKeys) {
        document.removeEventListener('keydown', this._boundKeys);
        this._boundKeys = null;
      }
      if (this._boundFocusGuard) {
        document.removeEventListener('focusin', this._boundFocusGuard, true);
        this._boundFocusGuard = null;
      }
      _openStack = _openStack.filter(function (p) { return p !== this; }, this);
      var back = this._returnFocus;
      this._returnFocus = null;
      if (!this.options.manageFocus || !back) return;
      // Only when focus is still ours (inside the popup or dropped to body) —
      // never yank it from where the visitor has already moved on.
      var active = document.activeElement;
      var ours = !active || active === document.body
        || (this.popupElement && this.popupElement.contains && this.popupElement.contains(active));
      if (!ours) return;
      var usable = (!document.body.contains || document.body.contains(back))
        && !(back.closest && back.closest('[hidden], [aria-hidden="true"], [inert]'))
        && !(typeof back.getClientRects === 'function' && !back.getClientRects().length);
      if (usable) { _focus(back); return; }
      // The opener is gone or hidden — typically the "Accept" button of a
      // consent banner this popup waited for. Focus on a hidden element is
      // lost to the visitor; hand it back to the page instead.
      if (active && active !== document.body && typeof active.blur === 'function') {
        try { active.blur(); } catch (e) { /* no-op */ }
      }
    }

    // d2-ma-show-* / d2-ma-hide-* on the overlay (d2-ma ma.5) veto an open the
    // same way canShow does. d2-ma resumes the parked show once the condition
    // holds. Without d2-ma on the page there is no veto.
    //
    // Until the ma module is in, digi2.ma is the loader's stub: any call on it
    // FETCHES and runs ma.min.js and returns a Promise. Asking it on every
    // show() pulled marketing automation into every page with a popup, d2-ma
    // or not (caught on bernardynska.com before 1.10.0; same trap as the
    // lightbox in v1.8.1). So: no d2-ma-* condition on the overlay, or the
    // module not loaded by the page itself — no veto, and nothing is fetched.
    _isMaAllowed() {
      var el = this.popupElement;
      if (!el || !_hasMaCondition(el)) return true;
      var d2 = window.digi2;
      if (!d2 || (d2._loaded && !d2._loaded.ma)) return true;
      var ma = d2.ma;
      if (!ma || typeof ma.allows !== 'function') return true;
      var ok = ma.allows(el);
      return ok === false ? false : true;
    }

    _isWithinSchedule() {
      if (!this._schedule) return true;
      var now = Date.now();
      if (this._schedule.start !== null && now < this._schedule.start) return false;
      if (this._schedule.end !== null && now > this._schedule.end) return false;
      return true;
    }

    destroy() {
      _log('destroy → ' + this.name);
      if (this._persistTraffic) {
        if (window.digi2.off) window.digi2.off('consent:updated', this._persistTraffic);
        try { window.removeEventListener('pagehide', this._persistTraffic); } catch (e) { /* no window events */ }
        this._persistTraffic = null;
      }
      // Destroyed while open (or mid-fade): drop the key handler and the focus
      // trap, take the popup off the screen and give back the scroll lock.
      // Otherwise the page keeps a popup nothing can close any more, Tab stays
      // trapped in it and the page does not scroll. No popup:close / onClose —
      // nobody closed it — but a popup parked behind it gets the screen.
      if (this._finishAnimation) {
        if (typeof this._finishAnimation.cancel === 'function') this._finishAnimation.cancel();
        this._finishAnimation = null;
      }
      var wasOnScreen = this.isVisible || this._onScreen;
      if (this.isVisible) {
        this.isVisible = false;
        this._focusOut();
      }
      if (wasOnScreen) {
        this._videoStop();
        if (this.popupElement) {
          this.popupElement.style.display = 'none';
          applyStyles(this.popupElement, this._getAnimation().reset());
        }
        this._onScreen = false;
        this._animating = false;
      }
      if (this._holdsScrollLock) {
        this._holdsScrollLock = false;
        _installScrollLock().release(this._scrollOwner);
      }
      this.pendingShow = false;
      this._pendingNavigation = null;
      if (wasOnScreen) _resumeParkedPopup();
      if (this._boundHandleMouseOut) {
        document.documentElement.removeEventListener('mouseout', this._boundHandleMouseOut);
      }
      if (this._boundHandleScroll) {
        document.removeEventListener('scroll', this._boundHandleScroll);
      }
      if (this._boundOpenHandler) {
        document.removeEventListener('click', this._boundOpenHandler);
      }
      if (this._boundCloseHandler) {
        document.removeEventListener('click', this._boundCloseHandler);
      }
      if (this._cancelStartGate) {
        this._cancelStartGate();
        this._cancelStartGate = null;
      }
      if (this._delayTimerId) {
        clearTimeout(this._delayTimerId);
      }
      if (this._idleTimerId) {
        clearTimeout(this._idleTimerId);
      }
      if (this._intersectionObserver) {
        this._intersectionObserver.disconnect();
        this._intersectionObserver = null;
      }
      while (this._cleanupFns.length) {
        try { this._cleanupFns.pop()(); } catch (e) { /* swallow — cleanup must not throw */ }
      }
      this.popupElement = null;
    }

    // ---- Public API ---------------------------------------------------------

    /**
     * Open the popup.
     *
     * @param {Object} [opts]
     * @param {boolean} [opts.auto]  — the page decided to open this, not the
     *   visitor (delay, exit-intent, scroll, idle, a sequence step…). An
     *   automatic popup never lands on top of one that is already up: it parks
     *   itself and comes back when the screen is free.
     * @param {boolean} [opts.park]  — whether a blocked automatic open should be
     *   remembered (default true). A sequence runs its own clock and retries by
     *   itself, so it opts out rather than being replayed twice.
     */
    show(opts) {
      var auto = !!(opts && opts.auto);
      var park = !opts || opts.park !== false;

      if (this._urlBlocked) {
        _log('show suppressed — URL excluded → ' + this.name);
        return;
      }
      if (!this.popupElement || this.isVisible) return;
      // Mid-close: settle the close now rather than opening a popup whose
      // own hide() is still due to run and would tear it back down.
      if (this._finishAnimation) this._finishAnimation();
      if (!this._isTrafficAllowed()) {
        // No pendingShow: unlike a promo or canShow veto, this one can never
        // clear during the visit, and parking it would make a sequence step
        // wait forever for a popup that is not for this visitor.
        _log('show suppressed — traffic does not match → ' + this.name, {
          utm: this._utm, exclude: this._utmExclude,
        });
        return;
      }
      if (!this._isWithinSchedule()) {
        _log('show suppressed — outside schedule → ' + this.name, this._schedule);
        return;
      }
      if (auto && !this._hasEnoughPageViews()) {
        // Only automatic opens. A visitor who clicked a trigger has asked for
        // this popup, and a button that does nothing on page one is worse than
        // a popup shown early. No pendingShow either: the count only moves on
        // navigation, and that means a new document with fresh triggers.
        _log('show suppressed — ' + this._getPageViews() + ' of '
          + this.options.minPageViews + ' pages seen → ' + this.name);
        return;
      }
      if (!this._isPromoAllowed()) {
        _log('show suppressed — promotion state → ' + this.name);
        // Parkujemy żądanie: gdy promocja się skończy, showIfPending() je wznowi.
        this.pendingShow = true;
        return;
      }
      if (!this._isMaAllowed()) {
        _log('show deferred — d2-ma condition not met → ' + this.name);
        this.pendingShow = true;
        return;
      }

      // A veto is not a cancellation: remember that this popup wanted to open so
      // showIfPending() can let it through once the blocker clears (typically
      // another popup closing). Without this the delay trigger fires once into
      // the void and the popup never appears at all.
      // A throwing canShow() must not mute the popup — default to letting it
      // through, so a broken veto degrades to "no veto" instead of silence.
      if (!_safeCall(this.options.canShow, this.name, 'canShow', this, true)) {
        this.pendingShow = true;
        _log('show deferred — canShow() returned false → ' + this.name);
        return;
      }
      this.pendingShow = false;

      // ---- One popup at a time -------------------------------------------
      // Two modals on screen at once is never right. The visitor filling in a
      // form gets it covered by a promo they did not ask for; whichever one
      // they close leaves the other behind, which reads as a close button that
      // did nothing; and both hold the scroll lock, so the page underneath can
      // end up stuck. Who yields depends on who asked:
      //
      //   automatic (delay, exit-intent, scroll, idle, sequence…)
      //       → waits. The form on screen belongs to the visitor; a scheduled
      //         promo is the least urgent thing on the page. It parks itself
      //         and opens once the screen is free.
      //   asked for (a click on a trigger, digi2.popups.show(), an intercepted
      //   link)
      //       → wins, because the visitor just asked for it. What is on screen
      //         closes FIRST and this one opens after that close finishes, so
      //         the two never overlap even for a frame.
      // An open lightbox counts as a busy screen for automatic opens only —
      // the visitor is looking at a gallery they opened. lightbox:close lets
      // the parked popup through. A popup the visitor asked for (a button in
      // the gallery, a form link) still opens on top of it.
      if (auto && _lightboxOpen()) {
        if (park) this.pendingShow = true;
        _log('show deferred — the lightbox is open → ' + this.name);
        return;
      }

      // A modal this module does not own — the cookie consent banner, a popup
      // the site wrote by hand — is a busy screen too, for automatic opens
      // only. Nothing tells us when it goes away, so a short poll does.
      if (auto) {
        var foreign = _foreignModal();
        if (foreign) {
          if (park) {
            this.pendingShow = true;
            _watchForeignModals();
          }
          _log('show deferred — another modal is on screen → ' + this.name, foreign);
          return;
        }
      }

      var busy = _visiblePopupOtherThan(this);
      if (busy) {
        if (auto) {
          if (park) this.pendingShow = true;
          _log('show deferred — "' + busy.name + '" is on screen → ' + this.name);
          return;
        }
        _log('closing "' + busy.name + '" first, the visitor asked for "' + this.name + '"');
        var self = this;
        var off = busy._onCloseInternal(function () {
          off();
          self.show(opts);
        });
        busy.hide();
        return;
      }

      // Resolve responsive option strings (e.g. animation: 'fade;slide-up@911')
      // at show time so breakpoint changes take effect without re-create.
      this._refreshResponsiveOpts();

      _log('show → ' + this.name, { animation: this._activeAnimation });
      this.isVisible = true;
      this._onScreen = true;

      if (this.options.lockScrollOnShow) {
        this._holdsScrollLock = true;
        _installScrollLock().acquire(this._scrollOwner);
      }
      const anim = this._getAnimation();
      const dur = this._activeAnimationDuration;

      const afterShow = () => {
        this._finishAnimation = null;
        this._animating = false;
        _emitEvent('popup:open', { name: this.name });
        _safeCall(this.options.onOpen, this.name, 'onOpen', this);
      };

      if (anim === ANIMATIONS.none) {
        this.popupElement.style.display = 'flex';
        this._focusIn();
        this._videoPlay();
        afterShow();
        return;
      }

      this._animating = true;
      applyStyles(this.popupElement, anim.setup(dur));
      this.popupElement.style.display = 'flex';
      this._focusIn();
      this._videoPlay();
      void this.popupElement.offsetHeight; // force reflow
      applyStyles(this.popupElement, anim.in());

      this._finishAnimation = _afterTransition(this.popupElement, dur, afterShow);
    }

    /**
     * Wire the `sequence` option: this popup, repeated across the visit.
     * Called from create() once the instance is in the registry — the chain
     * looks popups up by name, so doing it in the constructor would find
     * nothing and burn a tick warning about it.
     */
    _setupSequence() {
      const raw = this.options.sequence;
      if (!Array.isArray(raw) || !raw.length) return null;
      const steps = raw.map((entry) => {
        const step = (typeof entry === 'number') ? { after: entry } : Object.assign({}, entry);
        step.popup = this.name;          // a create()-level sequence is about THIS popup
        return step;
      });
      // A dismissal already on record skips every step, so the popup shows
      // nothing at all — and silently, since skipping is normally the right
      // call. It bites returning visitors carrying a cookie an earlier config
      // wrote, while new visitors see the full run, which reads as "works for
      // some people".
      if (this.wasSeen()) {
        console.warn(`[digi2.popups] "${this.name}" has a sequence, but its dismissal cookie `
          + `("${this.options.cookieName}") is already set — every step will be skipped and the `
          + 'popup will not show for this visitor. Returning visitors from an older config hit '
          + 'this. Use cookieName: null (or a new name) if it should show for everyone.');
      }

      // Each popup gets its own storage slot, so two popups can run their own
      // repeats without overwriting each other's progress.
      this.sequence = new D2PopupSequence(steps, {
        storageKey: 'd2PopupSequence:' + this.name,
        // A popup that waits for the intro waits for it here too — otherwise
        // the instance holds its own triggers back while the chain opens it
        // anyway, which is the same popup landing mid-animation.
        startOn: this.options.startOn,
      });
      return this.sequence;
    }

    /**
     * Subscribe to this popup's close, internally. Returns an unsubscribe fn.
     * Not part of the public API: sites use the onClose option.
     */
    _onCloseInternal(fn) {
      this._closeHooks.push(fn);
      return () => {
        const i = this._closeHooks.indexOf(fn);
        if (i !== -1) this._closeHooks.splice(i, 1);
      };
    }

    /**
     * Replay a show() that canShow() previously vetoed. Safe to call blindly —
     * it does nothing unless this popup actually asked to open.
     */
    showIfPending(opts) {
      if (!this.pendingShow) return false;
      this.pendingShow = false;
      this.show(opts);
      return this.isVisible;
    }

    /**
     * Write the suppression cookie without closing anything. This is the other
     * half of setCookieOnClose:false — the popup stays repeatable until the goal
     * is actually met, then you call this to stop showing it.
     */
    markSeen() {
      this._setCookie();
    }

    /**
     * Has this visitor already dismissed (or been marked as having seen) this
     * popup? show() deliberately ignores the cookie — it's an explicit command —
     * so chained popups need this to avoid re-opening something already closed:
     *   onClose: function () { if (!contact.wasSeen()) contact.show() }
     */
    wasSeen() {
      return this._isCookieSet();
    }

    // Closing by overlay/close-button. Whether that counts as "seen" is the
    // site's call: a promo is done once dismissed, a video popup should come
    // back until it has actually been watched.
    _closeByUser() {
      if (this.options.setCookieOnClose) this._setCookie();
      this.hide();
    }

    hide() {
      if (!this.popupElement || !this.isVisible) return;
      // A close arriving mid-open used to be dropped on the floor: the visitor
      // hit the X during the fade-in and nothing happened. Settle the open
      // instead — onOpen fires, the bookkeeping completes — then close.
      if (this._finishAnimation) this._finishAnimation();

      // Re-resolve in case the breakpoint flipped while the popup was open.
      this._refreshResponsiveOpts();

      _log('hide → ' + this.name);
      this.isVisible = false;
      this._focusOut();
      // Kill the sound now, not after the fade-out finishes.
      this._videoStop();
      const anim = this._getAnimation();
      const dur = this._activeAnimationDuration;

      const afterHide = () => {
        this._finishAnimation = null;
        this.popupElement.style.display = 'none';
        applyStyles(this.popupElement, anim.reset());
        this._animating = false;
        this._onScreen = false;

        if (this._holdsScrollLock) {
          this._holdsScrollLock = false;
          _installScrollLock().release(this._scrollOwner);
        }

        _emitEvent('popup:close', { name: this.name });
        _safeCall(this.options.onClose, this.name, 'onClose', this);
        this._openedBySequence = false;
        // After the site's own handler, so a sequence advancing to its next
        // step never pre-empts an onClose that hands off to another popup.
        this._closeHooks.slice().forEach((fn) => {
          try { fn(this); } catch (e) { /* a hook must never break the close */ }
        });

        // The screen is free again: whatever gave way earlier gets its turn.
        _resumeParkedPopup();

        if (this._pendingNavigation) {
          const target = this._pendingNavigation;
          this._pendingNavigation = null;
          window.location.href = target;
        }
      };

      if (anim === ANIMATIONS.none) {
        afterHide();
        return;
      }

      this._animating = true;
      applyStyles(this.popupElement, anim.out(dur));
      this._finishAnimation = _afterTransition(this.popupElement, dur, afterHide);
    }

    // ---- Animation helper ---------------------------------------------------

    _getAnimation() {
      var key = this._activeAnimation || this.options.animation;
      return ANIMATIONS[key] || ANIMATIONS.fade;
    }

    // Resolve any option strings that support the responsive `value;v@max`
    // syntax. Cached on the instance as `_active*` so show()/hide() share a
    // consistent resolution across the open→close transition.
    _refreshResponsiveOpts() {
      this._activeAnimation = resolveResponsiveValue(this.options.animation);
      var dur = resolveResponsiveValue(this.options.animationDuration);
      // Allow numeric strings ("0.4") in the responsive syntax.
      if (typeof dur === 'string') {
        var n = parseFloat(dur);
        dur = isNaN(n) ? this.options.animationDuration : n;
      }
      this._activeAnimationDuration = dur;
    }

    // ---- Triggers -----------------------------------------------------------

    _attachTriggers() {
      if (!this.popupElement) return;

      // --- Open triggers (delegated on document) ---
      if (this.options.openTriggerSelector) {
        this._boundOpenHandler = (e) => {
          const trigger = e.target.closest(this.options.openTriggerSelector);
          if (trigger) {
            e.preventDefault();
            this.show();
          }
        };
        document.addEventListener('click', this._boundOpenHandler);
      }

      // --- Close triggers (delegated on document) ---
      if (this.options.closeTriggerSelector) {
        this._boundCloseHandler = (e) => {
          const trigger = e.target.closest(this.options.closeTriggerSelector);
          if (trigger) {
            e.preventDefault();
            this._closeByUser();
          }
        };
        document.addEventListener('click', this._boundCloseHandler);
      }

      // --- Overlay backdrop click always closes ---
      this.popupElement.addEventListener('click', (e) => {
        if (e.target === this.popupElement) this._closeByUser();
      });
    }

    // ---- Exit Intent --------------------------------------------------------

    _setupExitIntent() {
      if (this.isMobile) {
        this._boundHandleScroll = () => {
          if (this.throttleTimer) return;
          this.throttleTimer = setTimeout(() => {
            this._handleMobileScroll();
            this.throttleTimer = null;
          }, 150);
        };
        document.addEventListener('scroll', this._boundHandleScroll);
      } else {
        this._boundHandleMouseOut = (e) => this._handleMouseOut(e);
        document.documentElement.addEventListener('mouseout', this._boundHandleMouseOut);
      }
    }

    _handleMouseOut(e) {
      if (this._isCookieSet() || this.isVisible) return;
      if (e.clientY <= 10) {
        _log('exit-intent triggered (desktop) → ' + this.name);
        this.show({ auto: true });
      }
    }

    _handleMobileScroll() {
      if (this._isCookieSet() || this.isVisible || this.scrollTriggered) return;

      const currentScrollY = window.scrollY;

      if (
        currentScrollY < this.lastScrollY &&
        this.lastScrollY - currentScrollY > 100 &&
        currentScrollY > 0
      ) {
        this.scrollTriggered = true;
        _log('exit-intent triggered (mobile scroll) → ' + this.name);
        this.show({ auto: true });
      }

      this.lastScrollY = currentScrollY <= 0 ? 0 : currentScrollY;
    }

    // ---- Delay trigger ------------------------------------------------------

    _setupDelayTrigger() {
      this._delayTimerId = setTimeout(() => {
        if (!this._isCookieSet() && !this.isVisible) {
          this.show({ auto: true });
        }
      }, this.options.openAfterDelay * 1000);
    }

    // ---- Page-views trigger -------------------------------------------------

    // One page view is one document, not one popup. Every instance used to
    // increment the shared counter as it initialised, so a page carrying two
    // popups counted every visit twice — openAfterPageViews: 2 then fired on
    // the very first page, and minPageViews would have been off by the same
    // factor. The first instance counts; the rest read what it wrote.
    _updatePageViews() {
      var key = this.options.sessionStorageKey;
      if (_pageViewCounted[key]) return this._getPageViews();
      _pageViewCounted[key] = true;
      let views = parseInt(sessionStorage.getItem(key) || '0', 10);
      views++;
      sessionStorage.setItem(key, views.toString());
      return views;
    }

    _getPageViews() {
      return parseInt(sessionStorage.getItem(this.options.sessionStorageKey) || '0', 10);
    }

    _setupPageViewsTrigger() {
      if (this._getPageViews() >= this.options.openAfterPageViews) {
        if (!this._isCookieSet() && !this.isVisible) {
          this.show({ auto: true });
        }
      }
    }

    // ---- Outside-click trigger ---------------------------------------------
    // Opens popup when the user clicks anywhere outside the configured element
    // (and outside the popup itself, to avoid loops once it's open).
    _setupOutsideClickTrigger() {
      const sel = this.options.openOnOutsideClick;
      const handler = (e) => {
        if (!this._canTrigger()) return;
        const inside = e.target.closest(sel);
        if (inside) return;
        if (this.popupElement && this.popupElement.contains(e.target)) return;
        _log('outside-click triggered → ' + this.name, sel);
        this.show({ auto: true });
      };
      document.addEventListener('click', handler, true);
      this._cleanupFns.push(() => document.removeEventListener('click', handler, true));
    }

    // ---- Element mouseleave trigger ----------------------------------------
    _setupElementMouseLeaveTrigger() {
      const els = document.querySelectorAll(this.options.openOnElementMouseLeave);
      if (!els.length) {
        console.warn(`[digi2.popups] "${this.name}" — openOnElementMouseLeave: no elements match ${this.options.openOnElementMouseLeave}`);
        return;
      }
      const handler = () => {
        if (!this._canTrigger()) return;
        _log('element-mouseleave triggered → ' + this.name);
        this.show({ auto: true });
      };
      els.forEach((el) => el.addEventListener('mouseleave', handler));
      this._cleanupFns.push(() => els.forEach((el) => el.removeEventListener('mouseleave', handler)));
    }

    // ---- Element hover trigger ---------------------------------------------
    _setupElementHoverTrigger() {
      const els = document.querySelectorAll(this.options.openOnElementHover);
      if (!els.length) {
        console.warn(`[digi2.popups] "${this.name}" — openOnElementHover: no elements match ${this.options.openOnElementHover}`);
        return;
      }
      const handler = () => {
        if (!this._canTrigger()) return;
        _log('element-hover triggered → ' + this.name);
        this.show({ auto: true });
      };
      els.forEach((el) => el.addEventListener('mouseenter', handler));
      this._cleanupFns.push(() => els.forEach((el) => el.removeEventListener('mouseenter', handler)));
    }

    // ---- Tab-blur trigger --------------------------------------------------
    // Fires once when the document becomes hidden (tab switch / window minimize).
    _setupTabBlurTrigger() {
      const handler = () => {
        if (document.visibilityState !== 'hidden') return;
        if (!this._canTrigger()) return;
        _log('tab-blur triggered → ' + this.name);
        this.show({ auto: true });
      };
      document.addEventListener('visibilitychange', handler);
      this._cleanupFns.push(() => document.removeEventListener('visibilitychange', handler));
    }

    // ---- Scroll-percent trigger --------------------------------------------
    _setupScrollPercentTrigger() {
      const target = Math.max(0, Math.min(100, this.options.openAfterScrollPercent));
      let throttle = null;
      const check = () => {
        const doc = document.documentElement;
        const scrollable = (doc.scrollHeight - doc.clientHeight) || 1;
        const pct = (window.scrollY / scrollable) * 100;
        if (pct < target) return;
        if (!this._canTrigger()) return;
        _log('scroll-percent triggered → ' + this.name, { pct: pct.toFixed(1), target });
        this.show({ auto: true });
      };
      const handler = () => {
        if (throttle) return;
        throttle = setTimeout(() => { check(); throttle = null; }, 100);
      };
      document.addEventListener('scroll', handler, { passive: true });
      this._cleanupFns.push(() => {
        document.removeEventListener('scroll', handler);
        if (throttle) clearTimeout(throttle);
      });
      check(); // initial check in case page loads already past the threshold
    }

    // ---- Scroll-past-element trigger ---------------------------------------
    _setupScrollPastElementTrigger() {
      const el = document.querySelector(this.options.openAfterScrollPastElement);
      if (!el) {
        console.warn(`[digi2.popups] "${this.name}" — openAfterScrollPastElement: no element matches ${this.options.openAfterScrollPastElement}`);
        return;
      }
      this._intersectionObserver = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          if (!this._canTrigger()) return;
          _log('scroll-past-element triggered → ' + this.name);
          this.show({ auto: true });
          this._intersectionObserver.disconnect();
          this._intersectionObserver = null;
          return;
        }
      });
      this._intersectionObserver.observe(el);
    }

    // ---- Idle trigger ------------------------------------------------------
    // Opens popup after N seconds with no mouse, scroll, keyboard, or touch input.
    _setupIdleTrigger() {
      const ms = this.options.openAfterIdle * 1000;
      const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
      const fire = () => {
        if (!this._canTrigger()) return;
        _log('idle triggered → ' + this.name);
        this.show({ auto: true });
      };
      const reset = () => {
        if (this._idleTimerId) clearTimeout(this._idleTimerId);
        this._idleTimerId = setTimeout(fire, ms);
      };
      events.forEach((ev) => document.addEventListener(ev, reset, { passive: true }));
      this._cleanupFns.push(() => events.forEach((ev) => document.removeEventListener(ev, reset)));
      reset(); // start the timer
    }

    // ---- Rage-click trigger ------------------------------------------------
    // Opens popup when N rapid clicks happen within rageClickWindow ms.
    _setupRageClickTrigger() {
      const threshold = typeof this.options.openOnRageClick === 'number'
        ? this.options.openOnRageClick
        : 3;
      const windowMs = this.options.rageClickWindow;
      const handler = () => {
        const now = Date.now();
        this._rageClicks.push(now);
        // keep only clicks inside the rolling window
        this._rageClicks = this._rageClicks.filter((t) => now - t <= windowMs);
        if (this._rageClicks.length < threshold) return;
        if (!this._canTrigger()) {
          this._rageClicks = [];
          return;
        }
        _log('rage-click triggered → ' + this.name, { clicks: this._rageClicks.length });
        this._rageClicks = [];
        this.show({ auto: true });
      };
      document.addEventListener('click', handler);
      this._cleanupFns.push(() => document.removeEventListener('click', handler));
    }

    // ---- Select-abandon trigger --------------------------------------------
    // Fires when the user focuses a <select> inside the configured form/container,
    // does NOT change its value to a non-default selection, and then mouses out
    // of the container. If any select inside the container is changed to a
    // non-default value, the popup is suppressed for the lifetime of the form.
    _setupSelectAbandonTrigger() {
      const sel = this.options.openOnSelectAbandon;
      const form = document.querySelector(sel);
      if (!form) {
        console.warn(`[digi2.popups] "${this.name}" — openOnSelectAbandon: no element matches ${sel}`);
        return;
      }
      const selects = form.querySelectorAll('select');
      if (!selects.length) {
        console.warn(`[digi2.popups] "${this.name}" — openOnSelectAbandon: no <select> elements inside ${sel}`);
        return;
      }

      // Snapshot the initial value of each select so we can tell whether the
      // user actually changed it (vs. reverting back to the page-load value).
      const initialValues = new Map();
      selects.forEach((s) => initialValues.set(s, s.value));
      const selectsArr = Array.from(selects);

      let interacted = false;
      let selected = false;
      let mouseInside = true;

      const tryFire = () => {
        if (!interacted || selected) return;
        if (mouseInside) return;
        // Only guard when a *non-select* field in the form is focused — that
        // means the user is engaged elsewhere. If the select itself is still
        // focused while the mouse is outside the form, the dropdown was
        // already dismissed (the OS suspends mouse events while it's open,
        // so we wouldn't have gotten mouseleave otherwise).
        const ae = document.activeElement;
        if (ae && form.contains(ae) && !selectsArr.includes(ae)) return;
        if (!this._canTrigger()) return;
        _log('select-abandon triggered → ' + this.name);
        this.show({ auto: true });
      };

      const onFocus = () => { interacted = true; };
      const onChange = (e) => {
        const s = e.target;
        const initial = initialValues.get(s);
        if (s.value !== '' && s.value !== initial) selected = true;
      };
      // setTimeout 0 lets document.activeElement settle before we read it.
      const onBlur = () => setTimeout(tryFire, 0);
      const onEnter = () => { mouseInside = true; };
      const onLeave = () => { mouseInside = false; tryFire(); };

      selects.forEach((s) => {
        s.addEventListener('focus', onFocus);
        s.addEventListener('change', onChange);
        s.addEventListener('blur', onBlur);
      });
      form.addEventListener('mouseenter', onEnter);
      form.addEventListener('mouseleave', onLeave);

      this._cleanupFns.push(() => {
        selects.forEach((s) => {
          s.removeEventListener('focus', onFocus);
          s.removeEventListener('change', onChange);
          s.removeEventListener('blur', onBlur);
        });
        form.removeEventListener('mouseenter', onEnter);
        form.removeEventListener('mouseleave', onLeave);
      });
    }

    // ---- Scroll-speed trigger ----------------------------------------------
    // Fires when the user scrolls faster than `speed` px/sec. Accepts either a
    // bare number (any direction) or { speed, direction: 'up' | 'down' | 'any' }.
    // Velocity is computed per scroll event; samples shorter than 10 ms or longer
    // than 200 ms are skipped to avoid noise from coalesced/stale events.
    _setupScrollSpeedTrigger() {
      const opt = this.options.openOnScrollSpeed;
      const cfg = typeof opt === 'number'
        ? { speed: opt, direction: 'any' }
        : { speed: opt.speed || 2500, direction: opt.direction || 'any' };

      let lastY = window.scrollY;
      let lastT = performance.now();

      const handler = () => {
        const now = performance.now();
        const y = window.scrollY;
        const dt = now - lastT;
        const dy = y - lastY;
        lastY = y;
        lastT = now;

        if (dt < 10 || dt > 200) return;
        if (dy === 0) return;

        const speed = Math.abs(dy) / dt * 1000; // px/sec
        const direction = dy < 0 ? 'up' : 'down';

        if (speed < cfg.speed) return;
        if (cfg.direction !== 'any' && cfg.direction !== direction) return;
        if (!this._canTrigger()) return;

        _log('scroll-speed triggered → ' + this.name, { speed: Math.round(speed), direction });
        this.show({ auto: true });
      };

      document.addEventListener('scroll', handler, { passive: true });
      this._cleanupFns.push(() => document.removeEventListener('scroll', handler));
    }

    // ---- Link-intercept trigger --------------------------------------------
    // Catches <a> clicks, shows the popup, and navigates after the popup closes.
    // Skips: target=_blank, modifier-key clicks (cmd/ctrl/shift/alt/middle),
    // hash-only links, mailto:/tel:/javascript: protocols, and links inside the
    // popup itself. If the dismissal cookie/flag is already set we never
    // intercept — user has seen it once, let them navigate freely.
    _setupLinkInterceptTrigger() {
      const opt = this.options.interceptLinks;
      let filter = 'a[href]';
      let device = 'both';
      if (typeof opt === 'string') {
        filter = opt;
      } else if (opt && typeof opt === 'object') {
        if (opt.selector) filter = opt.selector;
        if (opt.device) device = opt.device;
      }
      if (device === 'mobile' && !this.isMobile) return;
      if (device === 'desktop' && this.isMobile) return;

      const handler = (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (this._isCookieSet() || this.isVisible || this._animating) return;

        const link = e.target.closest(filter);
        if (!link) return;
        if (this.popupElement && this.popupElement.contains(link)) return;

        const target = link.getAttribute('target');
        if (target === '_blank' || target === '_new') return;

        const href = link.getAttribute('href');
        if (!href) return;
        if (href.startsWith('#')) return;
        // The parsed protocol, not a regex on the raw text: "java\tscript:" or
        // " javascript:" got past the regex and was later followed as a page
        // address (audit 2026-12-09). Only http(s) links are intercepted.
        let protocol = '';
        try { protocol = link.protocol || new URL(href, window.location.href).protocol; } catch (err) { return; }
        if (protocol !== 'http:' && protocol !== 'https:') return;

        e.preventDefault();
        this._pendingNavigation = link.href;
        _log('link-intercept triggered → ' + this.name, link.href);
        this.show();
      };

      document.addEventListener('click', handler);
      this._cleanupFns.push(() => document.removeEventListener('click', handler));
    }

    // ---- Cookie helpers -----------------------------------------------------

    _isCookieSet() {
      if (this._dismissed) return true;
      if (!this.options.cookieName) return false;
      return this._getCookie() === 'true';
    }

    _setCookie() {
      this._dismissed = true;
      if (!this.options.cookieName) return;
      const date = new Date();
      date.setTime(date.getTime() + this.options.cookieDurationDays * 24 * 60 * 60 * 1000);
      document.cookie = `${this.options.cookieName}=true;expires=${date.toUTCString()};path=/`;
    }

    _getCookie() {
      if (!this.options.cookieName) return '';
      // Was decoding the entire jar, unguarded: one unrelated cookie carrying a
      // literal '%' threw out of here, through _isCookieSet() and _init(), and
      // took the whole create() call with it.
      return _readCookieRaw(this.options.cookieName);
    }

    // ---- URL filters --------------------------------------------------------

    // Element-level URL filters, readable straight from the Designer:
    //   d2-popup-exclude="/wyszukiwarka|/kontakt"  → never on these subpages
    //   d2-popup-include="/oferta|/produkty"       → ONLY on these subpages
    // Values are pipe-separated URL fragments (matched against location.href,
    // same semantics as excludeUrls/containsUrls); data-d2-popup-* also works.
    // Exclude entries append to options.excludeUrls; include REPLACES
    // options.containsUrls (turning the default match-everything into a
    // whitelist).
    _mergeUrlFilterAttributes() {
      const el = this.popupElement;
      const read = (name) => {
        let raw = attr(el, name);
        if (raw == null) raw = el.getAttribute('data-' + name);
        if (raw == null || raw === '') return null;
        const list = String(raw).split('|').map((s) => s.trim()).filter(Boolean);
        return list.length ? list : null;
      };
      const exclude = read('d2-popup-exclude');
      if (exclude) this.options.excludeUrls = (this.options.excludeUrls || []).concat(exclude);
      const include = read('d2-popup-include');
      if (include) this.options.containsUrls = include;
    }

    _shouldContainUrl() {
      return this.options.containsUrls.some(_pageRuleMatches);
    }

    _shouldExcludeUrl() {
      return this.options.excludeUrls.some(_pageRuleMatches);
    }
  }

  // ---------------------------------------------------------------------------
  // Register module on digi2 namespace
  // ---------------------------------------------------------------------------
  const registry = {};

  // ---------------------------------------------------------------------------
  // Traffic targeting (d2-popup-utm)
  //
  // A campaign popup has to answer "did this visitor arrive from X?" — and the
  // answer must survive navigation, because the query string is gone by the
  // second pageview. forms.js already writes utm_* cookies, but only when a
  // form with tracking exists on the page; a popup cannot depend on that, so it
  // captures what it needs itself, under the SAME cookie names (no prefix), so
  // the two modules read and write one shared value rather than two copies.
  //
  // Cookie reads/writes are direct document.cookie calls rather than the
  // cookies module — same reasoning as forms.js: that module may not be loaded.
  // ---------------------------------------------------------------------------
  // Read ONE cookie by name, decoding only that cookie's value.
  //
  // Decoding the whole document.cookie header first — which is what this module
  // used to do — is wrong twice over. It throws URIError on a single stray '%'
  // anywhere in the jar (a legal cookie octet that any other script may write),
  // and an encoded ';' inside someone else's value turns into a real separator,
  // which both forges pairs that were never set and truncates values that were.
  // On a traffic gate that means an exclude filter failing OPEN — the popup
  // shown to exactly the audience it was told to avoid.
  function _readCookieRaw(name) {
    try {
      var escaped = String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      var match = (document.cookie || '').match(new RegExp('(?:^|;\\s*)' + escaped + '=([^;]*)'));
      if (!match) return '';
      // A value that isn't valid percent-encoding is still a value: hand back
      // the raw text rather than pretending the cookie is absent.
      try { return decodeURIComponent(match[1]); } catch (e) { return match[1]; }
    } catch (e) { return ''; }   /* cookies blocked entirely */
  }

  function _writeCookieRaw(name, value, days) {
    try {
      var d = new Date();
      d.setTime(d.getTime() + days * 24 * 60 * 60 * 1000);
      var secure = '';
      try { secure = window.location.protocol === 'https:' ? ';Secure' : ''; } catch (e) { secure = ''; }
      document.cookie = name + '=' + encodeURIComponent(value)
        + ';expires=' + d.toUTCString() + ';path=/;SameSite=Lax' + secure;
    } catch (e) { /* cookies blocked — the URL read still works this pageview */ }
  }

  // One page rule of include / exclude (v1.13, audit 2026-12-09). Rules were
  // matched against the whole href, so "/kontakt" also matched
  // "/oferta?from=/kontakt" or "#kontakt" — a link could switch a popup on or
  // off on any page. Now: a full URL rule compares with the address without
  // #hash (and without the query unless the rule has one), a fragment rule
  // looks in the path — or in path + query when it carries "?" or "=".
  // #hash only when the rule itself has "#".
  function _pageRuleMatches(rule) {
    const r = String(rule == null ? '' : rule);
    if (!r) return false;
    // Everything from href (one source; a page that rewrote it with pushState
    // keeps the parts consistent).
    const href = String((window.location && window.location.href) || '');
    const m = /^([a-z][a-z0-9+.-]*:\/\/[^/?#]*)?([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(href) || [];
    const origin = m[1] || '';
    const pathname = m[2] || '/';
    const search = m[3] || '';
    const hashPart = m[4] || '';
    const hash = r.indexOf('#') !== -1 ? hashPart : '';
    if (r.startsWith('http://') || r.startsWith('https://')) {
      const withQuery = r.indexOf('?') !== -1 ? search : '';
      return origin + pathname + withQuery + hash === r;
    }
    const where = (r.indexOf('?') !== -1 || r.indexOf('=') !== -1) ? pathname + search : pathname;
    return (where + hash).indexOf(r) !== -1;
  }

  // Consent Mode state for a traffic key (v1.13): click ids are advertising,
  // anything else (utm_*, refID…) is analytics. 'unknown' without the
  // loader's digi2.consent (older loader) — then nothing is stored.
  var _CLICK_KEYS = { gclid: 1, fbclid: 1, msclkid: 1, gbraid: 1, wbraid: 1, ttclid: 1, li_fat_id: 1 };
  function _trafficConsent(key) {
    var f = window.digi2 && window.digi2.consent;
    if (typeof f !== 'function') return 'unknown';
    var cat = _CLICK_KEYS[String(key).toLowerCase()] ? 'ad_storage' : 'analytics_storage';
    try { return f(cat); } catch (e) { return 'unknown'; }
  }

  // digi2.attribution from the loader (d2-attribution flag), or null.
  function _attribution() {
    var a = window.digi2 && window.digi2.attribution;
    return a && a.enabled && typeof a.value === 'function' ? a : null;
  }

  function _urlParam(key) {
    try {
      return new URLSearchParams(window.location.search).get(key) || '';
    } catch (e) { return ''; }
  }

  // Current value of a campaign key: this pageview's URL wins, the cookie from
  // the landing page is the fallback.
  function _trafficValue(key) {
    var a = _attribution();
    if (a) {
      // utm_* from the last source of the visit (this pageview without
      // consent), any other key from this URL only.
      var v = a.value(key);
      if (v) return v;
      var low = String(key).toLowerCase();
      return low === key ? '' : a.value(low);
    }
    var exact = _urlParam(key) || _readCookieRaw(key);
    if (exact) return exact;
    var lower = String(key).toLowerCase();
    if (lower === key) return '';
    return _urlParam(lower) || _readCookieRaw(lower);
  }

  // "utm_source:facebook|instagram" → { key, values }.  A bare "utm_source"
  // means "any non-empty value", as does an explicit "*".
  function _parseTrafficFilter(raw, popupName) {
    if (raw == null) return null;
    var text = String(raw).trim();
    if (!text) return null;
    var colon = text.indexOf(':');
    // Keep the author's capitalisation: query parameters are case-sensitive, so
    // lowercasing turned "?refID=x" with d2-popup-utm="refID:x" into a gate no
    // visitor could ever satisfy. _trafficValue still tries the lowercase form
    // as a fallback, which covers the usual utm_* spelling either way.
    var key = (colon === -1 ? text : text.slice(0, colon)).trim();
    if (!key) {
      // Fail open, the way an unparseable schedule does: warn, then no gate.
      console.warn('[digi2.popups] "' + popupName + '" — could not read utm filter "' + text
        + '". Expected key:value, e.g. utm_source:facebook.');
      return null;
    }
    var rest = colon === -1 ? '' : text.slice(colon + 1);
    var values = rest.split('|').map(function (v) { return v.trim(); }).filter(Boolean);
    return { key: key, values: values, any: values.length === 0 || values.indexOf('*') !== -1 };
  }

  function _trafficMatches(filter) {
    if (!filter) return false;
    var actual = _trafficValue(filter.key);
    if (!actual) return false;
    if (filter.any) return true;
    var lowered = String(actual).toLowerCase();
    return filter.values.some(function (v) { return v.toLowerCase() === lowered; });
  }

  // ---------------------------------------------------------------------------
  // Sequence — one chain of popups spread across a whole visit
  //
  //   digi2.popups.sequence([
  //     { popup: 'welcome',    after: 4 },                          // 4 s after arrival
  //     { popup: 'oferta',     after: 60, afterPageChange: true },  // 1 min, on another page
  //     { popup: 'newsletter', after: 180 },                        // 3 min after the last close
  //     { popup: 'kontakt',    after: 180 },                        // 3 min more, then silence
  //   ])
  //
  // Why this can't be built from openAfterDelay: that timer starts at page
  // load, so every navigation resets it. A visit-long chain needs a clock that
  // survives navigation (sessionStorage) and steps that start counting from
  // the previous popup's CLOSE, not from the pageview.
  //
  // The clock only advances while the tab is visible — someone who leaves a
  // tab open for an hour comes back to the step they were on, not to three
  // popups at once.
  //
  // Popups in a sequence should be created WITHOUT their own auto-triggers
  // (no openOnLoad / openAfterDelay) — the sequence is what opens them.
  // ---------------------------------------------------------------------------
  // Page-view keys already incremented in THIS document — see _updatePageViews.
  var _pageViewCounted = {};

  // ---- Body scroll lock ----------------------------------------------------
  // One lock for the whole page, shared with the lightbox: digi2.scrollLock.
  // Each popup used to snapshot body.style.overflow on open and write it back
  // on close, and the lightbox did the same on its own. The moment two of them
  // overlap, the second snapshots the FIRST one's "hidden": close them in the
  // "wrong" order and the last close writes "hidden" back, so nothing is open
  // and the page will not scroll — which looks exactly like a close button that
  // did nothing. The shared lock keeps a set of owners instead: the first one
  // in takes the page's own value, the last one out puts it back, whatever the
  // order. Both modules install the same implementation; whichever loads first
  // wins and the other uses it.
  function _installScrollLock() {
    var d2 = window.digi2;
    if (d2.scrollLock && typeof d2.scrollLock.acquire === 'function') return d2.scrollLock;
    var owners = [];
    var saved = null;
    d2.scrollLock = {
      // Idempotent per owner: a second acquire by the same owner is a no-op,
      // so a double open can never need two releases.
      acquire: function (owner) {
        var body = document.body;
        if (!body || owners.indexOf(owner) !== -1) return false;
        if (!owners.length) saved = body.style.overflow;
        owners.push(owner);
        body.style.overflow = 'hidden';
        return true;
      },
      // Releasing what you do not hold does nothing — never unlock more than
      // was locked.
      release: function (owner) {
        var i = owners.indexOf(owner);
        if (i === -1) return false;
        owners.splice(i, 1);
        if (!owners.length) {
          if (document.body) document.body.style.overflow = saved || '';
          saved = null;
        }
        return true;
      },
      isLocked: function () { return owners.length > 0; },
      owners: function () { return owners.slice(); },
    };
    return d2.scrollLock;
  }
  _installScrollLock();

  var _scrollOwnerSeq = 0;

  // An open lightbox is a modal on screen as much as a popup is. Automatic
  // popups wait for it (see show()); a popup the visitor asked for may still
  // open over it.
  //
  // Until the lightbox module is in, digi2.lightbox is the loader's proxy:
  // every method pulls the module in and returns a Promise, which is truthy,
  // so a page without d2-lightbox had its auto popups parked for good. Ask the
  // loader first (no loader: go by the shape), and never take a Promise for yes.
  function _lightboxOpen() {
    var d2 = window.digi2;
    var lb = d2 && d2.lightbox;
    if (!lb || (d2._loaded && !d2._loaded.lightbox)) return false;
    if (typeof lb.isOpen !== 'function') return false;
    try { return lb.isOpen() === true; } catch (e) { return false; }
  }

  // Any popup currently on screen other than `self`. "On screen" covers the
  // fade-out too: isVisible flips the moment hide() starts, so going by that
  // alone lets the next popup appear underneath one still animating away.
  function _visiblePopupOtherThan(self) {
    for (var name in registry) {
      if (!Object.prototype.hasOwnProperty.call(registry, name)) continue;
      var other = registry[name];
      if (other && other !== self && (other.isVisible || other._onScreen)) return other;
    }
    return null;
  }

  // ---- Modals this module does not own --------------------------------------
  // The cookie consent banner (d2-cookies: #consentsBanner, .d2c) and popups a
  // site wrote by hand are on screen just as much as ours. An automatic popup
  // landing on the consent banner covers the one thing the visitor has to
  // answer first. Sites mark their own with [d2-popups-modal] / [data-d2-popups-modal].
  // A visible [aria-modal="true"] or an open <dialog> counts without marking,
  // but only for UNMARKED_MAX_MS: a modal closed some way this check cannot
  // see (a wrapper faded out by an interaction we do not recognise) must not
  // hold every automatic popup for the whole visit. Past that the module warns
  // once in the console and stops waiting on that element. Ours (anything
  // inside a registered popup) and the lightbox are tracked elsewhere.
  var BANNER_SELECTOR = '#consentsBanner, .d2c';
  var MARKED_SELECTOR = '[d2-popups-modal], [data-d2-popups-modal]';
  var UNMARKED_SELECTOR = '[aria-modal="true"], dialog[open]';
  var FOREIGN_MODAL_SELECTOR = BANNER_SELECTOR + ', ' + MARKED_SELECTOR + ', ' + UNMARKED_SELECTOR;
  var UNMARKED_MAX_MS = 45000;
  var FOREIGN_POLL_MS = 1000;
  var FOREIGN_POLL_SLOW_MS = 5000;      // after FOREIGN_POLL_SLOW_AFTER_MS of waiting
  var FOREIGN_POLL_SLOW_AFTER_MS = 60000;
  // A popup straight after "Accept" on the banner reads as the banner turning
  // into an ad. Our own popups closing keep the shorter RESUME_AFTER_CLOSE_MS.
  var RESUME_AFTER_FOREIGN_MS = 2000;
  var _foreignWatching = false;
  var _unmarkedSeen = [];               // { el, since, gaveUp }

  function _now() { return Date.now(); }

  function _matches(el, selector) {
    var fn = el.matches || el.msMatchesSelector || el.webkitMatchesSelector;
    if (typeof fn === 'function') { try { return fn.call(el, selector); } catch (e) { return false; } }
    // No matches() (old engines, the test DOM): closest() starts at el itself.
    return !!(el.closest && el.closest(selector) === el);
  }

  function _styleOf(el) {
    try {
      if (typeof window.getComputedStyle === 'function') return window.getComputedStyle(el) || el.style || {};
    } catch (e) { /* detached node */ }
    return el.style || {};
  }

  function _isShown(el) {
    if (!el) return false;
    // Hidden, aria-hidden or inert anywhere up the tree: a modal "closed" by
    // its wrapper is closed.
    if (el.closest && el.closest('[hidden], [aria-hidden="true"], [inert]')) return false;
    if (typeof el.getClientRects === 'function' && !el.getClientRects().length) return false;
    var st = _styleOf(el);
    if (st.visibility === 'hidden') return false;
    // display and opacity do not inherit into the computed style, so walk up:
    // Webflow interactions close a modal by fading or hiding its wrapper.
    for (var n = el; n && n.nodeType !== 9 && n !== document.documentElement; n = n.parentElement) {
      var ns = n === el ? st : _styleOf(n);
      if (ns.display === 'none') return false;
      if (ns.opacity !== undefined && ns.opacity !== '' && parseFloat(ns.opacity) === 0) return false;
    }
    // Rendered but parked off-canvas (a mobile menu slid out of view) is not on
    // screen.
    if (typeof el.getBoundingClientRect === 'function' && typeof window.innerWidth === 'number') {
      var r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || r.right <= 0 || r.bottom <= 0
        || r.left >= window.innerWidth || r.top >= (window.innerHeight || 0)) return false;
    }
    return true;
  }

  function _ownedElement(el) {
    if (el.closest && el.closest('[d2-lightbox-modal]')) return true;
    for (var name in registry) {
      if (!Object.prototype.hasOwnProperty.call(registry, name)) continue;
      var pe = registry[name] && registry[name].popupElement;
      if (pe && (pe === el || (pe.contains && pe.contains(el)))) return true;
    }
    return false;
  }

  function _unmarkedRecord(el) {
    for (var i = 0; i < _unmarkedSeen.length; i++) if (_unmarkedSeen[i].el === el) return _unmarkedSeen[i];
    return null;
  }

  // An unmarked modal counts for UNMARKED_MAX_MS from the first time it was
  // seen on screen, then never again while it stays up. Once it is gone the
  // record is dropped, so the next time the visitor opens it, it counts anew.
  function _unmarkedStillCounts(el, shown) {
    var rec = _unmarkedRecord(el);
    if (!shown) {
      if (rec) _unmarkedSeen.splice(_unmarkedSeen.indexOf(rec), 1);
      return false;
    }
    if (!rec) { rec = { el: el, since: _now(), gaveUp: false }; _unmarkedSeen.push(rec); }
    if (rec.gaveUp) return false;
    if (_now() - rec.since < UNMARKED_MAX_MS) return true;
    rec.gaveUp = true;
    console.warn('[digi2.popups] an [aria-modal] / <dialog> element has been on screen for '
      + Math.round(UNMARKED_MAX_MS / 1000) + ' s, so automatic popups stop waiting for it. '
      + 'If it really is a modal, mark it d2-popups-modal so popups wait for as long as it is up; '
      + 'if it is closed, hide it with display:none, hidden or aria-hidden.', el);
    return false;
  }

  // The first visible modal on the page that is not ours, or null.
  function _foreignModal() {
    var list;
    try { list = document.querySelectorAll(FOREIGN_MODAL_SELECTOR); } catch (e) { return null; }
    var found = null;
    // A record whose element no longer matches at all — dialog.close(),
    // aria-modal removed, node taken out of the page — is a closed modal too;
    // left behind, its clock (or gaveUp) would carry over to the next open.
    for (var k = _unmarkedSeen.length - 1; k >= 0; k--) {
      var recEl = _unmarkedSeen[k].el;
      var still = false;
      for (var m = 0; m < list.length; m++) if (list[m] === recEl) { still = true; break; }
      // querySelectorAll only returns nodes in the document, so a removed
      // node falls out here as well.
      if (!still) _unmarkedSeen.splice(k, 1);
    }
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (_ownedElement(el)) continue;
      var shown = _isShown(el);
      var strong = _matches(el, BANNER_SELECTOR) || _matches(el, MARKED_SELECTOR);
      if (!strong) {
        // Keep walking even after a hit, so every unmarked record stays
        // current (dropped when hidden).
        if (_unmarkedStillCounts(el, shown) && !found) found = el;
        continue;
      }
      if (shown && !found) found = el;
    }
    return found;
  }

  function _anyParked() {
    for (var n in registry) {
      if (Object.prototype.hasOwnProperty.call(registry, n) && registry[n] && registry[n].pendingShow) return true;
    }
    return false;
  }

  // One poll for the whole page, only while a popup is parked behind a foreign
  // modal. Every second for the first minute, then every five. Stops as soon
  // as nothing is parked any more (closed, destroyed, dismissed elsewhere).
  // A MutationObserver would miss a banner hidden by a class change on an
  // ancestor; a check costs one querySelectorAll.
  function _watchForeignModals() {
    if (_foreignWatching) return;
    _foreignWatching = true;
    var started = _now();
    (function tick() {
      var slow = _now() - started >= FOREIGN_POLL_SLOW_AFTER_MS;
      setTimeout(function () {
        if (!_anyParked()) { _foreignWatching = false; return; }
        if (_foreignModal()) { tick(); return; }
        _foreignWatching = false;
        _resumeParkedPopup(RESUME_AFTER_FOREIGN_MS);
      }, slow ? FOREIGN_POLL_SLOW_MS : FOREIGN_POLL_MS);
    })();
  }

  function _screenBusy() {
    return !!(_visiblePopupOtherThan(null) || _lightboxOpen() || _foreignModal());
  }

  // A beat between one popup closing and a parked one opening. Without it the
  // promo appears in the same frame the visitor's form disappears, which feels
  // like the close button swapped one modal for another rather than giving the
  // page back.
  var RESUME_AFTER_CLOSE_MS = 600;

  // Let one popup that stepped aside have the screen now that it is free.
  // Re-runs the full show() path, so a cookie written in the meantime, a promo
  // window that has closed or a canShow() veto still applies.
  function _resumeParkedPopup(delayMs) {
    setTimeout(function () {
      if (_visiblePopupOtherThan(null)) return;   // someone got there first
      if (_lightboxOpen()) return;                // lightbox:close calls again
      if (_foreignModal()) {                      // banner still up — keep watching
        if (_anyParked()) _watchForeignModals();
        return;
      }
      for (var name in registry) {
        if (!Object.prototype.hasOwnProperty.call(registry, name)) continue;
        var inst = registry[name];
        if (!inst || !inst.pendingShow) continue;
        // Dismissed while it waited — show() itself ignores the cookie, since
        // it is an explicit command, but nothing here is explicit any more.
        if (inst._isCookieSet()) { inst.pendingShow = false; continue; }
        _log('screen free — resuming deferred popup → ' + name);
        inst.showIfPending({ auto: true });
        break;                                    // one at a time, always
      }
      // The screen was free: whatever an unmarked modal's clock said is
      // history. One closed and reopened while no poll ran would otherwise
      // keep its gaveUp. Cleared after the resumed show(), so the popup that
      // was let through is not parked again by a fresh clock.
      _unmarkedSeen = [];
    }, typeof delayMs === 'number' ? delayMs : RESUME_AFTER_CLOSE_MS);
  }

  const SEQ_TICK_MS = 1000;
  const SEQ_STATE_VERSION = 1;

  function _seqPath() {
    try { return window.location.pathname || '/'; } catch (e) { return '/'; }
  }

  function _seqHidden() {
    return typeof document.visibilityState === 'string' && document.visibilityState === 'hidden';
  }

  // Accepts { popup, after, afterPageChange } or a bare popup name.
  function _normalizeStep(step) {
    if (!step) return null;
    if (typeof step === 'string') step = { popup: step };
    const name = step.popup || step.name;
    if (!name) return null;
    const after = parseFloat(step.after);
    return {
      popup: name,
      after: isNaN(after) ? 0 : Math.max(0, after),
      afterPageChange: step.afterPageChange === true || step.requirePageChange === true,
    };
  }

  class D2PopupSequence {
    constructor(steps, options = {}) {
      this.steps = (steps || []).map(_normalizeStep).filter(Boolean);
      this.storageKey = options.storageKey || 'd2PopupSequence';
      this._timerId = null;
      this._stopped = false;
      this._cancelStartGate = null;
      this._warned = {};

      if (!this.steps.length) {
        console.warn('[digi2.popups] sequence() needs at least one step.');
        return;
      }

      this.state = this._loadState();

      // Navigating away with the popup still open counts as dismissal —
      // otherwise the chain waits forever for a close that already scrolled
      // off with the old document.
      if (this.state.pending) {
        const leftOn = this.state.shownPath;
        this._advance();
        // That dismissal happened as they left the previous page, so a
        // following afterPageChange step is already satisfied by this
        // navigation — measure against the page they left, not this one.
        if (leftOn) { this.state.path = leftOn; this._save(); }
      }

      this._lastTickAt = Date.now();
      // Returning from a background tab must not credit the time spent away:
      // restart the delta from now.
      document.addEventListener('visibilitychange', () => { this._lastTickAt = Date.now(); });

      this._warnSharedCookies();

      // The chain's clock waits for the same start gate as a single popup, so
      // "four seconds after arrival" means four seconds after the intro got out
      // of the way — not four seconds into an animation nobody can click past.
      // Time spent waiting is not credited to the visit: the delta restarts
      // when the gate opens.
      this._cancelStartGate = _openWhen(options.startOn, () => {
        this._cancelStartGate = null;
        if (this._stopped) return;
        this._lastTickAt = Date.now();
        this._evaluate();   // a step may already be due the moment this page loads
        this._tick();
        _log('sequence started', this.status());
      });
    }

    // cookieName defaults to the same 'popup_clicked' for every popup, which is
    // harmless on its own but silently eats a chain: closing step one marks
    // step two as already seen, and the sequence skips straight to the end.
    _warnSharedCookies() {
      const seen = {};
      this.steps.forEach((step) => {
        const inst = registry[step.popup];
        const cookie = inst && inst.options.cookieName;
        if (!cookie) return;
        // The same popup listed twice is a deliberate repeat, not a clash.
        if (seen[cookie] && seen[cookie] !== step.popup) {
          console.warn(`[digi2.popups] sequence steps "${seen[cookie]}" and "${step.popup}" share `
            + `cookieName "${cookie}" — closing one marks the other as seen and it will be skipped. `
            + 'Give each step its own cookieName (or null).');
        }
        seen[cookie] = step.popup;
      });
    }

    // ---- State (sessionStorage — one visit) ---------------------------------

    _freshState() {
      return {
        v: SEQ_STATE_VERSION,
        n: this.steps.length,
        i: 0,                    // step waiting to fire
        t: 0,                    // visible seconds elapsed this visit
        due: this.steps[0].after,
        path: _seqPath(),
        // An afterPageChange step doesn't start counting until the visitor
        // actually moves to another page — see _evaluate.
        armed: !this.steps[0].afterPageChange,
        pending: false,          // a step is open, waiting to be closed
        done: false,
      };
    }

    _loadState() {
      let raw = null;
      try { raw = sessionStorage.getItem(this.storageKey); } catch (e) { /* private mode */ }
      if (raw) {
        try {
          const s = JSON.parse(raw);
          // A redeployed sequence with a different shape must not resume into
          // a step index that now means something else.
          if (s && s.v === SEQ_STATE_VERSION && s.n === this.steps.length) return s;
        } catch (e) { /* corrupt — start over */ }
      }
      return this._freshState();
    }

    _save() {
      try { sessionStorage.setItem(this.storageKey, JSON.stringify(this.state)); }
      catch (e) { /* storage full or blocked — the chain still works in-page */ }
    }

    // ---- Progression --------------------------------------------------------

    _advance() {
      const next = this.state.i + 1;
      this.state.pending = false;
      if (next >= this.steps.length) {
        this.state.done = true;
        _log('sequence finished');
      } else {
        this.state.i = next;
        this.state.due = this.state.t + this.steps[next].after;
        this.state.path = _seqPath();
        this.state.armed = !this.steps[next].afterPageChange;
      }
      this._save();
    }

    _evaluate() {
      const st = this.state;
      if (this._stopped || st.done || st.pending) return;
      const step = this.steps[st.i];
      if (!step) return;
      // An afterPageChange step is armed by the first navigation after the
      // previous step ended, and only then does its timer start — "moved on to
      // another page, gave them a minute there". Counting from the previous
      // close instead would let a long read on the old page consume the whole
      // delay, so the popup would land the instant the new page opened.
      // Arming survives further navigation: the clock keeps running, so
      // clicking through pages quickly can't postpone it forever.
      if (!st.armed) {
        if (_seqPath() === st.path) return;
        st.armed = true;
        st.due = st.t + step.after;
        this._save();
      }
      if (st.t < st.due) return;

      const inst = registry[step.popup];
      if (!inst) {
        // The popup may simply live on another page — keep waiting rather than
        // skipping the step. Warn once so a typo is still visible.
        if (!this._warned[step.popup]) {
          this._warned[step.popup] = true;
          console.warn(`[digi2.popups] sequence step "${step.popup}" is not created on this page — waiting.`);
        }
        return;
      }

      // Already dismissed for real (its cookie outlives this visit): skip the
      // step rather than re-opening something the visitor closed for good.
      if (inst.wasSeen()) {
        _log('sequence step already seen → ' + step.popup);
        this._advance();
        return;
      }

      // Not for this visitor's traffic. Unlike a missing popup — which may
      // simply live on another page and is worth waiting for — a campaign
      // mismatch cannot resolve during the visit, so waiting would park the
      // whole chain here forever and every later step with it. Skip on.
      if (typeof inst._isTrafficAllowed === 'function' && !inst._isTrafficAllowed()) {
        _log('sequence step not for this traffic → ' + step.popup);
        this._advance();
        return;
      }

      // Something else is already on screen — a form the visitor opened, a
      // popup another trigger fired. A scheduled step is the least urgent
      // thing on the page: it waits for the screen rather than landing on top
      // of what someone is reading. Two stacked modals also read as broken:
      // closing the top one leaves the other, and it looks like the close
      // button did nothing.
      var busy = _visiblePopupOtherThan(inst);
      if (busy) {
        _log('sequence step waiting — "' + busy.name + '" is open');
        return;                                    // try again next tick
      }
      if (_lightboxOpen()) {
        _log('sequence step waiting — the lightbox is open');
        return;
      }
      if (_foreignModal()) {
        _log('sequence step waiting — another modal is on screen');
        return;
      }

      const off = inst._onCloseInternal(() => this._stepClosed());
      // Scheduled, and the sequence runs its own clock: if the screen is busy it
      // retries on the next tick, so it must not also park a pending show.
      inst.show({ auto: true, park: false });
      if (!inst.isVisible) {
        // Vetoed (canShow, schedule, URL filter) — undo and retry next tick.
        off();
        return;
      }
      this._offClose = off;
      inst._openedBySequence = true;
      st.pending = true;
      st.shownPath = _seqPath();   // where it was open, for the navigate-away case
      this._save();
      _log('sequence opened → ' + step.popup, { step: st.i, at: Math.round(st.t) + 's' });
    }

    _stepClosed() {
      if (this._offClose) { this._offClose(); this._offClose = null; }
      if (!this.state.pending) return;
      this._advance();
    }

    // ---- Clock --------------------------------------------------------------

    _tick() {
      if (this._stopped || this.state.done) return;
      this._timerId = setTimeout(() => {
        const now = Date.now();
        const delta = now - this._lastTickAt;
        this._lastTickAt = now;
        // Count only time the page could actually be seen. The cap stops a
        // throttled timer (background tabs are slowed to ~1/min) from
        // crediting a whole minute in one tick.
        if (!_seqHidden()) this.state.t += Math.min(delta, SEQ_TICK_MS * 2) / 1000;
        this._evaluate();
        this._save();
        this._tick();
      }, SEQ_TICK_MS);
    }

    // ---- Public -------------------------------------------------------------

    /** Snapshot for debugging: which step is next, how long the visit has run. */
    status() {
      if (!this.state) return null;
      const step = this.steps[this.state.i];
      return {
        step: this.state.i,
        popup: step ? step.popup : null,
        elapsed: Math.round(this.state.t),
        dueAt: this.state.due,
        waitingForClose: this.state.pending,
        done: this.state.done,
      };
    }

    /** Stop the chain for this page (state is kept — a reload resumes it). */
    stop() {
      this._stopped = true;
      clearTimeout(this._timerId);
      if (this._cancelStartGate) { this._cancelStartGate(); this._cancelStartGate = null; }
    }

    /** Forget all progress and start the chain from step one. */
    reset() {
      try { sessionStorage.removeItem(this.storageKey); } catch (e) { /* ignore */ }
      this.state = this._freshState();
      this._save();
    }
  }

  window.digi2.popups = {
    create(name, options = {}) {
      if (registry[name]) {
        console.warn(`[digi2.popups] "${name}" already exists. Destroy it first or use a different name.`);
        return registry[name];
      }
      const instance = new PopupManager(name, options);
      registry[name] = instance;
      // After registration: the sequence resolves popups by name.
      if (instance.options.sequence) instance._setupSequence();
      return instance;
    },

    get(name) {
      return registry[name];
    },

    destroy(name) {
      const instance = registry[name];
      if (instance) {
        instance.destroy();
        delete registry[name];
      }
    },

    list() {
      return Object.keys(registry);
    },

    /**
     * Is something modal on screen right now? Any popup of ours (also one
     * still fading out), an open lightbox, the cookie consent banner, an
     * element marked [d2-popups-modal] / [data-d2-popups-modal] or a visible
     * [aria-modal="true"]. The question automatic popups ask before opening;
     * a site's own popup script asks it instead of keeping a selector list.
     * @returns {boolean}
     */
    isScreenBusy() {
      return _screenBusy();
    },

    /**
     * Chain popups across a whole visit: each step opens N seconds after the
     * previous one was closed, counting only time the tab was visible, and
     * surviving navigation between pages.
     *
     *   digi2.popups.sequence([
     *     { popup: 'welcome', after: 4 },
     *     { popup: 'oferta',  after: 60, afterPageChange: true },
     *   ])
     *
     * @param {Array} steps — { popup, after (seconds), afterPageChange? }
     * @param {Object} [options] — { storageKey, startOn }. startOn holds the
     *   chain's clock until that milestone arrives (see _openWhen).
     * @param {Object} [options] — { storageKey } for a second, independent chain
     */
    sequence(steps, options) {
      return new D2PopupSequence(steps, options);
    },

    /**
     * Show a popup by name.
     * @param {string} name
     */
    show(name) {
      const instance = registry[name];
      if (!instance) {
        console.warn(`[digi2.popups] "${name}" not found. Create it first.`);
        return;
      }
      instance.show();
    },

    /**
     * Close a popup by name.
     * @param {string} name
     * @param {boolean} setCookie — set dismissal cookie (default: true)
     */
    close(name, setCookie) {
      const instance = registry[name];
      if (!instance) {
        console.warn(`[digi2.popups] "${name}" not found.`);
        return;
      }
      if (setCookie !== false) instance._setCookie();
      instance.hide();
    },
  };

  // ---------------------------------------------------------------------------
  // Global delegated listener for d2-show-popup="popupName"
  // One listener for all popups — clicks anywhere on the page are caught here.
  // Only triggers if the matching instance has dataTagTrigger: true (default).
  // The attribute itself supports the responsive `name;name@max` syntax via
  // attr(), so different popups can be wired to the same trigger element per
  // breakpoint. Both d2-show-popup and data-d2-show-popup are recognised.
  //
  // Optional delay: add d2-show-popup-delay (or data-d2-show-popup-delay) in
  // seconds to open the popup N seconds after the click instead of instantly:
  //   <button d2-show-popup="lead" d2-show-popup-delay="50">Download</button>
  // ---------------------------------------------------------------------------
  document.addEventListener('click', function (e) {
    var trigger = e.target.closest('[d2-show-popup], [data-d2-show-popup]');
    if (!trigger) return;

    var name = attr(trigger, 'd2-show-popup') || trigger.getAttribute('data-d2-show-popup');
    if (!name) return;
    var instance = registry[name];
    if (!instance || !instance.options.dataTagTrigger) return;

    e.preventDefault();

    var delayRaw = attr(trigger, 'd2-show-popup-delay');
    if (delayRaw == null) delayRaw = trigger.getAttribute('data-d2-show-popup-delay');
    var delay = parseFloat(delayRaw);

    if (!isNaN(delay) && delay > 0) {
      _log('data-tag trigger clicked → ' + name + ' (delay ' + delay + 's)', trigger);
      setTimeout(function () { instance.show(); }, delay * 1000);
    } else {
      _log('data-tag trigger clicked → ' + name, trigger);
      instance.show();
    }
  });

  // When the active responsive bucket changes, refresh resolved option
  // strings on every popup. If one is currently visible, re-apply the `in`
  // styles so its resting transition target picks up the new bucket's values
  // (so the next hide animates correctly).
  // A popup that stepped aside for the lightbox opens once the gallery closes.
  // Without the loader's event bus there is no lightbox:close; the parked popup
  // then waits for the next popup close instead.
  if (window.digi2 && typeof window.digi2.on === 'function') {
    window.digi2.on('lightbox:close', _resumeParkedPopup);
  }

  if (window.digi2 && typeof window.digi2.on === 'function') {
    window.digi2.on('responsive:change', function () {
      Object.keys(registry).forEach(function (k) {
        var inst = registry[k];
        if (!inst || !inst.popupElement) return;
        inst._refreshResponsiveOpts();
        if (inst.isVisible && !inst._animating) {
          var anim = inst._getAnimation();
          if (anim !== ANIMATIONS.none) {
            applyStyles(inst.popupElement, anim.in());
          }
        }
      });
    });
  }
})();
