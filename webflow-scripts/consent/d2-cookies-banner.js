/* d2-cookies 0.1.14 — baner zgód digi2 (Webflow i WordPress). Standard digi2 od 9.11.2026 (wzór: wielka16.com).
   Układ: okno na środku na przyciemnionym tle; na telefonie przy dole ekranu).
   Ekran 1: tekst + [Ustawienia] [Akceptuję wszystkie]; w oknie po niemiecku także [Alle ablehnen] (0.1.11). Ekran 2 (Ustawienia): kategorie z przełącznikami
   (Niezbędne zawsze włączone; Preferencje, Statystyka, Marketing domyślnie wyłączone) + [Zapisz wybór] [Akceptuję wszystkie].
   Zapis: localStorage consentModeV2 (ten sam klucz co obecne banery digi2 i skrypt „consent default” w head),
   gtag('consent','update', …) + dataLayer {event:'d2_consent_update', …}.
   Ważność (0.1.10): 365 dni od wyboru, data w osobnym kluczu consentModeV2:savedAt (wspólny z modułem d2-gtm z digi2-essentials);
   starsza zgoda jest usuwana, idzie odmowa (consent update) i baner pokazuje się ponownie.
   Otwieranie ponownie: #consentsIcon, .open-consent-trigger, [data-d2-cookies="open"], window.d2Cookies.open().
   Konfiguracja na tagu <script src=".../d2-cookies.js" …>:
     data-logo="URL"            logo w nagłówku okna (opcjonalnie; bez niego logo <img> z nagłówka strony, data-logo-auto="0" wyłącza).
                                Zamiast atrybutu: window.d2CookiesLogo = 'URL' (Webflow nie przyjmuje URL w atrybutach skryptów witryny)
     data-logo-svg="a.brand svg"  0.1.7: logo z inline <svg> strony pod tym selektorem (kopia z kolorami, przycięta do kształtu)
     data-policy="/polityka-prywatnosci"   link do polityki
     Wygląd ze strony (0.1.14, projekt Filipa z webflow PR 225): atrybut, a bez niego zmienna CSS strony (np. w :root), a bez niej wartość domyślna
     data-accent      / --d2-cookies-accent       kolor przycisku głównego (#1d4ed8)
     data-accent-ink  / --d2-cookies-accent-ink   kolor napisu na nim (#fff; przy jasnym data-accent w hex sam ciemny)
     data-font        / --d2-cookies-font         krój (systemowy); data-font="inherit" = krój strony z <body>, w zmiennej podaj nazwę kroju
     data-radius      / --d2-cookies-radius       zaokrąglenie okna (14px)
     data-btn-radius  / --d2-cookies-btn-radius   zaokrąglenie przycisków (8px; 999px = pigułka)
     data-theme="dark"                            ciemne okno; tło i tekst (też w jasnym): --d2-cookies-bg, --d2-cookies-ink
     data-lang="pl|en|de"       język okna (domyślnie z <html lang>; inny język: okno po polsku; 0.1.5, niemiecki od 0.1.9)
     data-head="dark|light"     tło paska z logo (domyślnie: ciemne, gdy logo jest białe; light w ciemnym oknie = biały pasek pod ciemne logo)
     data-wait="intro:done"     0.1.7: pokaż baner dopiero po tym zdarzeniu na window (np. koniec kurtyny/loadera strony) …
     data-wait-for="[data-x]"   … ale tylko gdy ten element jest na stronie i widoczny przy starcie (bez loadera: od razu)
     data-wait-max="10000"      … najpóźniej po tylu ms (bezpiecznik, najwyżej 15000)
     data-scroll-lock="0"       0.1.7: wyłącza blokadę przewijania strony (domyślnie strona nie przewija się, gdy baner jest widoczny)
     data-preview="d2cookies"   tryb podglądu: działa tylko z ?d2cookies=1 (pamiętane w sessionStorage karty)
   Stary baner digi2 (#consentsBanner) jest chowany, gdy komponent działa.
   Wstawiać w <head> (Webflow: skrypt witryny w lokalizacji header), wtedy stary baner nie miga. */
(function () {
  'use strict';
  if (window.d2Cookies) return;
  var tag = document.currentScript || document.querySelector('script[src*="d2-cookies"]');
  var cfg = function (k, d) { return (tag && tag.getAttribute('data-' + k)) || d; };

  /* tryb podglądu */
  var PREVIEW = cfg('preview', '');
  if (PREVIEW) {
    var on = false;
    try {
      var q = new URLSearchParams(location.search).get(PREVIEW);
      if (q === '1') sessionStorage.setItem('d2cookies-preview', '1');
      if (q === '0') sessionStorage.removeItem('d2cookies-preview');
      on = sessionStorage.getItem('d2cookies-preview') === '1';
    } catch (e) {}
    if (!on) return;
  }

  var KEY = 'consentModeV2';
  /* 0.1.5: data-lang ma pierwszeństwo przed <html lang> (strona z lang="en" i treścią po polsku) */
  var LANG = cfg('lang', document.documentElement.lang || '');
  var EN = /^en/i.test(LANG), DE = /^de/i.test(LANG);   // 0.1.9: niemiecki; każdy inny język: polski
  var T = EN ? {
    title: 'This website uses cookies',
    body: 'We use cookies to make the website work properly and, with your consent, to analyse traffic and tailor ads. You can accept all of them or choose what you agree to. You can change your choice at any time from the website footer.',
    policy: 'Privacy policy', settings: 'Settings', all: 'Accept all', save: 'Save my choice', back: 'Back',
    stitle: 'Choose which cookies we may use',
    cats: [
      ['necessary', 'Necessary', 'Required for the website to work: navigation, forms, security. Always on.'],
      ['preferences', 'Preferences', 'Remember your choices, e.g. language or region.'],
      ['statistics', 'Statistics', 'Help us understand how visitors use the website, with anonymous data.'],
      ['marketing', 'Marketing', 'Let us show you relevant ads and measure their effect.']
    ], on: 'On', off: 'Off', always: 'Always on'
  } : DE ? {
    title: 'Diese Website verwendet Cookies',
    body: 'Wir verwenden Cookies, damit die Website ordnungsgemäß funktioniert, und mit Ihrer Einwilligung auch, um Zugriffe zu analysieren und Werbung anzupassen. Sie können alle Cookies akzeptieren, alle ablehnen oder auswählen, womit Sie einverstanden sind. Ihre Auswahl können Sie jederzeit in der Fußzeile der Website ändern.',
    policy: 'Datenschutzerklärung', settings: 'Einstellungen', all: 'Alle akzeptieren', reject: 'Alle ablehnen', save: 'Auswahl speichern', back: 'Zurück',
    stitle: 'Wählen Sie aus, welche Cookies wir verwenden dürfen',
    cats: [
      ['necessary', 'Notwendig', 'Für den Betrieb der Website erforderlich: Navigation, Formulare, Sicherheit. Immer aktiv.'],
      ['preferences', 'Präferenzen', 'Speichern Ihre Auswahl, z. B. Sprache oder Region.'],
      ['statistics', 'Statistik', 'Helfen uns zu verstehen, wie Besucher die Website nutzen. Die Daten sind anonym.'],
      ['marketing', 'Marketing', 'Ermöglichen es uns, passende Werbung anzuzeigen und ihre Wirkung zu messen.']
    ], on: 'Aktiviert', off: 'Deaktiviert', always: 'Immer aktiv'
  } : {
    title: 'Ta strona korzysta z plików cookies',
    body: 'Używamy plików cookies, żeby strona działała poprawnie, a za Twoją zgodą także do analizy ruchu i dopasowania reklam. Możesz zaakceptować wszystkie albo wybrać, na co się zgadzasz. Zgodę zmienisz w każdej chwili w stopce strony.',
    policy: 'Polityka prywatności', settings: 'Ustawienia', all: 'Akceptuję wszystkie', save: 'Zapisz wybór', back: 'Wróć',
    stitle: 'Wybierz, na jakie pliki cookies się zgadzasz',
    cats: [
      ['necessary', 'Niezbędne', 'Potrzebne do działania strony: nawigacja, formularze, bezpieczeństwo. Zawsze włączone.'],
      ['preferences', 'Preferencje', 'Zapamiętują Twoje wybory, np. język albo region.'],
      ['statistics', 'Statystyka', 'Pomagają nam zrozumieć, jak odwiedzający korzystają ze strony. Dane są anonimowe.'],
      ['marketing', 'Marketing', 'Pozwalają pokazywać dopasowane reklamy i mierzyć ich skuteczność.']
    ], on: 'Włączone', off: 'Wyłączone', always: 'Zawsze włączone'
  };

  /* 0.1.14: wygląd ze strony. Zmienne czyta CSS (var(…, domyślna)), nie JS, więc działają też, gdy arkusz strony wczyta się po tym skrypcie. */
  /* Wartość atrybutu, której przeglądarka nie przyjmie albo która rozbiłaby style (średnik, niedomknięty cudzysłów lub nawias), jest pomijana. */
  var attr = function (k, prop) {
    var v = cfg(k, '').trim(), n = function (c) { return v.split(c).length; };
    return v && !/[;{}<>\\]|\/\*/.test(v) && n('"') % 2 && n("'") % 2 && n('(') === n(')') && window.CSS && CSS.supports(prop, v) ? v : '';
  };
  var look = function (k, prop, d) { return attr(k, prop) || 'var(--d2-cookies-' + k + ',' + d + ')'; };
  var DARK = cfg('theme', '') === 'dark', INK = DARK ? '#fff' : '#141414';
  /* jasny akcent podany w hex: ciemny napis na przycisku, a w jasnym oknie także na przycisku z samą ramką */
  var light = (function (h) {
    if (!h) return false;
    h = h[1].length === 3 ? h[1].replace(/./g, '$&$&') : h[1];
    return (0.2126 * parseInt(h.slice(0, 2), 16) + 0.7152 * parseInt(h.slice(2, 4), 16) + 0.0722 * parseInt(h.slice(4), 16)) / 255 > 0.6;
  })(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(attr('accent', 'color')));
  var ACCENT_INK = light ? '#141414' : '#fff', BG = DARK ? '#111113' : '#fff';
  /* pusta albo błędna zmienna strony: @property daje wtedy kolor domyślny zamiast przezroczystego przycisku */
  var typed = function (k, d) { return '@property --d2c-' + k + '{syntax:"<color>";inherits:true;initial-value:' + d + '}'; };
  var css = typed('accent', '#1d4ed8') + typed('accent-ink', ACCENT_INK) + typed('ink', INK) + typed('bg', BG) +
    '.d2c{--d2c-accent:' + look('accent', 'color', '#1d4ed8') + ';--d2c-accent-ink:' + look('accent-ink', 'color', ACCENT_INK) + ';' +
    '--d2c-radius:' + look('radius', 'border-radius', '14px') + ';--d2c-btn-radius:' + look('btn-radius', 'border-radius', '8px') + ';--d2c-ink:var(--d2-cookies-ink,' + INK + ');--d2c-bg:var(--d2-cookies-bg,' + BG + ');' +
    (DARK
      ? 'color-scheme:dark;--d2c-muted:#b4b4ba;--d2c-line:rgba(255,255,255,.12);--d2c-sunk:#1a1a1d;--d2c-sw-off:#2c2c31;--d2c-sw-edge:#77777f;--d2c-btn:var(--d2c-ink);--d2c-edge:rgba(255,255,255,.4);'
      : '--d2c-muted:#55595f;--d2c-line:#e4e6ea;--d2c-sunk:#f4f5f7;--d2c-sw-off:#e3e6ea;--d2c-sw-edge:#868d97;--d2c-btn:' + (light ? 'var(--d2c-ink)' : 'var(--d2c-accent)') + ';--d2c-edge:var(--d2c-btn);') +
    'position:fixed;inset:0;z-index:2147483600;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(10,12,16,.55);' +
    'font:400 15px/1.55 system-ui;font-family:' + look('font', 'font-family', 'system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif') + ';color:var(--d2c-ink);-webkit-font-smoothing:antialiased}' +
    '.d2c[hidden]{display:none!important}.d2c *{box-sizing:border-box}' +
    '.d2c h2,.d2c p,.d2c b,.d2c a,.d2c button{all:revert;box-sizing:border-box;font-family:inherit;letter-spacing:normal;text-transform:none}' +
    '.d2c h2,.d2c p{margin:0;padding:0}.d2c button{margin:0}' +
    '.d2c h2::before,.d2c h2::after,.d2c p::before,.d2c p::after,.d2c b::before,.d2c b::after{content:none!important;display:none!important}' +
    '.d2c__card{width:min(640px,100%);max-height:calc(100dvh - 32px);display:flex;flex-direction:column;background:var(--d2c-bg);border-radius:var(--d2c-radius);box-shadow:0 30px 80px -20px rgba(0,0,0,.45);overflow:hidden;animation:d2c-in .28s ease-out}' +
    '@keyframes d2c-in{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}' +
    '.d2c__head{display:flex;align-items:center;gap:12px;padding:18px 22px;border-bottom:1px solid var(--d2c-line)}' +
    '.d2c .d2c__head img{height:36px;width:auto;max-width:200px;display:block}' +
    '.d2c__head--dark{background:' + (DARK ? 'var(--d2c-sunk)' : 'var(--d2c-accent)') + ';border-bottom-color:transparent}.d2c__head--light{background:#fff}' +
    '.d2c__body{padding:20px 22px;overflow:auto}' +
    '.d2c .d2c__t{display:block;margin:0 0 8px;font-size:19px;line-height:1.3;font-weight:650;color:var(--d2c-ink)}' +
    '.d2c .d2c__p{display:block;margin:0;font-size:15px;line-height:1.55;color:var(--d2c-muted)}' +
    '.d2c .d2c__p a,.d2c .d2c__link{color:var(--d2c-ink);text-decoration:underline;text-underline-offset:3px}' +
    '.d2c__foot{display:flex;gap:10px;padding:16px 22px;border-top:1px solid var(--d2c-line);justify-content:flex-end;flex-wrap:wrap}' +
    '.d2c .d2c__btn{appearance:none;border:2px solid var(--d2c-edge);border-radius:var(--d2c-btn-radius);padding:12px 20px;font:600 15px/1.2 inherit;cursor:pointer;min-height:48px;min-width:180px;background:var(--d2c-bg);color:var(--d2c-btn)}' +
    '.d2c .d2c__btn--main{background:var(--d2c-accent);border-color:var(--d2c-accent);color:var(--d2c-accent-ink)}' +
    (DARK ? '.d2c .d2c__btn{border-width:1px}' : '') +
    '.d2c__btn:focus-visible,.d2c__sw:focus-visible,.d2c__link:focus-visible{outline:3px solid ' + (DARK || light ? 'var(--d2c-ink)' : 'var(--d2c-accent)') + ';outline-offset:2px}' +
    '.d2c__cat{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 16px;padding:14px 0;border-bottom:1px solid var(--d2c-line)}' +
    '.d2c__cat:last-child{border-bottom:0}' +
    '.d2c .d2c__cat b{display:block;font-weight:650;font-size:15px;color:var(--d2c-ink)}.d2c .d2c__cat p{grid-column:1;margin:0;color:var(--d2c-muted);font-size:14px}' +
    '.d2c .d2c__sw{grid-row:1/span 2;grid-column:2;align-self:center;position:relative;width:52px;height:30px;border-radius:999px;border:0;background:var(--d2c-sw-off);box-shadow:inset 0 0 0 1.5px var(--d2c-sw-edge);cursor:pointer;padding:0}' +
    '.d2c__sw::after{content:"";position:absolute;top:4px;left:4px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform .18s ease}' +
    /* 0.1.7: wyłączony jasnoszary, włączony w kolorze marki z ✓ (wcześniej wyłączony #2b2f36 wyglądał jak włączony przy ciemnym accent) */
    '.d2c .d2c__sw[aria-checked="true"]{background:var(--d2c-accent);box-shadow:none}' +
    '.d2c__sw[aria-checked="true"]::after{transform:translateX(22px);content:"\\2713";background:var(--d2c-accent-ink);color:var(--d2c-accent);font:700 14px/22px system-ui,sans-serif;text-align:center}' +
    '.d2c__sw[disabled]{opacity:.5;cursor:not-allowed}' +
    'html.d2c-wait .d2c{visibility:hidden!important}html.d2c-lock{padding-right:var(--d2c-sb,0)!important;scrollbar-gutter:auto!important}html.d2c-lock,html.d2c-lock body{overflow:hidden!important;overscroll-behavior:none}' +
    '.d2c .d2c__back{appearance:none;border:0;background:none;padding:0;margin:0 0 10px;color:var(--d2c-muted);cursor:pointer;font:500 14px/1 inherit}' +
    '@media (max-width:640px){.d2c{align-items:flex-end;padding:10px}.d2c__card{max-height:calc(100dvh - 20px)}' +
    '.d2c__foot{flex-direction:column-reverse}.d2c .d2c__btn{width:100%;min-width:0}.d2c__body{padding:16px 18px}.d2c__head{padding:14px 18px}}' +
    /* 0.1.11: trzy przyciski zawsze w jednym rzędzie (przy 641–660 px trzeci spadał niżej) */
    '@media (min-width:641px){.d2c .d2c__foot--3 .d2c__btn{flex:1 1 0;min-width:0}}' +
    '@media (prefers-reduced-motion:reduce){.d2c__card{animation:none}.d2c__sw::after{transition:none}}' +
    '#consentsBanner:not(.d2c),.cookies_wrap #consentsBanner:not(.d2c){display:none!important}';

  /* 0.1.10: data wyboru w osobnym kluczu: { t: czas w ms, h: tekst consentModeV2, którego dotyczy }. Ten sam format i te same reguły
     co w module d2-gtm (digi2-essentials, webflow-scripts/modules/google.js), zmieniać razem. Format consentModeV2 zostaje bez zmian. */
  var STAMP_KEY = 'consentModeV2:savedAt', MAX_AGE = 365 * 86400000, expired = false;
  function stamp(raw) { try { localStorage.setItem(STAMP_KEY, JSON.stringify({ t: Date.now(), h: raw })); } catch (e) {} }
  function push(mode, source) {
    window.dataLayer.push({ event: 'd2_consent_update', consent_analytics_storage: mode.analytics_storage, consent_ad_storage: mode.ad_storage, consent_personalization_storage: mode.personalization_storage, consent_source: source });
  }
  function update(mode) {
    window.dataLayer = window.dataLayer || [];
    var gt = typeof window.gtag === 'function' ? window.gtag : function () { window.dataLayer.push(arguments); };
    gt('consent', 'update', mode);
  }
  /* Wywoływane od razu przy wczytaniu skryptu (nie na DOMContentLoaded), żeby odmowa poszła jak najwcześniej po „consent default”. */
  function checkAge() {
    var raw = null, s = null, old = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { return; }
    if (!raw) return;
    try { old = JSON.parse(raw); } catch (e) {}
    if (!old || typeof old !== 'object') return;   // uszkodzony zapis zgody: baner i tak się pokaże. Niepełny też się starzeje: bywa w nim granted
    try { s = JSON.parse(localStorage.getItem(STAMP_KEY) || 'null'); } catch (e) {}
    if (!s || s.h !== raw || !Number(s.t) || Number(s.t) > Date.now()) { stamp(raw); return; }   // brak daty, data innego wyboru albo z przyszłości (0.1.13): liczymy od teraz
    if (Date.now() - Number(s.t) <= MAX_AGE) return;
    expired = true;
    /* consentMode to klucz starych banerów: head części stron bierze go, gdy brak consentModeV2, więc wygasła zgoda by wróciła */
    [KEY, STAMP_KEY, 'consentMode'].forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    var mode = {
      ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
      analytics_storage: 'denied', personalization_storage: 'denied',
      functionality_storage: 'granted', security_storage: 'granted'
    };
    update(mode);
    /* zdarzenie tylko gdy coś było włączone (jak w save): tagi GTM po odmowie, np. czyszczenie ciasteczek kampanii */
    if (['analytics_storage', 'ad_storage', 'personalization_storage'].some(function (k) { return old[k] === 'granted'; })) push(mode, 'd2-cookies-expired');
  }

  /* 0.1.7: encje zapisane jako \x26…, bo WPCode (WordPress) przy zapisie odkodowuje encje HTML w kodzie i esc() robiło się puste */
  /* 0.1.12: decyzja to zapis, który mówi granted albo denied o statystyce i o marketingu. Pusty albo niepełny zapis = brak decyzji, baner pyta */
  function isChoice(s) { return !!s && ['analytics_storage', 'ad_storage'].every(function (k) { return s[k] === 'granted' || s[k] === 'denied'; }); }
  function readStored() { try { var s = JSON.parse(localStorage.getItem(KEY)); return isChoice(s) ? s : null; } catch (e) { return null; } }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '\x26amp;', '<': '\x26lt;', '>': '\x26gt;', '"': '\x26quot;', "'": '\x26#39;' }[c]; }); }

  var root, card, view = 1, state = { preferences: false, statistics: false, marketing: false }, lastFocus = null;

  function fromStored(s) {
    if (!s) return;
    state.preferences = s.personalization_storage === 'granted';
    state.statistics = s.analytics_storage === 'granted';
    state.marketing = s.ad_storage === 'granted';
  }

  /* 0.1.7: logo strony: data-logo, window.d2CookiesLogo, <img> z nagłówka albo inline <svg> z nagłówka (przycięte do kształtu) */
  var logoCache = null, logoLight = false;
  function isLight(c) {
    var m = String(c || '').match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/);
    if (!m) return /^(#fff|#ffffff|white)$/i.test(String(c || '').trim());
    return (0.2126 * m[1] + 0.7152 * m[2] + 0.0722 * m[3]) / 255 > 0.8;
  }
  function svgLogo() {
    var sel = cfg('logo-svg', ''); if (!sel) return '';
    var list = document.querySelectorAll(sel);
    for (var i = 0; i < list.length; i++) {
      var s = list[i], r = s.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      var m = s.getScreenCTM && s.getScreenCTM(); if (!m) continue;
      m = m.inverse();
      var shapes = s.querySelectorAll('path,rect,polygon,polyline,circle,ellipse,line,text,use'), x1 = 1e9, y1 = 1e9, x2 = -1e9, y2 = -1e9, fill = '';
      for (var j = 0; j < shapes.length; j++) {
        var b = shapes[j].getBoundingClientRect();
        if (!b.width && !b.height) continue;   // pusty element (np. sam „M x,y”) nie poszerza logo
        [[b.left, b.top], [b.right, b.bottom]].forEach(function (q) {
          var pt = s.createSVGPoint(); pt.x = q[0]; pt.y = q[1]; pt = pt.matrixTransform(m);
          x1 = Math.min(x1, pt.x); y1 = Math.min(y1, pt.y); x2 = Math.max(x2, pt.x); y2 = Math.max(y2, pt.y);
        });
        if (!fill) { var f = getComputedStyle(shapes[j]).fill; if (f && f !== 'none') fill = f; }
      }
      if (x2 <= x1 || y2 <= y1) continue;
      var c = s.cloneNode(true), src = s.querySelectorAll('*'), dst = c.querySelectorAll('*'), pad = Math.max(x2 - x1, y2 - y1) * 0.01;
      ['id', 'class', 'width', 'height', 'style'].forEach(function (a) { c.removeAttribute(a); });
      c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      c.setAttribute('viewBox', [x1 - pad, y1 - pad, x2 - x1 + 2 * pad, y2 - y1 + 2 * pad].map(function (n) { return Math.round(n * 10) / 10; }).join(' '));
      if (fill) c.setAttribute('fill', fill);
      /* kolory nadane przez CSS strony nie przechodzą do pliku, więc wpisujemy je w każdy element */
      for (var k = 0; k < src.length && k < dst.length; k++) {
        var cs = getComputedStyle(src[k]);
        if (cs.fill) dst[k].setAttribute('fill', cs.fill);
        if (cs.stroke && cs.stroke !== 'none') { dst[k].setAttribute('stroke', cs.stroke); dst[k].setAttribute('stroke-width', cs.strokeWidth); }
        if (cs.display === 'none') dst[k].setAttribute('display', 'none');
        dst[k].removeAttribute('class');
      }
      logoLight = isLight(fill);
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(c));
    }
    return '';
  }
  function pageLogo() {
    if (logoCache !== null) return logoCache;
    var logo = cfg('logo', '') || window.d2CookiesLogo || '';
    if (!logo && cfg('logo-svg', '')) try { logo = svgLogo(); } catch (e) {}
    if (!logo && !cfg('logo-svg', '') && cfg('logo-auto', '1') !== '0') {   // 0.1.1 (przy data-logo-svg bez zgadywania z <img>): logo z nagłówka strony, gdy brak data-logo (Webflow nie przyjmuje URL w atrybutach skryptu)
      var li = document.querySelector('[class*="nav"] [class*="logo"] img, [class*="logo"] img[src], header img[src], nav img[src], img[src*="logo"]');
      if (li && li.getAttribute('src')) logo = li.currentSrc || li.getAttribute('src');
    }
    if (logo || !cfg('logo-svg', '')) logoCache = logo;   // logo SVG mogło jeszcze nie być widoczne: spróbujemy ponownie
    return logo;
  }

  /* 0.1.7: blokada przewijania przy widocznym banerze (data-scroll-lock="0" wyłącza) */
  var LOCK = cfg('scroll-lock', '1') !== '0', H = document.documentElement;
  /* 0.1.14: miejsce po pasku przewijania zajmuje odstęp strony, nie scrollbar-gutter: tamten zostawiał obok przyciemnienia biały pasek.
     Szerokość paska z próbki, bo na telefonie okno bywa szersze od strony z innego powodu (za szeroka treść), a pasek nie zajmuje miejsca. */
  function barWidth() {
    var p = document.createElement('div'); p.style.cssText = 'position:absolute;top:-99px;width:50px;height:50px;overflow:scroll;visibility:hidden';
    document.body.appendChild(p); var bar = p.offsetWidth - p.clientWidth; p.remove();
    var free = window.innerWidth - H.clientWidth;
    /* krótka strona z własnym scrollbar-gutter:stable: miejsce jest zarezerwowane, choć paska nie ma i różnica wynosi 0 */
    if (free <= 0 && /stable/.test(getComputedStyle(H).scrollbarGutter || '')) free = bar;
    return bar ? Math.max(0, free) : 0;
  }
  function lock() {
    var on = !!(LOCK && root && !root.hidden && !H.classList.contains('d2c-wait'));
    if (on === H.classList.contains('d2c-lock')) return;
    if (on) H.style.setProperty('--d2c-sb', barWidth() + 'px'); else H.style.removeProperty('--d2c-sb');
    H.classList.toggle('d2c-lock', on);
  }

  function render() {
    var logo = pageLogo();
    var policy = cfg('policy', '');
    /* 0.1.4: jasne logo (white/light w nazwie albo data-head="dark") dostaje ciemny pasek w kolorze marki; logo bez wczytania chowa pasek
       0.1.7: także jasne logo z inline SVG */
    var darkHead = cfg('head', '') === 'dark' || (cfg('head', '') !== 'light' && (logoLight || /white|light|bial|negat/i.test(logo)));
    var head = logo ? '<div class="d2c__head' + (darkHead ? ' d2c__head--dark' : DARK && cfg('head', '') === 'light' ? ' d2c__head--light' : '') + '"><img src="' + esc(logo) + '" alt=""></div>' : '';
    var body, foot;
    if (view === 1) {
      body = '<h2 class="d2c__t" id="d2c-t">' + T.title + '</h2><p class="d2c__p">' + T.body +
        (policy ? ' <a href="' + esc(policy) + '">' + T.policy + '</a>.' : '') + '</p>';
      foot = '<button type="button" class="d2c__btn" data-d2c="settings">' + T.settings + ' ›</button>' +
        /* 0.1.11: odmowa jednym kliknięciem, tylko w językach z tekstem T.reject (niemiecki); wygląd jak „akceptuję”, żeby wybór był równy */
        (T.reject ? '<button type="button" class="d2c__btn d2c__btn--main" data-d2c="reject">' + T.reject + '</button>' : '') +
        '<button type="button" class="d2c__btn d2c__btn--main" data-d2c="all">' + T.all + '</button>';
    } else {
      body = '<button type="button" class="d2c__back" data-d2c="back">‹ ' + T.back + '</button>' +
        '<h2 class="d2c__t" id="d2c-t">' + T.stitle + '</h2>' +
        T.cats.map(function (c) {
          var nec = c[0] === 'necessary', on = nec || state[c[0]];
          return '<div class="d2c__cat"><b id="d2c-l-' + c[0] + '">' + c[1] + '</b><p>' + c[2] + '</p>' +
            '<button type="button" class="d2c__sw" role="switch" aria-labelledby="d2c-l-' + c[0] + '" aria-checked="' + on + '"' +
            (nec ? ' disabled title="' + T.always + '"' : ' data-d2c-cat="' + c[0] + '"') + '></button></div>';
        }).join('') + (policy ? '<p class="d2c__p" style="margin-top:10px"><a class="d2c__link" href="' + esc(policy) + '">' + T.policy + '</a></p>' : '');
      foot = '<button type="button" class="d2c__btn" data-d2c="save">' + T.save + '</button>' +
        '<button type="button" class="d2c__btn d2c__btn--main" data-d2c="all">' + T.all + '</button>';
    }
    card.innerHTML = head + '<div class="d2c__body">' + body + '</div><div class="d2c__foot' + (view === 1 && T.reject ? ' d2c__foot--3' : '') + '">' + foot + '</div>';
    /* 0.1.6: bez inline onerror (CSP bez unsafe-inline) */
    var img = card.querySelector('.d2c__head img');
    if (img) img.addEventListener('error', function () { img.parentNode.style.display = 'none'; });
  }

  function save(c) {
    var g = function (b) { return b ? 'granted' : 'denied'; };
    var mode = {
      ad_storage: g(c.marketing), ad_user_data: g(c.marketing), ad_personalization: g(c.marketing),
      analytics_storage: g(c.statistics), personalization_storage: g(c.preferences),
      functionality_storage: 'granted', security_storage: 'granted'
    };
    /* 0.1.6: d2_consent_update tylko gdy zgoda się zmieniła (ponowne „Akceptuję” nie dubluje pikseli w GTM) */
    var prev = readStored();
    var changed = !prev || ['analytics_storage', 'ad_storage', 'personalization_storage'].some(function (k) { return prev[k] !== mode[k]; });
    var raw = JSON.stringify(mode);
    try { localStorage.setItem(KEY, raw); stamp(raw); } catch (e) {}   // 0.1.10: data przy każdym wyborze, także bez zmiany zgody
    update(mode);
    if (changed) push(mode, 'd2-cookies');
    close();
  }

  function open(v) {
    fromStored(readStored());
    view = v || 1; render();
    lastFocus = document.activeElement;
    root.hidden = false; lock();
    if (!pageLogo() && cfg('logo-svg', '')) (function retry(n) {   // 0.1.7: nagłówek strony bywa jeszcze niewidoczny przy starcie
      setTimeout(function () { if (root.hidden) return; if (pageLogo()) { render(); refocus(); } else if (n < 10) retry(n + 1); }, 300);
    })(0);
    setTimeout(function () { card.focus({ preventScroll: true }); }, 50);
  }
  function refocus() { try { card.focus({ preventScroll: true }); } catch (e) {} }   // po przerysowaniu fokus zostaje w oknie (Tab nie wychodzi na stronę)
  function close() { root.hidden = true; lock(); if (lastFocus && lastFocus.focus) try { lastFocus.focus({ preventScroll: true }); } catch (e) {} }

  function init() {
    root = document.createElement('div'); root.className = 'd2c'; root.hidden = true;
    /* 0.1.3: gdy starego banera nie ma, nowy przejmuje id #consentsBanner – popupy digi2 (consentSettled) czekają na decyzję */
    if (!document.getElementById('consentsBanner')) root.id = 'consentsBanner';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-labelledby', 'd2c-t');
    card = document.createElement('div'); card.className = 'd2c__card'; card.tabIndex = -1; card.style.outline = 'none'; root.appendChild(card);
    document.body.appendChild(root);

    root.addEventListener('click', function (e) {
      var a = e.target.closest('[data-d2c]'), sw = e.target.closest('[data-d2c-cat]');
      if (sw) { var k = sw.getAttribute('data-d2c-cat'); state[k] = !state[k]; sw.setAttribute('aria-checked', String(state[k])); return; }
      if (!a) return;
      var act = a.getAttribute('data-d2c');
      if (act === 'all') save({ preferences: true, statistics: true, marketing: true });
      else if (act === 'reject') save({ preferences: false, statistics: false, marketing: false });
      else if (act === 'save') save({ preferences: state.preferences, statistics: state.statistics, marketing: state.marketing });
      else if (act === 'settings') { view = 2; render(); var f = card.querySelector('[data-d2c="back"]'); if (f) f.focus(); }
      else if (act === 'back') { view = 1; render(); refocus(); }
    });
    root.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && view === 2) { view = 1; render(); refocus(); }
      if (e.key !== 'Tab') return;
      var f = [].slice.call(card.querySelectorAll('button:not([disabled]),a[href]'));
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    document.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('#consentsIcon, .open-consent-trigger, [data-d2-cookies="open"]');
      if (!t) return;
      e.preventDefault(); e.stopImmediatePropagation(); open(2);
    }, true);

    if (expired || !readStored()) { try { waitIntro(); } catch (e) { H.classList.remove('d2c-wait'); } open(1); }   // zły selektor nie może zablokować banera
  }

  /* 0.1.7: baner dopiero po loaderze strony (data-wait + data-wait-for), bez loadera od razu, bezpiecznik data-wait-max */
  function waitIntro() {
    var ev = cfg('wait', ''), sel = cfg('wait-for', '');
    if (!ev) return;
    var el = sel ? document.querySelector(sel) : null;
    if (sel && !(el && el.getClientRects().length)) return;
    H.classList.add('d2c-wait');
    var done = false;
    function go() {
      if (done) return; done = true; H.classList.remove('d2c-wait'); lock();
      if (root && !root.hidden) try { card.focus({ preventScroll: true }); } catch (e) {}
    }
    window.addEventListener(ev, go);
    setTimeout(go, Math.min(+cfg('wait-max', '10000') || 10000, 15000));   // górny limit 15 s
  }

  /* 0.1.2: style od razu (skrypt w head), żeby stary #consentsBanner nie mignął przed schowaniem */
  (function () { var st = document.createElement('style'); st.id = 'd2-cookies-css'; st.textContent = css; (document.head || document.documentElement).appendChild(st); })();

  checkAge();
  window.d2Cookies = { open: function () { open(2); }, version: '0.1.14' };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
