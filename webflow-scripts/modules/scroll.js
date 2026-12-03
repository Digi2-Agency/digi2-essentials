/**
 * digi2 — Scroll Module
 * Loaded automatically by digi2-loader.js when d2-scroll is present.
 *
 * Smooth scroll to anchors, scroll spy for nav highlights, scroll-to-top button.
 *
 * Webflow setup:
 *   <a d2-scroll="#features">Features</a>
 *   <a d2-scroll="#pricing">Pricing</a>
 *   <button d2-scroll-top>↑</button>
 *
 *   Land the target in the middle of the screen (opt-in, default is 'start'):
 *   <a d2-scroll="#native" d2-scroll-block="center">Native speaker</a>
 *   <section id="native" d2-scroll-block="center">…</section>
 *   The link's d2-scroll-block wins over the target's, the target's over the
 *   `block` option. 'center' = middle of the area visible under `offset`; a
 *   target that does not fit there falls back to 'start'. With
 *   prefers-reduced-motion a 'center' scroll jumps, no animation.
 *
 *   Offset per link or target: d2-scroll-offset="100" (px) or "auto" (height of
 *   the fixed/sticky header: [d2-scroll-header], header or .w-nav, else the
 *   fixed/sticky element covering the top edge of the screen).
 *
 * Whole-page mode — one flag, every same-page anchor link is handled:
 *   <body d2-scroll-anchors="center" d2-scroll-offset="auto">
 *   (or the same attributes on the loader <script> / a <digi2-module>).
 *   Takes <a href="#id"> and <a href="/this-page#id"> when the target exists.
 *   Skips href="#", d2-scroll-ignore, data-cal-link, Webflow tabs
 *   (.w-tab-link, [data-w-tab]), target="_blank", modifier/middle clicks.
 *   The flag's value / its d2-scroll-offset are the page defaults for block
 *   and offset; d2-scroll-block / d2-scroll-offset on a link or target win.
 *
 * Starts by itself when the page has [d2-scroll], [d2-scroll-top] or
 * [d2-scroll-anchors] (DOM ready).
 * Call digi2.scroll.init(options) for other options — before or after that is fine.
 *
 * On Webflow: Webflow's own anchor scroll (jQuery "click.wf-scroll" on document)
 * is wrapped so it skips clicks on d2-scroll links — one click = one scroll.
 * The click event itself is never stopped: listeners on the link, on document,
 * GTM, all still get it. The hash goes to the URL like Webflow does
 * (`updateHash: false` to skip).
 *
 * API:
 *   digi2.scroll.init(options)
 *   digi2.scroll.to('#section')           — smooth scroll to selector
 *   digi2.scroll.to(element)              — smooth scroll to element
 *   digi2.scroll.to('#s', { block: 'center' }) — target in the middle of the screen
 *   digi2.scroll.toTop()                  — scroll to top
 *   digi2.scroll.getActive()              — current active section id
 *   digi2.scroll.refresh()                — re-scan links and sections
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

  function _log(action, data) {
    if (window.digi2.log) window.digi2.log('scroll', action, data);
  }

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------
  var _options = {};          // filled from DEFAULTS below, so to() works before init()
  var _initialized = false;
  var _listening = false;
  var _links = [];
  var _sections = [];
  var _scrollTopBtn = null;
  var _activeId = null;
  var _ticking = false;

  var DEFAULTS = {
    selector: '[d2-scroll]',
    scrollTopSelector: '[d2-scroll-top]',
    offset: 80,                       // px offset from top (for fixed headers), or 'auto' = fixed header height
    speed: 800,                       // ms scroll duration
    block: 'start',                   // 'start' (top - offset) | 'center' (middle of the screen)
    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    activeClass: 'd2-scroll-active',
    scrollTopShow: 300,               // px from top to show scroll-to-top button
    scrollTopClass: 'd2-scroll-top-visible',
    spyThreshold: 0.3,               // how far into viewport to trigger active
    updateHash: true,                 // <a href="#…"> link: pushState the hash, like Webflow does
    onChange: null,                    // callback(sectionId)
  };
  _options = Object.assign({}, DEFAULTS);

  // ---------------------------------------------------------------------------
  // Smooth scroll implementation
  // ---------------------------------------------------------------------------
  function smoothScrollTo(targetY, duration) {
    var startY = window.scrollY;
    var diff = targetY - startY;
    var startTime = null;

    function easeOutCubic(t) {
      return 1 - Math.pow(1 - t, 3);
    }

    function step(timestamp) {
      if (!startTime) startTime = timestamp;
      var elapsed = timestamp - startTime;
      var progress = Math.min(elapsed / duration, 1);
      var easedProgress = easeOutCubic(progress);

      window.scrollTo(0, startY + diff * easedProgress);

      if (progress < 1) {
        requestAnimationFrame(step);
      }
    }

    requestAnimationFrame(step);
  }

  // ---------------------------------------------------------------------------
  // Core
  // ---------------------------------------------------------------------------

  function scanLinks() {
    _links = Array.from(document.querySelectorAll(_options.selector));
    _sections = [];
    var seen = {};

    _links.forEach(function (link) {
      var target = attr(link, 'd2-scroll');
      if (target && target.charAt(0) === '#' && !seen[target]) {
        var section = document.querySelector(target);
        if (section) {
          _sections.push({ id: target.slice(1), el: section });
          seen[target] = true;
        }
      }
    });

    _scrollTopBtn = document.querySelector(_options.scrollTopSelector);

    _log('scanned', { links: _links.length, sections: _sections.length, scrollTopBtn: !!_scrollTopBtn });
  }

  // An <a> whose href has a hash: Webflow would push it to the URL.
  function isHashLink(link) {
    if (!link || !link.tagName || link.tagName.toUpperCase() !== 'A') return false;
    var href = link.getAttribute('href') || '';
    return href.indexOf('#') !== -1;
  }

  function pushHash(hash) {
    try {
      if (!hash || hash.charAt(0) !== '#' || window.location.hash === hash) return;
      if (window.history && window.history.pushState) window.history.pushState({ hash: hash }, '', hash);
    } catch (err) { /* sandboxed iframe, file: — the scroll still happens */ }
  }

  // The d2-scroll link this click belongs to, with a target that exists —
  // or null (then neither we nor the Webflow wrapper touch the click).
  function ownedClick(node, e) {
    var link = node && node.closest ? node.closest(_options.selector) : null;
    if (!link) return anchorClick(node, e);
    var target = attr(link, 'd2-scroll');
    if (!target) return null;
    var el = resolveTarget(target);
    if (!el) return null;
    return { link: link, target: target, el: el };
  }

  // ---------------------------------------------------------------------------
  // Whole-page mode: [d2-scroll-anchors] anywhere (body, loader script,
  // <digi2-module>) — every same-page anchor link is ours.
  // ---------------------------------------------------------------------------
  var ANCHOR_SKIP = '[d2-scroll-ignore], [data-d2-scroll-ignore], [data-cal-link], .w-tab-link, [data-w-tab]';

  function pageFlag() {
    return document.querySelector('[d2-scroll-anchors], [data-d2-scroll-anchors]');
  }

  function samePage(link) {
    var loc = window.location;
    // Resolved by the browser: <a href="/path#id"> on /path counts, /other#id not.
    if (link.host == null || link.pathname == null) return true;
    var path = function (p) { return String(p || '/').replace(/\/+$/, '') || '/'; };
    return link.host === loc.host && path(link.pathname) === path(loc.pathname);
  }

  function anchorClick(node, e) {
    if (!pageFlag()) return null;
    var link = node && node.closest ? node.closest('a[href]') : null;
    if (!link) return null;
    if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (e.button && e.button !== 0))) return null;
    if (link.closest(ANCHOR_SKIP) || link.closest(_options.scrollTopSelector)) return null;
    var tgt = (link.getAttribute('target') || '').toLowerCase();
    if (tgt && tgt !== '_self' && tgt !== '_top' && tgt !== '_parent') return null;
    var href = link.getAttribute('href') || '';
    var at = href.indexOf('#');
    if (at === -1) return null;
    var id = href.slice(at + 1);
    if (!id) return null;                               // href="#" — empty link
    if (at > 0 && !samePage(link)) return null;         // another page: let it navigate
    try { id = decodeURIComponent(id); } catch (err) { /* keep raw */ }
    var el = document.getElementById(id);
    if (!el) return null;
    return { link: link, target: '#' + id, el: el, anchor: true };
  }

  // Page defaults from the flag element: its value = block, its
  // d2-scroll-offset = offset. null when not set.
  function pageBlock() {
    var f = pageFlag();
    return f ? normBlock(attr(f, 'd2-scroll-anchors') || attr(f, 'data-d2-scroll-anchors')) : null;
  }

  function pageOffset() {
    var f = pageFlag();
    return f ? parseOffset(attr(f, 'd2-scroll-offset') || attr(f, 'data-d2-scroll-offset')) : null;
  }

  function onLinkClick(e) {
    var hit = ownedClick(e.target, e);
    if (!hit) {
      // Leave the click alone: the href (or Webflow) still works.
      var link = e.target && e.target.closest ? e.target.closest(_options.selector) : null;
      if (link) _log('target not found: ' + attr(link, 'd2-scroll'));
      return;
    }

    // No stopPropagation: listeners on the link, on document and GTM must
    // still get the click. Webflow's scroll is skipped by tameWebflow().
    e.preventDefault();
    if (isHashLink(hit.link) && _options.updateHash) {
      pushHash(hit.target.charAt(0) === '#' ? hit.target : (hit.el.id ? '#' + hit.el.id : ''));
    }
    scrollToEl(hit.el, hit.target, hit.link);
  }

  // Webflow's anchor scroll: webflow.js binds jQuery(document).on(
  // 'click.wf-scroll', 'a[href*="#"]…', handler). It ignores defaultPrevented
  // and scrolls to the section top a tick later, so it would beat ours. Swap
  // each handler in that namespace for a wrapper that skips clicks we own and
  // calls the original for every other anchor. Without jQuery: nothing to do.
  function tameWebflow() {
    var $ = window.jQuery;
    if (!$ || typeof $._data !== 'function') return 0;
    var events = $._data(document, 'events');
    var list = events && events.click;
    if (!list || !list.length) return 0;

    var found = [];
    var fresh = 0;
    for (var i = 0; i < list.length; i++) {
      var h = list[i];
      if (!h || (' ' + (h.namespace || '').split('.').join(' ') + ' ').indexOf(' wf-scroll ') === -1) continue;
      var wrappedAlready = !!(h.handler && h.handler.__d2Orig);
      if (!wrappedAlready) fresh++;
      found.push({ selector: h.selector, orig: wrappedAlready ? h.handler.__d2Orig : h.handler });
    }
    if (!fresh) return 0;

    $(document).off('click.wf-scroll');
    found.forEach(function (f) {
      var wrapped = function (e) {
        if (ownedClick(e && e.target, e)) return undefined;
        return f.orig.apply(this, arguments);
      };
      wrapped.__d2Orig = f.orig;
      if (f.selector) $(document).on('click.wf-scroll', f.selector, wrapped);
      else $(document).on('click.wf-scroll', wrapped);
    });
    _log('webflow anchor scroll wrapped', { handlers: found.length });
    return found.length;
  }

  function attachListeners() {
    if (_listening) return;
    _listening = true;

    // Click handlers on scroll links — bubble phase, the click is not stopped
    document.addEventListener('click', onLinkClick);

    // webflow.js may bind after us: try now, after Webflow's ready and on load.
    tameWebflow();
    if (window.Webflow && typeof window.Webflow.push === 'function') {
      window.Webflow.push(tameWebflow);
    }
    window.addEventListener('load', tameWebflow);

    // Scroll-to-top button
    document.addEventListener('click', function (e) {
      var btn = e.target.closest(_options.scrollTopSelector);
      if (btn) {
        e.preventDefault();
        scrollToTop();
      }
    });

    // Scroll spy + scroll-to-top visibility
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll(); // initial check
  }

  function onScroll() {
    if (_ticking) return;
    _ticking = true;

    requestAnimationFrame(function () {
      updateSpy();
      updateScrollTopButton();
      _ticking = false;
    });
  }

  function updateSpy() {
    if (_sections.length === 0) return;

    var scrollY = window.scrollY + resolveOffset(null, null) + window.innerHeight * _options.spyThreshold;
    var newActive = null;

    for (var i = _sections.length - 1; i >= 0; i--) {
      var section = _sections[i];
      var top = section.el.getBoundingClientRect().top + window.scrollY;
      if (scrollY >= top) {
        newActive = section.id;
        break;
      }
    }

    if (newActive !== _activeId) {
      _activeId = newActive;

      // Update active classes on links
      _links.forEach(function (link) {
        var target = attr(link, 'd2-scroll');
        if (target === '#' + newActive) {
          link.classList.add(_options.activeClass);
        } else {
          link.classList.remove(_options.activeClass);
        }
      });

      _log('active section → ' + (_activeId || 'none'));

      if (typeof _options.onChange === 'function') {
        _options.onChange(_activeId);
      }
    }
  }

  function updateScrollTopButton() {
    if (!_scrollTopBtn) return;

    if (window.scrollY > _options.scrollTopShow) {
      _scrollTopBtn.classList.add(_options.scrollTopClass);
    } else {
      _scrollTopBtn.classList.remove(_options.scrollTopClass);
    }
  }

  function normBlock(value) {
    var v = value == null ? '' : String(value).trim().toLowerCase();
    return v === 'center' || v === 'start' ? v : null;
  }

  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  // Height of the fixed/sticky header — for offset 'auto'. Same idea as
  // Webflow's own anchor scroll: header, .w-nav, or an element marked
  // d2-scroll-header; only counted while it is position fixed or sticky.
  // Except for d2-scroll-header, pinned elements taller than half the screen
  // (cookie banner #consentsBanner.d2c, modals) are not headers.
  function isPinned(el) {
    var pos = window.getComputedStyle ? window.getComputedStyle(el).position : '';
    return pos === 'fixed' || pos === 'sticky';
  }

  // A pinned element taller than half the screen is an overlay (cookie
  // banner, modal, full-screen menu), not a header: 'auto' skips it.
  function headerSized(el) {
    var h = el.getBoundingClientRect().height || 0;
    return h <= (window.innerHeight || 0) / 2 ? h : -1;
  }

  function headerHeight() {
    var marked = document.querySelector('[d2-scroll-header], [data-d2-scroll-header]');
    if (marked && isPinned(marked)) return marked.getBoundingClientRect().height || 0;
    var els = document.querySelectorAll('header, .w-nav');
    for (var i = 0; i < els.length; i++) {
      if (isPinned(els[i]) && headerSized(els[i]) >= 0) return headerSized(els[i]);
    }
    // Any other nav (<nav class="nav_new">…): the fixed/sticky element covering
    // the top edge of the viewport, in the middle of the screen. Every layer
    // at that point (elementsFromPoint), so an overlay on top does not hide it.
    var x = (window.innerWidth || 0) / 2;
    var stack = typeof document.elementsFromPoint === 'function' ? document.elementsFromPoint(x, 1)
      : typeof document.elementFromPoint === 'function' ? [document.elementFromPoint(x, 1)] : [];
    for (var j = 0; j < (stack || []).length; j++) {
      var node = stack[j];
      while (node && node !== document.body && node !== document.documentElement) {
        if (isPinned(node) && node.getBoundingClientRect().top <= 1) {
          var h = headerSized(node);
          if (h >= 0) return h;
          break;                                          // overlay: next layer
        }
        node = node.parentElement;
      }
    }
    return 0;
  }

  function parseOffset(value) {
    if (value == null || value === '') return null;
    var v = String(value).trim().toLowerCase();
    if (v === 'auto') return headerHeight();
    var n = parseFloat(v);
    return isNaN(n) ? null : n;
  }

  // Offset: d2-scroll-offset on the link → on the target → on the page flag
  // ([d2-scroll-anchors]) → `offset` option.
  function resolveOffset(el, link) {
    var o = parseOffset(link && attr(link, 'd2-scroll-offset'));
    if (o === null) o = parseOffset(el && attr(el, 'd2-scroll-offset'));
    if (o === null) o = pageOffset();
    if (o === null) o = parseOffset(_options.offset);
    return o === null ? 0 : o;
  }

  // Y to scroll to. 'start': element top sits `offset` px below the viewport
  // top (unchanged behaviour). 'center': element middle in the middle of the
  // area visible under the offset (the fixed header); an element that does not
  // fit in that area gets 'start', so its top is never under the header.
  function targetY(el, block, offset) {
    var rect = el.getBoundingClientRect();
    var top = rect.top + window.scrollY;
    if (block === 'center') {
      var room = window.innerHeight - offset;
      if (rect.height < room) return Math.max(0, top - offset - (room - rect.height) / 2);
    }
    return top - offset;
  }

  function resolveTarget(target) {
    if (typeof target !== 'string') return target || null;
    if (target.charAt(0) !== '#') target = '#' + target;
    try {
      return document.querySelector(target);
    } catch (err) {
      return null; // invalid selector
    }
  }

  function scrollToTarget(target, link, opts) {
    var el = resolveTarget(target);
    if (!el) {
      _log('target not found: ' + target);
      return;
    }
    scrollToEl(el, target, link, opts);
  }

  function scrollToEl(el, target, link, opts) {
    var block = normBlock(opts && opts.block)
      || normBlock(link && attr(link, 'd2-scroll-block'))
      || normBlock(attr(el, 'd2-scroll-block'))
      || pageBlock()
      || normBlock(_options.block)
      || 'start';

    var top = targetY(el, block, resolveOffset(el, link));
    if (block === 'center' && reducedMotion()) {
      window.scrollTo(0, top);
    } else {
      smoothScrollTo(top, _options.speed);
    }
    _log('scrollTo → ' + (typeof target === 'string' ? target : 'element') + ' (' + block + ')');
  }

  function scrollToTop() {
    smoothScrollTo(0, _options.speed);
    _log('scrollToTop');
  }

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------
  window.digi2.scroll = {
    init: function (options) {
      // Safe to call again (or after the auto-init): options are replaced,
      // links re-scanned, listeners stay attached once.
      _initialized = true;
      _options = Object.assign({}, DEFAULTS, options || {});
      _log('init', _options);
      scanLinks();
      attachListeners();
    },

    to: function (target, opts) {
      scrollToTarget(target, null, opts);
    },

    toTop: function () {
      scrollToTop();
    },

    getActive: function () {
      return _activeId;
    },

    refresh: function () {
      scanLinks();
      _log('refreshed');
    },
  };

  // ---------------------------------------------------------------------------
  // Auto-init: the loader only loads this file. With [d2-scroll] or
  // [d2-scroll-top] on the page the module starts itself with DEFAULTS —
  // unless the page already called digi2.scroll.init(options) itself.
  // ---------------------------------------------------------------------------
  function autoInit() {
    if (_initialized) return;
    if (!document.querySelector(DEFAULTS.selector) && !document.querySelector(DEFAULTS.scrollTopSelector)
      && !pageFlag()) return;
    _log('auto-init');
    window.digi2.scroll.init();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoInit);
  } else {
    autoInit();
  }
})();
