/**
 * digi2 — Cookies Module
 * Loaded automatically by digi2-loader.js when d2-cookies is present.
 *
 * API:
 *   window.digi2.cookies.set(name, value, options)
 *   window.digi2.cookies.get(name)
 *   window.digi2.cookies.getAll()
 *   window.digi2.cookies.has(name)
 *   window.digi2.cookies.remove(name, options)
 *
 * Options for set():
 *   days:     7              — expiration in days (default: session cookie)
 *   path:     '/'            — cookie path (default: '/')
 *   domain:   '.example.com' — cookie domain (default: current)
 *   secure:   true           — HTTPS only (default since v1.13: true on https pages;
 *                              pass false to turn it off)
 *   sameSite: 'Lax'          — Lax | Strict | None (default: 'Lax'; None forces secure)
 *
 * v1.13 (audit 2026-12-09): path, domain and sameSite are checked before they
 * reach document.cookie — a value with ';' or a space could add attributes,
 * and a domain the page is not on is dropped by the browser anyway. A bad
 * value logs a warning and falls back to the default (path '/', current host,
 * Lax). Reading never throws on a stray '%'.
 */
(function () {
  'use strict';

  window.digi2 = window.digi2 || {};

  function _log(action, data) {
    if (window.digi2.log) window.digi2.log('cookies', action, data);
  }

  function _decode(v) {
    try { return decodeURIComponent(v); } catch (e) { return v; }
  }

  function _path(p) {
    if (p == null || p === '') return '/';
    if (/^\/[^;,\s]*$/.test(String(p))) return String(p);
    console.warn('[digi2.cookies] path "' + p + '" ignored — use a path like /shop');
    return '/';
  }

  // The current host or one of its parents ('.example.com', 'example.com').
  function _domain(d) {
    if (d == null || d === '') return null;
    var v = String(d).toLowerCase();
    var bare = v.charAt(0) === '.' ? v.slice(1) : v;
    var host = String((window.location && window.location.hostname) || '').toLowerCase();
    if (/^[a-z0-9.-]+$/.test(bare) && bare.indexOf('.') > 0 &&
        (host === bare || host.slice(-(bare.length + 1)) === '.' + bare)) return v;
    console.warn('[digi2.cookies] domain "' + d + '" ignored — not this site (' + host + ')');
    return null;
  }

  function _sameSite(v) {
    var m = String(v || 'Lax').toLowerCase();
    if (m === 'strict') return 'Strict';
    if (m === 'none') return 'None';
    if (m !== 'lax') console.warn('[digi2.cookies] sameSite "' + v + '" ignored — Lax | Strict | None');
    return 'Lax';
  }

  window.digi2.cookies = {

    /**
     * Set a cookie.
     * @param {string} name
     * @param {string} value
     * @param {object} options
     */
    set: function (name, value, options) {
      _log('set → ' + name, { value: value, options: options });
      options = options || {};
      var parts = [
        encodeURIComponent(name) + '=' + encodeURIComponent(value),
      ];

      if (options.days && isFinite(Number(options.days))) {
        var date = new Date();
        date.setTime(date.getTime() + options.days * 24 * 60 * 60 * 1000);
        parts.push('expires=' + date.toUTCString());
      }

      parts.push('path=' + _path(options.path));

      var domain = _domain(options.domain);
      if (domain) parts.push('domain=' + domain);

      var sameSite = _sameSite(options.sameSite);
      var https = !!(window.location && window.location.protocol === 'https:');
      if (options.secure || (options.secure !== false && https) || sameSite === 'None') {
        parts.push('secure');
      }

      parts.push('SameSite=' + sameSite);

      document.cookie = parts.join(';');
    },

    /**
     * Get a cookie value by name. Returns null if not found.
     * @param {string} name
     * @returns {string|null}
     */
    get: function (name) {
      var match = document.cookie.match(
        new RegExp('(?:^|;\\s*)' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=([^;]*)')
      );
      var val = match ? _decode(match[1]) : null;
      _log('get → ' + name, val);
      return val;
    },

    /**
     * Get all cookies as a key-value object.
     * @returns {object}
     */
    getAll: function () {
      var result = {};
      if (!document.cookie) return result;

      document.cookie.split(';').forEach(function (pair) {
        var parts = pair.split('=');
        var key = _decode(parts[0].trim());
        var val = parts.length > 1 ? _decode(parts.slice(1).join('=')) : '';
        if (key) result[key] = val;
      });

      return result;
    },

    /**
     * Check if a cookie exists.
     * @param {string} name
     * @returns {boolean}
     */
    has: function (name) {
      return this.get(name) !== null;
    },

    /**
     * Remove a cookie by setting it to expired.
     * Pass the same path/domain used when setting it.
     * @param {string} name
     * @param {object} options  — { path, domain }
     */
    remove: function (name, options) {
      _log('remove → ' + name);
      options = options || {};
      // Use max-age=0 AND past expires for maximum browser compatibility
      var path = _path(options.path);
      var parts = [
        encodeURIComponent(name) + '=',
        'expires=Thu, 01 Jan 1970 00:00:00 GMT',
        'max-age=0',
        'path=' + path,
      ];
      var domain = _domain(options.domain);
      if (domain) parts.push('domain=' + domain);
      document.cookie = parts.join(';');
    },
  };
})();
