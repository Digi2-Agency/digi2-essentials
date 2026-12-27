/**
 * digi2 — Phone Module
 * Loaded automatically by digi2-loader.js when d2-phone is present.
 *
 * Phone number layout, length check, dialing code without a plus and the value
 * that is sent — set per site. A page without d2-phone never loads this file
 * and its phone fields work exactly as before.
 *
 *   <script src="…/digi2-loader.min.js" d2-phone
 *     d2-phone-format="PL:600-100-200"
 *     d2-phone-output="digits"></script>
 *
 * The flag on the loader tag (or a <digi2-module>) covers every input[type=tel]
 * of the page, also in popups and in fields added later. d2-phone="false" on a
 * field, its form or any wrapper leaves that part of the page alone. Without the
 * page flag only fields with d2-phone on them (or on a wrapper) are handled.
 *
 * Settings — on the loader tag for the whole site, on a wrapper / form / field
 * to change them there (the closest one wins; format and length: per country):
 *   d2-phone-format="PL:600-100-200|UA:00 000 00 00"
 *                                 layout per country, written as a sample
 *                                 number: a digit (or #) is a digit, the rest
 *                                 (space - . ( )) is a separator. "*" = every
 *                                 country not listed, "none" = digits only,
 *                                 no country = d2-phone-country. Default:
 *                                 digits only
 *   d2-phone-length="PL:9|DE:7-11"
 *                                 number of digits without the dialing code.
 *                                 Default: PL 9, other countries their own
 *                                 range (table below)
 *   d2-phone-country="PL"         country of a number without a dialing code,
 *                                 when the field has no d2-country-picker
 *   d2-phone-detect-code="false"  do not recognise 0048… and 48… as +48…
 *   d2-phone-output="digits"      what is sent: digits (and a leading + when
 *                                 the number carries its dialing code) or
 *                                 "formatted" = as shown (default)
 *   d2-phone-message-short="…"    texts of the errors; {length} = the number
 *   d2-phone-message-long="…"     of digits the country needs
 *   d2-phone-message-code="…"     no such dialing code
 *   d2-phone-message-zero="…"     a Polish number with a zero in front
 *   [d2-phone-error-text]         your own element for the text in a form
 *                                 without d2-forms (else the browser's bubble)
 *
 * With d2-forms the result is its `phone` rule: the text goes to
 * [d2-form-error-text], errors are named phoneShort / phoneLong / phoneCode /
 * phoneZero (also keys of errorMessages). With d2-country-picker the country is the
 * picker's, in both modes.
 *
 * A field nobody can correct (hidden, read-only, disabled) never stops the form.
 *
 * Too many digits are never cut: the number stays in the field, without
 * separators, and is refused. Because the module checks the number itself, it
 * takes `pattern` and a short `maxlength` off the fields it handles.
 *
 * API: digi2.phone.init({ country, format, length, detectCode, output, messages })
 *      digi2.phone.create(input, opts) / .get(input) / .destroy(input) / .list()
 *      digi2.phone.check('+48 600 100 200', opts?) → { valid, error, country, national, formatted, value }
 * Event: digi2.on('phone:invalid', ({ input, reason }) => {})  — submit refused
 *        by this module (reason: short | long | code | zero), never the number
 */
(function () {
  'use strict';

  window.digi2 = window.digi2 || {};

  // ---------------------------------------------------------------------------
  // Countries: ISO + dialing code + how many digits a national number has.
  // Codes are the country picker's (tests/phone.test.js compares the two).
  // Lengths: shortest and longest fixed-line or mobile number in libphonenumber
  // (metadata of libphonenumber-js 1.13.19), cut to the 15 digits of E.164.
  // Poland is 9: the 7-digit entry there is a local number without its area code.
  // ---------------------------------------------------------------------------
  var PACKED = 'AF93:9|AL355:8-9|DZ213:8-9|AD376:6-9|AO244:9|AI1:10|AG1:10|SA966:9|AR54:10-11|AM374:8|AW297:7|AU61:9|AT43:4-13|AZ994:9|BS1:10|BH973:8|BD880:6-10|BB1:10|BE32:8-9|BZ501:7|BJ229:10|BM1:10|BT975:7-8|BY375:9|BO591:8|BA387:8-9|BW267:7-8|BR55:10-11|BN673:7|IO246:7|VG1:10|BG359:6-9|BF226:8|BI257:8|CL56:9|CN86:7-11|HR385:8-9|CI225:10|CW599:7-8|CY357:8|TD235:8|ME382:8|CZ420:9|DK45:8|CD243:7-10|DM1:10|DO1:10|DJ253:8|EG20:8-10|EC593:8-9|ER291:7|EE372:7-8|SZ268:8|ET251:9|FK500:5|FJ679:7|PH63:6-10|FI358:5-10|FR33:9|GA241:7-8|GM220:7-9|GH233:9|GI350:8|GR30:10|GD1:10|GL299:6|GE995:9|GU1:10|GG44:10|GY592:7|GF594:9|GP590:9|GT502:8|GN224:8-9|GW245:9|GQ240:9|HT509:8|ES34:9|NL31:9-11|HN504:8|IN91:10|ID62:7-12|IQ964:8-10|IR98:6-10|IE353:7-10|IS354:7-9|IL972:8-12|JM1:10|JP81:9-10|YE967:7-9|JE44:10|JO962:8-9|KY1:10|KH855:8-9|CM237:9|CA1:10|QA974:8|KZ7:10|KE254:7-9|KG996:9|KI686:5-8|CO57:8-10|KM269:7|CG242:9|KR82:5-10|KP850:8-10|XK383:8-12|CR506:8|CU53:6-10|KW965:8|LA856:8-10|LS266:8|LB961:7-8|LR231:7-9|LY218:9|LI423:7-9|LT370:8|LU352:4-11|LV371:8|MK389:8|MG261:9|YT262:9|MW265:7-9|MV960:7|MY60:8-10|ML223:8|MT356:8|MP1:10|MA212:9|MQ596:9|MR222:8|MU230:7-8|MX52:10|FM691:7|MM95:6-10|MD373:8|MC377:8-9|MN976:8-10|MS1:10|MZ258:8-9|NA264:8-9|NR674:7|NP977:8-10|BQ599:7|DE49:5-13|NE227:8|NG234:10|NI505:8|NU683:4-7|NF672:6|NO47:8|NC687:6|NZ64:8-10|OM968:8|PK92:9-10|PW680:7|PA507:7-8|PG675:7-8|PY595:7-9|PE51:8-9|PF689:8|PL48:9|PR1:10|PT351:9|ZA27:5-9|CF236:8|CV238:7|RE262:9|RU7:10|RO40:6-9|RW250:8-9|EH212:9|KN1:10|LC1:10|VC1:10|BL590:9|MF590:9|PM508:6-9|SV503:8|WS685:5-10|AS1:10|SM378:8-10|SN221:9|RS381:7-12|SC248:7|SL232:8|SG65:8|SX1:10|SK421:6-9|SI386:8|SO252:6-9|HK852:8|MO853:8|LK94:9|US1:10|SD249:9|SS211:9|SR597:6-7|SJ47:8|SY963:8-9|CH41:9|SE46:7-9|TJ992:9|TH66:8-9|TW886:8-9|TZ255:9|PS970:8-9|TL670:7-8|TG228:8|TK690:4-7|TO676:5-7|TA290:4|TT1:10|TN216:8|TR90:10|TM993:8|TC1:10|TV688:5-7|UG256:9|UA380:9|UY598:8|UZ998:9|VU678:5-7|WF681:6|VA39:6-11|VE58:10|HU36:8-9|GB44:9-10|VN84:9-10|IT39:6-12|CX61:9|IM44:10|SH290:4-5|AC247:5|AX358:6-10|CK682:5|VI1:10|CC61:9|MH692:7|FO298:6|SB677:5-7|ST239:7|ZM260:9|ZW263:9|AE971:8-9';

  // Who owns a code shared by several countries — same list as country-picker.
  var PRIMARY = { 1: 'US', 7: 'RU', 39: 'IT', 44: 'GB', 47: 'NO', 61: 'AU', 212: 'MA', 262: 'RE', 290: 'SH', 358: 'FI', 590: 'GP', 599: 'CW' };

  // Here a national number may really start with 0. Everywhere else a leading
  // zero is the trunk prefix (067… in Ukraine, 0151… in Germany) and goes.
  var ZERO_COUNTS = ' BF BJ CG CI GA IT RW SM TJ VA ';
  // Here nobody dials a zero in front any more, so 0671234567 is a foreign
  // number (Ukrainian) without its code. Taking the zero off would make it
  // somebody else's correct number: it stays and the number is refused. It stays
  // in an unfinished number too: 067123, out of the field, back and 4567 would
  // otherwise end as 671-234-567.
  var ZERO_REFUSED = ' PL ';
  function inList(list, country) { return list.indexOf(' ' + country.iso + ' ') !== -1; }

  var MAX_E164 = 15;
  // Below this a maxlength would cut a pasted number before we see it.
  var SAFE_MAXLENGTH = 40;

  var _byIso = null;
  var _byDial = null;
  function tables() {
    if (_byIso) return;
    _byIso = {};
    _byDial = {};
    PACKED.split('|').forEach(function (row) {
      var m = /^([A-Z]{2})(\d+):(\d+)(?:-(\d+))?$/.exec(row);
      if (!m) return;
      var c = { iso: m[1], dial: m[2], min: +m[3], max: +(m[4] || m[3]) };
      _byIso[c.iso] = c;
      if (!_byDial[c.dial] || PRIMARY[c.dial] === c.iso) _byDial[c.dial] = c;
    });
  }
  function byIso(iso) { tables(); return _byIso[String(iso || '').toUpperCase()] || null; }

  // "380671234567" → the country of the code and the rest. No code is the
  // beginning of another one, so the first match is the only one. A country
  // already chosen wins over the usual owner of a shared code (CA over US).
  function splitCode(digits, preferIso) {
    tables();
    for (var len = 1; len <= 3; len++) {
      var dial = digits.slice(0, len);
      if (dial.length < len || !_byDial[dial]) continue;
      var prefer = byIso(preferIso);
      return { country: prefer && prefer.dial === dial ? prefer : _byDial[dial], national: digits.slice(len) };
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Texts
  // ---------------------------------------------------------------------------
  var TEXT = {
    pl: {
      short: 'Numer telefonu jest za krótki. Wymagana liczba cyfr: {length}.',
      long: 'Numer telefonu jest za długi. Wymagana liczba cyfr: {length}.',
      shortIntl: 'Numer telefonu jest za krótki. Wymagana liczba cyfr bez kierunkowego: {length}.',
      longIntl: 'Numer telefonu jest za długi. Wymagana liczba cyfr bez kierunkowego: {length}.',
      code: 'Nie ma takiego numeru kierunkowego. Sprawdź cyfry po znaku +.',
      zero: 'Polski numer nie zaczyna się od zera. Przy numerze z zagranicy wybierz kraj albo wpisz kierunkowy po znaku +.',
      zeroPlain: 'Polski numer nie zaczyna się od zera. Przy numerze z zagranicy wpisz kierunkowy po znaku +.',
    },
    en: {
      short: 'The phone number is too short. Digits needed: {length}.',
      long: 'The phone number is too long. Digits needed: {length}.',
      shortIntl: 'The phone number is too short. Digits needed after the dialing code: {length}.',
      longIntl: 'The phone number is too long. Digits needed after the dialing code: {length}.',
      code: 'There is no such dialing code. Check the digits after the + sign.',
      zero: 'A Polish number does not start with a zero. For a number from abroad choose the country or type the dialing code after a + sign.',
      zeroPlain: 'A Polish number does not start with a zero. For a number from abroad type the dialing code after a + sign.',
    },
  };
  var RULE = { short: 'phoneShort', long: 'phoneLong', code: 'phoneCode', zero: 'phoneZero' };

  // Same order as the country picker: /en in the address, <html lang>, Polish.
  function lang() {
    var known = function (v) {
      var m = /^(pl|en)(-|$)/.exec(String(v || '').trim().toLowerCase());
      return m ? m[1] : null;
    };
    var parts = [];
    try { parts = String(window.location.pathname || '').split('/'); } catch (e) { /* no location */ }
    for (var i = 0; i < parts.length; i++) if (known(parts[i])) return known(parts[i]);
    var html = document.documentElement && document.documentElement.getAttribute
      ? document.documentElement.getAttribute('lang') : '';
    return known(html) || (html ? 'en' : 'pl');
  }

  // ---------------------------------------------------------------------------
  // Settings
  // ---------------------------------------------------------------------------
  function _log(action, data) { if (window.digi2.log) window.digi2.log('phone', action, data); }

  var _warned = {};
  function warn(text) {
    if (_warned[text]) return;
    _warned[text] = true;
    console.warn('[digi2.phone] ' + text);
  }

  function isOff(v) { return /^(false|off|no|0)$/i.test(String(v == null ? '' : v).trim()); }

  function sel(name, tag) { return (tag || '') + '[' + name + '], ' + (tag || '') + '[data-' + name + ']'; }

  // raw: a text may contain ; and @, which digi2.attr reads as breakpoints.
  function read(el, name, raw) {
    var key = el.hasAttribute(name) ? name : 'data-' + name;
    if (!el.hasAttribute(key)) return null;
    if (raw || typeof window.digi2.attr !== 'function') return el.getAttribute(key);
    return window.digi2.attr(el, key, '');
  }

  // Loader tag and <digi2-module> declarations that carry anything of ours.
  var _pageEls = null;
  function pageEls() {
    if (_pageEls) return _pageEls;
    var out = [];
    var all = document.querySelectorAll('script, digi2-module, digi2-modules, [d2-module], [d2-modules]');
    Array.prototype.forEach.call(all, function (el) {
      var attrs = el.attributes || [];
      for (var i = 0; i < attrs.length; i++) {
        var listed = attrs[i].name === 'd2-modules' && /(^|[\s,])(d2-)?phone([\s,]|$)/.test(attrs[i].value || '');
        if (listed || /^(data-)?d2-phone($|-)/.test(attrs[i].name)) { out.push(el); return; }
      }
    });
    if (document.readyState !== 'loading') _pageEls = out;
    return out;
  }

  var _site = null;          // options of init()

  function pageOn() {
    if (_site) return true;
    var els = pageEls();
    return els.length > 0 && !els.some(function (el) { return isOff(read(el, 'd2-phone')); });
  }

  // Every value of one setting, strongest first: create() → the closest
  // element → init() → the page. An empty attribute counts as not set.
  function levels(input, opts, option, name, raw) {
    var out = [];
    var add = function (v) { if (v !== null && v !== undefined && v !== '') out.push(v); };
    if (opts) add(opts[option]);
    var host = input && input.closest ? input.closest(sel(name)) : null;
    if (host) add(read(host, name, raw));
    if (_site) add(_site[option]);
    pageEls().forEach(function (el) { add(read(el, name, raw)); });
    return out;
  }

  // 'PL:600-100-200|*:none' or { PL: '600-100-200' } → { PL: parsed, '*': parsed }
  function perCountry(value, home, parse) {
    var out = {};
    var put = function (key, v) {
      var parsed = parse(v);
      if (parsed === undefined) { warn('"' + v + '" (' + key + ') is not a valid value, ignored.'); return; }
      out[key] = parsed;
    };
    if (typeof value === 'object') {
      if (Array.isArray(value)) { put(home, value); return out; }
      Object.keys(value).forEach(function (k) {
        if (k !== '*' && !byIso(k)) warn('unknown country "' + k + '", ignored.');
        else put(k.toUpperCase(), value[k]);
      });
      return out;
    }
    String(value).split('|').forEach(function (entry) {
      var m = /^\s*(?:([A-Za-z]{2}|\*)\s*:)?\s*(.*?)\s*$/.exec(entry);
      if (!m || !m[2]) return;
      if (m[1] && m[1] !== '*' && !byIso(m[1])) { warn('unknown country "' + m[1] + '", ignored.'); return; }
      put(m[1] ? m[1].toUpperCase() : home, m[2]);
    });
    return out;
  }

  // null = digits only. Separators: only what the d2-forms phone filter keeps.
  function parseFormat(v) {
    var s = String(v == null ? '' : v).trim();
    if (/^none$/i.test(s)) return null;
    return /^[\d# \-.()]+$/.test(s) && /[\d#]/.test(s) ? s : undefined;
  }

  function parseLength(v) {
    var m = Array.isArray(v) ? [0, v[0], v[1]] : /^\s*(\d+)\s*(?:[-–]\s*(\d+))?\s*$/.exec(String(v));
    if (!m) return undefined;
    var min = +m[1], max = m[2] == null ? min : +m[2];
    return min > 0 && max >= min ? { min: min, max: max } : undefined;
  }

  function pick(maps, iso) {
    var i;
    for (i = 0; i < maps.length; i++) if (iso in maps[i]) return maps[i][iso];
    for (i = 0; i < maps.length; i++) if ('*' in maps[i]) return maps[i]['*'];
    return undefined;
  }

  function settings(input, opts) {
    var first = function (option, name, raw) { return levels(input, opts, option, name, raw)[0]; };
    var home = byIso(first('country', 'd2-phone-country'));
    if (!home) home = byIso('PL');
    var maps = function (option, name, parse) {
      return levels(input, opts, option, name).map(function (v) { return perCountry(v, home.iso, parse); });
    };
    var formats = maps('format', 'd2-phone-format', parseFormat);
    var lengths = maps('length', 'd2-phone-length', parseLength);
    var output = String(first('output', 'd2-phone-output') || 'formatted').toLowerCase();
    if (output !== 'digits' && output !== 'formatted') {
      warn('output "' + output + '" is neither digits nor formatted, using formatted.');
      output = 'formatted';
    }
    var detect = first('detectCode', 'd2-phone-detect-code');
    return {
      home: home,
      output: output,
      detect: detect === undefined ? true : !isOff(detect),
      format: function (iso) { return pick(formats, iso) || null; },
      length: function (c) {
        var set = pick(lengths, c.iso);
        return set || { min: c.min, max: c.max };
      },
    };
  }

  // The site's own text for one error, or the built-in one.
  function message(input, opts, result) {
    var kind = result.error;
    var own = null;
    var take = function (o) { if (!own && o && o.messages && o.messages[kind]) own = String(o.messages[kind]); };
    var name = 'd2-phone-message-' + kind;
    take(opts);
    var host = !own && input && input.closest ? input.closest(sel(name)) : null;
    if (host) own = read(host, name, true);
    take(_site);
    if (!own) pageEls().forEach(function (el) { own = own || read(el, name, true); });
    var t = TEXT[lang()];
    var variant = kind + (kind === 'zero' ? (result.picker ? '' : 'Plain') : result.intl ? 'Intl' : '');
    var text = own || t[variant] || t[kind];
    var len = result.length;
    return text.replace(/\{length\}/g, !len ? '' : len.min === len.max ? String(len.min) : len.min + '–' + len.max);
  }

  // ---------------------------------------------------------------------------
  // The number itself — no DOM here
  // ---------------------------------------------------------------------------
  // Digits into the layout; a separator appears with the digit after it. More
  // digits than the layout has places: they follow the last group.
  function lay(digits, pattern) {
    if (!pattern) return digits;
    var out = '', wait = '', d = 0;
    for (var i = 0; i < pattern.length && d < digits.length; i++) {
      if (/[\d#]/.test(pattern.charAt(i))) { out += wait + digits.charAt(d++); wait = ''; }
      else wait += pattern.charAt(i);
    }
    return out + digits.slice(d);
  }

  /**
   * One reading of what stands in the field.
   * ctx: mode     'plain' (no picker) | 'separate' | 'prefix' (picker modes)
   *      country  the picker's country, or the home country
   *      cfg      settings()
   *      free     digits may be moved out or dropped: the caret is at the end,
   *               or the text was pasted / filled in. While somebody types "+48"
   *               in front of a finished number, "+6…" is not yet Malaysia.
   *      commit   the visitor left the field or sends the form
   * → { text, country, national, error, intl, length }
   */
  function analyse(raw, ctx) {
    var s = String(raw == null ? '' : raw);
    var cfg = ctx.cfg;
    var here = ctx.country;
    var digits = s.replace(/\D/g, '');
    var plus = /^[^\d+]*\+/.test(s);
    if (!plus && cfg.detect && digits.length > 2 && digits.indexOf('00') === 0) { plus = true; digits = digits.slice(2); }

    var result = function (country, national, text, intl) {
      var len = country ? cfg.length(country) : null;
      var error = null;
      if (country && national) error = national.length < len.min ? 'short' : national.length > len.max ? 'long' : null;
      // Its own error, whatever the length: "too long, 9 digits" would make the
      // visitor delete the zero and send somebody else's number.
      if (country && national.charAt(0) === '0' && inList(ZERO_REFUSED, country)) error = 'zero';
      return { text: text, country: country || here, national: national, error: error, intl: !!intl, picker: ctx.mode !== 'plain', length: len };
    };
    var layout = function (country, national) {
      return national.length > cfg.length(country).max ? national : lay(national, cfg.format(country.iso));
    };
    // National digits without what does not belong to them: the trunk zero and
    // the country's own code typed without a plus (48600100200).
    var tidy = function (country, n) {
      var len = cfg.length(country);
      var fits = function (x) { return x.length >= len.min && x.length <= len.max; };
      var refused = inList(ZERO_REFUSED, country);
      var noZero = function (x) { return refused || inList(ZERO_COUNTS, country) ? x : x.replace(/^0+/, ''); };
      if (ctx.commit) n = noZero(n);
      if (n.length <= len.max) return n;
      if ((ctx.free || ctx.commit) && fits(noZero(n))) return noZero(n);
      var bare = refused ? n.replace(/^0+/, '') : n;        // 048600100200: that zero belongs to the code
      if (cfg.detect && bare.indexOf(country.dial) === 0) {
        var rest = noZero(bare.slice(country.dial.length));
        if (fits(rest)) return rest;
      }
      return n;
    };

    if (!plus) {
      var own = tidy(here, digits);
      if (ctx.mode === 'prefix' && ctx.commit && own) return result(here, own, '+' + here.dial + ' ' + layout(here, own), true);
      return result(here, own, layout(here, own));
    }

    digits = digits.replace(/^0+/, '');
    var sp = splitCode(digits, here.iso);
    if (!sp) {
      // "+", "+3": a code still being typed. Without a picker an unknown code
      // may pass (the number is sent whole), with one there is no country for it.
      // From 10 digits: +883123456 is a Polish number with a stray plus.
      var bare = result(null, digits, '+' + digits);
      bare.length = { min: 10, max: MAX_E164 };
      if (digits.length < 4) bare.error = 'short';
      else if (ctx.mode !== 'plain') bare.error = 'code';
      else bare.error = digits.length < 10 ? 'short' : digits.length > MAX_E164 ? 'long' : null;
      return bare;
    }

    var c = sp.country;
    var n = tidy(c, sp.national);
    var strip = ctx.mode === 'separate' || (ctx.mode === 'plain' && c.dial === here.dial);
    if (strip && (sp.national || (ctx.commit && ctx.mode === 'separate')) && (ctx.free || ctx.commit || ctx.mode === 'plain')) {
      return result(c, n, layout(c, n));
    }
    if (strip) {
      // The code stays in the field for now: nothing after it yet, or the
      // visitor is typing it in front of a finished number.
      var held = result(c, sp.national, '+' + digits, true);
      held.held = true;
      if (!sp.national) held.error = 'short';
      return held;
    }
    // A space after the code where the country has a layout; the prefix picker
    // always writes one.
    var gap = ctx.mode === 'prefix' || (cfg.format(c.iso) && n.length <= cfg.length(c).max) ? ' ' : '';
    var whole = result(c, n, '+' + c.dial + (n ? gap + layout(c, n) : ''), true);
    if (!n) whole.error = 'short';
    return whole;
  }

  // ---------------------------------------------------------------------------
  // Fields
  // ---------------------------------------------------------------------------
  // A step that closes or opens changes whether its field may refuse the form,
  // and form.requestSubmit() asks the browser without a click we could use.
  var sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(function (entries) {
    entries.forEach(function (en) { if (en.target._d2Phone) en.target._d2Phone._validity(); });
  }) : null;

  function handled() {
    return Array.prototype.filter.call(document.querySelectorAll('input'), function (el) { return !!el._d2Phone; });
  }

  function isInput(el) { return !!el && el.tagName === 'INPUT' && String(el.type || '').toLowerCase() !== 'hidden'; }

  // Is this field ours? Asked again on every event: the answer may come from
  // an attribute a CMS row or a component brought along.
  function managed(input) {
    if (!isInput(input) || input._d2PhoneOff) return false;
    if (input._d2Phone && input._d2Phone.explicit) return true;
    var host = input.closest ? input.closest(sel('d2-phone')) : null;
    if (host && isOff(read(host, 'd2-phone'))) return false;
    var marked = input.hasAttribute('d2-phone') || input.hasAttribute('data-d2-phone');
    var tel = String(input.type || '').toLowerCase() === 'tel' || hasPickerAttr(input);
    return marked || (tel && (!!host || pageOn()));
  }

  function hasPickerAttr(input) {
    var a = input.attributes || [];
    for (var i = 0; i < a.length; i++) if (/^d2-country-picker($|-)/.test(a[i].name) && a[i].name !== 'd2-country-picker-ready') return true;
    return false;
  }

  function pickerOf(input) {
    var cp = window.digi2.countryPicker;
    return cp && typeof cp.get === 'function' ? cp.get(input) : null;
  }

  function Field(input, opts) {
    this.input = input;
    this.opts = opts || null;
    this.explicit = !!opts;
    this.result = null;
    this.sent = null;            // { value, shown } while the submit event runs
    this.edited = false;
    this.lastChange = input.value;
    this.invalidShown = false;
    this._off = {};
    var self = this;
    // The module checks the number, and the browser would check another one:
    // a pattern for bare digits refuses 600-100-200, and a short maxlength
    // cuts a pasted +380… without a word.
    ['pattern', 'maxlength'].forEach(function (name) {
      var v = input.getAttribute(name);
      if (v === null || (name === 'maxlength' && !(+v < SAFE_MAXLENGTH))) return;
      self._off[name] = v;
      input.removeAttribute(name);
    });
    input._d2Phone = this;
    if (sizes) sizes.observe(input);
    _log('field', { field: input.name || input.id || '(no name)', removed: this._off });
  }

  // Which rules apply now. null = the field asks for a picker that has not
  // started yet: formatting now would drop the code it reads the country from.
  Field.prototype._context = function (how) {
    var picker = pickerOf(this.input);
    if (!picker && hasPickerAttr(this.input) && (window.digi2.countryPicker || !_pageLoaded())) return null;
    var cfg = settings(this.input, this.opts);
    var c = picker && picker.getCountry ? byIso((picker.getCountry() || {}).iso) : null;
    return {
      picker: c ? picker : null,
      mode: c ? (picker.mode === 'separate' ? 'separate' : 'prefix') : 'plain',
      country: c || cfg.home,
      cfg: cfg,
      free: !!how.free,
      commit: !!how.commit,
    };
  };

  /**
   * Read the field, write the layout back, keep the caret at the same digit.
   * how: { free, commit, caret, forward }
   */
  Field.prototype.run = function (how) {
    var input = this.input;
    if (this.busy) return this.result;
    if (this.sent) this.restore();
    var ctx = this._context(how);
    if (!ctx) { this.result = null; return null; }
    this.cfg = ctx.cfg;

    var before = input.value;
    var r = this.result = analyse(before, ctx);

    if (ctx.picker && !r.held && r.country.iso !== ctx.country.iso) {
      this.busy = true;          // its change event must not re-enter
      try { ctx.picker.setCountry(r.country.iso, { rewrite: false }); } finally { this.busy = false; }
    }

    if (r.text !== before) {
      var after = -1;
      if (how.caret && document.activeElement === input) {
        try { after = before.slice(input.selectionStart).replace(/\D/g, '').length; } catch (e) { after = -1; }
      }
      input.value = r.text;
      if (after >= 0) placeCaret(input, r.text, after, how.forward);
    }
    this._validity();
    return r;
  };

  // The caret goes by the digits after it: whatever was added or taken away in
  // front (a code, a zero, a separator), the next key lands where it should.
  function placeCaret(input, text, after, forward) {
    var p = text.length;
    while (p > 0 && after > 0) { p--; if (/\d/.test(text.charAt(p))) after--; }
    // Before the separator, so Backspace takes a digit; after it when the
    // visitor deletes forward, or Delete would stand on the separator for good.
    if (!forward && p < text.length) while (p > 0 && /[^\d+]/.test(text.charAt(p - 1))) p--;
    try { input.setSelectionRange(p, p); } catch (e) { /* type without a caret */ }
  }

  Field.prototype._validity = function () {
    var e = this.error();
    if (this.input.setCustomValidity) this.input.setCustomValidity(e ? e.message : '');
    if (this.invalidShown) this.show(e);
  };

  // Nobody can correct a field that is not on the screen (a closed step, a tab,
  // a slide: Webflow hides slides with visibility), that is read-only or stands
  // in a disabled part of the form. Refusing the form there would stop it
  // without a word.
  function correctable(input) {
    if (input.disabled || input.readOnly) return false;
    if (input.closest && input.closest('fieldset[disabled], [inert]')) return false;
    // Knows a closed <details> too: the field has a size there, but no way in.
    if (input.checkVisibility) return input.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true });
    if (input.getClientRects && !input.getClientRects().length) return false;
    return typeof getComputedStyle !== 'function' || getComputedStyle(input).visibility === 'visible';
  }

  /** null, or { rule: 'phoneShort', reason: 'short', message } — an empty field is `required`'s business. */
  Field.prototype.error = function () {
    var r = this.result;
    if (!r || !r.error || !correctable(this.input)) return null;
    return { rule: RULE[r.error], reason: r.error, message: message(this.input, this.opts, r) };
  };

  /** What the visitor sees, also while the field holds the value being sent. */
  Field.prototype.shown = function () {
    return this.sent && this.input.value === this.sent.value ? this.sent.shown : this.input.value;
  };

  /** What the form sends. */
  Field.prototype.value = function () {
    var v = this.shown();
    return this.cfg && this.cfg.output === 'digits' ? v.replace(/[^\d+]/g, '') : v;
  };

  // The value to send stands in the field only while the submit event runs:
  // Webflow, d2-forms callbacks and a plain form post all read it then.
  Field.prototype.send = function () {
    var self = this;
    var shown = this.input.value;
    var value = this.value();
    if (value === shown) return;
    this.sent = { value: value, shown: shown };
    this.input.value = value;
    setTimeout(function () { self.restore(); }, 0);
  };

  Field.prototype.restore = function () {
    var s = this.sent;
    this.sent = null;
    if (s && this.input.value === s.value) this.input.value = s.shown;
  };

  // The text next to the field — only in forms d2-forms does not check.
  Field.prototype._textEl = function () {
    var names = ['d2-phone-error-text', 'data-d2-phone-error-text', 'd2-form-error-text'];
    var parent = this.input.parentElement;
    for (var i = 0; i < 4 && parent; i++) {
      for (var j = 0; j < parent.children.length; j++) {
        for (var k = 0; k < names.length; k++) if (parent.children[j].hasAttribute(names[k])) return parent.children[j];
      }
      if (parent.tagName === 'FORM') break;
      parent = parent.parentElement;
    }
    return null;
  };

  Field.prototype.show = function (e) {
    var el = this._textEl();
    this.invalidShown = !!e;
    if (e) {
      this.input.setAttribute('aria-invalid', 'true');
      this.input.setAttribute('d2-phone-invalid', e.reason);
    } else {
      this.input.removeAttribute('aria-invalid');
      this.input.removeAttribute('d2-phone-invalid');
    }
    if (!el) return false;
    if (!el.getAttribute('role')) el.setAttribute('role', 'alert');
    el.textContent = e ? e.message : '';
    el.style.display = e ? 'block' : 'none';
    return true;
  };

  /** Read the field again, e.g. after the page wrote a value into it. */
  Field.prototype.refresh = function () {
    var typing = document.activeElement === this.input;
    this.run(typing ? { caret: true } : { free: true, commit: true });
    return this;
  };

  Field.prototype.destroy = function () {
    var input = this.input;
    this.restore();
    if (this.invalidShown) this.show(null);
    if (input.setCustomValidity) input.setCustomValidity('');
    for (var name in this._off) if (Object.prototype.hasOwnProperty.call(this._off, name)) input.setAttribute(name, this._off[name]);
    delete input._d2Phone;
    input._d2PhoneOff = true;    // the page flag must not take it back
    if (sizes) sizes.unobserve(input);
  };

  // The controller of a field that is ours, made on first use; else null.
  function fieldOf(input) {
    if (!managed(input)) {
      if (input && input._d2Phone) { input._d2Phone.destroy(); delete input._d2PhoneOff; }
      return null;
    }
    return input._d2Phone || new Field(input);
  }

  function fieldsOf(form) {
    var out = [];
    Array.prototype.forEach.call((form && form.elements) || [], function (el) {
      var f = fieldOf(el);
      if (f) out.push(f);
    });
    return out;
  }

  // d2-forms checks this field on submit itself (and shows the error).
  function formsChecks(input, onSubmit) {
    var inst = input.form && input.form._d2Forms;
    if (!inst || !inst._resolvedValidation || !inst._resolvedValidation[input.name]) return null;
    return !onSubmit || inst._boundSubmitHandler ? inst : null;
  }

  // ---------------------------------------------------------------------------
  // Events — on document in the capture phase: fields in popups and CMS rows
  // need no wiring, and we run before the picker, d2-forms and Webflow
  // ---------------------------------------------------------------------------
  function onInput(e) {
    var f = !e.isComposing && fieldOf(e.target);
    if (!f) return;
    f.edited = true;
    var input = f.input;
    var type = String(e.inputType || '');
    var typed = /^(insertText|insertCompositionText|delete)/.test(type);
    var end = true;
    try { end = !/\d/.test(input.value.slice(input.selectionStart)); } catch (err) { /* no caret */ }
    f.run({ free: !typed || end, caret: true, forward: type === 'deleteContentForward' });
  }

  function onChange(e) {
    var f = fieldOf(e.target);
    if (!f) return;
    f.edited = false;
    f.run({ free: true, commit: true });
    f.lastChange = f.input.value;
  }

  function onBlur(e) {
    var f = fieldOf(e.target);
    if (!f) return;
    f.run({ free: true, commit: true });
    // Safari sends no `change` when a script wrote the value last, and the
    // layout did (checked 2026-12-21: WebKit 27.2; Chromium and Firefox do).
    // Statistics (form:field) and page code still expect it.
    if (f.edited && f.input.value !== f.lastChange && typeof Event === 'function') {
      f.input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    f.edited = false;
    var err = f.error();
    if (!formsChecks(f.input) && (err || f.invalidShown)) f.show(err);
  }

  // Before the browser's own check, which runs between the click (Enter clicks
  // the button too) and the submit event: the number and its verdict are fresh.
  function onClick(e) {
    var b = e.target && e.target.closest ? e.target.closest('button, input[type="submit"], input[type="image"]') : null;
    if (!b || !b.form || /^(button|reset)$/i.test(b.type || '')) return;
    fieldsOf(b.form).forEach(function (f) { f.run({ free: true, commit: true }); });
  }

  // The browser refused the form because of our field: with your own element
  // for the text, no bubble on top of it.
  function onInvalid(e) {
    var f = fieldOf(e.target);
    var err = f && f.error();
    if (!err || !f.show(err)) return;
    e.preventDefault();
    // The browser moves to the first refused field, but skips ours now.
    var first = Array.prototype.filter.call(f.input.form ? f.input.form.elements : [], function (el) {
      return el.willValidate && !el.validity.valid;
    })[0];
    if (first === f.input) f.input.focus();
  }

  function onSubmit(e) {
    var fields = fieldsOf(e.target);
    if (!fields.length) return;
    fields.forEach(function (f) { f.run({ free: true, commit: true }); });

    // A novalidate form without d2-forms: nobody else looks at the number. A
    // button with formnovalidate (Back, Save draft) asks for no check at all.
    var skip = e.submitter && e.submitter.formNoValidate;
    var bad = skip ? [] : fields.filter(function (f) { return f.error() && !formsChecks(f.input, true); });
    if (bad.length) {
      e.preventDefault();
      e.stopImmediatePropagation();
      var own = false;
      bad.forEach(function (f) { own = f.show(f.error()) || own; });
      if (bad[0].input.focus) bad[0].input.focus();
      if (!own && bad[0].input.reportValidity) bad[0].input.reportValidity();
      if (window.digi2.emit) window.digi2.emit('phone:invalid', { input: bad[0].input, reason: bad[0].error().reason });
      return;
    }
    fields.forEach(function (f) { if (!f.error()) f.send(); });
  }

  function onReset(e) {
    var form = e.target;
    setTimeout(function () {
      fieldsOf(form).forEach(function (f) {
        f.edited = false;
        f.run({ free: true, commit: true });
        f.lastChange = f.input.value;
        f.show(null);
      });
    }, 0);
  }

  // Another country in the picker: its layout and its length. Picked from the
  // list the number is finished, so the zero refused for Poland (0671234567)
  // goes for Ukraine at once and takes the error with it.
  function onCountry(d) {
    var f = d && d.input ? fieldOf(d.input) : null;
    if (!f || f.busy) return;
    f.refresh();
    var inst = formsChecks(f.input);
    if (inst && inst._invalidFields[f.input.name]) inst._validateField(f.input.name, f.input);
  }

  // ---------------------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------------------
  function _pageLoaded() {
    return typeof window.digi2.onReady !== 'function' || !!window.digi2._allLoaded;
  }

  // Fields on the page now: take them over and lay out a number that is
  // already there (browser autofill, a value from the Designer or the CMS).
  function scan(again) {
    Array.prototype.forEach.call(document.querySelectorAll('input'), function (input) {
      var known = input._d2Phone;
      var f = fieldOf(input);
      if (f && (again || !known || (!f.result && f.input.value))) f.refresh();
    });
  }

  var LISTENERS = [
    ['input', onInput], ['compositionend', onInput], ['change', onChange], ['blur', onBlur],
    ['click', onClick], ['invalid', onInvalid], ['submit', onSubmit], ['reset', onReset],
  ];

  var _mo = null;
  function boot() {
    _pageEls = null;
    scan();
    if (!_mo && typeof MutationObserver !== 'undefined' && document.body) {
      var pending = null;
      _mo = new MutationObserver(function () {
        if (pending) return;
        pending = setTimeout(function () { pending = null; scan(); }, 50);
      });
      _mo.observe(document.body, { childList: true, subtree: true });
    }
    _log('init', handled().length + ' fields');
  }

  window.digi2.phone = {
    /** Settings for the whole page; attributes on a form or a field still win. */
    init: function (options) {
      _site = Object.assign({}, _site, options || {});
      scan(true);
      return this;
    },
    /** One field with its own settings, also when the page has no d2-phone flag. */
    create: function (input, options) {
      if (typeof input === 'string') input = document.querySelector(input);
      if (!isInput(input)) { console.warn('[digi2.phone] create() needs an <input>, got', input); return null; }
      if (input._d2Phone) {
        input._d2Phone.opts = Object.assign({}, input._d2Phone.opts, options || {});
        input._d2Phone.explicit = true;
      } else {
        delete input._d2PhoneOff;
        new Field(input, options || {});
      }
      return input._d2Phone.refresh();
    },
    get: function (input) {
      if (typeof input === 'string') input = document.querySelector(input);
      return (input && input._d2Phone) || null;
    },
    destroy: function (input) {
      var f = this.get(input);
      if (f) f.destroy();
    },
    list: handled,
    /** The same reading for any text, without a field. */
    check: function (number, options) {
      var cfg = settings(null, options || null);
      var r = analyse(number, { mode: 'plain', country: cfg.home, cfg: cfg, free: true, commit: true });
      return {
        valid: !!r.national && !r.error,
        error: r.error,
        country: r.country.iso,
        national: r.national,
        formatted: r.text,
        value: cfg.output === 'digits' ? r.text.replace(/[^\d+]/g, '') : r.text,
      };
    },
  };

  LISTENERS.forEach(function (l) { document.addEventListener(l[0], l[1], true); });
  if (typeof window.digi2.on === 'function') {
    window.digi2.on('country-picker:change', onCountry);
    // The picker may start after us, and a page without it says so only now.
    window.digi2.on('loaded', function () { scan(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
