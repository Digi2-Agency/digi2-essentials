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
 *   the fixed/sticky header: [d2-scroll-header], header or .w-nav).
 *
 * Starts by itself when the page has [d2-scroll] or [d2-scroll-top] (DOM ready).
 * Call digi2.scroll.init(options) for other options — before or after that is fine.
 *
 * On Webflow: clicks on <a href="#…" d2-scroll> are taken in the capture phase
 * and kept away from Webflow's own anchor scroll (one click = one scroll);
 * the hash goes to the URL like Webflow does (`updateHash: false` to skip).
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

  // An <a> whose href has a hash: Webflow's own "click.wf-scroll" handler
  // (jQuery, delegated on document, bubble phase) would scroll it too — to the
  // section top, a tick later, so it wins over ours.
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

  function onLinkClick(e) {
    var link = e.target && e.target.closest ? e.target.closest(_options.selector) : null;
    if (!link) return;

    var target = attr(link, 'd2-scroll');
    if (!target) return;

    var el = resolveTarget(target);
    if (!el) {
      // Leave the click alone: the href (or Webflow) still works.
      _log('target not found: ' + target);
      return;
    }

    e.preventDefault();
    if (isHashLink(link)) {
      // Capture phase on document: stopping here keeps the click away from
      // Webflow's bubble-phase handler, so one click = one scroll (ours).
      e.stopPropagation();
      if (_options.updateHash) {
        pushHash(target.charAt(0) === '#' ? target : (el.id ? '#' + el.id : ''));
      }
    }
    scrollToEl(el, target, link);
  }

  function attachListeners() {
    if (_listening) return;
    _listening = true;

    // Click handlers on scroll links — capture phase, ahead of Webflow
    document.addEventListener('click', onLinkClick, true);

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
  function headerHeight() {
    var els = document.querySelectorAll('[d2-scroll-header], [data-d2-scroll-header], header, .w-nav');
    for (var i = 0; i < els.length; i++) {
      var pos = window.getComputedStyle ? window.getComputedStyle(els[i]).position : '';
      if (pos === 'fixed' || pos === 'sticky') return els[i].getBoundingClientRect().height || 0;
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

  // Offset: d2-scroll-offset on the link → on the target → `offset` option.
  function resolveOffset(el, link) {
    var o = parseOffset(link && attr(link, 'd2-scroll-offset'));
    if (o === null) o = parseOffset(el && attr(el, 'd2-scroll-offset'));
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
    if (!document.querySelector(DEFAULTS.selector) && !document.querySelector(DEFAULTS.scrollTopSelector)) return;
    _log('auto-init');
    window.digi2.scroll.init();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoInit);
  } else {
    autoInit();
  }
})();
