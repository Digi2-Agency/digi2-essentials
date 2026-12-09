/**
 * digi2 — CMS Module
 * Loaded automatically by digi2-loader.js when d2-cms is present.
 *
 * Client-side sort, filter, and progressive reveal ("load more") for
 * Webflow CMS Collection Lists. Operates entirely on items already in
 * the DOM (Webflow renders up to 100 items server-side per list) — no
 * fetch, no extra HTTP requests.
 *
 * NOTE on attributes: this module uses `d2-cms-*` attributes WITHOUT the
 * `data-` prefix (deliberate, per author preference). Browsers handle
 * non-`data-` attributes fine via getAttribute/setAttribute; the only
 * loss is the `element.dataset` shortcut.
 *
 * Webflow setup:
 *   <div d2-cms-list="products" class="w-dyn-items">
 *     <div d2-cms-item>
 *       <h3   d2-cms-field="title">Alpha</h3>
 *       <span d2-cms-field="price" d2-cms-field-type="number">100</span>
 *       <span d2-cms-field="category">shoes</span>
 *     </div>
 *     <div d2-cms-item>
 *       <h3   d2-cms-field="title">Beta</h3>
 *       <span d2-cms-field="price" d2-cms-field-type="number">50</span>
 *       <span d2-cms-field="category">hats,shoes</span>
 *     </div>
 *     …
 *   </div>
 *
 *   Each sortable/filterable field lives on a nested element whose
 *   `d2-cms-field` attribute names the field; its textContent is the
 *   value. Put the element anywhere inside the item; hide it with CSS
 *   if the value shouldn't be rendered.
 *
 *   Optional `d2-cms-field-type="number|text|date"` on the same element
 *   forces the comparator type (useful for numbers that could be parsed
 *   as dates, or text that happens to look numeric). Without it, the
 *   type is auto-detected from the values — text sorts alphabetically
 *   (locale-aware, case-insensitive, asc = A→Z).
 *
 *   <button d2-cms-target="products" d2-cms-sort="price">Price ▼</button>
 *   <button d2-cms-target="products" d2-cms-filter="category:shoes">Shoes</button>
 *   <button d2-cms-target="products|products-grid" d2-cms-filter="category:shoes">Shoes in both views</button>
 *   <button d2-cms-target="products" d2-cms-load-more>Load more</button>
 *   <div    d2-cms-target="products" d2-cms-empty>No matches.</div>
 *
 *   Facet filter from a native <select> (single-select; empty value = clear):
 *     <select d2-cms-target="products" d2-cms-filter-field="floor">
 *       <option value="">Any floor</option>
 *       <option value="1">1</option><option value="2">2</option>
 *     </select>
 *
 *   Clear all filters (facet + range). d2-cms-clear="all" also clears sort:
 *     <a d2-cms-target="products" d2-cms-clear>Clear filters</a>
 *   Clear only specific field(s) — e.g. reset just the "tag" checkboxes:
 *     <a d2-cms-target="products" d2-cms-clear="tag">Reset tags</a>
 *     <a d2-cms-target="products" d2-cms-clear="tag|floor">Reset tags + floor</a>
 *
 *   Inline field values on the item (instead of a nested [d2-cms-field]):
 *     <div d2-cms-item
 *          d2-cms-field-status="Available"
 *          d2-cms-field-price="1200" d2-cms-field-type-price="number">…</div>
 *
 * API:
 *   digi2.cms.createList('products', { perPage: 12, loadMode: 'scroll', ... })
 *   digi2.cms.create(...)              // alias of createList
 *   digi2.cms.get('products')
 *   digi2.cms.destroy('products')
 *   digi2.cms.list()
 *
 * Instance:
 *   list.sort(field, dir)              // dir: 'asc' | 'desc' | undefined (toggle)
 *   list.clearSort()
 *   list.filter(filters)               // replace { key: [values] } object
 *   list.addFilter(key, value)
 *   list.removeFilter(key, value)
 *   list.clearFilters()
 *   list.loadMore(n)                   // reveal next n (default: perPage)
 *   list.loadAll()
 *   list.reset()
 *   list.refresh()                     // re-scan items (after Webflow re-render)
 *   list.getState()
 *   list.destroy()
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
    if (window.digi2.log) window.digi2.log('cms', action, data);
  }

  // Fire-and-forget bus event. The datalayer module listens to these and maps
  // them onto GA4; a page without it is unaffected.
  function _emitEvent(name, data) {
    try {
      if (window.digi2 && typeof window.digi2.emit === 'function') window.digi2.emit(name, data || {});
    } catch (e) { /* a listener must never break the module */ }
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------
  var TAB_PANEL_SEL = '[d2-tab-instance], [d2-tab-content]';

  /**
   * Is `el` inside an OPEN tabs-module panel? Walks every panel ancestor, so
   * a list nested in tabs-within-tabs only counts as open when the whole
   * chain is. The tabs module writes d2-is-active on panels synchronously
   * (before it emits tabs:change), which makes this readable mid-switch —
   * unlike display/size, which lag behind the close animation.
   *
   * Returns null when the question doesn't apply: no panel ancestor, or the
   * tabs module hasn't stamped anything yet (its script may load after this
   * one, or the panels may be plain Webflow tabs). Callers fall back to
   * measuring the element.
   */
  function _tabPanelOpen(el) {
    if (!el || typeof el.closest !== 'function') return null;
    var panel = el.closest(TAB_PANEL_SEL);
    if (!panel) return null;
    var open = true;
    while (panel) {
      if (!panel.hasAttribute('d2-is-active')) { open = false; break; }
      var parent = panel.parentElement;
      panel = (parent && typeof parent.closest === 'function') ? parent.closest(TAB_PANEL_SEL) : null;
    }
    if (!open && !document.querySelector('[d2-tab-instance][d2-is-active], [d2-tab-content][d2-is-active]')) {
      return null;   // nothing is flagged anywhere — the flag isn't in play
    }
    return open;
  }

  /**
   * Read sortable/filterable field values (and optional types) from an item.
   * Each nested [d2-cms-field="name"] element contributes one field:
   *   - name  = the attribute VALUE
   *   - value = the element's trimmed textContent
   *   - type  = optional `d2-cms-field-type` attribute ("number" | "text" | "date")
   * If multiple elements share a name, the first one wins.
   *
   * Returns { fields: {name: value}, types: {name: type} }.
   */
  function readItemFields(itemEl) {
    var fields = {};
    var types = {};
    var nested = itemEl.querySelectorAll('[d2-cms-field]');
    for (var i = 0; i < nested.length; i++) {
      var el = nested[i];
      var key = attr(el, 'd2-cms-field');
      if (!key || (key in fields)) continue;
      fields[key] = (el.textContent || '').trim();
      var t = attr(el, 'd2-cms-field-type');
      if (t) types[key] = normalizeType(t);
    }
    // Inline attribute fields on the item element itself:
    //   d2-cms-field-<name>="value"        → same as <span d2-cms-field="<name>">value</span>
    //   d2-cms-field-type-<name>="number"  → optional type for that inline field
    // Handy when you don't want an extra hidden element per field. Nested
    // [d2-cms-field] elements take precedence if the same name appears twice.
    if (itemEl.attributes) {
      var PFX = 'd2-cms-field-';
      for (var a = 0; a < itemEl.attributes.length; a++) {
        var an = itemEl.attributes[a].name;               // DOM lowercases attr names
        if (an.indexOf(PFX) !== 0) continue;
        var suffix = an.slice(PFX.length);
        // `d2-cms-field-type-<name>="number"` declares a field's value type and
        // is reserved. A bare `d2-cms-field-type` is NOT reserved — it is a real
        // field literally named "type" (e.g. property type "Apartamenty"/"Lokale"),
        // so only the `type-` form is skipped here.
        if (!suffix || suffix.indexOf('type-') === 0) continue; // reserved: type-<name>
        if (suffix in fields) continue;                   // nested element wins
        fields[suffix] = String(itemEl.attributes[a].value || '').trim();
        var it = itemEl.getAttribute(PFX + 'type-' + suffix);
        if (it) types[suffix] = normalizeType(it);
      }
    }
    return { fields: fields, types: types };
  }

  function normalizeType(t) {
    if (!t) return null;
    t = String(t).toLowerCase().trim();
    if (t === 'text' || t === 'string' || t === 'str') return 'string';
    if (t === 'number' || t === 'num' || t === 'int' || t === 'float') return 'number';
    if (t === 'date' || t === 'datetime' || t === 'time') return 'date';
    return null;
  }

  /**
   * Loose number parse: strips currency symbols, whitespace and non-numeric
   * decoration so values like "660 000 zł", "$1,250.50" or "€1.250,50" are
   * still sortable as numbers. Returns NaN if no digits found.
   */
  // ---------------------------------------------------------------------------
  // Label templates: language + plural
  //
  // Webflow Localization translates text, not custom attributes — so one
  // d2-cms-apply-count would speak Polish on the /en page. And "Pokaż 1
  // wyników" is wrong in any case. Both are solved by suffixes on the same
  // attribute, resolved most-specific first:
  //
  //   d2-cms-apply-count-en-one → d2-cms-apply-count-en
  //   → d2-cms-apply-count-one  → d2-cms-apply-count
  //
  // The language comes from <html lang> (Webflow sets it per locale), falling
  // back to the first URL segment. Plural categories come from Intl.PluralRules,
  // so Polish gets one / few / many and English one / other, without the module
  // knowing a thing about either grammar.
  // ---------------------------------------------------------------------------
  function pageLang() {
    var htmlLang = document.documentElement && document.documentElement.getAttribute('lang');
    var value = String(htmlLang || '').trim().toLowerCase().split('-')[0];
    if (value) return value;
    try {
      var segment = (window.location.pathname || '').split('/').filter(Boolean)[0] || '';
      if (/^[a-z]{2}$/.test(segment)) return segment;
    } catch (e) { /* exotic environments */ }
    return '';
  }

  function pluralCategory(count, lang) {
    try {
      return new Intl.PluralRules(lang || undefined).select(count);
    } catch (e) {
      return count === 1 ? 'one' : 'other';
    }
  }

  /**
   * A template taken from the TEXT of a hidden element, not from an attribute:
   *
   *   <div d2-cms-target="flats" d2-cms-apply-count-text>Pokaż {count} wyników</div>
   *   <div d2-cms-target="flats" d2-cms-apply-count-text="one">Pokaż {count} wynik</div>
   *
   * Webflow Localization translates text, so the /en page gets the English
   * string with no second attribute anywhere. The attribute's value, when set,
   * names the plural category this variant is for.
   */
  /**
   * Where the count label may be written. Normally the button itself — but a
   * button that carries its templates inside (a Text Block per plural form,
   * hidden, sitting next to [d2-cms-apply-label]) would lose them the moment we
   * set its textContent. So in that case we carve out a label span, moving the
   * author's own text and icons into it, and write only there.
   */
  function _labelTargetFor(btn) {
    var isTemplate = function (node) {
      return node.nodeType === 1
        && (node.hasAttribute('d2-cms-apply-count-text') || node.hasAttribute('d2-cms-apply-empty-text'));
    };
    var templates = btn.querySelectorAll('[d2-cms-apply-count-text],[d2-cms-apply-empty-text]');
    if (!templates.length) return btn;   // nothing to protect — write to the button

    var kids = btn.childNodes && btn.childNodes.length != null ? btn.childNodes : (btn.children || []);
    var texts = [];
    var elements = [];
    for (var i = 0; i < kids.length; i++) {
      var node = kids[i];
      if (isTemplate(node)) continue;
      if (node.nodeType === 3) { if (String(node.textContent).trim()) texts.push(node); }
      else if (node.nodeType === 1) elements.push(node);
    }

    // The author's own text sits loose in the button: carve it into a label so
    // the rewrite can't reach the templates. Only TEXT moves — an icon element
    // stays a sibling, or the next rewrite would wipe it along with the words.
    if (texts.length) {
      var label = document.createElement('span');
      label.setAttribute('d2-cms-apply-label', '');
      btn.insertBefore(label, texts[0]);
      for (var t = 0; t < texts.length; t++) label.appendChild(texts[t]);
      return label;
    }

    // Text already wrapped in its own element (a Text Block next to an icon):
    // the one carrying words is the label — an <svg>/<img> icon carries none.
    var textual = [];
    for (var e = 0; e < elements.length; e++) {
      var tag = (elements[e].tagName || '').toUpperCase();
      if (tag === 'SVG' || tag === 'IMG') continue;
      if (String(elements[e].textContent || '').trim()) textual.push(elements[e]);
    }
    if (textual.length === 1) {
      // Mark it, so the next pass takes the fast path and CSS has a hook.
      textual[0].setAttribute('d2-cms-apply-label', '');
      return textual[0];
    }

    var fresh = document.createElement('span');
    fresh.setAttribute('d2-cms-apply-label', '');
    btn.appendChild(fresh);
    return fresh;
  }

  function templateFromText(name, listName, category, scope) {
    // Inside the button first — that is where the author put them, next to
    // [d2-cms-apply-label] — then anywhere on the page targeting this list.
    var nodes = [];
    if (scope && scope.querySelectorAll) {
      nodes = Array.prototype.slice.call(scope.querySelectorAll('[' + name + ']'));
    }
    if (!nodes.length) nodes = _elementsTargeting('[' + name + ']', listName);
    var fallback = null;
    for (var i = 0; i < nodes.length; i++) {
      var cat = (nodes[i].getAttribute(name) || '').trim().toLowerCase();
      var text = (nodes[i].textContent || '').trim();
      if (!text) continue;
      if (cat && category && cat === category) return text;
      if (!cat && fallback === null) fallback = text;
    }
    return fallback;
  }

  function localizedAttr(el, base, count) {
    var lang = pageLang();
    var category = typeof count === 'number' ? pluralCategory(count, lang) : null;
    var names = [];
    if (lang && category) names.push(base + '-' + lang + '-' + category);
    if (lang) names.push(base + '-' + lang);
    if (category) names.push(base + '-' + category);
    names.push(base);

    for (var i = 0; i < names.length; i++) {
      var value = attr(el, names[i]);
      if (value != null && value !== '') return value;
    }
    return null;
  }

  function parseLooseNumber(v) {
    if (v == null || v === '') return NaN;
    var s = String(v).trim();
    // Keep digits, minus, comma and dot; drop everything else (spaces, currency, letters)
    s = s.replace(/[^\d,.\-]/g, '');
    if (!s) return NaN;
    // If both separators exist, assume the LAST one is the decimal and the
    // other is a thousands separator. Otherwise just strip commas.
    var lastDot = s.lastIndexOf('.');
    var lastComma = s.lastIndexOf(',');
    if (lastDot !== -1 && lastComma !== -1) {
      if (lastDot > lastComma) {
        s = s.replace(/,/g, '');            // "1,250.50" → "1250.50"
      } else {
        s = s.replace(/\./g, '').replace(',', '.'); // "1.250,50" → "1250.50"
      }
    } else if (lastComma !== -1) {
      // Only comma — treat as decimal if there's exactly one and ≤2 trailing digits,
      // else treat as thousands separator.
      var parts = s.split(',');
      if (parts.length === 2 && parts[1].length > 0 && parts[1].length <= 2) {
        s = parts[0] + '.' + parts[1];
      } else {
        s = s.replace(/,/g, '');
      }
    }
    var n = parseFloat(s);
    return isNaN(n) ? NaN : n;
  }

  /**
   * Stricter numeric test used for TYPE DETECTION only.
   *
   * parseLooseNumber drops every non-digit, so unit codes come back as bogus
   * decimals ("K1.10" → 1.1, "A/4/12" → 412). Detecting those columns as
   * numbers sorts K1.10 before K1.2, which is never what an author means.
   *
   * A currency or unit SUFFIX is still a number ("660 000 zł", "23.1 m²",
   * "$1,250.50") — only a letter BEFORE the first digit disqualifies, since
   * that's what marks a code rather than a decorated number. Authors can still
   * force either type with d2-cms-sort-type / d2-cms-field-type.
   */
  function looksNumeric(v) {
    if (v == null || v === '') return false;
    var s = String(v).trim();
    var firstDigit = s.search(/\d/);
    if (firstDigit === -1) return false;
    // Whitelist what may precede the digits: whitespace, currency symbols and
    // sign/bracket punctuation. Anything else (any letter, incl. "Ł", "Ø") means
    // it's a code like "K1.10", not a decorated number.
    if (!/^[\s $€£¥₽¢₴+\-(]*$/.test(s.slice(0, firstDigit))) return false;
    return !isNaN(parseLooseNumber(s));
  }

  // Date.parse() is far too liberal — it turns "A - A.M.0.2" into a real
  // timestamp (1 Feb 2000), so a column of apartment codes got sorted as dates:
  // "B.M.0.1" < "A.M.0.2" because 0.1 mapped to January and 0.2 to February.
  // Require a digit-shaped date before trusting Date.parse. Text dates
  // ("4 sierpnia 2026") still work via an explicit d2-cms-field-type="date".
  var DATE_SHAPE = /^\s*(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})(?:[T\s]+\d{1,2}:\d{2}(?::\d{2})?)?\s*(?:Z|[+-]\d{2}:?\d{2})?\s*$/;
  function looksDate(v) {
    var s = String(v).trim();
    if (!DATE_SHAPE.test(s)) return false;
    return !isNaN(Date.parse(s));
  }

  function detectType(values) {
    var nonEmpty = [];
    for (var i = 0; i < values.length && nonEmpty.length < 5; i++) {
      if (values[i] != null && values[i] !== '') nonEmpty.push(values[i]);
    }
    if (!nonEmpty.length) return 'string';

    // Dates first: "2026-08-04" also parses as the number 20260804, so checking
    // numbers first would classify every ISO date column as numeric.
    var allDate = nonEmpty.every(looksDate);
    if (allDate) return 'date';

    var allNumber = nonEmpty.every(looksNumeric);
    if (allNumber) return 'number';

    return 'string';
  }

  function compareValues(a, b, type) {
    var aEmpty = a == null || a === '';
    var bEmpty = b == null || b === '';
    if (aEmpty && bEmpty) return 0;
    if (aEmpty) return 1;   // empties always sort to the end
    if (bEmpty) return -1;

    if (type === 'number') {
      var an = parseLooseNumber(a);
      var bn = parseLooseNumber(b);
      // Unparseable numbers sort to the end (same rule as empty values)
      if (isNaN(an) && isNaN(bn)) return 0;
      if (isNaN(an)) return 1;
      if (isNaN(bn)) return -1;
      return an - bn;
    }
    if (type === 'date') {
      return Date.parse(a) - Date.parse(b);
    }
    return String(a).localeCompare(String(b), undefined, { sensitivity: 'base', numeric: true });
  }

  function parseFilterAttr(raw) {
    // "category:shoes"              → { key: 'category', values: ['shoes'] }
    // "status:Dostępne|Promocyjne"  → { key: 'status',   values: ['Dostępne','Promocyjne'] }
    // "shoes"                       → { key: '_default', values: ['shoes'] }
    // A trigger carrying multiple `|`-separated values acts as a single
    // control: clicking/checking it adds ALL values under the key, clicking
    // again (or unchecking) removes ALL of them. Useful when several taxonomy
    // slugs should behave as one composite filter.
    if (!raw) return null;
    var key, rawVal;
    var idx = raw.indexOf(':');
    if (idx === -1) { key = '_default'; rawVal = raw; }
    else { key = raw.substring(0, idx).trim(); rawVal = raw.substring(idx + 1); }
    var values = rawVal.split('|').map(function (v) { return v.trim(); }).filter(Boolean);
    if (!values.length) return null;
    return { key: key, values: values, value: values[0] };
  }

  // Element-aware filter spec. Webflow binds the WHOLE attribute value to a
  // CMS field, so `d2-cms-filter="investment:{{Name}}"` is not authorable on
  // CMS-generated controls. Two split forms solve it:
  //   d2-cms-filter="investment"  + d2-cms-filter-value="{{Name}}"  (CMS-bound attr)
  //   d2-cms-filter="investment:" + value/data-value on the input   (trailing colon;
  //     picks up the input's own value — Webflow radios carry data-value)
  // The classic "key:value" form keeps working unchanged.
  function filterSpecFor(el) {
    var raw = attr(el, 'd2-cms-filter');
    if (!raw) return null;

    var explicit = attr(el, 'd2-cms-filter-value');
    if (explicit != null && explicit !== '') {
      var key = raw.replace(/:\s*$/, '').trim();
      if (key.indexOf(':') !== -1) return parseFilterAttr(raw);   // full form wins
      return parseFilterAttr(key + ':' + explicit);
    }

    if (/:\s*$/.test(raw)) {
      var k = raw.replace(/:\s*$/, '').trim();
      var v = (el.getAttribute && (el.getAttribute('value') || el.getAttribute('data-value'))) || '';
      if (!k || !v || v === 'on') return null;
      return parseFilterAttr(k + ':' + v);
    }

    return parseFilterAttr(raw);
  }

  // ---------------------------------------------------------------------------
  // CMSList (internal)
  // ---------------------------------------------------------------------------

  // Load-more fetches the next page and inserts its nodes into this one. Only
  // a page of this site (same origin) is fetched: a pagination link pointing
  // elsewhere — edited markup, an injected element — would otherwise put a
  // foreign page's HTML into ours (audit 2026-12-09). null = no next page.
  function _pageOrigin() {
    try { return new URL(window.location.href).origin; } catch (e) { return ''; }
  }

  function _sameOriginUrl(href) {
    try {
      var u = new URL(href, window.location.href);
      if (u.origin !== _pageOrigin()) {
        console.warn('[digi2.cms] pagination link to another site ignored:', u.origin);
        return null;
      }
      return u.toString();
    } catch (e) { return null; }
  }

  class CMSList {
    constructor(name, options) {
      this.name = name;

      this.options = Object.assign({
        listSelector: null,           // CSS selector for the list container
        itemSelector: null,           // CSS selector for items (default: direct children)
        perPage: 12,
        loadMode: 'scroll',           // 'scroll' | 'button' | 'all'
        scrollOffset: 200,            // px (rootMargin) before sentinel triggers load
        defaultSort: null,            // { field, dir }
        defaultFilters: {},           // { key: [values] }
        groupBy: null,                // field name for persistent secondary sort (tiebreaker)
        groupOrder: null,             // array of values defining the group order
        groupPersist: true,           // false → group order is BASE sort only; a user
                                      // sort replaces it entirely (restored on clearSort)
        filterMatchMode: 'AND',       // AND across keys (always OR within a key)
        emptySelector: null,          // element shown when 0 matches
        hiddenClass: null,            // CSS class for hidden items (default: inline display:none)
        hideNativePagination: true,   // hide sibling .w-pagination-wrapper if present
        onChange: null,
        onSort: null,
        onFilter: null,
        onLoadMore: null,
      }, options || {});

      this.listEl = null;
      this.items = [];                // [{ el, fields, _match }]
      this._originalNodes = [];       // snapshot of original DOM order for reset
      this._sentinel = null;
      this._observer = null;
      this._mo = null;                // MutationObserver watching the list for external injections
      this._moTimer = null;           // debounce timer for mutation refreshes
      this._emptyEls = [];            // cached [d2-cms-empty] elements for this list

      this._sort = null;              // { field, dir }
      this._userInitiatedSort = false; // true once the user has clicked a sort button
      this._filters = {};             // { key: Set<value> }
      this._rangeFilters = {};        // { field: { min, max } } — numeric range
      this._excludes = {};            // { key: Set<value> } — hide/show toggle exclusions
      this._visibleCount = 0;

      // Deferred filtering ("apply on click"): when a [d2-cms-apply] button
      // targets this list, filter changes edit the live draft (this._filters /
      // _rangeFilters) and only touch the controls — the list keeps rendering
      // from the committed snapshot below until the user clicks Apply.
      this._deferMode = false;
      this._pendingApply = false;
      this._committedFilters = {};       // { key: Set<value> } — snapshot the DOM renders from
      this._committedRangeFilters = {};  // { field: { min, max } } — snapshot the DOM renders from

      // Webflow server-side pagination bridge: when pagination is enabled on
      // the collection list, only page 1 is in the DOM. We capture the next
      // page URL from .w-pagination-next and fetch subsequent pages on demand.
      this._nextPageUrl = null;
      this._fetchInFlight = null;
      // Populated from .w-page-count ("1 / 5"). When known, loadAll() fires
      // every remaining page in parallel rather than chaining one-at-a-time.
      this._currentPage = null;
      this._totalPages = null;
      this._paginationWrapper = null; // cached .w-pagination-wrapper for re-hiding natives

      this._init();
    }

    // -----------------------------------------------------------------------
    // Lifecycle
    // -----------------------------------------------------------------------
    _init() {
      this.listEl = this._findList();
      if (!this.listEl) {
        console.warn('[digi2.cms] "' + this.name + '" — list element not found.');
        return;
      }

      // Tag list with its name so global click handler can resolve targets
      // Detect auto-named lists via the generated name pattern. _init can't
      // check "was the attr empty?" directly because _autoInitFromDOM already
      // wrote the generated name onto the element before calling createList.
      // The live element keeps the generated name (so in-page selectors work),
      // but *fetched* HTML from ?<list>_page=N still has the attr empty —
      // `_wasAutoNamed` lets the fetch bridge match via [d2-cms-list=""].
      this._wasAutoNamed = /^_auto_/.test(this.name);
      if (!this.listEl.getAttribute('d2-cms-list')) {
        this.listEl.setAttribute('d2-cms-list', this.name);
      }

      this._scanItems();

      // Hide Webflow's native pagination when we're managing the list.
      // If the wrapper contains our custom load-more buttons, keep the wrapper
      // visible and only hide the native controls (prev/next/page count/dots);
      // otherwise hide the whole wrapper.
      if (this.options.hideNativePagination) {
        var sib = this.listEl.parentElement && this.listEl.parentElement.querySelector('.w-pagination-wrapper');
        if (sib) {
          this._paginationWrapper = sib;
          // Capture the next-page URL BEFORE hiding anything so we can paginate
          // via fetch. Webflow's .w-pagination-next href points at ?<list>_page=N.
          var _nextLink = sib.querySelector('.w-pagination-next');
          var _nextHref = _nextLink && _nextLink.getAttribute('href');
          if (_nextHref) {
            this._nextPageUrl = _sameOriginUrl(_nextHref);
          }
          // Also capture total page count ("1 / 5") for parallel loadAll().
          var _pageCount = sib.querySelector('.w-page-count');
          if (_pageCount) {
            var _pcText = (_pageCount.textContent || '').replace(/\s+/g, ' ').trim();
            var _pcMatch = _pcText.match(/(\d+)\s*\/\s*(\d+)/);
            if (_pcMatch) {
              this._currentPage = parseInt(_pcMatch[1], 10);
              this._totalPages = parseInt(_pcMatch[2], 10);
            }
          }
          // If the user arrived with ?<list>_page=N in the URL (e.g. via an
          // accidental click on a Webflow pagination link before our
          // preventDefault had a chance to run), strip that param so a later
          // refresh doesn't pin them to a mid-pagination page. The fetch
          // bridge will load the missing pages once a range slider or the
          // user's load-more button asks for them.
          if (this._currentPage && this._currentPage > 1
              && typeof history !== 'undefined' && history.replaceState) {
            try {
              var _u = new URL(window.location.href);
              var _stripped = false;
              var _keys = [];
              _u.searchParams.forEach(function (_v, k) {
                if (/(^|_|-)page$/i.test(k)) _keys.push(k);
              });
              _keys.forEach(function (k) { _u.searchParams.delete(k); _stripped = true; });
              if (_stripped) history.replaceState(null, '', _u.toString());
            } catch (e) {}
          }
          this._applyPaginationHiding();
        }
      }

      // Apply defaults
      var df = this.options.defaultFilters || {};
      for (var k in df) {
        if (Object.prototype.hasOwnProperty.call(df, k)) {
          var values = Array.isArray(df[k]) ? df[k] : [df[k]];
          this._filters[k] = new Set(values);
        }
      }
      // A [d2-cms-toggle] button carrying d2-cms-toggle-default="hidden" starts
      // with its exclusion applied, so the list loads already hiding those items.
      this._initToggleDefaults();
      // A filter option carrying d2-cms-filter-default seeds its value on load,
      // so the list opens already filtered (e.g. one investment preselected).
      this._initFilterDefaults();
      if (this.options.defaultSort && this.options.defaultSort.field) {
        var dsOrder = this.options.defaultSort.order;
        this._sort = {
          field: this.options.defaultSort.field,
          dir: this.options.defaultSort.dir === 'desc' ? 'desc' : 'asc',
          order: Array.isArray(dsOrder) && dsOrder.length ? dsOrder.slice() : null,
        };
      }

      // If we have a group order but no explicit group field (or the field
      // doesn't actually contain the listed values), auto-detect which field
      // the order values belong to. Handles the common case of writing
      // `d2-cms-sort-by="price"` + `d2-cms-sort-order="dostępne|…"` where the
      // order values are clearly meant for a different field.
      if (this.options.groupOrder && this.options.groupOrder.length) {
        if (!this.options.groupBy || !this._fieldMatchesOrder(this.options.groupBy, this.options.groupOrder)) {
          var detected = this._detectOrderField(this.options.groupOrder);
          if (detected) this.options.groupBy = detected;
        }
      }

      // Same sanity check for the active sort's own `order` (from defaultSort):
      // if the listed values don't belong to the sort field, don't use them as
      // a primary rank — that would produce a no-op tie-sort.
      if (this._sort && this._sort.order && this._sort.order.length
          && !this._fieldMatchesOrder(this._sort.field, this._sort.order)) {
        this._sort.order = null;
      }

      this._visibleCount = this.options.perPage;
      // A [d2-cms-count] input with an initial numeric value seeds the starting
      // visible count; otherwise the input just mirrors perPage on load.
      var countInput = this._buttonsForName('[d2-cms-count]')[0];
      if (countInput) {
        var iv = parseInt(countInput.value, 10);
        if (!isNaN(iv) && iv > 0) this._visibleCount = iv;
      }
      // Deferred filtering: enabled by the presence of a [d2-cms-apply] button
      // targeting this list. Seed the committed snapshot from the seeded
      // defaults so the first paint matches any pre-checked controls.
      this._deferMode = this._buttonsForName('[d2-cms-apply]').length > 0;
      this._commitFilters();

      this._setupSentinel();
      this._cacheEmptyElements();
      this._render();
      this._updateApplyButtons();
      this._setupMutationWatcher();

      // A live count preview must see the whole dataset, so preload the
      // remaining server-pagination pages once, then refresh the button.
      // Without a preview we skip this — Apply pulls the pages itself.
      if (this._deferMode && this._nextPageUrl) {
        if (this._hasCountPreview()) {
          var selfC = this;
          this._ensureAllLoaded().then(function () {
            if (selfC.listEl) selfC._updateApplyButtons();
          });
        }
      }

      // Safety net: some external renderers (Webflow CMS delayed hydrate,
      // third-party CMS plugins) inject items after initial DOM-ready. Do a
      // deferred refresh so those late arrivals get folded into our sort.
      var self = this;
      setTimeout(function () {
        if (!self.listEl) return;
        var expected = self.items.length + (self._sentinel ? 1 : 0);
        var actual = 0;
        var kids = self.listEl.children;
        for (var i = 0; i < kids.length; i++) {
          var k = kids[i];
          if (k.classList && k.classList.contains('w-pagination-wrapper')) continue;
          actual++;
        }
        if (actual !== expected) self.refresh();
      }, 250);

      _log('init → ' + this.name, { items: this.items.length });
    }

    // Watches the list container for external child injections (e.g. Webflow
    // CMS re-render, other scripts adding items) and auto-refreshes so
    // sort/filter stay correct. Our own _render() disconnects this observer
    // during its appendChild loop and reconnects after, so only foreign
    // mutations reach the callback.
    _setupMutationWatcher() {
      if (typeof MutationObserver === 'undefined' || !this.listEl) return;
      var self = this;
      this._mo = new MutationObserver(function () {
        if (self._moTimer) clearTimeout(self._moTimer);
        self._moTimer = setTimeout(function () {
          self._moTimer = null;
          if (!self.listEl) return;
          self.refresh();
        }, 50);
      });
      this._mo.observe(this.listEl, { childList: true });
    }

    destroy() {
      if (this._observer) {
        this._observer.disconnect();
        this._observer = null;
      }
      if (this._mo) {
        this._mo.disconnect();
        this._mo = null;
      }
      if (this._moTimer) {
        clearTimeout(this._moTimer);
        this._moTimer = null;
      }
      if (this._sentinel && this._sentinel.parentNode) {
        this._sentinel.parentNode.removeChild(this._sentinel);
      }
      this._sentinel = null;

      // Restore original DOM order
      var listEl = this.listEl;
      if (listEl) {
        for (var i = 0; i < this._originalNodes.length; i++) {
          var node = this._originalNodes[i];
          // Reset inline styles we may have added
          node.style.display = '';
          if (this.options.hiddenClass) node.classList.remove(this.options.hiddenClass);
          listEl.appendChild(node);
        }
      }

      // Restore empty-state elements to their original inline display
      (this._emptyEls || []).forEach(function (el) {
        if (el._d2CmsOrigDisplay !== undefined) {
          el.style.display = el._d2CmsOrigDisplay;
          delete el._d2CmsOrigDisplay;
        }
      });
      this._emptyEls = [];

      this.listEl = null;
      this.items = [];
      this._originalNodes = [];
      this._filters = {};
      this._sort = null;
      _log('destroy → ' + this.name);
    }

    // -----------------------------------------------------------------------
    // Public API — sort
    // -----------------------------------------------------------------------
    sort(field, dir, order) {
      if (!field) { this.clearSort(); return; }

      // Toggle when same field clicked again and no explicit dir given.
      // Skip the toggle on the very first USER click for the matching
      // default-active field — that first click should start fresh at 'asc'
      // instead of flipping the default direction.
      if (dir === undefined && this._sort && this._sort.field === field) {
        if (this._userInitiatedSort) {
          dir = this._sort.dir === 'asc' ? 'desc' : 'asc';
        } else {
          dir = 'asc';
        }
      }
      if (dir !== 'asc' && dir !== 'desc') dir = 'asc';
      this._userInitiatedSort = true;

      // Resolve the custom order:
      //   - caller provided one        → use it (only if values match this field)
      //   - same field, no new         → keep the previous order
      //   - field matches groupBy      → fall back to the configured groupOrder
      //                                  so the list-level d2-cms-sort-order
      //                                  is still honored after returning to
      //                                  the group field from another column
      //   - different field, no group  → no order (fresh sort)
      var finalOrder = null;
      if (Array.isArray(order) && order.length) {
        finalOrder = order.slice();
      } else if (this._sort && this._sort.field === field && this._sort.order) {
        finalOrder = this._sort.order.slice();
      } else if (this.options.groupBy === field
          && Array.isArray(this.options.groupOrder)
          && this.options.groupOrder.length) {
        finalOrder = this.options.groupOrder.slice();
      }

      // Drop the primary order if its values don't correspond to this field
      // (avoids the all-tied / no-op ranking when an order list from a
      // different field got carried in). Promote the values to the persistent
      // group order instead, detecting the owning field automatically.
      if (finalOrder && finalOrder.length && !this._fieldMatchesOrder(field, finalOrder)) {
        var detected = this._detectOrderField(finalOrder);
        if (detected) {
          this.options.groupBy = detected;
          this.options.groupOrder = finalOrder.slice();
        }
        finalOrder = null;
      }

      this._sort = { field: field, dir: dir, order: finalOrder };
      this._render();

      _emitEvent('cms:sort', { list: this.name, field: field, dir: dir });
      if (typeof this.options.onSort === 'function') {
        this.options.onSort(field, dir);
      }
      _log('sort', this._sort);
    }

    clearSort() {
      this._sort = null;
      this._userInitiatedSort = false;
      this._render();
      if (typeof this.options.onSort === 'function') this.options.onSort(null, null);
      _log('clearSort');
    }

    // Set the direction of the current sort. `dir` may be 'asc', 'desc', or
    // 'toggle'. No-op when there's no active sort field.
    setDirection(dir) {
      if (!this._sort || !this._sort.field) return;
      var next;
      if (dir === 'toggle') {
        next = this._sort.dir === 'desc' ? 'asc' : 'desc';
      } else if (dir === 'asc' || dir === 'desc') {
        next = dir;
      } else {
        return;
      }
      if (next === this._sort.dir) return;
      this._sort.dir = next;
      this._render();
      if (typeof this.options.onSort === 'function') {
        this.options.onSort(this._sort.field, next);
      }
      _log('setDirection → ' + next);
    }

    // -----------------------------------------------------------------------
    // Public API — filter
    // -----------------------------------------------------------------------
    filter(filters) {
      this._filters = {};
      if (filters && typeof filters === 'object') {
        for (var k in filters) {
          if (!Object.prototype.hasOwnProperty.call(filters, k)) continue;
          var values = Array.isArray(filters[k]) ? filters[k] : [filters[k]];
          this._filters[k] = new Set(values);
        }
      }
      this._visibleCount = this.options.perPage;
      this._afterFilterMutation();
    }

    addFilter(key, value) {
      if (!key || value == null) return;
      if (!this._filters[key]) this._filters[key] = new Set();
      this._filters[key].add(String(value));
      this._visibleCount = this.options.perPage;
      this._afterFilterMutation();
    }

    removeFilter(key, value) {
      if (!this._filters[key]) return;
      if (value === undefined) {
        delete this._filters[key];
      } else {
        this._filters[key].delete(String(value));
        if (this._filters[key].size === 0) delete this._filters[key];
      }
      this._visibleCount = this.options.perPage;
      this._afterFilterMutation();
    }

    toggleFilter(key, value) {
      if (this._filters[key] && this._filters[key].has(String(value))) {
        this.removeFilter(key, value);
      } else {
        this.addFilter(key, value);
      }
    }

    clearFilters() {
      this._filters = {};
      this._rangeFilters = {};
      this._visibleCount = this.options.perPage;
      this._afterFilterMutation();
    }

    // Numeric range filter. Either bound may be null/undefined to leave
    // that side open-ended (e.g. setRange('price', 100000, null) keeps
    // items with price ≥ 100k). Passing both as null clears the range.
    setRange(field, min, max) {
      if (!field) return;
      var hasMin = min != null && !isNaN(Number(min));
      var hasMax = max != null && !isNaN(Number(max));
      if (!hasMin && !hasMax) { this.clearRange(field); return; }
      this._rangeFilters[field] = {
        min: hasMin ? Number(min) : null,
        max: hasMax ? Number(max) : null,
      };
      this._visibleCount = this.options.perPage;
      this._afterFilterMutation();
    }

    clearRange(field) {
      if (field) {
        if (!this._rangeFilters[field]) return;
        delete this._rangeFilters[field];
      } else {
        this._rangeFilters = {};
      }
      this._visibleCount = this.options.perPage;
      this._afterFilterMutation();
    }

    // Whenever a filter mutates, make sure the full server-paginated dataset
    // is loaded so filtering operates over the complete collection — not just
    // the first Webflow page. Fires once per filter interaction; subsequent
    // calls short-circuit when there's nothing left to fetch. Renders again
    // after the fetch resolves so newly-appended items respect current filters.
    _ensureAllForFilter() {
      if (!this._nextPageUrl) return;
      var self = this;
      this._ensureAllLoaded().then(function () {
        if (!self.listEl) return;
        self._render();
      });
    }

    // -----------------------------------------------------------------------
    // Deferred filtering ("apply on click")
    //
    // Every filter mutation ends by calling _afterFilterMutation(). In the
    // normal (immediate) mode it renders straight away. In defer mode — turned
    // on by a [d2-cms-apply] button targeting the list — it instead leaves the
    // change in the live draft, reflects it on the controls, and waits for
    // applyFilters() to commit the whole batch to the list in one shot.
    // -----------------------------------------------------------------------
    _afterFilterMutation() {
      if (this._deferMode) {
        this._pendingApply = true;
        this._reflectDraft();
        return;
      }
      this._render();
      this._fireFilter();
      this._ensureAllForFilter();
    }

    // Copy the live draft into the committed snapshot the DOM renders from.
    _commitFilters() {
      this._committedFilters = {};
      for (var k in this._filters) {
        if (Object.prototype.hasOwnProperty.call(this._filters, k)) {
          this._committedFilters[k] = new Set(this._filters[k]);
        }
      }
      this._committedRangeFilters = {};
      for (var rk in this._rangeFilters) {
        if (Object.prototype.hasOwnProperty.call(this._rangeFilters, rk)) {
          var rf = this._rangeFilters[rk];
          this._committedRangeFilters[rk] = { min: rf.min, max: rf.max };
        }
      }
    }

    // Public: commit the pending draft to the list. Wired to [d2-cms-apply]
    // clicks; also safe to call directly. When nothing changed it just
    // re-renders the same committed state.
    applyFilters() {
      this._commitFilters();
      this._pendingApply = false;
      this._visibleCount = this.options.perPage;
      this._render();
      this._fireFilter();
      this._ensureAllForFilter();
      this._updateApplyButtons();
    }

    // Reflect the draft selection on the controls (active states + checkbox
    // ticks) and refresh the Apply button — WITHOUT rendering the list.
    _reflectDraft() {
      this._reflectButtonStates();
      this._updateApplyButtons();
    }

    // Count how many items the DRAFT selection would show. Uses the same
    // per-item matcher as the render (_matchItem) so the Apply-button preview
    // can never disagree with what Apply produces. Accurate only once every
    // server page is loaded (see _init's preload for the count-preview case).
    _countDraftMatches() {
      var n = 0;
      for (var i = 0; i < this.items.length; i++) {
        if (this._matchItem(this.items[i], this._filters, this._rangeFilters)) n++;
      }
      return n;
    }

    // Refresh [d2-cms-apply] buttons: toggle the d2-cms-apply-pending hook (for
    // styling "you have unapplied changes") and, when the button carries
    // d2-cms-apply-count, rewrite its label with the live draft count.
    //   d2-cms-apply-count="Pokaż {count} wyników"   → {count} token substituted
    //   d2-cms-apply-count="Pokaż wyniki"            → count appended (no token)
    //   d2-cms-apply-empty="Brak wyników"            → overrides the 0 case
    //   [d2-cms-apply-label] child                    → only its text is rewritten
    //                                                   (keeps icons/markup intact)
    /**
     * Is any Apply button previewing a count? Attribute or hidden text template
     * — both must trigger the preload, or the preview counts page 1 while the
     * click counts everything, and the number jumps the moment you commit.
     */
    _hasCountPreview() {
      var buttons = this._buttonsForName('[d2-cms-apply]');
      for (var i = 0; i < buttons.length; i++) {
        if (buttons[i].hasAttribute('d2-cms-apply-count')) return true;
        if (buttons[i].querySelector && buttons[i].querySelector('[d2-cms-apply-count-text]')) return true;
      }
      return templateFromText('d2-cms-apply-count-text', this.name, null) !== null;
    }

    _updateApplyButtons() {
      var btns = this._buttonsForName('[d2-cms-apply]');
      if (!btns.length) return;
      var self = this;
      var count = null; // computed lazily, at most once, only if a button needs it
      btns.forEach(function (btn) {
        if (self._pendingApply) btn.setAttribute('d2-cms-apply-pending', '');
        else btn.removeAttribute('d2-cms-apply-pending');

        // A hidden text element wins over the attribute: its content is what
        // Webflow Localization can actually translate. Probe both cheaply
        // first, so a plain static button keeps the author's label.
        var hasText = templateFromText('d2-cms-apply-count-text', self.name, null, btn) !== null;
        if (!hasText && localizedAttr(btn, 'd2-cms-apply-count') == null) return;
        if (count === null) count = self._countDraftMatches();

        var category = pluralCategory(count, pageLang());
        var tmpl = templateFromText('d2-cms-apply-count-text', self.name, category, btn)
          || localizedAttr(btn, 'd2-cms-apply-count', count);
        var text;
        var emptyTxt = templateFromText('d2-cms-apply-empty-text', self.name, null, btn)
          || localizedAttr(btn, 'd2-cms-apply-empty', 0);
        if (count === 0 && emptyTxt != null) {
          text = emptyTxt;
        } else if (tmpl.indexOf('{count}') !== -1) {
          text = tmpl.replace(/\{count\}/g, String(count));
        } else {
          text = tmpl + ' ' + count;
        }

        var labelEl = btn.querySelector('[d2-cms-apply-label]') || _labelTargetFor(btn);
        labelEl.textContent = text;
      });
    }

    // Internal: add/remove/toggle multiple values for one key in a single
    // batch so a composite trigger ("status:Dostępne|Promocyjne") triggers
    // only one render + one onFilter callback, not N of them.
    //   mode: 'add' | 'remove' | 'toggle' | 'replace'
    _batchFilter(key, values, mode) {
      if (!key || !Array.isArray(values) || !values.length) return;
      if (mode === 'replace') {
        delete this._filters[key];
      }
      if (!this._filters[key]) this._filters[key] = new Set();
      var set = this._filters[key];

      if (mode === 'toggle') {
        var allActive = values.every(function (v) { return set.has(String(v)); });
        mode = allActive ? 'remove' : 'add';
      }

      for (var i = 0; i < values.length; i++) {
        var v = String(values[i]);
        if (mode === 'remove') set.delete(v);
        else set.add(v);
      }
      if (set.size === 0) delete this._filters[key];

      this._visibleCount = this.options.perPage;
      this._afterFilterMutation();
    }

    _fireFilter() {
      _emitEvent('cms:filter', {
        list: this.name,
        filters: this._filtersAsObject(),
        matching: this.items.filter(function (i) { return i._match; }).length,
        total: this.items.length,
      });
      if (typeof this.options.onFilter === 'function') {
        this.options.onFilter(this._filtersAsObject());
      }
      _log('filter', this._filtersAsObject());
    }

    _filtersAsObject() {
      var out = {};
      for (var k in this._filters) {
        if (Object.prototype.hasOwnProperty.call(this._filters, k)) {
          out[k] = Array.from(this._filters[k]);
        }
      }
      return out;
    }

    // -----------------------------------------------------------------------
    // Public API — load more
    // -----------------------------------------------------------------------
    loadMore(n) {
      var self = this;
      var step = (typeof n === 'number' && n > 0) ? n : this.options.perPage;
      var target = this._visibleCount + step;
      return this._ensureLoaded(target).then(function () {
        var matchingTotal = self._countMatching();
        self._visibleCount = Math.min(target, matchingTotal);
        self._render();
        if (typeof self.options.onLoadMore === 'function') {
          self.options.onLoadMore(self._visibleCount, matchingTotal);
        }
        _log('loadMore', { visible: self._visibleCount, total: matchingTotal, hasMore: !!self._nextPageUrl });
      });
    }

    loadAll() {
      var self = this;
      // Mark that the author has explicitly requested the full dataset via a
      // user action. _reflectLoadMoreButtons reads this to force-hide
      // loadcount="all" buttons — but only after a real click, so the button
      // doesn't disappear on init just because a range slider pre-loaded
      // everything in the background.
      self._loadAllRequested = true;
      return this._ensureAllLoaded().then(function () {
        var total = self._countMatching();
        self._visibleCount = total;
        self._render();
        if (typeof self.options.onLoadMore === 'function') {
          self.options.onLoadMore(total, total);
        }
      });
    }

    // -----------------------------------------------------------------------
    // Public API — explicit visible count ([d2-cms-count] input + steppers)
    // -----------------------------------------------------------------------
    // Reveal exactly `n` matching items (clamped to [0, total matching]).
    // Fetches more server-paginated pages when needed, just like loadMore.
    setVisibleCount(n) {
      var self = this;
      var target = Math.max(0, Math.floor(Number(n)) || 0);
      // Optimistically clamp to what's already loaded so rapid successive calls
      // (holding a stepper, before the async fetch/render resolves) chain off
      // the updated count instead of a stale _visibleCount.
      self._visibleCount = Math.min(target, self._countMatching());
      return this._ensureLoaded(target).then(function () {
        var matchingTotal = self._countMatching();
        self._visibleCount = Math.min(target, matchingTotal);
        self._render();
        if (typeof self.options.onLoadMore === 'function') {
          self.options.onLoadMore(self._visibleCount, matchingTotal);
        }
        _log('setVisibleCount', { visible: self._visibleCount, total: matchingTotal });
      });
    }

    // -----------------------------------------------------------------------
    // Public API — hide/show exclusion toggle ([d2-cms-toggle] button)
    // -----------------------------------------------------------------------
    // Toggle the exclusion of `values` under `key`. When active, items whose
    // `key` field contains any of the values are hidden. Passing mode
    // 'add' | 'remove' | 'toggle' forces a direction (default 'toggle').
    toggleExclude(key, values, mode) {
      if (!key || !Array.isArray(values) || !values.length) return;
      if (!this._excludes[key]) this._excludes[key] = new Set();
      var set = this._excludes[key];
      var m = mode || 'toggle';
      if (m === 'toggle') {
        var allActive = values.every(function (v) { return set.has(String(v)); });
        m = allActive ? 'remove' : 'add';
      }
      for (var i = 0; i < values.length; i++) {
        var v = String(values[i]);
        if (m === 'remove') set.delete(v);
        else set.add(v);
      }
      if (set.size === 0) delete this._excludes[key];
      this._visibleCount = this.options.perPage;
      // Exclude toggles are a distinct switch, applied live even in defer mode
      // (_matchItem reads _excludes live for both committed + draft), so render
      // immediately and keep any Apply-button count preview honest.
      this._render();
      this._fireFilter();
      this._ensureAllForFilter();
      this._updateApplyButtons();
    }

    // Seed exclusions from any [d2-cms-toggle-default="hidden"] button so the
    // first render already hides those items. Runs once during _init.
    _initToggleDefaults() {
      var self = this;
      var btns = this._toggleButtons();
      btns.forEach(function (btn) {
        var def = (attr(btn, 'd2-cms-toggle-default') || '').trim().toLowerCase();
        if (def !== 'hidden' && def !== 'hide' && def !== 'active') return;
        var parsed = parseFilterAttr(attr(btn, 'd2-cms-toggle'));
        if (!parsed) return;
        if (!self._excludes[parsed.key]) self._excludes[parsed.key] = new Set();
        parsed.values.forEach(function (v) { self._excludes[parsed.key].add(String(v)); });
      });
    }

    _toggleButtons() {
      return this._buttonsForName('[d2-cms-toggle]');
    }

    // Seed filters from any [d2-cms-filter] option that also carries
    // [d2-cms-filter-default]. Presence = on; ="false"/"off"/"0" opts out (so
    // the attribute can be CMS-bound and only certain rows enable it). Resolves
    // the same spec a click would, so trailing-colon + value/data-value and
    // d2-cms-filter-value forms all work. Active state, checked sync and
    // [d2-cms-filter-label] follow automatically on first render.
    _initFilterDefaults() {
      var self = this;
      var btns = this._buttonsForName('[d2-cms-filter]');
      btns.forEach(function (btn) {
        if (!btn.hasAttribute('d2-cms-filter-default')) return;
        var def = (attr(btn, 'd2-cms-filter-default') || '').trim().toLowerCase();
        if (def === 'false' || def === 'off' || def === '0') return;
        var spec = filterSpecFor(btn);
        if (!spec) return;
        if (!self._filters[spec.key]) self._filters[spec.key] = new Set();
        spec.values.forEach(function (v) { self._filters[spec.key].add(String(v)); });
      });
    }

    // Push the current visible count into any [d2-cms-count] inputs targeting
    // this list. Skips the input the user is actively editing so typing isn't
    // clobbered mid-keystroke.
    _syncCountInputs() {
      var self = this;
      var inputs = this._buttonsForName('[d2-cms-count]');
      inputs.forEach(function (input) {
        if (input === document.activeElement) return;
        var val = String(self._visibleCount);
        if (input.value !== val) input.value = val;
      });
    }

    // Reflect hide/show toggle buttons: swap their label to describe the NEXT
    // action and mark [d2-cms-toggle-active] when the exclusion is on.
    //   inactive (items shown)  → label = d2-cms-toggle-hide ("Ukryj sprzedane")
    //   active   (items hidden) → label = d2-cms-toggle-show ("Pokaż sprzedane")
    _reflectToggleButtons() {
      var self = this;
      var btns = this._toggleButtons();
      btns.forEach(function (btn) {
        var parsed = parseFilterAttr(attr(btn, 'd2-cms-toggle'));
        if (!parsed) return;
        var set = self._excludes[parsed.key];
        var active = !!set && parsed.values.every(function (v) { return set.has(String(v)); });

        if (active) btn.setAttribute('d2-cms-toggle-active', '');
        else btn.removeAttribute('d2-cms-toggle-active');

        var hideText = attr(btn, 'd2-cms-toggle-hide');
        var showText = attr(btn, 'd2-cms-toggle-show');
        var next = active ? showText : hideText;
        // Only manage text when the author supplied both labels — otherwise the
        // button keeps its static content and only gets the active attribute.
        if (hideText != null && showText != null && next != null
            && btn.textContent !== next) {
          btn.textContent = next;
        }
      });
    }

    // Ensure enough matching items are in the DOM to satisfy `target` visible
    // count. Fetches more Webflow pagination pages as needed. Resolves once
    // either the target is met or we've exhausted all server pages.
    _ensureLoaded(target) {
      var self = this;
      if (self._countMatching() >= target || !self._nextPageUrl) {
        return Promise.resolve();
      }
      return self._fetchNextPage().then(function (added) {
        if (added > 0 && self._countMatching() < target && self._nextPageUrl) {
          return self._ensureLoaded(target);
        }
      });
    }

    // loadAll-driven bulk fetch. When we know the total page count, fire every
    // remaining page in parallel and append them in order in a single DOM
    // write. Falls back to serial _fetchNextPage when page count is unknown.
    //
    // Reentrancy: callers (filter mutations, range-slider drags) may hit this
    // many times a second. All of them must share the same in-flight promise
    // — otherwise we'd fire duplicate parallel fetches and append duplicate
    // items before the first batch resolves.
    _ensureAllLoaded() {
      if (this._ensureAllPromise) return this._ensureAllPromise;
      if (!this._nextPageUrl) return Promise.resolve();
      var self = this;
      var p = this._ensureAllLoadedImpl();
      this._ensureAllPromise = p;
      var clear = function () { self._ensureAllPromise = null; };
      p.then(clear, clear);
      return p;
    }

    _ensureAllLoadedImpl() {
      var self = this;
      if (!self._totalPages || !self._currentPage) {
        return self._fetchNextPage().then(function () {
          if (self._nextPageUrl) return self._ensureAllLoadedImpl();
        });
      }
      var urlInfo = self._parsePageParam(self._nextPageUrl);
      if (!urlInfo) {
        // Unknown URL shape — fall back to serial.
        return self._fetchNextPage().then(function () {
          if (self._nextPageUrl) return self._ensureAllLoadedImpl();
        });
      }
      // Fetch every page we don't already have in the DOM. If the user
      // landed on page 4 (e.g. via a URL with ?<list>_page=4), pages 1–3
      // are missing and must also be pulled so filters / range sliders
      // see the complete dataset.
      var pages = [];
      for (var p = 1; p <= self._totalPages; p++) {
        if (p !== self._currentPage) pages.push(p);
      }
      if (!pages.length) return Promise.resolve();
      return self._fetchPagesParallel(pages, urlInfo);
    }

    // Hide Webflow's native pagination controls (prev/next/count/dots). Kept
    // idempotent and safe to call repeatedly: Webflow's own runtime and
    // subsequent fetches can re-touch these elements, and calling this from
    // every _render() ensures they stay hidden. When the wrapper contains a
    // custom [d2-cms-load-more]/[d2-cms-loadcount] button we keep the wrapper
    // visible (for the button) and only hide the natives; otherwise we hide
    // the whole wrapper. `!important` beats any Webflow inline style the
    // runtime might re-apply.
    _applyPaginationHiding() {
      var sib = this._paginationWrapper;
      if (!sib) return;
      var hasCustomLoad = !!sib.querySelector('[d2-cms-load-more], [d2-cms-loadcount]');
      if (hasCustomLoad) {
        var nativeSelectors = [
          '.w-pagination-previous',
          '.w-pagination-next',
          '.w-page-count',
          '.w-pagination-page-indicator',
        ];
        var natives = sib.querySelectorAll(nativeSelectors.join(','));
        for (var i = 0; i < natives.length; i++) {
          var el = natives[i];
          // The author may have added d2-cms-load-more / d2-cms-loadcount
          // directly to the Webflow prev/next anchor — reusing that element
          // as the custom load button. Hiding .w-pagination-next in that
          // case would hide the user's button itself.
          if (el.hasAttribute && (el.hasAttribute('d2-cms-load-more') || el.hasAttribute('d2-cms-loadcount'))) continue;
          el.style.setProperty('display', 'none', 'important');
        }
      } else {
        sib.style.setProperty('display', 'none', 'important');
      }
    }

    // Pull real CMS items out of a fetched collection list. Webflow's markup
    // is `.w-dyn-list > .w-dyn-items (role=list) > [role=listitem]`. If the
    // user put `[d2-cms-list]` on the outer `.w-dyn-list`, its direct children
    // are just the inner `.w-dyn-items` wrapper + pagination — NOT the items
    // themselves. Simply iterating `newList.children` would append the inner
    // wrapper as a single "item", making matching count stay wrong and
    // tripping the done-check that hides the load-more button.
    //
    // Strategy, in order of specificity:
    //   1. If the instance was originally scanned via `[d2-cms-item]` markers,
    //      use the same in the fetched doc.
    //   2. Otherwise, prefer the descendants of `.w-dyn-items` (Webflow's
    //      inner role=list wrapper) — these are the actual items.
    //   3. Fall back to direct children filtered for pagination/empty blocks.
    _extractItemsFromFetched(newList) {
      // Strategy 1: explicit marker
      if (newList.querySelector && newList.querySelector('[d2-cms-item]')) {
        return Array.prototype.slice.call(newList.querySelectorAll('[d2-cms-item]'));
      }
      // Strategy 2: Webflow's inner .w-dyn-items wrapper (if newList ISN'T
      // itself the inner wrapper).
      if (!(newList.classList && newList.classList.contains('w-dyn-items'))) {
        var inner = newList.querySelector(':scope > .w-dyn-items')
          || newList.querySelector('.w-dyn-items');
        if (inner) {
          var innerKids = inner.children;
          var out = [];
          for (var i = 0; i < innerKids.length; i++) {
            var k = innerKids[i];
            if (!k.classList) continue;
            if (k.classList.contains('w-dyn-empty')) continue;
            out.push(k);
          }
          if (out.length) return out;
        }
      }
      // Strategy 3: direct children, filtered
      var items = [];
      var kids = newList.children;
      for (var j = 0; j < kids.length; j++) {
        var c = kids[j];
        if (!c.classList) continue;
        if (c.classList.contains('w-pagination-wrapper')) continue;
        if (c.classList.contains('w-dyn-empty')) continue;
        items.push(c);
      }
      return items;
    }

    // Parse the Webflow pagination URL and return { base, key, suffix } so we
    // can swap the page number. Returns null if no recognizable page param.
    _parsePageParam(url) {
      try {
        var u = new URL(url, window.location.href);
        if (u.origin !== _pageOrigin()) return null;   // audit 2026-12-09
        var pageKey = null;
        u.searchParams.forEach(function (_v, k) {
          if (/(^|_|-)page$/i.test(k)) pageKey = k;
        });
        if (!pageKey) return null;
        return { urlObj: u, key: pageKey };
      } catch (e) { return null; }
    }

    // Fetch an explicit list of page numbers in parallel, then append all items
    // sequentially (preserving source order) in one batch. Suppresses the
    // mutation observer for the whole batch and re-scans once at the end.
    _fetchPagesParallel(pages, urlInfo) {
      var self = this;
      var fetchOne = function (pageNum) {
        urlInfo.urlObj.searchParams.set(urlInfo.key, String(pageNum));
        var url = urlInfo.urlObj.toString();
        return fetch(url, { credentials: 'same-origin' })
          .then(function (r) { return r.text(); })
          .then(function (html) {
            var doc = new DOMParser().parseFromString(html, 'text/html');
            var selector = '[d2-cms-list="' + self.name + '"]';
            var newList = doc.querySelector(selector);
            if (!newList && self._wasAutoNamed) {
              // Auto-named lists have an empty d2-cms-list attr in the
              // server HTML; our generated name only exists on the live DOM.
              newList = doc.querySelector('[d2-cms-list=""]');
            }
            if (!newList && self.options.listSelector) {
              newList = doc.querySelector(self.options.listSelector);
            }
            if (!newList) return [];
            return self._extractItemsFromFetched(newList);
          })
          .catch(function (err) {
            console.warn('[digi2.cms] failed to fetch page ' + pageNum + ':', err);
            return [];
          });
      };

      _log('loadAll fetchParallel → ' + self.name, { pages: pages });
      return Promise.all(pages.map(fetchOne)).then(function (batches) {
        var total = 0;
        for (var k = 0; k < batches.length; k++) total += batches[k].length;
        if (!total) {
          // Every fetch matched no items — almost always a selector mismatch
          // against the server HTML. Don't clobber _currentPage/_nextPageUrl:
          // leaving them intact means a subsequent retry (or future code
          // change) still has a cursor to work from, instead of silently
          // locking the instance into a fake "done" state.
          console.warn('[digi2.cms] fetch bridge returned zero items for pages '
            + pages.join(',') + ' — list selector may not match server HTML.');
          return;
        }
        if (self._mo) self._mo.disconnect();
        var before = self._sentinel || null;
        for (var i = 0; i < batches.length; i++) {
          var items = batches[i];
          for (var j = 0; j < items.length; j++) {
            if (before) self.listEl.insertBefore(items[j], before);
            else self.listEl.appendChild(items[j]);
          }
        }
        self._currentPage = self._totalPages;
        self._nextPageUrl = null;
        self._scanItems();
        self._cacheEmptyElements();
        if (self._mo) self._mo.observe(self.listEl, { childList: true });
        // Critical: newly-appended nodes enter the DOM with no hidden state,
        // so without this render they'd bypass _visibleCount and any active
        // filters. Callers such as loadMore/loadAll will re-render after
        // adjusting visibleCount; that's idempotent (cheap).
        self._render();
        self._emitItemsAdded(total);
      });
    }

    // Fetch the next Webflow pagination page, parse its items, and append them
    // to this list. Updates `this._nextPageUrl` to the newly-fetched page's
    // next link (or null if we're on the last page). Returns the number of
    // items appended. Concurrent calls share the in-flight promise so two
    // rapid button clicks don't double-fetch.
    _fetchNextPage() {
      if (this._fetchInFlight) return this._fetchInFlight;
      if (!this._nextPageUrl || typeof fetch !== 'function') {
        return Promise.resolve(0);
      }
      var self = this;
      var url = this._nextPageUrl;
      _log('fetchNextPage → ' + this.name, url);
      this._fetchInFlight = fetch(url, { credentials: 'same-origin' })
        .then(function (r) { return r.text(); })
        .then(function (html) {
          var doc = new DOMParser().parseFromString(html, 'text/html');
          // Match the fetched list to ours. Prefer the d2-cms-list tag (unique
          // per instance), fall back to listSelector. For auto-named lists the
          // server HTML still has d2-cms-list="" (empty) — match by empty attr.
          var selector = '[d2-cms-list="' + self.name + '"]';
          var newList = doc.querySelector(selector);
          if (!newList && self._wasAutoNamed) {
            newList = doc.querySelector('[d2-cms-list=""]');
          }
          if (!newList && self.options.listSelector) {
            newList = doc.querySelector(self.options.listSelector);
          }
          if (!newList) return 0;

          // Collect new items, skipping pagination wrappers and empty-state blocks.
          var newItems = self._extractItemsFromFetched(newList);
          if (!newItems.length) {
            // Matched the list element but extracted no items — don't advance
            // the cursor; let a later retry pick up where we left off.
            console.warn('[digi2.cms] fetch bridge matched list but extracted 0 items for ' + url);
            return 0;
          }

          // Pause our external-mutation watcher during the append so we don't
          // trigger a spurious refresh mid-insertion.
          if (self._mo) self._mo.disconnect();
          var before = self._sentinel || null;
          for (var j = 0; j < newItems.length; j++) {
            if (before) self.listEl.insertBefore(newItems[j], before);
            else self.listEl.appendChild(newItems[j]);
          }

          // Advance the next-page cursor using the fetched page's own pagination.
          var nextWrapper = newList.parentElement && newList.parentElement.querySelector('.w-pagination-wrapper');
          var nextLink = nextWrapper && nextWrapper.querySelector('.w-pagination-next');
          var newHref = nextLink && nextLink.getAttribute('href');
          if (newHref) {
            self._nextPageUrl = _sameOriginUrl(newHref);
          } else {
            self._nextPageUrl = null;
          }
          if (typeof self._currentPage === 'number') self._currentPage += 1;

          self._scanItems();
          self._cacheEmptyElements();
          if (self._mo) self._mo.observe(self.listEl, { childList: true });
          // Appended nodes arrive without any hidden state, so render now to
          // apply _visibleCount and active filters. Callers re-render after
          // adjusting state; that second pass is idempotent.
          self._render();
          self._emitItemsAdded(newItems.length);
          return newItems.length;
        })
        .catch(function (err) {
          console.warn('[digi2.cms] failed to fetch next page:', err);
          return 0;
        })
        .then(function (count) {
          self._fetchInFlight = null;
          return count;
        });
      return this._fetchInFlight;
    }

    reset() {
      this._sort = null;
      this._filters = {};
      this._visibleCount = this.options.perPage;
      this._render();
    }

    // Tell the rest of the library that this list grew. Modules that bind to
    // per-item elements (tabs/accordions, lightbox, …) scan the DOM once at
    // startup, so rows fetched later would otherwise stay dead. Fire-and-forget:
    // a missing/older loader without emit() must not break loading.
    _emitItemsAdded(count) {
      if (!count) return;
      try {
        if (window.digi2 && typeof window.digi2.emit === 'function') {
          window.digi2.emit('cms:items-added', { list: this.name, count: count });
        }
      } catch (e) { /* never let a listener break the fetch pipeline */ }
    }

    refresh() {
      this._scanItems();
      this._cacheEmptyElements();
      this._render();
      _log('refresh', { items: this.items.length });
    }

    getState() {
      var ranges = {};
      for (var rk in this._rangeFilters) {
        if (Object.prototype.hasOwnProperty.call(this._rangeFilters, rk)) {
          ranges[rk] = { min: this._rangeFilters[rk].min, max: this._rangeFilters[rk].max };
        }
      }
      return {
        visible: Math.min(this._visibleCount, this._countMatching()),
        totalMatching: this._countMatching(),
        total: this.items.length,
        sort: this._sort ? { field: this._sort.field, dir: this._sort.dir } : null,
        filters: this._filtersAsObject(),
        ranges: ranges,
      };
    }

    // -----------------------------------------------------------------------
    // Internals
    // -----------------------------------------------------------------------
    _findList() {
      if (this.options.listSelector) {
        return document.querySelector(this.options.listSelector);
      }
      return document.querySelector('[d2-cms-list="' + this.name + '"]')
          || document.querySelector('[d2-cms-instance="' + this.name + '"]');
    }

    _scanItems() {
      var listEl = this.listEl;
      var nodes;
      if (this.options.itemSelector) {
        nodes = Array.prototype.slice.call(listEl.querySelectorAll(this.options.itemSelector));
      } else {
        // Prefer explicit [d2-cms-item] markers if any; fall back to direct children.
        var explicit = listEl.querySelectorAll('[d2-cms-item]');
        if (explicit.length) {
          nodes = Array.prototype.slice.call(explicit);
        } else {
          nodes = Array.prototype.slice.call(listEl.children);
        }
      }
      // Exclude the sentinel and any pagination element from items
      var self = this;
      nodes = nodes.filter(function (n) {
        if (n === self._sentinel) return false;
        if (n.classList && n.classList.contains('w-pagination-wrapper')) return false;
        return true;
      });

      this._originalNodes = nodes.slice();
      this.items = nodes.map(function (el) {
        var parsed = readItemFields(el);
        return { el: el, fields: parsed.fields, types: parsed.types, _match: true };
      });
    }

    _countMatching() {
      var n = 0;
      for (var i = 0; i < this.items.length; i++) if (this.items[i]._match) n++;
      return n;
    }

    _applyFilters() {
      // Render from the committed snapshot in defer mode, from the live draft
      // otherwise. Exclude toggles are always live (see _matchItem).
      var srcF = this._deferMode ? this._committedFilters : this._filters;
      var srcR = this._deferMode ? this._committedRangeFilters : this._rangeFilters;
      for (var i = 0; i < this.items.length; i++) {
        this.items[i]._match = this._matchItem(this.items[i], srcF, srcR);
      }
    }

    // Items passing every ACTIVE filter except the range on `field`. This is
    // what a range slider measures its bounds from, so a "Domy" tab (or any
    // other chip) rescales the price handles to the prices actually on offer
    // there. Its own field is excluded because a slider must not narrow its
    // own scale — dragging min up would otherwise drag the whole track up
    // after it, and the user could never drag back down.
    _itemsMatchingExcept(field) {
      var srcF = this._deferMode ? this._committedFilters : this._filters;
      // FACETS ONLY. No range filter narrows a slider's scale — not the
      // slider's own (it would rescale the track under the dragging finger)
      // and not a sibling's either. Two sliders over one list otherwise
      // measure each other: drag the area handle in far enough and the price
      // set is down to one flat, so the price scale collapses to min === max
      // and that slider is dead — no drag, no keyboard, no track click.
      // Bounds answer "what is on offer in this tab / category", which is a
      // question about facets.
      var ranges = {};
      if (!Object.keys(srcF).length && !Object.keys(this._excludes).length) {
        return this.items;                       // nothing filtering — whole set
      }
      var out = [];
      for (var i = 0; i < this.items.length; i++) {
        if (this._matchItem(this.items[i], srcF, ranges)) out.push(this.items[i]);
      }
      return out;
    }

    // Pure predicate: does `item` satisfy the given tag + range filters (plus
    // the always-live exclude toggles)? Shared by the render (_applyFilters,
    // committed state) and the draft counter (_countDraftMatches, live state)
    // so the Apply-button preview can never drift from what Apply renders.
    _matchItem(item, filters, rangeFilters) {
      var filterKeys = Object.keys(filters);
      var rangeKeys = Object.keys(rangeFilters);
      var excludeKeys = Object.keys(this._excludes);
      var mode = this.options.filterMatchMode === 'OR' ? 'OR' : 'AND';
      var hasTag = filterKeys.length > 0;
      var hasRange = rangeKeys.length > 0;
      var hasExclude = excludeKeys.length > 0;

      if (!hasTag && !hasRange && !hasExclude) return true;

      // Tag filters — match against Set-based values
      var tagMatch = true;
      if (hasTag) {
        var perKey = filterKeys.map(function (key) {
          var requested = filters[key]; // Set of values
          var rawVal = item.fields[key];
          if (rawVal == null) return false;
          var itemVals = String(rawVal).split(',').map(function (v) { return v.trim(); });
          for (var v of requested) {
            if (itemVals.indexOf(String(v)) !== -1) return true;
          }
          return false;
        });
        tagMatch = mode === 'AND'
          ? perKey.every(function (b) { return b; })
          : perKey.some(function (b) { return b; });
      }

      // Range filters — always AND'd regardless of filterMatchMode, since
      // "price between X and Y" only makes sense as a restrictive clause.
      var rangeMatch = true;
      if (hasRange) {
        for (var ri = 0; ri < rangeKeys.length; ri++) {
          var rk = rangeKeys[ri];
          var rf = rangeFilters[rk];
          var num = parseLooseNumber(item.fields[rk]);
          if (isNaN(num)) { rangeMatch = false; break; }
          if (rf.min != null && num < rf.min) { rangeMatch = false; break; }
          if (rf.max != null && num > rf.max) { rangeMatch = false; break; }
        }
      }

      // Exclude filters — a hide/show toggle. When active, an item whose field
      // value contains ANY excluded value is hidden regardless of the tag/range
      // clauses above (e.g. "hide sold": status contains "sold").
      var excludeMatch = true;
      if (hasExclude) {
        for (var ei = 0; ei < excludeKeys.length; ei++) {
          var ek = excludeKeys[ei];
          var eraw = item.fields[ek];
          if (eraw == null) continue;
          var evals = String(eraw).split(',').map(function (v) { return v.trim(); });
          var excluded = false;
          for (var ev of this._excludes[ek]) {
            if (evals.indexOf(String(ev)) !== -1) { excluded = true; break; }
          }
          if (excluded) { excludeMatch = false; break; }
        }
      }

      return tagMatch && rangeMatch && excludeMatch;
    }

    _applySort(matching) {
      var groupRanker = this._buildGroupRanker();
      // Group rank is PRIMARY — the group order (e.g. status: dostępne →
      // zarezerwowane → sprzedane) outranks the user-clicked column — but only
      // while it applies:
      //   - groupPersist:false (implicit sort-by/sort-order base ordering):
      //     any user-initiated sort suspends the group entirely; clearing the
      //     sort restores it.
      //   - the user explicitly sorts the group field itself: their direction
      //     drives the ordering, so the extra rank pass is redundant.
      var groupActive = !!groupRanker
        && (this.options.groupPersist || !this._userInitiatedSort)
        && (!this._sort || this._sort.field !== this.options.groupBy);

      if (!this._sort || !this._sort.field) {
        if (groupActive) {
          matching.sort(function (a, b) { return groupRanker(a) - groupRanker(b); });
        }
        return matching;
      }

      var field = this._sort.field;
      var dir = this._sort.dir === 'desc' ? -1 : 1;

      // Custom value order ON THE SORT FIELD overrides type-based comparison.
      var order = this._sort.order;
      if (order && order.length) {
        var orderMap = {};
        for (var i = 0; i < order.length; i++) {
          orderMap[String(order[i]).toLowerCase().trim()] = i;
        }
        var UNRANKED = order.length;
        var EMPTY_RANK = UNRANKED + 1;
        var rank = function (val) {
          if (val == null || val === '') return EMPTY_RANK;
          var key = String(val).toLowerCase().trim();
          return key in orderMap ? orderMap[key] : UNRANKED;
        };
        matching.sort(function (a, b) {
          if (groupActive) {
            var gr = groupRanker(a) - groupRanker(b);
            if (gr !== 0) return gr;
          }
          var ar = rank(a.fields[field]);
          var br = rank(b.fields[field]);
          // Empties sort to the end of their group, regardless of direction
          var aE = ar === EMPTY_RANK, bE = br === EMPTY_RANK;
          if (aE && !bE) return 1;
          if (!aE && bE) return -1;
          if (aE && bE) return 0;
          return dir * (ar - br);
        });
        return matching;
      }

      // Resolve sort type:
      //   1. d2-cms-sort-type on the sort button
      //   2. d2-cms-field-type on any item's [d2-cms-field] element
      //   3. Auto-detect from the values
      var type = this._sortTypeOverride(field)
        || this._fieldTypeFromItems(field)
        || detectType(matching.map(function (it) { return it.fields[field]; }));

      // "Empty for sort" = null, "", or unparseable for the chosen type.
      // Keeping this independent of `dir` is critical — otherwise descending
      // sort would flip empties to the top.
      var isSortEmpty = function (v) {
        if (v == null || v === '') return true;
        if (type === 'number') return isNaN(parseLooseNumber(v));
        if (type === 'date') return isNaN(Date.parse(v));
        return false;
      };

      matching.sort(function (a, b) {
        if (groupActive) {
          var gr = groupRanker(a) - groupRanker(b);
          if (gr !== 0) return gr;
        }
        var av = a.fields[field], bv = b.fields[field];
        var aE = isSortEmpty(av), bE = isSortEmpty(bv);
        // Empties sort to the end of their group, regardless of direction
        if (aE && !bE) return 1;
        if (!aE && bE) return -1;
        if (aE && bE) return 0;
        return dir * compareValues(av, bv, type);
      });
      return matching;
    }

    // True if at least one item has a value for `field` that appears in the
    // given `order` list (case-insensitive, trimmed). Used to detect when a
    // supplied order actually corresponds to the field being sorted.
    _fieldMatchesOrder(field, order) {
      if (!field || !Array.isArray(order) || !order.length) return false;
      var set = {};
      for (var i = 0; i < order.length; i++) {
        set[String(order[i]).toLowerCase().trim()] = true;
      }
      for (var j = 0; j < this.items.length; j++) {
        var v = this.items[j].fields[field];
        if (v == null || v === '') continue;
        if (set[String(v).toLowerCase().trim()]) return true;
      }
      return false;
    }

    // Given a value-order list, find which item field has values matching it.
    // Returns the field name with the most matches, or null if nothing matches.
    _detectOrderField(order) {
      var set = {};
      for (var i = 0; i < order.length; i++) {
        set[String(order[i]).toLowerCase().trim()] = true;
      }
      var counts = {};
      for (var j = 0; j < this.items.length; j++) {
        var fields = this.items[j].fields;
        for (var k in fields) {
          if (!Object.prototype.hasOwnProperty.call(fields, k)) continue;
          var v = fields[k];
          if (v == null || v === '') continue;
          if (set[String(v).toLowerCase().trim()]) {
            counts[k] = (counts[k] || 0) + 1;
          }
        }
      }
      var best = null, bestCount = 0;
      for (var f in counts) {
        if (counts[f] > bestCount) { best = f; bestCount = counts[f]; }
      }
      return best;
    }

    // Build a ranker that maps items to a numeric position based on the
    // configured group field + order (`options.groupBy` / `options.groupOrder`).
    // Returns null if no group sort is configured. Values not listed get a
    // rank past the listed ones; missing/empty values go even further back.
    _buildGroupRanker() {
      var gf = this.options.groupBy;
      var go = this.options.groupOrder;
      if (!gf || !Array.isArray(go) || !go.length) return null;
      var map = {};
      for (var i = 0; i < go.length; i++) {
        map[String(go[i]).toLowerCase().trim()] = i;
      }
      var UNK = go.length;
      var EMPTY = UNK + 1;
      return function (item) {
        var v = item.fields[gf];
        if (v == null || v === '') return EMPTY;
        var key = String(v).toLowerCase().trim();
        return key in map ? map[key] : UNK;
      };
    }

    _sortTypeOverride(field) {
      var btn = document.querySelector('[d2-cms-sort="' + field + '"][d2-cms-sort-type]');
      if (!btn) return null;
      return normalizeType(attr(btn, 'd2-cms-sort-type'));
    }

    _fieldTypeFromItems(field) {
      for (var i = 0; i < this.items.length; i++) {
        var t = this.items[i].types && this.items[i].types[field];
        if (t) return t;
      }
      return null;
    }

    _render() {
      this._applyFilters();

      var matching = [];
      var nonMatching = [];
      for (var i = 0; i < this.items.length; i++) {
        if (this.items[i]._match) matching.push(this.items[i]);
        else nonMatching.push(this.items[i]);
      }

      this._applySort(matching);

      // Pause the mutation watcher so our own appendChild loop doesn't
      // trigger a self-refresh. Reconnected after the reorder completes.
      var moPaused = false;
      if (this._mo) {
        this._mo.disconnect();
        moPaused = true;
      }

      // Reorder DOM nodes (matching first, in sorted order; non-matching after)
      var listEl = this.listEl;
      var hiddenClass = this.options.hiddenClass;
      var visibleCount = Math.min(this._visibleCount, matching.length);

      for (var m = 0; m < matching.length; m++) {
        var node = matching[m].el;
        listEl.appendChild(node);
        if (m < visibleCount) {
          node.style.display = '';
          if (hiddenClass) node.classList.remove(hiddenClass);
        } else {
          if (hiddenClass) {
            node.classList.add(hiddenClass);
            node.style.display = '';
          } else {
            node.style.display = 'none';
          }
        }
      }
      for (var nm = 0; nm < nonMatching.length; nm++) {
        var nnode = nonMatching[nm].el;
        listEl.appendChild(nnode);
        if (hiddenClass) {
          nnode.classList.add(hiddenClass);
          nnode.style.display = '';
        } else {
          nnode.style.display = 'none';
        }
      }

      // Re-append sentinel so it's the last child
      if (this._sentinel) listEl.appendChild(this._sentinel);

      // Toggle empty element(s)
      this._updateEmptyElement(matching.length === 0);

      // Update display/counter elements
      this._updateDisplayElements({
        visible: visibleCount,
        matching: matching.length,
        total: this.items.length,
        hidden: this.items.length - matching.length,
        remaining: Math.max(0, matching.length - visibleCount),
      });

      // Update sort/filter button visual states
      this._reflectButtonStates();

      // Update load-more button enabled state
      this._reflectLoadMoreButtons(visibleCount, matching.length);

      // Re-assert native pagination hiding. Webflow's own runtime or subsequent
      // fetches may un-hide .w-pagination-previous/next/etc; keep them off.
      this._applyPaginationHiding();

      // Let the optional format module process CMS nodes after every render.
      // This covers items revealed by loadMore/loadAll and items appended from
      // fetched Webflow pagination pages.
      if (window.digi2 && window.digi2.format && typeof window.digi2.format.refresh === 'function') {
        window.digi2.format.refresh(listEl);
      }

      // Sentinel observation: only observe if there are more to reveal
      this._observeSentinel(visibleCount < matching.length);

      // onChange callback
      if (typeof this.options.onChange === 'function') {
        this.options.onChange(this.getState());
      }

      // Reconnect the mutation watcher now that our reorder has fully settled
      if (moPaused && this._mo && this.listEl) {
        this._mo.observe(this.listEl, { childList: true });
      }
    }

    /**
     * Finsweet-style empty-state handling:
     *   - when 0 matches  → element is SHOWN with its original display value
     *                       (or CSS default if the original inline style was "none",
     *                        which is common to avoid a flash before JS runs)
     *   - when ≥1 match   → element is HIDDEN (display:none)
     *
     * The element's original inline display is remembered ONCE at init so we
     * don't wipe things like `display:flex` / `display:grid` when toggling.
     */
    _cacheEmptyElements() {
      if (this.options.emptySelector) {
        this._emptyEls = Array.prototype.slice.call(
          document.querySelectorAll(this.options.emptySelector)
        );
      } else {
        var scopedSel = '[d2-cms-list="' + this.name + '"] [d2-cms-empty]:not([d2-cms-target])';
        this._emptyEls = _elementsTargeting('[d2-cms-empty]', this.name)
          .concat(Array.prototype.slice.call(document.querySelectorAll(scopedSel)));
        if (this._isSoloList()) {
          this._emptyEls = this._emptyEls.concat(this._orphansBySelector('[d2-cms-empty]'));
        }
      }

      this._emptyEls.forEach(function (el) {
        if (el._d2CmsOrigDisplay === undefined) {
          var current = el.style.display;
          // Treat a pre-set `display:none` as "no preference" — we want the
          // element to become visible (CSS default) when the list is empty.
          el._d2CmsOrigDisplay = (current === 'none') ? '' : current;
        }
      });
    }

    /**
     * Whether this is the only registered list. Used to let [d2-cms-empty],
     * [d2-cms-display], [d2-cms-sort], [d2-cms-filter], [d2-cms-load-more]
     * work without either a `d2-cms-target` attribute OR being nested inside
     * a `[d2-cms-list]` element — the common single-list case.
     *
     * During initial construction the registry is empty (the instance is
     * registered only AFTER new CMSList(...) returns), so "empty registry"
     * also counts as solo.
     */
    _isSoloList() {
      var keys = Object.keys(registry);
      if (keys.length === 0) return true;
      return keys.length === 1 && keys[0] === this.name;
    }

    /**
     * Return elements that match `baseSelector`, have no `d2-cms-target` attr,
     * AND are not nested inside any [d2-cms-list] element. These are "orphans"
     * that belong to whoever is the only registered list.
     */
    _orphansBySelector(baseSelector) {
      var nodes = document.querySelectorAll(baseSelector + ':not([d2-cms-target])');
      var out = [];
      for (var i = 0; i < nodes.length; i++) {
        if (!nodes[i].closest('[d2-cms-list]')) out.push(nodes[i]);
      }
      return out;
    }

    _updateEmptyElement(isEmpty) {
      (this._emptyEls || []).forEach(function (el) {
        if (isEmpty) {
          el.style.display = el._d2CmsOrigDisplay != null ? el._d2CmsOrigDisplay : '';
        } else {
          el.style.display = 'none';
        }
      });
    }

    /**
     * Display/counter elements. Put `d2-cms-display="<kind>"` on any element
     * and the module writes the matching number (or text) into it on every
     * render. Supported kinds:
     *   "visible"   — items currently shown on screen (after pagination)
     *   "matching"  — items matching current filters (total visible if loadAll)
     *   "total"     — total items in the list (ignores filters)
     *   "hidden"    — items hidden by filters (total - matching)
     *   "remaining" — items that would be revealed on next load (matching - visible)
     *
     * Or use `d2-cms-display-format="{visible} of {matching}"` on the element
     * for a templated string; any of the tokens above work inside {…}.
     * A `d2-cms-display-format` value takes precedence over `d2-cms-display`.
     *
     * Scoping: element is claimed by this list if it has `d2-cms-target="<name>"`
     * or a multi-target containing the name, e.g. `d2-cms-target="list|grid"`,
     * OR is nested inside `[d2-cms-list="<name>"]`. If neither is set and this
     * is the only registered list, the orphan element is claimed automatically.
     */
    // The list is "visible" when the tab panel holding it is open. Used to
    // decide who owns SHARED counters and which list a shared range slider
    // measures.
    //
    // Measuring the rect is the fallback, not the primary test: the tabs
    // module only sets display:none once the CLOSE animation finishes, so a
    // rect taken while tabs:change fires still reports the outgoing panel as
    // visible — and two lists would look visible at once. The d2-is-active
    // flag is written synchronously, before the event.
    _isListVisible() {
      var el = this.listEl;
      if (!el) return false;
      var flagged = _tabPanelOpen(el);
      if (flagged !== null) return flagged;
      if (!el.getBoundingClientRect) return true;
      var r = el.getBoundingClientRect();
      return (r.width > 0 || r.height > 0);
    }

    _updateDisplayElements(counts) {
      this._lastCounts = counts;   // re-applied on tab switches (tabs:change)
      var name = this.name;
      var scopedSel = '[d2-cms-list="' + name + '"] [d2-cms-display]:not([d2-cms-target]), '
        + '[d2-cms-list="' + name + '"] [d2-cms-display-format]:not([d2-cms-target])';
      var els = _elementsTargeting('[d2-cms-display]', name)
        .concat(_elementsTargeting('[d2-cms-display-format]', name))
        .concat(Array.prototype.slice.call(document.querySelectorAll(scopedSel)));
      if (this._isSoloList()) {
        els = els
          .concat(this._orphansBySelector('[d2-cms-display]'))
          .concat(this._orphansBySelector('[d2-cms-display-format]'));
      }

      var visible = this._isListVisible();

      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        // A SHARED counter (pipe target, e.g. "products-a|products-b") shows
        // the ACTIVE list's numbers: only the currently visible list may
        // write to it — a hidden tab's list keeps its hands off.
        var tgt = attr(el, 'd2-cms-target');
        if (tgt && tgt.indexOf('|') !== -1 && !visible) continue;
        // Same order as the apply button: a hidden, translatable text element
        // first, then the attribute with its language/plural suffixes.
        var format = templateFromText('d2-cms-display-format-text', this.name,
            pluralCategory(counts.matching, pageLang()))
          || localizedAttr(el, 'd2-cms-display-format', counts.matching);
        var kind = attr(el, 'd2-cms-display');
        var text;
        if (format) {
          text = format.replace(/\{(\w+)\}/g, function (_, token) {
            return (token in counts) ? String(counts[token]) : '{' + token + '}';
          });
        } else if (kind && kind in counts) {
          text = String(counts[kind]);
        } else {
          continue;
        }
        if (el.textContent !== text) el.textContent = text;
      }
    }

    _reflectButtonStates() {
      // Sort buttons
      var sortBtns = this._buttonsForName('[d2-cms-sort]');
      var self = this;
      sortBtns.forEach(function (btn) {
        var field = attr(btn, 'd2-cms-sort');
        // A button with an explicit d2-cms-sort-dir is one concrete choice
        // (e.g. dropdown options "asc" vs "desc" on the same field) — it's
        // active only when the direction matches too. Dir-less buttons
        // (toggling column headers) stay active on field match alone.
        var wantDir = attr(btn, 'd2-cms-sort-dir');
        var active = self._sort && self._sort.field === field
          && (!wantDir || wantDir === self._sort.dir);
        if (active) {
          btn.setAttribute('d2-cms-sort-active', self._sort.dir);
        } else {
          btn.removeAttribute('d2-cms-sort-active');
        }
      });

      // Filter buttons (and <input type="checkbox|radio"> carrying d2-cms-filter)
      var filterBtns = this._buttonsForName('[d2-cms-filter]');
      filterBtns.forEach(function (btn) {
        var parsed = filterSpecFor(btn);
        if (!parsed) return;
        // Multi-value trigger is "active" only when ALL its values are applied
        var set = self._filters[parsed.key];
        var active = !!set && parsed.values.every(function (v) { return set.has(String(v)); });
        if (active) btn.setAttribute('d2-cms-filter-active', '');
        else btn.removeAttribute('d2-cms-filter-active');

        // Sync native checkbox/radio checked state with the filter. Matters
        // when filters are changed programmatically or from another trigger.
        // d2-cms-filter-no-sync opts a control out: use it when two controls
        // drive the SAME field (e.g. a "1 or 2 rooms" shortcut next to a
        // 1/2/3/4 picker) and you don't want one to visually hijack the other.
        if (btn.tagName === 'INPUT' && !btn.hasAttribute('d2-cms-filter-no-sync')) {
          var t = btn.type;
          if ((t === 'checkbox' || t === 'radio') && btn.checked !== active) {
            btn.checked = active;
          }
        }
      });

      // Direction buttons — reflect the current sort dir (asc/desc). A
      // "toggle" button simply reports whichever direction is active so CSS
      // can still style it based on the current state.
      var dirBtns = this._buttonsForName('[d2-cms-direction]');
      var activeDir = self._sort ? self._sort.dir : null;
      dirBtns.forEach(function (btn) {
        var want = (attr(btn, 'd2-cms-direction') || 'toggle').trim();
        var isActive;
        if (want === 'asc' || want === 'desc') {
          isActive = activeDir === want;
        } else {
          // toggle: active whenever there IS a sort
          isActive = !!activeDir;
        }
        if (isActive && activeDir) {
          btn.setAttribute('d2-cms-direction-active', activeDir);
        } else {
          btn.removeAttribute('d2-cms-direction-active');
        }
      });

      // Native <select> sort controls — sync select.value to the active sort
      this._reflectSortSelects();

      // Native <select d2-cms-filter-field> controls — sync to active filter
      this._reflectFilterSelects();

      // Sort-label elements (custom dropdown trigger text, standalone display)
      this._reflectSortLabels();

      // Filter-label elements (custom dropdown trigger text for filters)
      this._reflectFilterLabels();

      // Hide/show exclusion toggle buttons — swap label + active attribute
      this._reflectToggleButtons();

      // [d2-cms-count] number inputs — mirror the current visible count
      this._syncCountInputs();
    }

    // For each <select> whose options carry d2-cms-sort, find the option that
    // matches the current _sort state and sync the select's value to it.
    // This keeps a native select in sync when sort is changed programmatically
    // or via a different UI element (e.g. custom dropdown item).
    // For each <select d2-cms-filter-field="key"> targeting this list, sync the
    // select's value to the active filter for that key (first value), or '' when
    // no filter is active. Keeps the dropdown correct after clear / programmatic
    // filter changes.
    _reflectFilterSelects() {
      var self = this;
      var selects = document.querySelectorAll('select[d2-cms-filter-field]');
      Array.prototype.forEach.call(selects, function (sel) {
        if (_resolveTargetName(sel) !== self.name) return;
        // Opted out — another control shares this field and must not move it.
        if (sel.hasAttribute('d2-cms-filter-no-sync')) return;
        var key = attr(sel, 'd2-cms-filter-field');
        var set = self._filters[key];
        var val = (set && set.size) ? String(Array.from(set)[0]) : '';
        if (sel.value !== val) sel.value = val;
      });
    }

    _reflectSortSelects() {
      var self = this;
      var selects = document.querySelectorAll('select');
      Array.prototype.forEach.call(selects, function (sel) {
        var sortEnabled = false;
        for (var i = 0; i < sel.options.length; i++) {
          if (sel.options[i].hasAttribute('d2-cms-sort')) { sortEnabled = true; break; }
        }
        if (!sortEnabled) return;
        if (_resolveTargetName(sel) !== self.name) return;

        var best = null, fieldOnly = null, clearOpt = null;
        for (var j = 0; j < sel.options.length; j++) {
          var o = sel.options[j];
          if (!o.hasAttribute('d2-cms-sort')) continue;
          var f = attr(o, 'd2-cms-sort');
          if (!f) { if (!clearOpt) clearOpt = o; continue; }
          if (!self._sort || f !== self._sort.field) continue;
          var d = attr(o, 'd2-cms-sort-dir');
          if (d === self._sort.dir) { best = o; break; }
          if (!d && !fieldOnly) fieldOnly = o;
        }
        var chosen = best || fieldOnly || (!self._sort ? clearOpt : null);
        if (chosen && sel.value !== chosen.value) sel.value = chosen.value;
      });
    }

    // Update any [d2-cms-sort-label] elements to the text of the option that
    // matches the current sort. Works with both native <option> inside a
    // <select> and custom [d2-cms-sort] items (divs / buttons). Original
    // textContent is remembered and restored when no sort is active.
    _reflectSortLabels() {
      var self = this;
      var labels = this._buttonsForName('[d2-cms-sort-label]');
      labels.forEach(function (label) {
        if (label._d2CmsSortLabelDefault == null) {
          label._d2CmsSortLabelDefault = label.textContent;
        }
        var def = label._d2CmsSortLabelDefault;
        if (!self._sort || !self._sort.field) {
          if (label.textContent !== def) label.textContent = def;
          return;
        }
        // Scope the lookup: when the label sits inside a Webflow dropdown (or
        // any [d2-cms-sort-scope] wrapper), only options within that same
        // scope can drive its text. This prevents unrelated sort triggers
        // elsewhere on the page (e.g. table-header sort buttons) from
        // hijacking a dropdown's trigger label.
        var scope = label.closest('[d2-cms-sort-scope], .w-dropdown') || null;
        var text = self._findActiveSortOptionText(self._sort.field, self._sort.dir, scope);
        var next = (text != null && text !== '') ? text : def;
        if (label.textContent !== next) label.textContent = next;
      });
    }

    // Returns the text (or `d2-cms-sort-option-label` override) of whichever
    // option element — <option> inside a targeted <select> or a targeted
    // [d2-cms-sort] div — best matches the active sort field + direction.
    // When `scope` is provided, only candidates inside that element count.
    _findActiveSortOptionText(field, dir, scope) {
      var self = this;
      var candidates = [];

      // <option> candidates — scope by their parent select's target
      var opts = document.querySelectorAll('option[d2-cms-sort]');
      for (var i = 0; i < opts.length; i++) {
        var sel = opts[i].closest('select');
        if (!sel) continue;
        if (_resolveTargetName(sel) !== self.name) continue;
        if (scope && !scope.contains(opts[i])) continue;
        candidates.push(opts[i]);
      }
      // [d2-cms-sort] divs / buttons targeting this list
      var btnCands = this._buttonsForName('[d2-cms-sort]');
      for (var b = 0; b < btnCands.length; b++) {
        if (scope && !scope.contains(btnCands[b])) continue;
        candidates.push(btnCands[b]);
      }

      var exact = null, fieldOnly = null;
      for (var j = 0; j < candidates.length; j++) {
        var c = candidates[j];
        if (attr(c, 'd2-cms-sort') !== field) continue;
        var cDir = attr(c, 'd2-cms-sort-dir');
        if (cDir === dir) { exact = c; break; }
        if (!cDir && !fieldOnly) fieldOnly = c;
      }
      var chosen = exact || fieldOnly;
      if (!chosen) return null;
      var explicit = attr(chosen, 'd2-cms-sort-option-label');
      if (explicit) return explicit;
      return (chosen.textContent || '').trim();
    }

    // Update any [d2-cms-filter-label] elements to reflect the active filter.
    // Works like sort labels: original textContent is remembered once and
    // restored whenever no filter is active for the bound key.
    //
    //   <div d2-cms-filter-label="status">Any status</div>   ← tracks "status" key
    //   <div d2-cms-filter-label>All filters</div>            ← tracks any key
    //
    // If multiple values are active for the key they're joined with ", ".
    _reflectFilterLabels() {
      var self = this;
      var labels = this._buttonsForName('[d2-cms-filter-label]');
      labels.forEach(function (label) {
        if (label._d2CmsFilterLabelDefault == null) {
          label._d2CmsFilterLabelDefault = label.textContent;
        }
        var def = label._d2CmsFilterLabelDefault;
        var key = attr(label, 'd2-cms-filter-label');
        // Only options inside the same dropdown/scope as the label can drive
        // its text — keeps unrelated filter triggers outside this dropdown
        // from overwriting the label.
        var scope = label.closest('[d2-cms-filter-scope], .w-dropdown') || null;

        var activeValues = [];
        if (key) {
          if (self._filters[key] && self._filters[key].size) {
            activeValues = Array.from(self._filters[key]);
          }
        } else {
          // No explicit key — show values from any active filter
          for (var k in self._filters) {
            if (!Object.prototype.hasOwnProperty.call(self._filters, k)) continue;
            if (!self._filters[k] || !self._filters[k].size) continue;
            var vs = Array.from(self._filters[k]);
            for (var i = 0; i < vs.length; i++) activeValues.push(vs[i]);
          }
        }

        // When scoped, keep only values whose matching [d2-cms-filter] option
        // lives inside this label's scope. A dropdown of "status" options
        // should stay on its default text when the user activates a different
        // filter (e.g. from a table-header chip).
        if (scope && activeValues.length) {
          activeValues = activeValues.filter(function (val) {
            return self._findActiveFilterOptionText(key, val, scope) != null;
          });
        }

        if (!activeValues.length) {
          if (label.textContent !== def) label.textContent = def;
          return;
        }

        var texts = activeValues.map(function (val) {
          var t = self._findActiveFilterOptionText(key, val, scope);
          return (t != null && t !== '') ? t : val;
        });
        var next = texts.join(', ');
        if (label.textContent !== next) label.textContent = next;
      });
    }

    // Returns the text (or `d2-cms-filter-option-label` override) of the
    // [d2-cms-filter] element matching the given key+value pair. When `key`
    // is null/empty the lookup matches on value alone. When `scope` is set,
    // only candidates inside that element count.
    _findActiveFilterOptionText(key, value, scope) {
      var candidates = this._buttonsForName('[d2-cms-filter]');
      for (var i = 0; i < candidates.length; i++) {
        if (scope && !scope.contains(candidates[i])) continue;
        var parsed = filterSpecFor(candidates[i]);
        if (!parsed) continue;
        if (key && parsed.key !== key) continue;
        // Multi-value triggers match if ANY of their values equals the lookup
        if (parsed.values.indexOf(value) === -1) continue;
        var explicit = attr(candidates[i], 'd2-cms-filter-option-label');
        if (explicit) return explicit;
        return (candidates[i].textContent || '').trim();
      }
      // Fallback: value set via <select d2-cms-filter-field="key"> — return the
      // matching option's text so a [d2-cms-filter-label] / dropdown toggle can
      // show the human-readable selection.
      if (key) {
        var selects = document.querySelectorAll('select[d2-cms-filter-field="' + key + '"]');
        for (var s = 0; s < selects.length; s++) {
          if (_resolveTargetName(selects[s]) !== this.name) continue;
          if (scope && !scope.contains(selects[s])) continue;
          var opts = selects[s].options;
          for (var o = 0; o < opts.length; o++) {
            if (String(opts[o].value) === String(value)) {
              return (opts[o].textContent || '').trim();
            }
          }
        }
      }
      return null;
    }

    _reflectLoadMoreButtons(visible, totalMatching) {
      var btns = this._buttonsForName('[d2-cms-load-more]')
        .concat(this._buttonsForName('[d2-cms-loadcount]'));
      // Treat "done" as: nothing more to reveal in the DOM AND no more
      // server-paginated pages to fetch. With Webflow pagination enabled, the
      // DOM starts with only page 1 so totalMatching reflects just that page —
      // the button must remain visible until the next-page cursor is null.
      var done = visible >= totalMatching && !this._nextPageUrl;
      var loadAllRequested = this._loadAllRequested;
      btns.forEach(function (btn) {
        // Auto-hide policy:
        //   • [d2-cms-load-more] (legacy) — hide when done.
        //   • [d2-cms-loadcount="all"] — hide when done AFTER the user has
        //     explicitly clicked it (tracked via _loadAllRequested). This
        //     avoids the button disappearing on init when some other module
        //     (e.g. range slider) pre-loads the full dataset in the
        //     background — there, the user never saw the button and has no
        //     opportunity to click it.
        //   • [d2-cms-loadcount="<number>"] — NEVER force-hide; authors can
        //     fade/disable via CSS on [d2-cms-load-more-done].
        var countAttr = attr(btn, 'd2-cms-loadcount');
        var hasCount = countAttr != null;
        var isAll = hasCount && countAttr.trim().toLowerCase() === 'all';
        var shouldForceHide = done && (!hasCount || (isAll && loadAllRequested));

        if (done) btn.setAttribute('d2-cms-load-more-done', '');
        else btn.removeAttribute('d2-cms-load-more-done');

        btn.style.display = shouldForceHide ? 'none' : '';
      });
    }

    /**
     * Find buttons that target THIS list. A button targets this list when:
     *   - It has d2-cms-target="<name>" or a multi-target containing name; OR
     *   - It is inside [d2-cms-list="<name>"] and has no d2-cms-target attr; OR
     *   - It is an orphan (no target, not inside any list) AND this is the only registered list.
     * Used for visual-state reflection — matches the click handler's resolution.
     */
    // True when at least one [d2-cms-load-more] or [d2-cms-loadcount] button
    // resolves to this list (explicit target, scoped, or orphan-solo). Used
    // to disable the scroll sentinel when the author provides a button —
    // otherwise scroll-mode would reveal everything the sentinel can see and
    // flip the button into its "done" (hidden) state on load.
    _hasCustomLoadButton() {
      if (this._buttonsForName('[d2-cms-load-more]').length) return true;
      if (this._buttonsForName('[d2-cms-loadcount]').length) return true;
      return false;
    }

    _buttonsForName(attrSelector) {
      var name = this.name;
      var explicit = _elementsTargeting(attrSelector, name);
      var scoped = Array.prototype.slice.call(
        document.querySelectorAll('[d2-cms-list="' + name + '"] ' + attrSelector + ':not([d2-cms-target])')
      );
      var result = explicit.concat(scoped);
      if (this._isSoloList()) {
        result = result.concat(this._orphansBySelector(attrSelector));
      }
      return result;
    }

    // -----------------------------------------------------------------------
    // IntersectionObserver sentinel for scroll mode
    // -----------------------------------------------------------------------
    _setupSentinel() {
      if (this.options.loadMode !== 'scroll') return;
      if (typeof IntersectionObserver === 'undefined') return;
      // If the author placed a custom load-more/loadcount button for this
      // list, the button is the authoritative pager — don't also install a
      // scroll sentinel that would progressively reveal everything on its
      // own. Without this, after a background preload (e.g. range slider
      // pre-fetching all server pages), the sentinel eats the whole list
      // and the "done" state hides the button on page load.
      if (this._hasCustomLoadButton()) return;

      this._sentinel = document.createElement('div');
      this._sentinel.setAttribute('d2-cms-sentinel', this.name);
      this._sentinel.style.cssText = 'width:100%;height:1px;flex:0 0 100%;';
      this.listEl.appendChild(this._sentinel);

      var self = this;
      var rootMargin = (this.options.scrollOffset || 0) + 'px';
      this._observer = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (!entries[i].isIntersecting) continue;
          var matching = self._countMatching();
          // Trigger when there's more to reveal OR more server pages to fetch.
          if (self._visibleCount < matching || self._nextPageUrl) {
            self.loadMore(self.options.perPage);
          }
        }
      }, { root: null, rootMargin: rootMargin + ' 0px', threshold: 0 });
    }

    _observeSentinel(shouldObserve) {
      if (!this._observer || !this._sentinel) return;
      this._observer.unobserve(this._sentinel);
      if (shouldObserve) this._observer.observe(this._sentinel);
    }
  }

  // ---------------------------------------------------------------------------
  // Module registration
  // ---------------------------------------------------------------------------
  var registry = {};

  // Close the nearest Webflow dropdown containing `el`. Webflow auto-closes
  // when a `.w-dropdown-link` is clicked, but our custom [d2-cms-sort] /
  // [d2-cms-filter] / [d2-cms-direction] triggers aren't dropdown-links — so
  // the dropdown stays open after a selection. We mirror Webflow's own close
  // path: strip `w--open` from the dropdown, toggle and list, flip aria, and
  // blur the toggle so it visually deactivates.
  function _closeContainingDropdown(el) {
    if (!el || !el.closest) return;
    var dd = el.closest('.w-dropdown');
    if (!dd) return;
    var toggle = dd.querySelector('.w-dropdown-toggle');
    var list = dd.querySelector('.w-dropdown-list');
    dd.classList.remove('w--open');
    if (toggle) {
      toggle.classList.remove('w--open');
      toggle.setAttribute('aria-expanded', 'false');
      if (typeof toggle.blur === 'function') toggle.blur();
    }
    if (list) list.classList.remove('w--open');
  }

  function _parseTargetNames(raw) {
    if (!raw) return [];
    var seen = {};
    return String(raw)
      .split(/[|,\s]+/)
      .map(function (name) { return name.trim(); })
      .filter(function (name) {
        if (!name || seen[name]) return false;
        seen[name] = true;
        return true;
      });
  }

  function _explicitTargetNames(triggerEl) {
    return _parseTargetNames(attr(triggerEl, 'd2-cms-target'));
  }

  function _targetIncludes(triggerEl, name) {
    return _explicitTargetNames(triggerEl).indexOf(name) !== -1;
  }

  function _elementsTargeting(baseSelector, name) {
    var nodes = document.querySelectorAll(baseSelector + '[d2-cms-target]');
    var out = [];
    for (var i = 0; i < nodes.length; i++) {
      if (_targetIncludes(nodes[i], name)) out.push(nodes[i]);
    }
    return out;
  }

  function _resolveTargetNames(triggerEl) {
    var explicit = attr(triggerEl, 'd2-cms-target');
    if (explicit) return _parseTargetNames(explicit);
    var ancestor = triggerEl.closest('[d2-cms-list]');
    if (ancestor) return [attr(ancestor, 'd2-cms-list')].filter(Boolean);
    var paginationTargets = _targetNamesFromPagination(triggerEl);
    if (paginationTargets.length) return paginationTargets;
    var keys = Object.keys(registry);
    if (keys.length === 1) return [keys[0]];
    return [];
  }

  function _targetNamesFromPagination(triggerEl) {
    var wrapper = triggerEl && triggerEl.closest && triggerEl.closest('.w-pagination-wrapper');
    if (!wrapper || !wrapper.parentElement) return [];

    var names = [];
    var seen = {};
    var lists = wrapper.parentElement.querySelectorAll('[d2-cms-list]');
    for (var i = 0; i < lists.length; i++) {
      var name = attr(lists[i], 'd2-cms-list');
      if (!name || seen[name]) continue;
      seen[name] = true;
      names.push(name);
    }
    return names;
  }

  function _resolveTargetName(triggerEl) {
    var names = _resolveTargetNames(triggerEl);
    return names.length ? names[0] : null;
  }

  function _instancesForTargetNames(names) {
    var out = [];
    for (var i = 0; i < names.length; i++) {
      var instance = registry[names[i]];
      if (instance) out.push(instance);
    }
    return out;
  }

  function _syncFiltersFrom(source, targets) {
    if (!source || !targets.length) return;
    var filters = source._filtersAsObject();
    targets.forEach(function (target) {
      target.filter(filters);
    });
  }

  function _syncSortFrom(source, targets) {
    if (!source || !targets.length) return;
    targets.forEach(function (target) {
      if (source._sort && source._sort.field) {
        target.sort(source._sort.field, source._sort.dir, source._sort.order);
      } else {
        target.clearSort();
      }
    });
  }

  window.digi2.cms = {
    createList: function (name, options) {
      if (registry[name]) {
        console.warn('[digi2.cms] "' + name + '" already exists. Destroy it first or use a different name.');
        return registry[name];
      }
      var instance = new CMSList(name, options);
      registry[name] = instance;
      return instance;
    },

    create: function (name, options) {
      return this.createList(name, options);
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
  };

  // ---------------------------------------------------------------------------
  // Attribute-only init — lets users configure lists entirely via HTML, no JS
  // required. Scans the DOM for [d2-cms-list] elements and creates a list for
  // each one that hasn't already been registered via digi2.cms.createList().
  //
  //   <div d2-cms-list="products"
  //        d2-cms-per-page="8"
  //        d2-cms-load-mode="scroll"
  //        d2-cms-sort-by="price"           ← default sort field (asc by default)
  //        d2-cms-sort-dir="desc"           ← optional override ("desc")
  //        d2-cms-filter-match="AND"
  //        d2-cms-hidden-class="is-hidden"
  //        d2-cms-scroll-offset="300"> … </div>
  //
  // Any option not provided falls back to the constructor defaults. Sort dir
  // defaults to 'asc' (A→Z / 0→9) — a plain `d2-cms-sort-by="title"` is enough.
  // ---------------------------------------------------------------------------
  function _optionsFromAttributes(el) {
    var opts = {};
    var v;

    v = attr(el, 'd2-cms-per-page');
    if (v != null && v !== '') { var n = parseInt(v, 10); if (!isNaN(n)) opts.perPage = n; }

    v = attr(el, 'd2-cms-load-mode');
    if (v === 'more') opts.loadMode = 'button';   // "more" is an alias for "button"
    else if (v === 'scroll' || v === 'button' || v === 'all') opts.loadMode = v;

    v = attr(el, 'd2-cms-scroll-offset');
    if (v != null && v !== '') { var so = parseInt(v, 10); if (!isNaN(so)) opts.scrollOffset = so; }

    v = attr(el, 'd2-cms-sort-by');
    if (v) {
      var dir = attr(el, 'd2-cms-sort-dir');
      var orderRaw = attr(el, 'd2-cms-sort-order');
      var order = orderRaw ? orderRaw.split('|').map(function (s) { return s.trim(); }).filter(Boolean) : null;
      opts.defaultSort = {
        field: v,
        dir: dir === 'desc' ? 'desc' : 'asc',
        order: order && order.length ? order : undefined,
      };
      // A list-level sort-by + sort-order is the BASE ordering only: it drives
      // the initial render, but a user-initiated sort replaces it entirely
      // (groupPersist:false). Clearing the sort restores the base order.
      if (order && order.length) {
        opts.groupBy = v;
        opts.groupOrder = order.slice();
        opts.groupPersist = false;
      }
    }

    // Explicit group-sort attributes override the implicit default above and
    // stay persistent: the group order keeps ranking items even while the
    // user sorts another column (classic tiebreaker behavior).
    var gb = attr(el, 'd2-cms-group-by');
    var goRaw = attr(el, 'd2-cms-group-order');
    if (gb && goRaw) {
      var go = goRaw.split('|').map(function (s) { return s.trim(); }).filter(Boolean);
      if (go.length) {
        opts.groupBy = gb;
        opts.groupOrder = go;
        opts.groupPersist = true;
      }
    }

    v = attr(el, 'd2-cms-filter-match');
    if (v === 'AND' || v === 'OR') opts.filterMatchMode = v;

    v = attr(el, 'd2-cms-hidden-class');
    if (v) opts.hiddenClass = v;

    v = attr(el, 'd2-cms-hide-pagination');
    if (v === 'false') opts.hideNativePagination = false;

    return opts;
  }

  var _autoNameCounter = 0;
  function _autoInitFromDOM() {
    // Alias: some authors name the list container with d2-cms-instance instead
    // of d2-cms-list. Normalize to d2-cms-list up front so every downstream
    // resolver (findList, scoped selectors, fetch matching, target buttons)
    // keys off one attribute uniformly.
    var aliased = document.querySelectorAll('[d2-cms-instance]:not([d2-cms-list])');
    for (var a = 0; a < aliased.length; a++) {
      var av = attr(aliased[a], 'd2-cms-instance');
      if (av != null && av !== '') aliased[a].setAttribute('d2-cms-list', av);
    }
    var nodes = document.querySelectorAll('[d2-cms-list]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      // Skip elements that are inside another list (they'd be items, not lists)
      if (el.parentElement && el.parentElement.closest('[d2-cms-list]')) continue;

      var name = attr(el, 'd2-cms-list');
      if (!name) {
        // Auto-generate a name when `d2-cms-list` is present but empty
        do { name = '_auto_' + (++_autoNameCounter); } while (registry[name]);
        el.setAttribute('d2-cms-list', name);
      }
      if (registry[name]) continue;
      window.digi2.cms.createList(name, _optionsFromAttributes(el));
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _autoInitFromDOM);
  } else {
    // Defer one tick so any synchronous digi2.cms.createList(...) user script
    // running right after the module loads wins over auto-init.
    setTimeout(_autoInitFromDOM, 0);
  }

  // ---------------------------------------------------------------------------
  // Global delegated click handler — handles sort, filter, load-more buttons
  // for ANY registered list without each instance attaching its own listeners.
  // ---------------------------------------------------------------------------
  document.addEventListener('click', function (e) {
    // Capture phase (see 3rd arg on addEventListener) — we must beat
    // Webflow's own .w-pagination-next / .w-pagination-previous handler
    // when the author reuses those anchors as d2-cms-loadcount buttons.
    var target = e.target;
    if (!target || !target.closest) return;

    var sortBtn = target.closest('[d2-cms-sort]');
    var filterBtn = target.closest('[d2-cms-filter]');
    // [d2-cms-load-more] = reveal perPage more (back-compat).
    // [d2-cms-loadcount="all|<n>"] = explicit chunk size:
    //   "all" → reveal everything remaining,
    //   "<n>" (e.g. "10") → reveal N more,
    //   empty/missing → falls back to perPage.
    var loadBtn = target.closest('[d2-cms-load-more], [d2-cms-loadcount]');
    var dirBtn = target.closest('[d2-cms-direction]');
    var clearBtn = target.closest('[d2-cms-clear]');
    var toggleBtn = target.closest('[d2-cms-toggle]');
    var stepBtn = target.closest('[d2-cms-count-step]');
    var applyBtn = target.closest('[d2-cms-apply]');

    // Checkbox/radio inputs drive filters via the 'change' event — let the
    // browser toggle `checked` natively and skip the click path here.
    if (filterBtn && filterBtn.tagName === 'INPUT'
        && (filterBtn.type === 'checkbox' || filterBtn.type === 'radio')) {
      filterBtn = null;
    }

    var btn = sortBtn || filterBtn || loadBtn || dirBtn || clearBtn || toggleBtn || stepBtn || applyBtn;
    if (!btn) return;

    var names = _resolveTargetNames(btn);
    var instances = _instancesForTargetNames(names);
    if (!instances.length) return;
    var instance = instances[0];
    var mirrors = instances.slice(1);

    e.preventDefault();
    // Critical when the button is Webflow's own .w-pagination-next anchor
    // reused as our load trigger: Webflow attaches an element-level click
    // handler that fires BEFORE document-bubble, doing AJAX page-nav and
    // mutating the URL. We run this listener in capture phase (see the
    // addEventListener call below), and stopImmediatePropagation here so
    // Webflow's handler on the anchor never sees the click.
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
    else e.stopPropagation();

    if (sortBtn) {
      var field = attr(sortBtn, 'd2-cms-sort');
      var forced = attr(sortBtn, 'd2-cms-sort-dir');
      var orderRaw = attr(sortBtn, 'd2-cms-sort-order');
      var order = orderRaw ? orderRaw.split('|').map(function (s) { return s.trim(); }).filter(Boolean) : undefined;
      instance.sort(field, forced || undefined, order);
      _syncSortFrom(instance, mirrors);
    } else if (filterBtn) {
      var parsed = filterSpecFor(filterBtn);
      if (parsed) {
        instance._batchFilter(parsed.key, parsed.values, 'toggle');
        _syncFiltersFrom(instance, mirrors);
      }
    } else if (loadBtn) {
      var countAttr = attr(loadBtn, 'd2-cms-loadcount');
      if (countAttr != null) {
        var trimmed = countAttr.trim().toLowerCase();
        if (trimmed === 'all') {
          instances.forEach(function (cms) { cms.loadAll(); });
        } else {
          var nParsed = parseInt(trimmed, 10);
          instances.forEach(function (cms) {
            cms.loadMore(!isNaN(nParsed) && nParsed > 0 ? nParsed : undefined);
          });
        }
      } else {
        instances.forEach(function (cms) { cms.loadMore(); });
      }
    } else if (dirBtn) {
      var dirVal = (attr(dirBtn, 'd2-cms-direction') || 'toggle').trim();
      instance.setDirection(dirVal || 'toggle');
      _syncSortFrom(instance, mirrors);
    } else if (clearBtn) {
      // d2-cms-clear                → clear all facet + range filters
      // d2-cms-clear="all"          → also clears sort
      // d2-cms-clear="tag"          → clear ONLY the "tag" filter key / range field
      // d2-cms-clear="tag|floor"    → clear only those fields (pipe-separated)
      var clearVal = (attr(clearBtn, 'd2-cms-clear') || '').trim();
      var clearLower = clearVal.toLowerCase();
      if (clearVal && clearLower !== 'all') {
        var fields = clearVal.split('|').map(function (s) { return s.trim(); }).filter(Boolean);
        instances.forEach(function (cms) {
          fields.forEach(function (f) {
            if (typeof cms.removeFilter === 'function') cms.removeFilter(f); // unchecks bound checkboxes/radios
            if (typeof cms.clearRange === 'function') cms.clearRange(f);      // no-op when f isn't a range field
          });
        });
        _resetRangeSlidersFor(names, fields);
      } else {
        var alsoSort = clearLower === 'all';
        instances.forEach(function (cms) {
          cms.clearFilters();      // also clears range filters internally
          if (alsoSort && typeof cms.clearSort === 'function') cms.clearSort();
        });
        _resetRangeSlidersFor(names);   // snap slider handles back to full extent
      }
    } else if (toggleBtn) {
      // Hide/show switch — one button flips an exclusion on/off and swaps its
      // own label. d2-cms-toggle="status:sprzedane" hides sold items when on.
      var tParsed = parseFilterAttr(attr(toggleBtn, 'd2-cms-toggle'));
      if (tParsed) {
        instances.forEach(function (cms) {
          cms.toggleExclude(tParsed.key, tParsed.values, 'toggle');
        });
      }
    } else if (stepBtn) {
      // Increment/decrement the visible count. d2-cms-count-step="1" / "-1"
      // (empty → 1). Steps relative to the current visible count.
      var stepRaw = (attr(stepBtn, 'd2-cms-count-step') || '').trim();
      var step = parseInt(stepRaw, 10);
      if (isNaN(step) || step === 0) step = 1;
      instances.forEach(function (cms) {
        cms.setVisibleCount(cms._visibleCount + step);
      });
    } else if (applyBtn) {
      // Deferred filtering — commit the pending draft to every targeted list.
      instances.forEach(function (cms) { cms.applyFilters(); });
    }

    // Close any Webflow dropdown wrapping the clicked trigger. No-op when the
    // trigger isn't inside a .w-dropdown (e.g. standalone buttons, load-more).
    _closeContainingDropdown(btn);
  }, true);

  // ---------------------------------------------------------------------------
  // Delegated 'change' handler — native <select> sort controls
  //
  //   <select d2-cms-target="apartments">
  //     <option value="none">Default order</option>   <!-- clears sort -->
  //     <option value="price-asc"  d2-cms-sort="price" d2-cms-sort-dir="asc">Price: low → high</option>
  //     <option value="price-desc" d2-cms-sort="price" d2-cms-sort-dir="desc">Price: high → low</option>
  //     <option value="area-desc"  d2-cms-sort="area"  d2-cms-sort-dir="desc">Biggest first</option>
  //   </select>
  //
  // Selected option's attrs drive the sort. An option with no `d2-cms-sort`
  // (or an empty value) clears the sort. Selects are explicit choices — no
  // toggle behavior; direction defaults to 'asc' when the option omits it.
  // ---------------------------------------------------------------------------
  document.addEventListener('change', function (e) {
    var target = e.target;
    if (!target) return;

    // ---- <input d2-cms-count> — set exact visible count ----
    // Typing a number (committed on Enter/blur) reveals that many items.
    // Clamped to the input's optional min/max (default min 1).
    if (target.tagName === 'INPUT' && target.hasAttribute('d2-cms-count')) {
      var cnames = _resolveTargetNames(target);
      var cinstances = _instancesForTargetNames(cnames);
      if (!cinstances.length) return;
      var n = parseInt(target.value, 10);
      if (isNaN(n)) return;
      var cmin = parseInt(attr(target, 'd2-cms-count-min'), 10);
      var cmax = parseInt(attr(target, 'd2-cms-count-max'), 10);
      if (isNaN(cmin)) cmin = 1;
      if (n < cmin) n = cmin;
      if (!isNaN(cmax) && n > cmax) n = cmax;
      cinstances.forEach(function (cms) { cms.setVisibleCount(n); });
      return;
    }

    // ---- <input type="checkbox|radio" d2-cms-filter="key:value"> ----
    // Checkbox → toggle the value for its key (multi-select semantics).
    // Radio    → replace whatever is active for the key with this value
    //            (single-select semantics; unchecking another radio of the
    //            same group is handled by the browser, which doesn't fire
    //            a `change` event for the deselected one — so we clear the
    //            key before adding to keep state clean).
    if (target.tagName === 'INPUT' && target.hasAttribute('d2-cms-filter')
        && (target.type === 'checkbox' || target.type === 'radio')) {
      var fparsed = filterSpecFor(target);
      if (!fparsed) return;
      var fnames = _resolveTargetNames(target);
      var finstances = _instancesForTargetNames(fnames);
      if (!finstances.length) return;
      var finstance = finstances[0];

      if (target.type === 'radio') {
        if (target.checked) finstance._batchFilter(fparsed.key, fparsed.values, 'replace');
        else finstance.removeFilter(fparsed.key);
      } else {
        finstance._batchFilter(fparsed.key, fparsed.values, target.checked ? 'add' : 'remove');
      }
      _syncFiltersFrom(finstance, finstances.slice(1));
      return;
    }

    if (target.tagName !== 'SELECT') return;

    // ---- <select d2-cms-filter-field="floor"> — value-based facet filter ----
    // Selected <option value="3"> filters key "floor" to "3". An empty value
    // (e.g. <option value="">Any</option>) clears that key. Single-select
    // semantics: the chosen value replaces whatever was active for the key.
    if (target.hasAttribute('d2-cms-filter-field')) {
      var fkey = attr(target, 'd2-cms-filter-field');
      var snames = _resolveTargetNames(target);
      var sinstances = _instancesForTargetNames(snames);
      if (!sinstances.length) return;
      var sval = target.value;
      sinstances.forEach(function (cms) {
        if (sval === '' || sval == null) cms.removeFilter(fkey);
        else cms._batchFilter(fkey, [sval], 'replace');
      });
      _syncFiltersFrom(sinstances[0], sinstances.slice(1));
      return;
    }

    // Only handle selects that carry any sort-bound option
    var sortEnabled = false;
    for (var i = 0; i < target.options.length; i++) {
      if (target.options[i].hasAttribute('d2-cms-sort')) { sortEnabled = true; break; }
    }
    if (!sortEnabled) return;

    var opt = target.options[target.selectedIndex];
    var names = _resolveTargetNames(target);
    if (!names.length && opt) names = _resolveTargetNames(opt);
    var instances = _instancesForTargetNames(names);
    if (!instances.length) return;

    var field = opt ? attr(opt, 'd2-cms-sort') : null;
    if (!field) {
      instances.forEach(function (cms) { cms.clearSort(); });
      return;
    }

    var forced = attr(opt, 'd2-cms-sort-dir');
    var orderRaw = attr(opt, 'd2-cms-sort-order');
    var order = orderRaw
      ? orderRaw.split('|').map(function (s) { return s.trim(); }).filter(Boolean)
      : undefined;
    instances.forEach(function (cms) {
      cms.sort(field, forced || 'asc', order);
    });
  });

  // ---------------------------------------------------------------------------
  // Dual-handle range slider — numeric range filter UI
  //
  // Markup (all attributes go on the elements shown; styling is yours):
  //
  //   <div d2-cms-range
  //        d2-cms-range-field="price"          <!-- item field to filter -->
  //        d2-cms-range-min="100000"           <!-- optional: auto-detected -->
  //        d2-cms-range-max="2000000"          <!-- optional: auto-detected -->
  //        d2-cms-range-step="10000"           <!-- optional: default 1 -->
  //        d2-cms-range-snap                    <!-- optional: outward rounding to step — auto bounds + drag (min↓ max↑) -->
  //        d2-cms-range-format="thousands"     <!-- thousands | plain -->
  //        d2-cms-range-prefix=""              <!-- optional text before -->
  //        d2-cms-range-suffix=" PLN"          <!-- optional text after -->
  //        d2-cms-target="apartments">         <!-- optional scoping -->
  //     <div d2-cms-range-display="min">0</div>
  //     <div d2-cms-range-track>
  //       <div d2-cms-range-fill></div>
  //       <div d2-cms-range-handle="min" tabindex="0"></div>
  //       <div d2-cms-range-handle="max" tabindex="0"></div>
  //     </div>
  //     <div d2-cms-range-display="max">0</div>
  //   </div>
  //
  // Drag with pointer, keyboard arrows for ±step (shift = ×10), Home/End jump
  // to bounds. Releasing a handle at the full extent clears the range filter
  // instead of keeping a redundant "match everything" clause.
  // ---------------------------------------------------------------------------
  // Parse a display-format pattern like "0,000.00 PLN" into its parts.
  // Returns null when the string contains no digit placeholder (in which
  // case the caller falls back to the keyword format modes).
  //
  //   "0,000.00 PLN"  → { prefix:'',  suffix:' PLN', decimals:2, useThousands:true }
  //   "$0,000"        → { prefix:'$', suffix:'',     decimals:0, useThousands:true }
  //   "00.000"        → { prefix:'',  suffix:'',     decimals:3, useThousands:false }
  //   "0.00 m²"       → { prefix:'',  suffix:' m²',  decimals:2, useThousands:false }
  function parseRangePattern(pattern) {
    if (!pattern) return null;
    var match = pattern.match(/[0.,]+/);
    if (!match || match[0].indexOf('0') === -1) return null;
    var placeholder = match[0];
    var idx = match.index;
    var lastDot = placeholder.lastIndexOf('.');
    var intPart, decimals;
    if (lastDot !== -1) {
      intPart = placeholder.substring(0, lastDot);
      decimals = placeholder.length - lastDot - 1;
    } else {
      intPart = placeholder;
      decimals = 0;
    }
    return {
      prefix: pattern.substring(0, idx),
      suffix: pattern.substring(idx + placeholder.length),
      decimals: decimals,
      useThousands: intPart.indexOf(',') !== -1,
    };
  }

  class D2RangeSlider {
    constructor(wrapper) {
      this.wrapper = wrapper;
      this.field = attr(wrapper, 'd2-cms-range-field');
      if (!this.field) return;

      this.track = wrapper.querySelector('[d2-cms-range-track]');
      this.fill = wrapper.querySelector('[d2-cms-range-fill]');
      this.minHandle = wrapper.querySelector('[d2-cms-range-handle="min"]');
      this.maxHandle = wrapper.querySelector('[d2-cms-range-handle="max"]');
      this.minDisplay = wrapper.querySelector('[d2-cms-range-display="min"]');
      this.maxDisplay = wrapper.querySelector('[d2-cms-range-display="max"]');
      // Fallback: if no explicit [d2-cms-range-track], infer it from the handles'
      // shared parent. Lets users skip the track attribute when structure is obvious.
      if (!this.track && this.minHandle && this.maxHandle &&
          this.minHandle.parentElement === this.maxHandle.parentElement) {
        this.track = this.minHandle.parentElement;
      }
      if (!this.track || !this.minHandle || !this.maxHandle) return;

      // The max display sits at the track's right edge, so when its width is
      // locked by a bare d2-static-width (on itself or a wrapper) the value
      // must stay right-anchored — otherwise shorter values drift left,
      // leaving a gap against the edge. Default the anchor to "right" here;
      // an explicit d2-static-width="left|center|right" is respected as-is.
      if (this.maxDisplay && typeof this.maxDisplay.closest === 'function') {
        var sw = this.maxDisplay.closest('[d2-static-width]');
        if (sw && !attr(sw, 'd2-static-width')) {
          sw.setAttribute('d2-static-width', 'right');
          var swApi = typeof window !== 'undefined' && window.digi2 && window.digi2.staticWidth;
          if (swApi && typeof swApi.apply === 'function') swApi.apply(sw);
        }
      }

      this.step = parseFloat(attr(wrapper, 'd2-cms-range-step')) || 1;
      // Optional: snap AUTO-DETECTED bounds to the nearest step multiple —
      // min floored down, max ceiled up. Gives "nice" round ends (e.g. 5→210
      // instead of 7→207.25) without ever excluding a real item: min only
      // ever moves lower, max only ever moves higher. Explicit
      // d2-cms-range-min/-max are respected as-is and never snapped.
      // Presence = on; set ="false" to keep off explicitly.
      this.snap = wrapper.hasAttribute('d2-cms-range-snap')
        && attr(wrapper, 'd2-cms-range-snap') !== 'false';
      // `displayformat` is the preferred name; `format` kept as alias.
      // Keyword modes:
      //   thousands (default) — "1,600,000" / "23.1"   (locale, natural decimals)
      //   float               — "420,000.00"           (locale, forced N decimals from step)
      //   integer             — "24"                   (rounded, locale)
      //   plain               — "1600000"              (raw, no formatting)
      //   pln / pl            — "1 600 000" / "23,10"  (pl-PL: space thousands, comma decimal)
      //   eur / de            — "1.600.000" / "23,10"  (de-DE: dot thousands, comma decimal)
      //   usd / en            — "1,600,000" / "23.10"  (en-US: comma thousands, dot decimal)
      //   Currency keywords are format-only — no currency symbol is appended.
      //   Pair with d2-cms-range-suffix=" PLN" if you want a unit.
      // Pattern mode — any value containing at least one '0' is a template:
      //   "0,000.00 PLN"  →  locale thousands + 2 decimals, " PLN" appended
      //   "$0,000"        →  "$" prefix + locale thousands, no decimals
      //   "0.00 m²"       →  2 decimals + " m²"
      //   "00.000"        →  3 decimals, no thousands
      // Rules in patterns: ',' means thousands separator (locale-rendered),
      // '.' is the decimal point, '0' is a digit placeholder. When a pattern
      // is used, d2-cms-range-prefix / -suffix are ignored — everything goes
      // in the template itself.
      var rawFormat = attr(wrapper, 'd2-cms-range-displayformat')
                   || attr(wrapper, 'd2-cms-range-format')
                   || 'thousands';
      var known = { thousands: 1, float: 1, integer: 1, plain: 1 };
      // Locale aliases → BCP-47 tags for toLocaleString. The alias only sets
      // number formatting; the unit stays author-controlled (static label or
      // d2-cms-range-suffix) so we never double up an existing "PLN"/"zł".
      var localeAliases = {
        pln: 'pl-PL', pl: 'pl-PL',
        eur: 'de-DE', de: 'de-DE',
        usd: 'en-US', en: 'en-US',
      };
      var lowered = rawFormat.toLowerCase();
      if (known[lowered]) {
        this.displayFormat = lowered;
        this._pattern = null;
        this._locale = null;
      } else if (localeAliases[lowered]) {
        this.displayFormat = 'locale';
        this._locale = localeAliases[lowered];
        this._pattern = null;
      } else {
        this._pattern = parseRangePattern(rawFormat);
        this.displayFormat = this._pattern ? 'pattern' : 'thousands';
        this._locale = null;
      }

      // Only used when no pattern — pattern templates embed their own
      // prefix/suffix so these attrs become redundant.
      this.prefix = attr(wrapper, 'd2-cms-range-prefix') || '';
      this.suffix = attr(wrapper, 'd2-cms-range-suffix') || '';

      var attrMin = parseFloat(attr(wrapper, 'd2-cms-range-min'));
      var attrMax = parseFloat(attr(wrapper, 'd2-cms-range-max'));
      this._attrMin = isNaN(attrMin) ? null : attrMin;
      this._attrMax = isNaN(attrMax) ? null : attrMax;

      // Default/initial handle positions. If either narrows the full range,
      // the filter is applied on init so the list loads already scoped.
      var attrDefMin = parseFloat(attr(wrapper, 'd2-cms-range-default-min'));
      var attrDefMax = parseFloat(attr(wrapper, 'd2-cms-range-default-max'));
      this._defaultMin = isNaN(attrDefMin) ? null : attrDefMin;
      this._defaultMax = isNaN(attrDefMax) ? null : attrDefMax;

      // Bounds track what the list is actually showing: they are measured from
      // the items passing the other filters, and re-measured whenever those
      // change (a tab that filters the list, a chip, a dropdown) or when a tab
      // switch swaps which of several bound lists is visible.
      // d2-cms-range-static-bounds opts out — bounds are then measured once
      // across the whole dataset and never move.
      this.dynamicBounds = !wrapper.hasAttribute('d2-cms-range-static-bounds');

      this.cms = null;
      this.cmsTargets = [];   // lists the slider currently drives (visible ones)
      this.allTargets = [];   // every list the slider is bound to
      this.min = 0;
      this.max = 100;
      this.currentMin = 0;
      this.currentMax = 100;
      // True once bounds came from real item values — lets a later re-measure
      // that finds nothing keep the last known scale instead of resetting.
      this._measured = false;
      this._dragging = false;
      // True once the user has dragged or keyed the slider. Until then, a
      // background refresh (e.g. after loading more server pages) is free to
      // snap the handles to the new full extent — nothing the user set is
      // being overwritten.
      this._userTouched = false;

      this._resolveBounds();
      this._attachEvents();
      this._render();
      // If default positions narrow the range, apply the filter on init so
      // the list loads already scoped to the default selection.
      if (this.currentMin > this.min || this.currentMax < this.max) {
        this._applyToCms();
      }

      // If Webflow pagination is enabled on the target list, our _resolveBounds
      // measured min/max from page 1 only — which caps the slider's reachable
      // range at whatever prices happen to be on the first page. Preload every
      // remaining server page so the slider reflects the full dataset, then
      // refresh to re-measure bounds.
      var preloadTargets = this.cmsTargets.filter(function (cms) { return cms._nextPageUrl; });
      if (preloadTargets.length) {
        var _slf = this;
        Promise.all(preloadTargets.map(function (cms) { return cms._ensureAllLoaded(); })).then(function () {
          if (_slf.track) _slf.refresh();
        });
      }
    }

    // Of the bound lists, the ones the slider currently speaks for. A single
    // target always wins (nothing to choose between). With several, only the
    // visible lists count — so a slider shared by tabbed lists measures the
    // tab the user is looking at. Falls back to all of them when none is
    // visible (the whole block sits in a closed panel) — otherwise the slider
    // would collapse to its 0–100 default while off-screen.
    _activeTargets(all) {
      if (!this.dynamicBounds || all.length < 2) return all;
      var visible = all.filter(function (cms) { return cms._isListVisible(); });
      return visible.length ? visible : all;
    }

    _resolveBounds() {
      var names = _resolveTargetNames(this.wrapper);
      this.allTargets = _instancesForTargetNames(names);
      this.cmsTargets = this._activeTargets(this.allTargets);
      this.cms = this.cmsTargets.length ? this.cmsTargets[0] : null;

      var min = this._attrMin, max = this._attrMax;
      if ((min == null || max == null) && this.cmsTargets.length) {
        var lo = Infinity, hi = -Infinity;
        for (var c = 0; c < this.cmsTargets.length; c++) {
          var target = this.cmsTargets[c];
          // Measure the filtered set (minus our own range) so the scale
          // follows the tab/chips the user picked. With static bounds, or on
          // a list too old to know the helper, fall back to every item.
          var items = (this.dynamicBounds && typeof target._itemsMatchingExcept === 'function')
            ? target._itemsMatchingExcept(this.field)
            : (target.items || []);
          for (var i = 0; i < items.length; i++) {
            var v = parseLooseNumber(items[i].fields[this.field]);
            if (isNaN(v)) continue;
            if (v < lo) lo = v;
            if (v > hi) hi = v;
          }
        }
        if (isFinite(lo) && isFinite(hi)) {
          // Snap only the sides we auto-detect: min down, max up to a step
          // multiple. Sides fixed via attr keep their exact author value.
          if (min == null) min = this.snap ? Math.floor(lo / this.step) * this.step : lo;
          if (max == null) max = this.snap ? Math.ceil(hi / this.step) * this.step : hi;
        } else if (this._measured) {
          // The other filters match nothing right now. Keep the last real
          // scale rather than collapsing the track to the 0–100 default —
          // the user still needs a slider to drag back out of the dead end.
          if (min == null) min = this.min;
          if (max == null) max = this.max;
        }
        // A zero-span measurement is left as it is on purpose. It can now only
        // come from a facet — one tab, one category, one matching flat — where
        // "900 000 to 900 000" is the truth about what is on offer, and the
        // visitor can always un-pick the facet. Before sliders stopped
        // measuring each other it also came from a sibling slider, and there
        // it was a trap: the widget went dead with no way back.
        if (min != null && max != null) this._measured = true;
      }
      if (min == null) min = 0;
      if (max == null) max = 100;
      if (max < min) max = min;

      this.min = min;
      this.max = max;

      // Start handles at the configured defaults when provided, otherwise at
      // the full extent. Clamped into [min, max] and kept in order.
      var startMin = (this._defaultMin != null) ? this._defaultMin : min;
      var startMax = (this._defaultMax != null) ? this._defaultMax : max;
      startMin = Math.max(min, Math.min(max, startMin));
      startMax = Math.max(min, Math.min(max, startMax));
      if (startMin > startMax) startMin = startMax;
      this.currentMin = startMin;
      this.currentMax = startMax;
    }

    // Re-detect bounds after the list has been refreshed externally. If the
    // user hasn't interacted yet, snap handles to the new full extent —
    // otherwise the old page-1 bounds would stick and prevent dragging into
    // the newly-loaded range. After interaction, preserve the user's picks
    // via clamping into the new [min, max].
    refresh() {
      // Capture BEFORE _resolveBounds — it destructively resets
      // this.currentMin/Max to the (clamped) defaults, so the else branch
      // below would otherwise operate on already-overwritten values and the
      // user's drag selection could never be preserved across a refresh.
      var prevMin = this.currentMin;
      var prevMax = this.currentMax;
      var touched = this._userTouched;
      this._resolveBounds();
      if (!touched || prevMax < this.min || prevMin > this.max) {
        // Untouched slider: snap to the new full extent. This is the init
        // path where page-1 bounds get replaced by the full dataset bounds
        // after _ensureAllLoaded completes — handles must follow so the
        // narrow page-1 range doesn't stick and filter out newly-loaded rows.
        //
        // Same treatment when the user's pick no longer overlaps the new
        // scale at all (a 300–500k selection meeting a 900k–1.6M tab):
        // clamping would pin both handles to one end and show nothing, so the
        // selection is dropped instead.
        this.currentMin = this.min;
        this.currentMax = this.max;
        this._userTouched = false;
      } else {
        this.currentMin = Math.max(this.min, Math.min(prevMin, this.max));
        this.currentMax = Math.max(this.min, Math.min(prevMax, this.max));
      }
      this._render();
      this._applyToCms(true);
    }

    // Called after a tab switch, for sliders bound to SEVERAL lists (a pipe
    // target across tabbed lists): the one now visible takes over. The lists
    // left behind get their range filter dropped, since no slider represents
    // it any more, and refresh() re-measures against the new one.
    //
    // A slider bound to a single list has nothing to swap — it only re-renders,
    // because one that initialised inside a hidden panel measured its handles
    // as 0-wide and positioned them without the centering offset. Its bounds
    // still follow the tab, via the cms:filter path, whenever the tab filters
    // that list.
    syncToVisible() {
      if (!this.track) return false;
      if (!this.dynamicBounds || this.allTargets.length < 2) {
        this._render();
        return false;
      }

      var next = this._activeTargets(this.allTargets);
      var prev = this.cmsTargets;
      var same = next.length === prev.length && next.every(function (cms) {
        return prev.indexOf(cms) !== -1;
      });
      if (same) {
        this._render();
        return false;
      }

      var field = this.field;
      prev.forEach(function (cms) {
        if (next.indexOf(cms) === -1 && typeof cms.clearRange === 'function') {
          cms.clearRange(field);
        }
      });

      this._userTouched = false;   // another dataset — start from its full extent
      this.refresh();

      // A list revealed for the first time may still have Webflow server pages
      // pending, so its items only cover page 1. Pull the rest, then re-measure.
      var pending = this.cmsTargets.filter(function (cms) { return cms._nextPageUrl; });
      if (pending.length) {
        var self = this;
        Promise.all(pending.map(function (cms) { return cms._ensureAllLoaded(); })).then(function () {
          if (self.track) self.refresh();
        });
      }
      return true;
    }

    // Reset handles to the full extent and drop the range filter. Used by
    // [d2-cms-clear] so a "clear filters" button also resets the sliders.
    reset() {
      this.currentMin = this.min;
      this.currentMax = this.max;
      this._userTouched = false;
      this._render();
      this._applyToCms();   // full extent => clears the range filter
    }

    _attachEvents() {
      var self = this;
      // Disable native touch gestures on the slider surface so dragging a
      // handle doesn't scroll the page underneath.
      if (this.track) this.track.style.touchAction = 'none';
      [this.minHandle, this.maxHandle].forEach(function (handle, idx) {
        var isMax = idx === 1;
        handle.style.touchAction = 'none';

        handle.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          if (handle.setPointerCapture) {
            try { handle.setPointerCapture(e.pointerId); } catch (err) {}
          }
          handle.setAttribute('d2-cms-range-dragging', '');
          // Re-measuring mid-drag would move the value/pixel mapping under the
          // finger: the same screen position would resolve to a different
          // number between two pointermove events, and the handle jumps.
          self._dragging = true;

          var onMove = function (ev) { self._dragTo(ev.clientX, isMax); };
          var onUp = function () {
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', onUp);
            document.removeEventListener('pointercancel', onUp);
            handle.removeAttribute('d2-cms-range-dragging');
            self._dragging = false;
          };
          document.addEventListener('pointermove', onMove);
          document.addEventListener('pointerup', onUp);
          document.addEventListener('pointercancel', onUp);
        });

        handle.addEventListener('keydown', function (e) {
          var k = e.key;
          var mult = e.shiftKey ? 10 : 1;
          var delta = 0;
          if (k === 'ArrowRight' || k === 'ArrowUp') delta = self.step * mult;
          else if (k === 'ArrowLeft' || k === 'ArrowDown') delta = -self.step * mult;
          else if (k === 'Home') { self._setHandle(isMax ? self.currentMin + self.step : self.min, isMax); e.preventDefault(); return; }
          else if (k === 'End') { self._setHandle(isMax ? self.max : self.currentMax - self.step, isMax); e.preventDefault(); return; }
          else return;
          self._setHandle((isMax ? self.currentMax : self.currentMin) + delta, isMax);
          e.preventDefault();
        });
      });

      // Click on the track jumps the nearest handle to the click position.
      this.track.addEventListener('pointerdown', function (e) {
        if (e.target !== self.track && e.target !== self.fill) return;
        var val = self._pointerValue(e.clientX);
        var midpoint = (self.currentMin + self.currentMax) / 2;
        self._setHandle(val, val > midpoint);
      });
    }

    _dragTo(clientX, isMax) {
      this._setHandle(this._pointerValue(clientX), isMax);
    }

    _pointerValue(clientX) {
      var rect = this.track.getBoundingClientRect();
      if (!rect.width) return this.min;
      var ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return this.min + ratio * (this.max - this.min);
    }

    _setHandle(val, isMax) {
      // Any call into _setHandle is user-initiated (drag, keyboard, track
      // click, Home/End). Mark the slider touched so a later refresh() from
      // background page loads preserves the user's range instead of snapping
      // back to the new full extent.
      var firstTouch = !this._userTouched;
      this._userTouched = true;

      // On the first user interaction with this slider, enter "filter mode"
      // on the target CMS:
      //   • _ensureAllLoaded — pull every remaining server page so the range
      //     filter applies across the full dataset (slider init usually did
      //     this already; this is a safety net if init ran before the list
      //     was populated).
      //   • _loadAllRequested = true — _reflectLoadMoreButtons reads this to
      //     hide [d2-cms-load-more] / [d2-cms-loadcount="all"] once done;
      //     those buttons don't make sense while the author is filtering.
      //   • _visibleCount = items.length — a paginated "show first N" mode
      //     would otherwise clip the filtered set to the initial chunk;
      //     expand it so every matching item is visible.
      if (firstTouch && this.cmsTargets.length) {
        this.cmsTargets.forEach(function (_cms) {
          if (!_cms) return;
        _cms._loadAllRequested = true;
        _cms._visibleCount = _cms.items.length;
        _cms._ensureAllLoaded().then(function () {
          _cms._visibleCount = _cms.items.length;
          _cms._render();
        });
        });
      }

      // With d2-cms-range-snap, snap the live handle value outward — min floors
      // down, max ceils up — so dragging never rounds a value inward and clips
      // items sitting just past the handle. Without snap, round to nearest (the
      // handle lands on the closest tick, classic slider feel).
      var snapped = this.snap
        ? (isMax ? Math.ceil(val / this.step) * this.step
                 : Math.floor(val / this.step) * this.step)
        : Math.round(val / this.step) * this.step;
      // Guard against float drift so labels don't show "419999.9999999"
      var decimals = (String(this.step).split('.')[1] || '').length;
      if (decimals) snapped = parseFloat(snapped.toFixed(decimals));

      if (isMax) {
        var minFloor = this.currentMin + this.step;
        if (snapped < minFloor) snapped = minFloor;
        if (snapped > this.max) snapped = this.max;
        if (snapped === this.currentMax) return;
        this.currentMax = snapped;
      } else {
        var maxCeil = this.currentMax - this.step;
        if (snapped > maxCeil) snapped = maxCeil;
        if (snapped < this.min) snapped = this.min;
        if (snapped === this.currentMin) return;
        this.currentMin = snapped;
      }
      this._render();
      this._applyToCms();
    }

    _render() {
      var span = this.max - this.min;
      var minPct = span > 0 ? ((this.currentMin - this.min) / span) * 100 : 0;
      var maxPct = span > 0 ? ((this.currentMax - this.min) / span) * 100 : 100;

      // Center each handle's visual midpoint on its value position. Without
      // this offset, `left: 0%` puts the handle's LEFT edge on the min tick
      // (so the handle sits half past the start visually) and `left: 100%`
      // pushes the handle entirely past the max tick. Using margin-left (not
      // transform) avoids clobbering any transform the user set in CSS for
      // vertical centering (e.g. `transform: translateY(-50%)`).
      var minHalf = (this.minHandle.offsetWidth || 0) / 2;
      var maxHalf = (this.maxHandle.offsetWidth || 0) / 2;
      this.minHandle.style.left = minPct + '%';
      this.maxHandle.style.left = maxPct + '%';
      this.minHandle.style.marginLeft = (-minHalf) + 'px';
      this.maxHandle.style.marginLeft = (-maxHalf) + 'px';
      if (this.fill) {
        // Fill runs between handle CENTERS — matches the visually-centered
        // handles above, so no gap at the extremes.
        this.fill.style.left = minPct + '%';
        this.fill.style.width = Math.max(0, maxPct - minPct) + '%';
      }
      if (this.minDisplay) this.minDisplay.textContent = this._fmt(this.currentMin);
      if (this.maxDisplay) this.maxDisplay.textContent = this._fmt(this.currentMax);

      this.minHandle.setAttribute('aria-valuenow', String(this.currentMin));
      this.minHandle.setAttribute('aria-valuemin', String(this.min));
      this.minHandle.setAttribute('aria-valuemax', String(this.currentMax));
      this.maxHandle.setAttribute('aria-valuenow', String(this.currentMax));
      this.maxHandle.setAttribute('aria-valuemin', String(this.currentMin));
      this.maxHandle.setAttribute('aria-valuemax', String(this.max));

      // Active-state flag on the wrapper when the range is narrowed. Purely
      // for CSS hooks — the filter is applied via _applyToCms regardless.
      if (this.currentMin > this.min || this.currentMax < this.max) {
        this.wrapper.setAttribute('d2-cms-range-active', '');
      } else {
        this.wrapper.removeAttribute('d2-cms-range-active');
      }
    }

    _fmt(val) {
      var body;
      var fmt = this.displayFormat;
      if (fmt === 'pattern' && this._pattern) {
        var p = this._pattern;
        if (p.useThousands) {
          try {
            body = val.toLocaleString(undefined, {
              minimumFractionDigits: p.decimals,
              maximumFractionDigits: p.decimals,
            });
          } catch (e) { body = val.toFixed(p.decimals); }
        } else {
          body = val.toFixed(p.decimals);
        }
        return p.prefix + body + p.suffix;
      }
      if (fmt === 'plain') {
        body = String(val);
      } else if (fmt === 'locale') {
        // Locale aliases (pln, eur, usd…): use the mapped BCP-47 tag.
        // Decimals follow the step's precision (like 'float' mode) so
        // "0.01" step → always 2 decimals, integer step → 0.
        var ldec = (String(this.step).split('.')[1] || '').length;
        try {
          body = val.toLocaleString(this._locale, {
            minimumFractionDigits: ldec,
            maximumFractionDigits: ldec,
          });
        } catch (e) { body = val.toFixed(ldec); }
      } else if (fmt === 'integer') {
        var rounded = Math.round(val);
        try { body = rounded.toLocaleString(); }
        catch (e) { body = String(rounded); }
      } else if (fmt === 'float') {
        // Preserve exactly as many decimals as the step implies — prevents
        // "420,000" collapsing to no decimals when the slider is at a round
        // tick. Good for prices/areas where trailing zeros matter.
        var decimals = (String(this.step).split('.')[1] || '').length;
        try {
          body = val.toLocaleString(undefined, {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals,
          });
        } catch (e) { body = val.toFixed(decimals); }
      } else {
        // 'thousands' (default) — locale formatting, natural decimals
        try { body = val.toLocaleString(); }
        catch (e) { body = String(val); }
      }
      return this.prefix + body + this.suffix;
    }

    // `systemic` marks a write the module made on the user's behalf (handles
    // re-fitted to a new scale), as opposed to one they dragged out.
    _applyToCms(systemic) {
      if (!this.cmsTargets.length) return;
      var self = this;
      var full = this.currentMin <= this.min && this.currentMax >= this.max;
      this.cmsTargets.forEach(function (cms) {
        // Skip writes that change nothing. Re-measuring runs off cms:filter,
        // so a no-op write would re-render the list and fire the event again —
        // a slider rescaling itself into a loop.
        var cur = cms._rangeFilters && cms._rangeFilters[self.field];
        if (full) {
          if (!cur) return;
          var wasPending = cms._pendingApply;
          cms.clearRange(self.field);
          if (systemic) self._commitSystemic(cms, wasPending);
        } else if (!cur || cur.min !== self.currentMin || cur.max !== self.currentMax) {
          var pending = cms._pendingApply;
          cms.setRange(self.field, self.currentMin, self.currentMax);
          if (systemic) self._commitSystemic(cms, pending);
        }
      });
    }

    // In [d2-cms-apply] mode every filter write lands in a draft and waits for
    // the Apply button. A systemic write must not: the handles already show
    // the new state, so leaving it staged would mark Apply "pending" for a
    // change the user never made — and keep the list filtered by a range the
    // slider no longer displays. Commit just this field into the rendered
    // snapshot and restore whatever pending state the draft had.
    _commitSystemic(cms, wasPending) {
      if (!cms._deferMode) return;
      var live = cms._rangeFilters[this.field];
      if (live) cms._committedRangeFilters[this.field] = { min: live.min, max: live.max };
      else delete cms._committedRangeFilters[this.field];
      cms._pendingApply = wasPending;
      cms._render();
      if (typeof cms._updateApplyButtons === 'function') cms._updateApplyButtons();
    }
  }

  var _rangeRegistry = [];

  // Reset every range slider bound to any of the given list names (used by
  // the [d2-cms-clear] trigger so sliders snap back to their full extent).
  // Snap range sliders back to full extent. When `fields` is a non-empty array,
  // only sliders bound to one of those fields are reset (used by field-scoped
  // d2-cms-clear); otherwise every slider for the named lists is reset.
  function _resetRangeSlidersFor(names, fields) {
    if (!names || !names.length) return;
    var scoped = Array.isArray(fields) && fields.length;
    _rangeRegistry.forEach(function (s) {
      if (scoped && fields.indexOf(s.field) === -1) return;
      // Match against every bound list, not just the currently visible ones —
      // a clear button should reset the slider whichever tab is open.
      var bound = (s.allTargets && s.allTargets.length) ? s.allTargets : s.cmsTargets;
      var hit = bound && bound.some(function (cms) {
        return names.indexOf(cms.name) !== -1;
      });
      if (hit && typeof s.reset === 'function') s.reset();
    });
  }

  // Re-measure every slider bound to `listName` against the list's current
  // result set. Fired from cms:filter, so tab chips, dropdowns and checkboxes
  // all rescale the sliders — a price slider on the "Domy" tab ends at the
  // most expensive house, not at the most expensive row in the whole CMS.
  //
  // The guard keeps it to a single round: refresh() writes the range filter
  // back to the list, which fires cms:filter again. One pass rescales every
  // slider off the same state; re-entering would let two sliders on one list
  // chase each other.
  var _rescaling = false;
  function _rescaleRangeSlidersFor(listName) {
    if (_rescaling || !listName) return;
    _rescaling = true;
    try {
      _rangeRegistry.forEach(function (s) {
        if (!s.track || !s.dynamicBounds) return;
        if (s._dragging) return;      // never rescale the slider under the finger
        var bound = s.cmsTargets || [];
        for (var i = 0; i < bound.length; i++) {
          if (bound[i].name === listName) { s.refresh(); return; }
        }
      });
    } finally {
      _rescaling = false;
    }
  }

  function _autoInitRangeSliders() {
    var wrappers = document.querySelectorAll('[d2-cms-range]');
    for (var i = 0; i < wrappers.length; i++) {
      var w = wrappers[i];
      if (w._d2RangeInit) continue;
      w._d2RangeInit = true;
      var s = new D2RangeSlider(w);
      if (s && s.field) _rangeRegistry.push(s);
    }
  }

  // Range sliders rely on the CMS list being initialized first (for
  // auto-detecting min/max from item values), so run AFTER the list init.
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      setTimeout(_autoInitRangeSliders, 0);
    });
  } else {
    setTimeout(_autoInitRangeSliders, 0);
  }

  // Expose manual refresh so callers can re-detect bounds after dynamic
  // content changes (e.g. adding items via another script).
  window.digi2.cms.refreshRanges = function () {
    _rangeRegistry.forEach(function (s) { s.refresh(); });
    _autoInitRangeSliders();
  };

  // Tab switches change which list is visible — let the now-visible list
  // rewrite SHARED (pipe-target) counters with its own numbers, and let
  // sliders shared by those lists re-measure their bounds against the newly
  // shown one. The tabs module emits 'tabs:change' after opening a panel.
  if (window.digi2 && typeof window.digi2.on === 'function') {
    // Any filter change on a list rescales its sliders to the new result set.
    window.digi2.on('cms:filter', function (data) {
      _rescaleRangeSlidersFor(data && data.list);
    });

    window.digi2.on('tabs:change', function () {
      setTimeout(function () {
        _rangeRegistry.forEach(function (s) {
          if (typeof s.syncToVisible === 'function') s.syncToVisible();
        });
        for (var k in registry) {
          var inst = registry[k];
          if (inst && inst._lastCounts && inst._isListVisible()) {
            inst._updateDisplayElements(inst._lastCounts);
          }
        }
      }, 0);
    });
  }
})();
