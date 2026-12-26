/**
 * digi2 — Google Module
 * Loaded automatically by digi2-loader.js when d2-google is present.
 *
 * Handles:
 *   1. Consent Mode V2 — defaults all to 'denied', restores from localStorage
 *   2. GTM injection — loads GTM snippet into <head>
 *   3. Consent manager — API to grant/deny/update consent categories
 *
 * Loader attributes:
 *   d2-gtm="GTM-XXXXXXX"      — your GTM container ID (required)
 *
 * API:
 *   digi2.google.consent.grant('analytics_storage')         Grant a single category
 *   digi2.google.consent.deny('ad_storage')                 Deny a single category
 *   digi2.google.consent.update({ analytics_storage: 'granted', ... })   Bulk update
 *   digi2.google.consent.grantAll()                         Grant everything
 *   digi2.google.consent.denyAll()                          Deny everything
 *   digi2.google.consent.get()                              Get current consent state
 *   digi2.google.consent.reset()                            Clear saved consent (resets to denied)
 *
 * Saved consent is valid 365 days (v1.13): the date sits in
 * localStorage 'consentModeV2:savedAt'; an older choice is removed and the
 * defaults (all denied) apply until the visitor chooses again. The refusal is
 * also sent: consent update, consent:updated and, when something was granted,
 * d2_consent_update with consent_source 'd2-gtm-expired'. A date in the
 * future (wrong clock) counts as no date: the 365 days start now.
 *   digi2.google.dataLayerPush(data)                        Push to dataLayer
 */
(function () {
  'use strict';

  window.digi2 = window.digi2 || {};

  function _log(action, data) {
    if (window.digi2.log) window.digi2.log('google', action, data);
  }

  // ---------------------------------------------------------------------------
  // Config — read GTM ID from digi2._gtmId (set by loader from d2-gtm="...")
  // ---------------------------------------------------------------------------
  // Only a container id in the GTM-XXXX form reaches the script URL — the
  // loader already checks it, this covers the module used on its own.
  var gtmId = window.digi2._gtmId ? String(window.digi2._gtmId).trim().toUpperCase() : null;
  if (gtmId && !/^GTM-[A-Z0-9]{4,12}$/.test(gtmId)) {
    console.warn('[digi2] google: "' + gtmId + '" is not a GTM container id (GTM-XXXX) — GTM not loaded.');
    gtmId = null;
  }

  _log('init', { gtmId: gtmId });

  // ---------------------------------------------------------------------------
  // Consent categories
  // ---------------------------------------------------------------------------
  var STORAGE_KEY = 'consentModeV2';
  // v1.13 (audit 2026-12-09): when the choice was saved, in its own key so
  // the consentModeV2 object other readers pass to gtag stays as it was
  // (the d2-cookies banner, digi2.consent, d2-attribution, d2-ma).
  // { t: ms, h: the consentModeV2 text it belongs to } — a banner that saves
  // consentModeV2 itself changes h, and the date starts again.
  var STAMP_KEY = 'consentModeV2:savedAt';
  var MAX_AGE_DAYS = 365;

  function _stamp(raw) {
    try { localStorage.setItem(STAMP_KEY, JSON.stringify({ t: Date.now(), h: raw })); } catch (e) { /* storage blocked */ }
  }

  var _expired = null;   // the expired choice, until _announceExpiry sends the refusal
  var _announced = false; // once per page: blocked storage keeps the old record

  // The saved choice, or null when there is none or it is older than
  // MAX_AGE_DAYS (then it is removed and the visitor is asked again).
  // 'consentMode' is the key of older banners: the head of some pages reads it
  // when consentModeV2 is missing, so an expired choice would come back.
  function _readSaved() {
    var raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
    if (!raw) return null;
    var stamp = null;
    try { stamp = JSON.parse(localStorage.getItem(STAMP_KEY) || 'null'); } catch (e) { stamp = null; }
    if (!stamp || stamp.h !== raw || !Number(stamp.t) || Number(stamp.t) > Date.now()) {
      _stamp(raw);                       // first sight of this choice, or a date in the future: count from now
    } else if (Date.now() - Number(stamp.t) > MAX_AGE_DAYS * 86400000) {
      _log('saved consent expired', { savedAt: stamp.t });
      try { _expired = JSON.parse(raw); } catch (e) { _expired = null; }
      _expired = _expired && typeof _expired === 'object' ? _expired : {};
      [STORAGE_KEY, STAMP_KEY, 'consentMode'].forEach(function (k) {
        try { localStorage.removeItem(k); } catch (e) { /* storage blocked */ }
      });
      return null;
    }
    var saved = null;
    try { saved = JSON.parse(raw); } catch (e) { return null; }
    if (!saved || typeof saved !== 'object') return null;
    // Every category gets a value: gtag treats a missing one as "not set", not
    // as a refusal, so an empty or incomplete record would let tags through.
    var state = {};
    CONSENT_CATEGORIES.forEach(function (cat) {
      state[cat] = saved[cat] === 'granted' ? 'granted' : 'denied';
    });
    return state;
  }

  var CONSENT_CATEGORIES = [
    'ad_personalization',
    'ad_storage',
    'ad_user_data',
    'analytics_storage',
    'personalization_storage',
    'functionality_storage',
    'security_storage',
  ];

  var DEFAULTS = {};
  CONSENT_CATEGORIES.forEach(function (cat) {
    DEFAULTS[cat] = 'denied';
  });

  // ---------------------------------------------------------------------------
  // 1. dataLayer + gtag setup
  // ---------------------------------------------------------------------------
  window.dataLayer = window.dataLayer || [];

  function gtag() {
    window.dataLayer.push(arguments);
  }

  // Make gtag available globally (GTM expects it)
  if (!window.gtag) window.gtag = gtag;

  // ---------------------------------------------------------------------------
  // 2. Consent Mode V2 — set defaults
  // ---------------------------------------------------------------------------
  var saved = _readSaved();

  if (saved) {
    _log('consent defaults restored from localStorage', saved);
    gtag('consent', 'default', saved);
  } else {
    _log('consent defaults applied (all denied)');
    gtag('consent', 'default', DEFAULTS);
  }

  // An expired choice: the page head may have passed it to gtag already, so a
  // default alone is not enough. Runs before GTM is injected below.
  function _announceExpiry() {
    var old = _expired;
    _expired = null;
    if (!old || _announced) return;
    _announced = true;
    var state = {};
    CONSENT_CATEGORIES.forEach(function (cat) { state[cat] = 'denied'; });
    gtag('consent', 'update', state);
    // Same rule as the d2-cookies banner: an event only when something was on.
    if (['analytics_storage', 'ad_storage', 'personalization_storage'].some(function (k) { return old[k] === 'granted'; })) {
      window.dataLayer.push({
        event: 'd2_consent_update',
        consent_analytics_storage: 'denied',
        consent_ad_storage: 'denied',
        consent_personalization_storage: 'denied',
        consent_source: 'd2-gtm-expired',
      });
    }
    if (window.digi2.emit) window.digi2.emit('consent:updated', state);
  }
  _announceExpiry();

  // ---------------------------------------------------------------------------
  // 3. GTM injection
  // ---------------------------------------------------------------------------
  if (gtmId) {
    (function (w, d, s, l, i) {
      w[l] = w[l] || [];
      w[l].push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
      var f = d.getElementsByTagName(s)[0];
      var j = d.createElement(s);
      var dl = l !== 'dataLayer' ? '&l=' + l : '';
      j.async = true;
      j.src = 'https://www.googletagmanager.com/gtm.js?id=' + i + dl;
      f.parentNode.insertBefore(j, f);
    })(window, document, 'script', 'dataLayer', gtmId);

    // noscript iframe — inject into body when ready
    function injectNoscript() {
      var ns = document.createElement('noscript');
      var iframe = document.createElement('iframe');
      iframe.src = 'https://www.googletagmanager.com/ns.html?id=' + gtmId;
      iframe.height = '0';
      iframe.width = '0';
      iframe.style.display = 'none';
      iframe.style.visibility = 'hidden';
      ns.appendChild(iframe);
      document.body.insertBefore(ns, document.body.firstChild);
    }

    if (document.body) {
      injectNoscript();
    } else {
      document.addEventListener('DOMContentLoaded', injectNoscript);
    }
  } else {
    console.warn('[digi2.google] No d2-gtm attribute found on loader script. GTM not injected.');
  }

  // ---------------------------------------------------------------------------
  // 4. Consent manager — public API
  // ---------------------------------------------------------------------------
  function getCurrentConsent() {
    var saved = _readSaved();
    _announceExpiry();                   // the choice may expire while the page is open
    if (saved) return saved;

    // Return a copy of defaults
    var state = {};
    CONSENT_CATEGORIES.forEach(function (cat) {
      state[cat] = 'denied';
    });
    return state;
  }

  function saveAndUpdate(consentState) {
    _log('consent update', consentState);

    // Persist. Storage blocked (Safari private mode, full quota) must not stop
    // the gtag update below: the visitor's choice still applies on this page.
    try {
      var raw = JSON.stringify(consentState);
      localStorage.setItem(STORAGE_KEY, raw);
      _stamp(raw);
    } catch (e) { _log('consent not saved', e); }

    // Push update to GTM
    gtag('consent', 'update', consentState);

    // Emit event
    if (window.digi2.emit) {
      window.digi2.emit('consent:updated', consentState);
    }
  }

  window.digi2.google = {
    consent: {
      /**
       * Get current consent state.
       * @returns {object} { ad_storage: 'granted'|'denied', ... }
       */
      get: function () {
        return getCurrentConsent();
      },

      /**
       * Grant a single consent category.
       * @param {string} category
       */
      grant: function (category) {
        var state = getCurrentConsent();
        state[category] = 'granted';
        saveAndUpdate(state);
      },

      /**
       * Deny a single consent category.
       * @param {string} category
       */
      deny: function (category) {
        var state = getCurrentConsent();
        state[category] = 'denied';
        saveAndUpdate(state);
      },

      /**
       * Bulk update consent.
       * @param {object} updates  { analytics_storage: 'granted', ad_storage: 'denied', ... }
       */
      update: function (updates) {
        var state = getCurrentConsent();
        for (var key in updates) {
          if (updates.hasOwnProperty(key)) {
            state[key] = updates[key];
          }
        }
        saveAndUpdate(state);
      },

      /**
       * Grant all consent categories.
       */
      grantAll: function () {
        var state = {};
        CONSENT_CATEGORIES.forEach(function (cat) {
          state[cat] = 'granted';
        });
        saveAndUpdate(state);
      },

      /**
       * Deny all consent categories.
       */
      denyAll: function () {
        var state = {};
        CONSENT_CATEGORIES.forEach(function (cat) {
          state[cat] = 'denied';
        });
        saveAndUpdate(state);
      },

      /**
       * Reset — clear saved consent, reverts to denied on next page load.
       */
      reset: function () {
        try { localStorage.removeItem(STORAGE_KEY); localStorage.removeItem(STAMP_KEY); } catch (e) { /* storage blocked */ }
        var state = {};
        CONSENT_CATEGORIES.forEach(function (cat) {
          state[cat] = 'denied';
        });
        gtag('consent', 'update', state);
        if (window.digi2.emit) {
          window.digi2.emit('consent:updated', state);
        }
      },

      /**
       * List all consent category names.
       * @returns {string[]}
       */
      categories: function () {
        return CONSENT_CATEGORIES.slice();
      },
    },

    /**
     * Push data to the dataLayer.
     * @param {object} data
     */
    dataLayerPush: function (data) {
      window.dataLayer.push(data);
    },

    /**
     * Get the GTM container ID (or null if not set).
     */
    getGtmId: function () {
      return gtmId;
    },
  };
})();
