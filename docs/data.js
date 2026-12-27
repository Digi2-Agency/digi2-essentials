/* digi2 essentials — dane dokumentacji (część 1: config, start, cms, filter, forms, popups, toasts) */
window.D2DOCS = {
  cdn: 'https://cdn.jsdelivr.net/gh/Digi2-Agency/digi2-essentials@latest/dist/digi2-loader.min.js',
  version: '@latest (najnowszy stabilny tag)',

  categories: [
    { label: 'Start', items: ['start', 'loader'] },
    { label: 'Listy CMS', items: ['cms', 'filter'] },
    { label: 'Formularze', items: ['forms', 'countrypicker', 'phone'] },
    { label: 'Komponenty UI', items: ['popups', 'toasts', 'tabs', 'dropdowns', 'sliders', 'lightbox', 'interactions'] },
    { label: 'Efekty', items: ['animate', 'scroll', 'lazy'] },
    { label: 'Narzędzia', items: ['format', 'countdown', 'copy', 'cookies'] },
    { label: 'Marketing', items: ['google', 'consentbanner', 'abtests', 'datalayer', 'promo', 'ma'] },
    { label: 'Rezerwacje', items: ['booking'] }
  ],

  start: {
    lead: 'Biblioteka modułów dla Webflow sterowana atrybutami <code>d2-*</code>. Wklejasz jeden skrypt, dodajesz atrybuty na elementach w Designerze — sortowanie, filtry, formularze, popupy i animacje działają bez pisania kodu.',
    steps: [
      { t: 'Wklej loader z flagami modułów', d: 'Jeden tag <b>&lt;script&gt;</b> w Site Settings → Custom Code → Head. Flagi (np. <code>d2-cms</code>, <code>d2-forms</code>) mówią loaderowi, które moduły dociągnąć — reszta w ogóle się nie ładuje. Moduł możesz też włączyć tylko na wybranej podstronie elementem <code>&lt;digi2-module&gt;</code> — szczegóły na stronie <a href="#/m/loader">Loader i flagi</a>.' },
      { t: 'Dodaj atrybuty na elementach', d: 'W Designerze zaznacz element → panel Settings (D) → <b>Custom attributes</b> → dodaj atrybut z dokumentacji (np. <code>d2-cms-list="produkty"</code>). Drzewka na stronach modułów pokazują dokładnie, który atrybut idzie na który element.' },
      { t: 'Doszlifuj w JS tylko tam, gdzie trzeba', d: 'Większość modułów działa bez kodu. Popupy, walidacja formularzy czy filtry z opcjami wymagają jednego wywołania <code>digi2.moduł.create(...)</code> w <code>digi2.onReady()</code> — kreator na stronie modułu wygeneruje go za Ciebie.' },
      { t: 'Wybierz wersję', d: '<code>@latest</code> dostaje każde nowe wydanie (CDN do 12 h, przeglądarka powracającego gościa do 7 dni). Strona z formularzami, płatnościami albo rezerwacjami przypina wersję: <code>@v1.12.1</code> — pliki tagu nigdy się nie zmieniają; na przypiętej wersji możesz dodać <code>integrity="sha384-…" crossorigin="anonymous"</code> (chroni sam loader). Hash commita, gałąź i tag przedpremierowy tylko na stagingu. Złe wydanie cofa się przypięciem poprzedniej wersji i nowym wydaniem z poprawką, nigdy usunięciem tagu.' },
      { t: 'Debugowanie', d: 'Dodaj flagę <code>d2-debug-mode</code> na tagu loadera — każdy moduł zacznie logować swoje akcje w konsoli z prefiksem <code>[digi2.moduł]</code>.' }
    ],
    responsiveNote: '<b>Składnia responsywna</b> — większość atrybutów przyjmuje wartości per breakpoint: <code>wartość;wartość@maxSzerokość</code>, np. <code>d2-animation-direction="left;up@911"</code> = domyślnie <i>left</i>, a od 911 px w dół <i>up</i>. Breakpointów może być kilka: <code>12px;24px@1200;40px@600</code>.',
    builderFlags: [
      { key: 'cms', label: 'CMS — listy', flag: 'd2-cms' },
      { key: 'forms', label: 'Formularze', flag: 'd2-forms' },
      { key: 'countrypicker', label: 'Kraj przy telefonie', flag: 'd2-country-picker' },
      { key: 'phone', label: 'Format telefonu', flag: 'd2-phone' },
      { key: 'popups', label: 'Popupy', flag: 'd2-popups' },
      { key: 'tabs', label: 'Taby / akordeony', flag: 'd2-tabs' },
      { key: 'dropdowns', label: 'Dropdowny', flag: 'd2-dropdowns' },
      { key: 'sliders', label: 'Slidery', flag: 'd2-sliders' },
      { key: 'lightbox', label: 'Lightbox', flag: 'd2-lightbox' },
      { key: 'interactions', label: 'Interakcje', flag: 'd2-interactions' },
      { key: 'animate', label: 'Animacje scroll', flag: 'd2-animate' },
      { key: 'scroll', label: 'Smooth scroll', flag: 'd2-scroll' },
      { key: 'lazy', label: 'Lazy loading', flag: 'd2-lazy' },
      { key: 'format', label: 'Format liczb', flag: 'd2-format' },
      { key: 'countdown', label: 'Countdown', flag: 'd2-countdown' },
      { key: 'filter', label: 'Filtr prosty', flag: 'd2-filter' },
      { key: 'toasts', label: 'Toasty', flag: 'd2-toasts' },
      { key: 'copy', label: 'Kopiowanie', flag: 'd2-copy' },
      { key: 'cookies', label: 'Cookies', flag: 'd2-cookies' },
      { key: 'google', label: 'GTM + Consent', flag: 'd2-gtm' },
      { key: 'abtests', label: 'A/B testy', flag: 'd2-ab-tests="sitemap"' }
    ]
  },

  modules: {

  /* ════════════════════════ START (kafelek w nav) ════════════════════════ */
  start: { name: 'Wprowadzenie', short: 'Wprowadzenie', icon: 'home' },

  /* ════════════════════════ CMS ════════════════════════ */
  cms: {
    name: 'CMS — listy',
    short: 'CMS — listy',
    cat: 'Listy CMS',
    flag: 'd2-cms',
    icon: 'list',
    size: '46,7 KB min',
    auto: true,
    tagline: 'Sortowanie, filtry, suwaki zakresu, liczniki i doładowywanie list Collection List.',
    desc: 'Najmocniejszy moduł biblioteki: sortuje, filtruje i progresywnie ujawnia itemy Webflow Collection List po stronie przeglądarki. Obsługuje sortowanie po dowolnym polu, filtry przyciskami / checkboxami / selectami, suwak zakresu (np. cena od–do), liczniki wyników, przełącznik „ukryj / pokaż”, input liczby widocznych itemów oraz tryby ładowania: przycisk, infinite scroll albo wszystko naraz. Działa w całości na atrybutach — bez JS.',
    installNote: 'Lista rejestruje się sama po atrybucie <code>d2-cms-list</code> (alias: <code>d2-cms-instance</code>). Elementy sterujące spinasz z listą przez <code>d2-cms-target="nazwa"</code> — przy jednej liście na stronie target jest opcjonalny.',

    kreator: {
      fields: [
        { k: 'name', label: 'Nazwa listy', type: 'text', def: 'produkty', hint: 'Ta sama nazwa trafia do d2-cms-target na wszystkich przyciskach.' },
        { k: 'perPage', label: 'Ile itemów na start', type: 'number', def: 8 },
        { k: 'loadMode', label: 'Tryb ładowania', type: 'select', def: 'button', opts: [['button', 'Przycisk „Pokaż więcej”'], ['scroll', 'Infinite scroll'], ['all', 'Wszystko od razu']] },
        { k: 'sort', label: 'Dropdown sortowania', type: 'check', def: true },
        { k: 'sortField', label: 'Pole sortowania', type: 'text', def: 'cena', sub: true, showIf: function(s){ return s.sort; } },
        { k: 'filter', label: 'Filtr przyciskiem', type: 'check', def: true },
        { k: 'filterKey', label: 'Pole filtra', type: 'text', def: 'status', sub: true, showIf: function(s){ return s.filter; } },
        { k: 'filterVal', label: 'Wartość filtra', type: 'text', def: 'Dostępne', sub: true, showIf: function(s){ return s.filter; } },
        { k: 'range', label: 'Suwak zakresu (od–do)', type: 'check', def: false },
        { k: 'rangeField', label: 'Pole zakresu', type: 'text', def: 'cena', sub: true, showIf: function(s){ return s.range; } },
        { k: 'toggle', label: 'Przełącznik „Ukryj / Pokaż”', type: 'check', def: false, hint: 'np. ukrywanie sprzedanych mieszkań' },
        { k: 'toggleKey', label: 'Pole:wartość do ukrycia', type: 'text', def: 'status:Sprzedane', sub: true, showIf: function(s){ return s.toggle; } },
        { k: 'counter', label: 'Licznik wyników', type: 'check', def: true },
        { k: 'empty', label: 'Komunikat braku wyników', type: 'check', def: true }
      ],
      build: function(s){
        var n = s.name || 'produkty';
        var bar = [];
        if (s.sort) bar.push({ l: 'Dropdown (Webflow)', t: 'dropdown', a: [['d2-dropdown']], c: [
          { l: 'Dropdown Toggle', t: 'button', c: [
            { l: 'Text Block — „Sortuj”', t: 'text', a: [['d2-cms-sort-label'], ['d2-cms-target', n]] }
          ]},
          { l: 'Dropdown List', t: 'nav', c: [
            { l: 'Link — „Rosnąco”', t: 'link', a: [['d2-cms-target', n], ['d2-cms-sort', s.sortField || 'cena'], ['d2-cms-sort-dir', 'asc']] },
            { l: 'Link — „Malejąco”', t: 'link', a: [['d2-cms-target', n], ['d2-cms-sort', s.sortField || 'cena'], ['d2-cms-sort-dir', 'desc']] }
          ]}
        ]});
        if (s.filter) bar.push({ l: 'Button — „' + (s.filterVal || 'Dostępne') + '”', t: 'button', a: [['d2-cms-target', n], ['d2-cms-filter', (s.filterKey || 'status') + ':' + (s.filterVal || 'Dostępne')]] });
        if (s.toggle){
          var tk = s.toggleKey || 'status:Sprzedane';
          var val = tk.split(':')[1] || 'Sprzedane';
          bar.push({ l: 'Button — przełącznik', t: 'button', a: [['d2-cms-target', n], ['d2-cms-toggle', tk], ['d2-cms-toggle-hide', 'Ukryj ' + val.toLowerCase()], ['d2-cms-toggle-show', 'Pokaż ' + val.toLowerCase()]] });
        }
        if (s.counter) bar.push({ l: 'Text Block — licznik', t: 'text', a: [['d2-cms-target', n], ['d2-cms-display-format', '{visible} z {matching}']] });

        var itemKids = [];
        var seen = {};
        function fieldNode(f, num){
          if (!f || seen[f]) return; seen[f] = 1;
          var a = [['d2-cms-field', f]];
          if (num) a.push(['d2-cms-field-type', 'number']);
          itemKids.push({ l: 'Text Block — pole „' + f + '”', t: 'text', a: a, n: 'podepnij pole CMS' });
        }
        if (s.sort) fieldNode(s.sortField || 'cena', true);
        if (s.range) fieldNode(s.rangeField || 'cena', true);
        if (s.filter) fieldNode(s.filterKey || 'status', false);
        if (s.toggle) fieldNode((s.toggleKey || 'status:x').split(':')[0], false);

        var listAttrs = [['d2-cms-list', n], ['d2-cms-per-page', String(s.perPage || 8)]];
        if (s.loadMode !== 'all') listAttrs.push(['d2-cms-load-mode', s.loadMode]);
        else listAttrs.push(['d2-cms-load-mode', 'all']);

        var kids = [];
        if (bar.length) kids.push({ l: 'Div Block — pasek sterowania', t: 'div', c: bar });
        if (s.range) kids.push({ l: 'Div Block — suwak zakresu', t: 'div',
          a: [['d2-cms-range'], ['d2-cms-target', n], ['d2-cms-range-field', s.rangeField || 'cena'], ['d2-cms-range-displayformat', 'pln']],
          c: [
            { l: 'Text — min', t: 'text', a: [['d2-cms-range-display', 'min']] },
            { l: 'Div — tor suwaka', t: 'div', a: [['d2-cms-range-track']], c: [
              { l: 'Div — wypełnienie', t: 'div', a: [['d2-cms-range-fill']] },
              { l: 'Div — uchwyt lewy', t: 'div', a: [['d2-cms-range-handle', 'min']] },
              { l: 'Div — uchwyt prawy', t: 'div', a: [['d2-cms-range-handle', 'max']] }
            ]},
            { l: 'Text — max', t: 'text', a: [['d2-cms-range-display', 'max']] }
          ]});
        kids.push({ l: 'Collection List Wrapper', t: 'list', c: [
          { l: 'Collection List', t: 'list', a: listAttrs, c: [
            { l: 'Collection Item', t: 'item', c: itemKids.length ? itemKids : [{ l: 'Twoja karta produktu', t: 'div', n: 'dowolna zawartość' }] }
          ]}
        ]});
        if (s.empty) kids.push({ l: 'Div Block — brak wyników', t: 'div', a: [['d2-cms-target', n], ['d2-cms-empty']], n: 'moduł pokaże go przy 0 wyników' });
        if (s.loadMode === 'button') kids.push({ l: 'Button — „Pokaż więcej”', t: 'button', a: [['d2-cms-target', n], ['d2-cms-load-more']] });

        return {
          tree: [{ l: 'Section', t: 'section', c: [{ l: 'Container', t: 'container', c: kids }] }],
          note: 'Całość działa <b>bez JavaScriptu</b> — moduł sam znajdzie listę po <code>d2-cms-list</code>. Pola (<code>d2-cms-field</code>) podpinasz pod dane CMS fioletową ikonką w Webflow.'
        };
      }
    },

    structures: [
      { title: 'Lista + „Pokaż więcej”', desc: 'Minimalny zestaw: lista z limitem itemów i przycisk doładowania.', tree: [
        { l: 'Collection List', t: 'list', a: [['d2-cms-list', 'produkty'], ['d2-cms-per-page', '8'], ['d2-cms-load-mode', 'button']], c: [
          { l: 'Collection Item', t: 'item', c: [
            { l: 'Text — cena', t: 'text', a: [['d2-cms-field', 'cena'], ['d2-cms-field-type', 'number']] }
          ]}
        ]},
        { l: 'Button — „Pokaż więcej”', t: 'button', a: [['d2-cms-target', 'produkty'], ['d2-cms-load-more']] },
        { l: 'Button — „Pokaż +12”', t: 'button', a: [['d2-cms-target', 'produkty'], ['d2-cms-loadcount', '12']], n: 'wariant: konkretna liczba lub "all"' }
      ]},
      { title: 'Sortowanie w dropdownie', desc: 'Dropdown Webflow z opcjami sortowania i etykietą pokazującą aktywny wybór.', tree: [
        { l: 'Dropdown (Webflow)', t: 'dropdown', a: [['d2-dropdown']], n: 'd2-dropdown domyka menu po wyborze', c: [
          { l: 'Dropdown Toggle', t: 'button', c: [
            { l: 'Text — „Sortuj według”', t: 'text', a: [['d2-cms-sort-label'], ['d2-cms-target', 'produkty']] }
          ]},
          { l: 'Dropdown List', t: 'nav', c: [
            { l: 'Link — „Cena rosnąco”', t: 'link', a: [['d2-cms-target', 'produkty'], ['d2-cms-sort', 'cena'], ['d2-cms-sort-dir', 'asc'], ['d2-cms-sort-option-label', 'Cena: rosnąco']] },
            { l: 'Link — „Cena malejąco”', t: 'link', a: [['d2-cms-target', 'produkty'], ['d2-cms-sort', 'cena'], ['d2-cms-sort-dir', 'desc'], ['d2-cms-sort-option-label', 'Cena: malejąco']] },
            { l: 'Link — „Nazwa A–Z”', t: 'link', a: [['d2-cms-target', 'produkty'], ['d2-cms-sort', 'nazwa'], ['d2-cms-sort-dir', 'asc']] }
          ]}
        ]}
      ]},
      { title: 'Filtry: checkboxy, radio, select', desc: 'Filtry spinane po polu z itemów; wewnątrz jednego pola wartości łączą się jako LUB, między polami jako I.', tree: [
        { l: 'Div — grupa checkboxów', t: 'div', c: [
          { l: 'Checkbox — „Kawalerki”', t: 'checkbox', a: [['d2-cms-target', 'produkty'], ['d2-cms-filter', 'pokoje:1']] },
          { l: 'Checkbox — „2 pokoje”', t: 'checkbox', a: [['d2-cms-target', 'produkty'], ['d2-cms-filter', 'pokoje:2']] }
        ]},
        { l: 'Select (Form)', t: 'select', a: [['d2-cms-target', 'produkty'], ['d2-cms-filter-field', 'pietro']], n: 'pusta opcja czyści filtr' },
        { l: 'Button — „Wyczyść filtry”', t: 'button', a: [['d2-cms-target', 'produkty'], ['d2-cms-clear']] },
        { l: 'Button — „Wyczyść wszystko”', t: 'button', a: [['d2-cms-target', 'produkty'], ['d2-cms-clear', 'all']], n: 'czyści też sortowanie' }
      ]},
      { title: 'Suwak zakresu (cena od–do)', desc: 'Dwuuchwytowy slider filtrujący pole liczbowe. Min/max wykrywa sam z itemów albo podajesz na sztywno.', tree: [
        { l: 'Div — suwak', t: 'div', a: [['d2-cms-range'], ['d2-cms-target', 'produkty'], ['d2-cms-range-field', 'cena'], ['d2-cms-range-displayformat', 'pln'], ['d2-cms-range-suffix', ' zł']], c: [
          { l: 'Text — wartość min', t: 'text', a: [['d2-cms-range-display', 'min']] },
          { l: 'Div — tor', t: 'div', a: [['d2-cms-range-track']], c: [
            { l: 'Div — wypełnienie', t: 'div', a: [['d2-cms-range-fill']] },
            { l: 'Div — uchwyt min', t: 'div', a: [['d2-cms-range-handle', 'min']] },
            { l: 'Div — uchwyt max', t: 'div', a: [['d2-cms-range-handle', 'max']] }
          ]},
          { l: 'Text — wartość max', t: 'text', a: [['d2-cms-range-display', 'max']] }
        ]}
      ]},
      { title: 'Odroczone filtry (Zastosuj)', desc: 'Filtry nie przebudowują listy od razu — zmiany kumulują się, a lista aktualizuje się dopiero po kliknięciu „Zastosuj”. Przycisk pokazuje na żywo, ile będzie wyników. Sama obecność przycisku d2-cms-apply włącza ten tryb.', tree: [
        { l: 'Div — panel filtrów', t: 'div', c: [
          { l: 'Checkbox — „2 pokoje”', t: 'checkbox', a: [['d2-cms-target', 'produkty'], ['d2-cms-filter', 'pokoje:2']] },
          { l: 'Div — suwak ceny', t: 'div', a: [['d2-cms-range'], ['d2-cms-target', 'produkty'], ['d2-cms-range-field', 'cena']], n: '…uchwyty jak wyżej' }
        ]},
        { l: 'Button — „Zastosuj”', t: 'button', a: [['d2-cms-target', 'produkty'], ['d2-cms-apply'], ['d2-cms-apply-count', 'Pokaż {count} wyników'], ['d2-cms-apply-empty', 'Brak wyników']], n: 'tekst zmienia się na żywo' }
      ]},
      { title: 'Filtr z wartością z CMS', desc: 'Gdy nie da się skleić pole:{{Nazwa}} w jednym atrybucie — klucz w d2-cms-filter, a wartość w osobnym, bindowalnym d2-cms-filter-value.', tree: [
        { l: 'Collection Item — przycisk filtra', t: 'button', a: [['d2-cms-target', 'produkty'], ['d2-cms-filter', 'inwestycja'], ['d2-cms-filter-value', '{{ Nazwa inwestycji }}']], n: 'wartość podpięta z pola CMS' }
      ]},
      { title: 'Przełącznik + licznik + stepper', desc: 'Przycisk „Ukryj sprzedane / Pokaż sprzedane”, licznik wyników i input liczby widocznych itemów.', tree: [
        { l: 'Button — przełącznik', t: 'button', a: [['d2-cms-target', 'produkty'], ['d2-cms-toggle', 'status:Sprzedane'], ['d2-cms-toggle-hide', 'Ukryj sprzedane'], ['d2-cms-toggle-show', 'Pokaż sprzedane']] },
        { l: 'Text — licznik', t: 'text', a: [['d2-cms-target', 'produkty'], ['d2-cms-display-format', '{visible} z {matching}']] },
        { l: 'Div — stepper', t: 'div', c: [
          { l: 'Button — „−”', t: 'button', a: [['d2-cms-target', 'produkty'], ['d2-cms-count-step', '-1']] },
          { l: 'Input (number)', t: 'input', a: [['d2-cms-target', 'produkty'], ['d2-cms-count'], ['d2-cms-count-min', '1'], ['d2-cms-count-max', '60']] },
          { l: 'Button — „+”', t: 'button', a: [['d2-cms-target', 'produkty'], ['d2-cms-count-step', '1']] }
        ]}
      ]}
    ],

    attrs: [
      { g: "Lista (Collection List)", a: 'd2-cms-list', v: 'nazwa', el: 'Collection List', req: true, d: 'Rejestruje listę pod tą nazwą — punkt zaczepienia dla wszystkich kontrolek.', n: 'alias: <code>d2-cms-instance</code>' },
      { g: "Lista (Collection List)", a: 'd2-cms-per-page', v: 'liczba', el: 'Collection List', d: 'Ile itemów widać na start i ile dokłada każde doładowanie.' },
      { g: "Lista (Collection List)", a: 'd2-cms-load-mode', v: 'button | scroll | all', el: 'Collection List', d: 'Tryb doładowania: przycisk, infinite scroll (sentinel) albo wszystko od razu.' },
      { g: "Lista (Collection List)", a: 'd2-cms-scroll-offset', v: 'px', el: 'Collection List', d: 'Margines wyprzedzenia dla infinite scrolla (domyślnie 200).' },
      { g: "Lista (Collection List)", a: 'd2-cms-sort-by', v: 'pole', el: 'Collection List', d: 'Domyślne sortowanie przy załadowaniu strony.' },
      { g: "Lista (Collection List)", a: 'd2-cms-filter-match', v: 'AND | OR', el: 'Collection List', d: 'Jak łączyć różne pola filtrów (domyślnie AND; w obrębie pola zawsze OR).' },
      { g: "Lista (Collection List)", a: 'd2-cms-hidden-class', v: 'klasa', el: 'Collection List', d: 'Ukrywanie klasą CSS zamiast display:none.' },
      { g: "Lista (Collection List)", a: 'd2-cms-hide-pagination', v: 'false', el: 'Collection List', d: 'Zostawia natywną paginację Webflow widoczną (domyślnie jest chowana).', n: 'doładowanie bierze kolejną stronę z linku <code>.w-pagination-next</code> — od v1.13 tylko z tej samej witryny (origin); link do innej strony jest pomijany z ostrzeżeniem' },
      { g: "Lista (Collection List)", a: 'd2-cms-group-by', v: 'pole', el: 'Collection List', d: 'Trwałe grupowanie — sortowanie użytkownika działa wewnątrz grup.' },
      { g: "Lista (Collection List)", a: 'd2-cms-group-order', v: 'a|b|c', el: 'Collection List', d: 'Kolejność grup dla group-by (np. Dostępne przed Sprzedane).' },
      { g: "Itemy i pola danych", a: 'd2-cms-item', v: '', el: 'element itemu', d: 'Jawnie oznacza itemy, gdy nie są bezpośrednimi dziećmi kontenera.' },
      { g: "Itemy i pola danych", a: 'd2-cms-field', v: 'nazwaPola', el: 'Text wewnątrz Collection Item', d: 'Tekst tego elementu staje się wartością pola do sortowania i filtrów.' },
      { g: "Itemy i pola danych", a: 'd2-cms-field-type', v: 'number | text | date', el: 'element z d2-cms-field', d: 'Wymusza typ porównywania (bez niego autodetekcja).' },
      { g: "Itemy i pola danych", a: 'd2-cms-field-*', v: 'wartość', el: 'Collection Item', d: 'Wariant inline: <code>d2-cms-field-cena="399000"</code> — pole z atrybutu zamiast ukrytego spana.', n: 'typ: <code>d2-cms-field-type-cena="number"</code>' },
      { g: "Wiązanie kontrolek z listą", a: 'd2-cms-target', v: 'nazwa lub a|b', el: 'każda kontrolka poza listą', d: 'Wskazuje, którą listą steruje element. Pipe <code>|</code> celuje w kilka list — liczniki śledzą wtedy listę widoczną (np. aktywny tab).', n: 'opcjonalny przy jednej liście na stronie' },
      { g: "Przyciski sortowania", a: 'd2-cms-sort', v: 'pole', el: 'Button / Link / opcja', d: 'Klik sortuje po polu: 1. klik rosnąco, 2. malejąco, 3. czyści.', n: 'z <code>d2-cms-sort-dir</code> kierunek jest stały' },
      { g: "Przyciski sortowania", a: 'd2-cms-sort-dir', v: 'asc | desc', el: 'lista lub przycisk sortowania', d: 'Na liście: domyślny kierunek. Na przycisku: wymusza kierunek bez przełączania.' },
      { g: "Przyciski sortowania", a: 'd2-cms-sort-type', v: 'number | text | date', el: 'przycisk sortowania', d: 'Wymusza typ porównywania dla tego pola.' },
      { g: "Przyciski sortowania", a: 'd2-cms-sort-order', v: 'a|b|c', el: 'lista lub przycisk', d: 'Własny ranking wartości (najpierw a, potem b…), zamiast alfabetu.' },
      { g: "Przyciski sortowania", a: 'd2-cms-sort-label', v: '', el: 'Text w toggle dropdownu', d: 'Moduł wpisuje tu tekst aktywnej opcji sortowania.' },
      { g: "Przyciski sortowania", a: 'd2-cms-sort-option-label', v: 'tekst', el: 'opcja sortowania', d: 'Własny tekst, który trafi do etykiety zamiast treści opcji.' },
      { g: "Przyciski sortowania", a: 'd2-cms-sort-scope', v: '', el: 'wrapper', d: 'Ogranicza, które opcje mogą aktualizować etykietę (zamiast .w-dropdown).' },
      { g: "Przyciski sortowania", a: 'd2-cms-sort-active', v: 'asc | desc', el: 'przycisk sortowania', set: true, d: 'Obecny na aktywnej opcji — hook do stylowania CSS.' },
      { g: "Przyciski sortowania", a: 'd2-cms-direction', v: 'asc | desc | toggle', el: 'Button', d: 'Zmienia kierunek aktywnego sortowania bez zmiany pola.' },
      { g: "Przyciski sortowania", a: 'd2-cms-direction-active', v: 'asc | desc', el: 'przycisk kierunku', set: true, d: 'Obecny, gdy sortowanie aktywne — hook CSS.' },
      { g: "Filtry i czyszczenie", a: 'd2-cms-filter', v: 'pole:wartość lub pole', el: 'Button / Checkbox / Radio', d: 'Przełącza filtr. Kilka wartości naraz: <code>pole:a|b</code>. Checkboxy i radio synchronizują stan zaznaczenia. Bez wartości (samo <code>pole</code>) wartość bierze się z <code>d2-cms-filter-value</code>.' },
      { g: "Filtry i czyszczenie", a: 'd2-cms-filter-value', v: 'wartość', el: 'ta sama kontrolka', d: 'Wartość filtra z osobnego, <b>bindowalnego</b> atrybutu — obejście limitu Webflow, gdy nie da się skleić <code>pole:{{Nazwa CMS}}</code> w jednym atrybucie.' },
      { g: "Filtry i czyszczenie", a: 'd2-cms-filter-default', v: '(puste) | false', el: 'kontrolka filtra', d: 'Ten filtr jest aktywny od załadowania strony (checkbox/radio też zostaje zaznaczony). <code>="false"</code> jawnie wyłącza.' },
      { g: "Filtry i czyszczenie", a: 'd2-cms-filter-field', v: 'pole', el: 'Select (Form)', d: 'Natywny select jako filtr — pusta opcja czyści.' },
      { g: "Filtry i czyszczenie", a: 'd2-cms-filter-label', v: 'pole', el: 'Text', d: 'Moduł wpisuje tu aktywną wartość filtra danego pola.' },
      { g: "Filtry i czyszczenie", a: 'd2-cms-filter-option-label', v: 'tekst', el: 'opcja filtra', d: 'Własny tekst, który opcja wnosi do etykiety filtra (zamiast swojej treści).' },
      { g: "Filtry i czyszczenie", a: 'd2-cms-filter-scope', v: '', el: 'wrapper', d: 'Ogranicza, które opcje mogą aktualizować etykietę filtra (zamiast .w-dropdown).' },
      { g: "Filtry i czyszczenie", a: 'd2-cms-filter-active', v: '', el: 'kontrolka filtra', set: true, d: 'Obecny na aktywnym filtrze — hook do stylowania.' },
      { g: "Filtry i czyszczenie", a: 'd2-cms-clear', v: 'puste | all | pole', el: 'Button / Link', d: 'Czyści filtry (puste), filtry + sortowanie (<code>all</code>) albo jedno pole.' },
      { g: "Odłożone filtrowanie (Zastosuj)", a: 'd2-cms-apply', v: '', el: 'Button', d: 'Włącza <b>odroczone filtrowanie</b>: zmiany filtrów nie przebudowują listy od razu — kumulują się jako szkic, a lista aktualizuje się dopiero po kliknięciu tego przycisku.', n: 'sama obecność przycisku przełącza listę w ten tryb' },
      { g: "Odłożone filtrowanie (Zastosuj)", a: 'd2-cms-apply-count', v: 'szablon, np. Pokaż {count}', el: 'przycisk apply', d: 'Podgląd na żywo: przycisk pokazuje, ile wyników da szkic. Token <code>{count}</code> podstawiany (bez tokenu — liczba doklejana).' },
      { g: "Odłożone filtrowanie (Zastosuj)", a: 'd2-cms-apply-empty', v: 'tekst', el: 'przycisk apply', d: 'Tekst przycisku, gdy szkic daje 0 wyników (nadpisuje wariant z count).' },
      { g: "Odłożone filtrowanie (Zastosuj)", a: 'd2-cms-apply-label', v: '', el: 'element w przycisku apply', d: 'Tylko tekst tego dziecka jest podmieniany licznikiem (reszta przycisku, np. ikona, zostaje).' },
      { g: "Odłożone filtrowanie (Zastosuj)", a: 'd2-cms-apply-pending', v: '', el: 'przycisk apply', set: true, d: 'Obecny, gdy są niezatwierdzone zmiany filtrów — hook do wyróżnienia przycisku.' },
      { g: "Suwak zakresu (od–do)", a: 'd2-cms-range', v: '', el: 'Div (wrapper suwaka)', d: 'Kontener dwuuchwytowego suwaka zakresu.' },
      { g: "Suwak zakresu (od–do)", a: 'd2-cms-range-field', v: 'pole', el: 'wrapper suwaka', req: true, d: 'Które pole liczbowe filtruje suwak.' },
      { g: "Suwak zakresu (od–do)", a: 'd2-cms-range-min', v: 'liczba', el: 'wrapper suwaka', d: 'Sztywne minimum (bez niego autodetekcja z itemów).' },
      { g: "Suwak zakresu (od–do)", a: 'd2-cms-range-max', v: 'liczba', el: 'wrapper suwaka', d: 'Sztywne maksimum (bez niego autodetekcja).' },
      { g: "Suwak zakresu (od–do)", a: 'd2-cms-range-default-min', v: 'liczba', el: 'wrapper suwaka', d: 'Pozycja startowa lewego uchwytu (od razu filtruje).' },
      { g: "Suwak zakresu (od–do)", a: 'd2-cms-range-default-max', v: 'liczba', el: 'wrapper suwaka', d: 'Pozycja startowa prawego uchwytu.' },
      { g: "Suwak zakresu (od–do)", a: 'd2-cms-range-step', v: 'liczba', el: 'wrapper suwaka', d: 'Skok dla strzałek klawiatury (domyślnie 1).' },
      { g: "Suwak zakresu (od–do)", a: 'd2-cms-range-snap', v: '(puste) | false', el: 'wrapper suwaka', d: 'Zaokrągla auto-wykryte granice do wielokrotności kroku — min w dół, max w górę (ładne, okrągłe końce, np. 5–210 zamiast 7–207,25). Nigdy nie wyklucza itemu; ręczne min/max są nietknięte.' },
      { g: "Suwak zakresu (od–do)", a: 'd2-cms-range-static-bounds', v: '(puste)', el: 'wrapper suwaka', d: 'Zamraża granice suwaka. Domyślnie granice liczą się z itemów przechodzących <b>filtry kategorialne</b> (taby, chipy, selecty — nigdy inne suwaki, bo dwa suwaki zawężałyby się nawzajem aż jeden zwinąłby się do martwego punktu) i przeliczają po każdej ich zmianie — wchodzisz na tab „Domy” i cena biegnie od najtańszego do najdroższego domu, a nie od najtańszego wiersza w całym CMS. Z tą flagą mierzone są raz, z całego zbioru.', n: 'własne pole suwaka jest wyłączone z pomiaru, więc przeciąganie nie przeskalowuje toru pod palcem' },
      { g: "Suwak zakresu (od–do)", a: 'd2-cms-range-displayformat', v: 'pln | eur | usd | thousands | wzorzec', el: 'wrapper suwaka', d: 'Format wyświetlanych liczb, np. <code>pln</code> → 1 600 000.', n: 'alias: <code>d2-cms-range-format</code>; wzorzec np. <code>0,000 PLN</code>' },
      { g: "Suwak zakresu (od–do)", a: 'd2-cms-range-prefix', v: 'tekst', el: 'wrapper suwaka', d: 'Tekst przed liczbą (np. waluta z przodu).' },
      { g: "Suwak zakresu (od–do)", a: 'd2-cms-range-suffix', v: 'tekst', el: 'wrapper suwaka', d: 'Tekst po liczbie (np. „ zł”).' },
      { g: "Suwak zakresu (od–do)", a: 'd2-cms-range-display', v: 'min | max', el: 'Text w suwaku', d: 'Moduł wpisuje tu bieżącą wartość uchwytu.' },
      { g: "Suwak zakresu (od–do)", a: 'd2-cms-range-track', v: '', el: 'Div w suwaku', d: 'Tor suwaka (tło uchwytów).' },
      { g: "Suwak zakresu (od–do)", a: 'd2-cms-range-fill', v: '', el: 'Div w torze', d: 'Wypełnienie między uchwytami (pozycjonowane przez moduł).' },
      { g: "Suwak zakresu (od–do)", a: 'd2-cms-range-handle', v: 'min | max', el: 'Div w torze', req: true, d: 'Przeciągalny uchwyt — potrzebne oba.' },
      { g: "Suwak zakresu (od–do)", a: 'd2-cms-range-dragging', v: '', el: 'uchwyt', set: true, d: 'Obecny podczas przeciągania — hook CSS.' },
      { g: "Suwak zakresu (od–do)", a: 'd2-cms-range-active', v: '', el: 'wrapper suwaka', set: true, d: 'Obecny, gdy filtr zakresu jest zawężony — hook CSS.' },
      { g: "Doładowywanie i liczba widocznych", a: 'd2-cms-load-more', v: '', el: 'Button', d: 'Klik dokłada kolejne <i>per-page</i> itemów.' },
      { g: "Doładowywanie i liczba widocznych", a: 'd2-cms-loadcount', v: 'liczba | all', el: 'Button', d: 'Klik dokłada konkretną liczbę itemów albo wszystkie.' },
      { g: "Doładowywanie i liczba widocznych", a: 'd2-cms-load-more-done', v: '', el: 'przycisk load-more', set: true, d: 'Moduł ustawia, gdy nie ma już czego dokładać (przycisk też znika).' },
      { g: "Doładowywanie i liczba widocznych", a: 'd2-cms-sentinel', v: 'nazwa listy', el: 'niewidoczny div', set: true, d: 'Strażnik infinite scrolla — moduł wstawia go sam za listą.' },
      { g: "Doładowywanie i liczba widocznych", a: 'd2-cms-count', v: '', el: 'Input (number)', d: 'Wpisana liczba = dokładnie tyle widocznych itemów; input odzwierciedla stan listy.' },
      { g: "Doładowywanie i liczba widocznych", a: 'd2-cms-count-min', v: 'liczba', el: 'input d2-cms-count', d: 'Dolny limit wartości (domyślnie 1).' },
      { g: "Doładowywanie i liczba widocznych", a: 'd2-cms-count-max', v: 'liczba', el: 'input d2-cms-count', d: 'Górny limit wartości.' },
      { g: "Doładowywanie i liczba widocznych", a: 'd2-cms-count-step', v: '1 | -1 | n', el: 'Button', d: 'Zwiększa / zmniejsza liczbę widocznych itemów (puste = 1).' },
      { g: "Przełącznik ukryj / pokaż", a: 'd2-cms-toggle', v: 'pole:wartość', el: 'Button', d: 'Przełącznik ukryj/pokaż dla itemów z tą wartością (filtr wykluczający).' },
      { g: "Przełącznik ukryj / pokaż", a: 'd2-cms-toggle-hide', v: 'tekst', el: 'przycisk toggle', d: 'Etykieta, gdy itemy są widoczne (opisuje następną akcję: „Ukryj…”).' },
      { g: "Przełącznik ukryj / pokaż", a: 'd2-cms-toggle-show', v: 'tekst', el: 'przycisk toggle', d: 'Etykieta, gdy itemy są ukryte („Pokaż…”).' },
      { g: "Przełącznik ukryj / pokaż", a: 'd2-cms-toggle-default', v: 'hidden', el: 'przycisk toggle', d: 'Startuje z aktywnym ukryciem (np. sprzedane schowane od wejścia).' },
      { g: "Przełącznik ukryj / pokaż", a: 'd2-cms-toggle-active', v: '', el: 'przycisk toggle', set: true, d: 'Obecny, gdy ukrycie aktywne — hook do stylowania.' },
      { g: "Liczniki i brak wyników", a: 'd2-cms-empty', v: '', el: 'Div', d: 'Pokazywany, gdy filtry nie zwracają żadnego itemu (w Designerze daj Display: none).' },
      { g: "Liczniki i brak wyników", a: 'd2-cms-display', v: 'visible | matching | total | hidden | remaining', el: 'Text', d: 'Moduł wpisuje tu licznik: widoczne / pasujące / wszystkie / ukryte / pozostałe.' },
      { g: "Liczniki i brak wyników", a: 'd2-cms-display-format', v: 'np. {visible} z {matching}', el: 'Text', d: 'Własny format licznika z tokenami w klamrach.' }
    ],

    api: {
      desc: 'JS jest opcjonalny — użyj go, gdy potrzebujesz callbacków albo konfiguracji poza atrybutami.',
      code: "digi2.onReady(function () {\n  var lista = digi2.cms.createList('produkty', {\n    perPage: 12,               // ile itemów na start / na doładowanie\n    loadMode: 'scroll',        // 'button' | 'scroll' | 'all'\n    defaultSort: { field: 'cena', dir: 'asc' },\n    defaultFilters: { status: ['Dostępne'] },\n    filterMatchMode: 'AND',    // jak łączyć pola filtrów\n    groupBy: 'status',         // trwały podział na grupy\n    groupOrder: ['Dostępne', 'Sprzedane'],\n    hiddenClass: '',           // klasa zamiast display:none\n    onChange: function (state) {\n      // { visible, totalMatching, total, sort, filters }\n      console.log(state);\n    }\n  });\n});"
    },

    examples: [
      { title: 'Wyszukiwarka mieszkań (suwak + select + toggle + licznik)', code: '<div d2-cms-list="mieszkania" d2-cms-per-page="12" d2-cms-load-mode="scroll">\n  <!-- Collection Item -->\n  <div>\n    <span d2-cms-field="cena" d2-cms-field-type="number">399000</span>\n    <span d2-cms-field="status">Dostępne</span>\n  </div>\n</div>\n\n<select d2-cms-target="mieszkania" d2-cms-filter-field="pietro">\n  <option value="">Wszystkie piętra</option>\n  <option value="1">1 piętro</option>\n</select>\n\n<button d2-cms-target="mieszkania" d2-cms-toggle="status:Sprzedane"\n        d2-cms-toggle-hide="Ukryj sprzedane"\n        d2-cms-toggle-show="Pokaż sprzedane">Ukryj sprzedane</button>\n\n<div d2-cms-target="mieszkania" d2-cms-display-format="{visible} z {matching} mieszkań"></div>\n<div d2-cms-target="mieszkania" d2-cms-empty>Brak mieszkań dla tych filtrów.</div>' }
    ]
  },

  /* ════════════════════════ FILTER ════════════════════════ */
  filter: {
    name: 'Filter — prosty filtr',
    short: 'Filter',
    cat: 'Listy CMS',
    flag: 'd2-filter',
    icon: 'filter',
    size: '3,6 KB min',
    auto: false,
    tagline: 'Lekki filtr kategorii dla portfolio i galerii — pokaż/ukryj z animacją.',
    desc: 'Prosty filtr kategorii: przyciski pokazują i ukrywają elementy z pasującą kategorią, z animacją fade / zoom / slide. Do prostych portfolio i galerii. Do rozbudowanych list (sortowanie, zakresy, liczniki, doładowywanie) użyj modułu <a href="#/m/cms">CMS</a>.',

    kreator: {
      hasJs: true,
      fields: [
        { k: 'name', label: 'Nazwa grupy', type: 'text', def: 'portfolio' },
        { k: 'cats', label: 'Kategorie (po przecinku)', type: 'text', def: 'web, branding' },
        { k: 'anim', label: 'Animacja', type: 'select', def: 'fade', opts: [['fade', 'Fade'], ['zoom', 'Zoom'], ['slide-up', 'Slide up'], ['none', 'Brak']] }
      ],
      build: function(s){
        var cats = (s.cats || 'web').split(',').map(function(x){ return x.trim(); }).filter(Boolean);
        var btns = [{ l: 'Button — „Wszystko”', t: 'button', a: [['d2-filter', 'all']] }];
        var items = [];
        cats.forEach(function(c){
          btns.push({ l: 'Button — „' + c + '”', t: 'button', a: [['d2-filter', c]] });
          items.push({ l: 'Div — projekt (' + c + ')', t: 'item', a: [['d2-filter-item'], ['d2-filter-category', c]], n: 'w CMS podepnij pole kategorii' });
        });
        return {
          tree: [{ l: 'Div Block — grupa filtra', t: 'div', a: [['d2-filter-group', s.name || 'portfolio']], c: [
            { l: 'Div — przyciski', t: 'div', c: btns },
            { l: 'Div — lista projektów', t: 'div', a: [['d2-filter-list']], c: items }
          ]}],
          js: "digi2.onReady(function () {\n  digi2.filter.create('" + (s.name || 'portfolio') + "', {\n    animation: '" + s.anim + "',\n    animationDuration: 0.3,\n    matchMode: 'any' // element pasuje, gdy ma dowolną z klikniętych kategorii\n  });\n});"
        };
      }
    },

    structures: [
      { title: 'Portfolio z kategoriami', tree: [
        { l: 'Div Block — grupa', t: 'div', a: [['d2-filter-group', 'portfolio']], c: [
          { l: 'Button — „Wszystko”', t: 'button', a: [['d2-filter', 'all']] },
          { l: 'Button — „Web”', t: 'button', a: [['d2-filter', 'web']] },
          { l: 'Button — „Branding”', t: 'button', a: [['d2-filter', 'branding']] },
          { l: 'Div — lista', t: 'div', a: [['d2-filter-list']], c: [
            { l: 'Div — projekt', t: 'item', a: [['d2-filter-item'], ['d2-filter-category', 'web']] },
            { l: 'Div — projekt', t: 'item', a: [['d2-filter-item'], ['d2-filter-category', 'web,branding']], n: 'kilka kategorii po przecinku' }
          ]}
        ]}
      ]}
    ],

    attrs: [
      { a: 'd2-filter-group', v: 'nazwa', el: 'Div (wspólny rodzic)', req: true, d: 'Spina przyciski i elementy w jedną grupę filtra.' },
      { a: 'd2-filter', v: 'kategoria | all', el: 'Button / Link', req: true, d: 'Przycisk filtrowania; <code>all</code> pokazuje wszystko.' },
      { a: 'd2-filter-item', v: '', el: 'element listy', req: true, d: 'Oznacza pojedynczy element podlegający filtrowaniu.' },
      { a: 'd2-filter-category', v: 'a lub a,b', el: 'element listy', req: true, d: 'Kategorie elementu — kilka po przecinku.' },
      { a: 'd2-filter-list', v: '', el: 'Div', d: 'Opcjonalny wrapper elementów (porządkowy).' }
    ],

    api: {
      desc: 'Moduł wymaga jednego wywołania create() — reszta dzieje się atrybutami.',
      code: "digi2.onReady(function () {\n  digi2.filter.create('portfolio', {\n    allKeyword: 'all',          // wartość przycisku „wszystko”\n    animation: 'fade',          // none | fade | zoom | slide-up\n    animationDuration: 0.3,\n    activeClass: 'd2-filter-active',\n    hiddenClass: 'd2-filter-hidden',\n    matchMode: 'any',           // any | all\n    onChange: function (aktywny, widoczne) {\n      console.log(aktywny, widoczne);\n    }\n  });\n});"
    }
  },

  /* ════════════════════════ FORMS ════════════════════════ */
  forms: {
    name: 'Forms — formularze',
    short: 'Formularze',
    cat: 'Formularze',
    flag: 'd2-forms',
    icon: 'form',
    size: '22,8 KB min',
    auto: false,
    tagline: 'Walidacja, śledzenie UTM/GCLID, konsenty z „zaznacz wszystkie” i przechwytywanie kontekstu.',
    desc: 'Kombajn do formularzy: walidacja na blur/submit z własnymi komunikatami, automatyczne ukryte pola śledzące (UTM, GCLID/FBCLID, GA4 client ID, URL i tytuł strony, opcjonalnie IP), checkbox „zaznacz wszystkie zgody”, pokazywanie/ukrywanie haseł oraz <i>context capture</i> — klik w kartę produktu wstrzykuje jej dane do formularza (np. w popupie).',
    installNote: 'Pola o standardowych nazwach <code>NAME</code>, <code>EMAIL</code>, <code>PHONE</code>, <code>MESSAGE</code>, <code>CONSENT_GDPR/EMAIL/PHONE</code> dostają reguły walidacji automatycznie. <code>MESSAGE</code> jest domyślnie wymagane, bez minimalnej długości; wyłączasz to przez <code>validation: { MESSAGE: { required: false } }</code>. Nazwę pola ustawiasz w Webflow w ustawieniach inputa (pole „Name”).',

    kreator: {
      hasJs: true,
      fields: [
        { k: 'name', label: 'Nazwa formularza', type: 'text', def: 'kontakt' },
        { k: 'bind', label: 'Jak wskazać formularz', type: 'select', def: 'attr', opts: [['attr', 'Atrybut d2-form na wrapperze'], ['selector', 'Selektor CSS (np. #email-form)']] },
        { k: 'selector', label: 'Selektor formularza', type: 'text', def: '#email-form', sub: true, showIf: function(s){ return s.bind === 'selector'; } },
        { k: 'phone', label: 'Pole telefonu (PHONE)', type: 'check', def: true },
        { k: 'message', label: 'Pole wiadomości (MESSAGE)', type: 'check', def: true },
        { k: 'messageReq', label: 'Wiadomość wymagana', type: 'check', def: false, sub: true, showIf: function(s){ return s.message; } },
        { k: 'consents', label: 'Zgody (GDPR / e-mail / telefon)', type: 'check', def: true },
        { k: 'master', label: 'Checkbox „zaznacz wszystkie”', type: 'check', def: true, sub: true, showIf: function(s){ return s.consents; } },
        { k: 'autoErr', label: 'Automatyczne komunikaty błędów', type: 'check', def: true },
        { k: 'errColor', label: 'Kolor błędu', type: 'text', def: '#e11d48', sub: true, showIf: function(s){ return s.autoErr; } },
        { k: 'validateOn', label: 'Kiedy walidować', type: 'select', def: 'both', opts: [['both', 'Blur + submit'], ['blur', 'Tylko blur'], ['submit', 'Tylko submit']] }
      ],
      build: function(s){
        var n = s.name || 'kontakt';
        var formKids = [
          { l: 'Input — imię i nazwisko', t: 'input', n: 'Settings → Name: NAME' },
          { l: 'Input — e-mail', t: 'input', n: 'Settings → Name: EMAIL' }
        ];
        if (s.phone) formKids.push({ l: 'Input — telefon', t: 'input', n: 'Settings → Name: PHONE' });
        if (s.message) formKids.push({ l: 'Textarea — wiadomość', t: 'textarea', n: 'Settings → Name: MESSAGE' });
        if (s.consents){
          if (s.master) formKids.push({ l: 'Checkbox — „Zaznacz wszystkie”', t: 'checkbox', a: [['d2-consent-master', n]], n: 'bez atrybutu name — nie wysyła się' });
          formKids.push({ l: 'Checkbox — zgoda RODO', t: 'checkbox', a: s.master ? [['d2-consent-item', n]] : [], n: 'Name: CONSENT_GDPR' });
          formKids.push({ l: 'Checkbox — zgoda e-mail', t: 'checkbox', a: s.master ? [['d2-consent-item', n]] : [], n: 'Name: CONSENT_EMAIL' });
          formKids.push({ l: 'Checkbox — zgoda telefon', t: 'checkbox', a: s.master ? [['d2-consent-item', n]] : [], n: 'Name: CONSENT_PHONE' });
        }
        formKids.push({ l: 'Submit Button', t: 'button' });

        var wrapAttrs = s.bind === 'attr' ? [['d2-form', n]] : [];
        var tree = [{ l: 'Div Block — wrapper formularza', t: 'div', a: wrapAttrs, n: s.bind === 'selector' ? 'ID formularza: ' + (s.selector || '#email-form').replace('#', '') : null, c: [
          { l: 'Form Block (Webflow)', t: 'form', c: [{ l: 'Form', t: 'form', c: formKids }] }
        ]}];

        var js = "digi2.onReady(function () {\n  digi2.forms.create('" + n + "', {\n";
        if (s.bind === 'selector') js += "    formSelector: '" + (s.selector || '#email-form') + "',\n";
        js += "    validateOn: '" + s.validateOn + "',\n";
        js += "    validation: {\n      NAME:  { required: true, minLength: 2, letters: true },\n      EMAIL: { required: true, email: true }" +
          (s.phone ? ",\n      PHONE: { required: true, phone: true }" : "") +
          (s.message ? ",\n      MESSAGE: { required: " + (s.messageReq ? 'true' : 'false') + " }" : "") +
          "\n    },\n";
        js += "    errorMessages: {\n      required: 'To pole jest wymagane.',\n      email: 'Podaj poprawny adres e-mail.',\n      phone: 'Podaj poprawny numer telefonu.',\n      letters: 'Dozwolone są tylko litery.',\n      minLength: 'Wpisz co najmniej {param} znaki/-ów.'\n    }";
        if (s.autoErr) js += ",\n    autoErrorElements: true,\n    errorLocation: 'below',\n    errorColor: '" + (s.errColor || '#e11d48') + "',\n    inputOnError: { borderColor: '" + (s.errColor || '#e11d48') + "' },\n    inputOnValid: { borderColor: '' }";
        js += "\n  });\n});";

        var note = s.consents ? 'Czerwona ramka na niezaznaczonych zgodach: moduł dodaje klasę <code>d2-error</code> na label — dodaj w CSS: <code>.d2-error .w-checkbox-input { border-color: ' + (s.errColor || '#e11d48') + ' !important; }</code>' : null;
        return { tree: tree, js: js, note: note };
      }
    },

    structures: [
      { title: 'Formularz kontaktowy ze zgodami', desc: 'Standardowe nazwy pól dostają walidację automatycznie; master-checkbox steruje pozostałymi zgodami.', tree: [
        { l: 'Div Block — wrapper', t: 'div', a: [['d2-form', 'kontakt']], n: 'fallback: data-d2-form', c: [
          { l: 'Form Block', t: 'form', c: [
            { l: 'Input', t: 'input', n: 'Name: NAME' },
            { l: 'Input', t: 'input', n: 'Name: EMAIL' },
            { l: 'Input', t: 'input', n: 'Name: PHONE' },
            { l: 'Textarea', t: 'textarea', n: 'Name: MESSAGE' },
            { l: 'Div — komunikat błędu', t: 'text', a: [['d2-form-error-text']], n: 'opcjonalny — może tworzyć się sam' },
            { l: 'Checkbox — zaznacz wszystkie', t: 'checkbox', a: [['d2-consent-master', 'kontakt']] },
            { l: 'Checkbox — RODO', t: 'checkbox', a: [['d2-consent-item', 'kontakt']], n: 'Name: CONSENT_GDPR' },
            { l: 'Checkbox — e-mail', t: 'checkbox', a: [['d2-consent-item', 'kontakt']], n: 'Name: CONSENT_EMAIL' },
            { l: 'Submit Button', t: 'button' }
          ]}
        ]}
      ]},
      { title: 'Context capture: karta produktu → formularz w popupie', desc: 'Klik gdziekolwiek w kartę wstrzykuje dane do formularza — zanim popup zdąży się otworzyć.', tree: [
        { l: 'Collection Item — karta mieszkania', t: 'item', a: [['d2-form-data-product', 'podepnij pole CMS'], ['d2-form-data-target', 'kontakt']], c: [
          { l: 'Button — „Zapytaj”', t: 'button', a: [['d2-show-popup', 'contact-popup']], n: 'otwiera popup (moduł Popups)' },
          { l: 'Link — „Pobierz rzut”', t: 'link', n: 'bez d2-show-popup — nie otwiera popupu' }
        ]},
        { l: 'Popup z formularzem', t: 'popup', c: [
          { l: 'Div — wrapper', t: 'div', a: [['d2-form', 'kontakt']], n: 'pole „product” wstrzyknie się samo' }
        ]}
      ]}
    ],

    attrs: [
      { a: 'd2-form', v: 'nazwa', el: 'Div (wrapper formularza)', req: true, d: 'Rejestruje formularz pod tą nazwą (moduł znajdzie <code>&lt;form&gt;</code> w środku).', n: 'fallback: <code>data-d2-form</code>; alternatywa: opcja formSelector w JS' },
      { a: 'd2-form-error-text', v: '', el: 'Div / Text przy inpucie', d: 'Kontener na komunikat błędu pola — moduł wpisuje treść i pokazuje/ukrywa.', n: 'przy autoErrorElements tworzy się sam' },
      { a: 'd2-form-error', v: '', el: 'Div / ikona', d: 'Element stanu „błąd” (bez tekstu) — np. czerwona ikona.' },
      { a: 'd2-form-success', v: '', el: 'Div / ikona', d: 'Element stanu „poprawnie” — pokazywany, gdy pole ma wartość i przechodzi walidację.' },
      { a: 'd2-form-error-required', v: '', el: 'Div przy inpucie', d: 'Wariant per-reguła: pokazywany tylko, gdy pada reguła <code>required</code>.', n: 'analogicznie d2-form-error-email itd.' },
      { a: 'd2-form-summary', v: '', el: 'Div nad przyciskiem', d: 'Kontener na zbiorczą listę błędów (tryb errorDisplay: summary).', n: 'v1.13: nazwy pól i komunikaty wstawiane jako tekst, <code>summaryMessage</code> dalej jako HTML' },
      { a: 'd2-form-page-url-params', v: 'klucz|klucz', el: 'Div (wrapper z d2-form)', d: 'v1.13: klucze query, które zostają w ukrytym polu <code>PAGE_URL</code> obok <code>utm_*</code> i kliknięć (według zgody), np. <code>lokal|id</code>. Bez atrybutu PAGE_URL to sam adres strony bez query i <code>#hash</code>.', n: 'to samo opcją JS <code>pageUrlParams</code>; bez <code>d2-attribution</code> na loaderze' },
      { a: 'd2-form-reset', v: 'sekundy (puste = 30)', el: 'wrapper .w-form', d: 'Po sukcesie Webflow chowa <code>&lt;form&gt;</code> i zostawia „Dziękujemy” aż do przeładowania. Ten atrybut przywraca pusty formularz po N sekundach — dla wszystkiego, co wysyła się częściej niż raz.', n: 'wartości ukrytych pól (UTM_*, GCLID, IP_ADDRESS) przeżywają reset; przy <b>błędzie</b> znika sam komunikat, a wpisane dane zostają' },
      { a: 'd2-form-honeypot', v: '(puste) | nazwa pola | false', el: 'formularz, wrapper albo <code>&lt;body&gt;</code>', d: 'v1.14, domyślnie wyłączone. Ukryte pole-pułapka na boty (puste = nazwa <code>website_confirm</code>). Wypełniona pułapka: formularz raz nie wychodzi, gość widzi prośbę o ponowne naciśnięcie przycisku, a kolejne naciśnięcie przechodzi zawsze — przeglądarka ani menedżer haseł nie zablokują człowieka. Pole nie trafia do wysyłanych danych ani do dataLayer, nie czyta go czytnik ekranu, Tab je omija.', n: 'działa bez <code>create()</code>; opcja JS <code>honeypot</code>; zdarzenie <code>form:spam</code>; pudełko ma <code>d2-ma-ignore</code>; nie zatrzyma żądania wysłanego wprost na adres formularza (do tego Turnstile); przed włączeniem u klienta test na stagingu: webflow.js, iOS Safari, autouzupełnianie Chrome, 1Password, Bitwarden, LastPass, czytnik ekranu' },
      { a: 'd2-form-min-time', v: 'sekundy (puste = 3, maks. 10) | false', el: 'formularz, wrapper albo <code>&lt;body&gt;</code>', d: 'v1.14, domyślnie wyłączone. Minimalny czas od gotowości formularza. Szybsza wysyłka czeka (gość widzi „Wysyłanie…”) i po tym czasie wychodzi sama, więc autouzupełnianie niczego nie gubi.', n: 'opcja JS <code>minTime</code>; tekst czekania: <code>d2-form-wait-message</code> / <code>waitMessage</code>; kto zamknie stronę w trakcie czekania, nie wyśle — zalecane 2–3 s' },
      { a: 'd2-form-waiting', v: '', el: '<code>&lt;form&gt;</code>', set: true, d: 'v1.14: jest na formularzu (a na przycisku <code>aria-busy</code>), gdy wysyłka czeka na <code>d2-form-min-time</code> — hook CSS.' },
      { a: 'd2-form-spam-message', v: 'tekst', el: 'to samo miejsce co d2-form-honeypot', d: 'v1.14: własny komunikat po wypełnieniu pułapki. Bez niego tekst po polsku przy <code>lang="pl"</code>, inaczej po angielsku.', n: 'opcja JS <code>spamMessage</code>' },
      { a: 'd2-form-spam-mark', v: '(puste) | nazwa pola | false', el: 'to samo miejsce co d2-form-honeypot', d: 'v1.21, domyślnie wyłączone. Wymaga <code>d2-form-honeypot</code>, bez niego tylko ostrzeżenie w konsoli. Gdy zgłoszenie wychodzi mimo ponownie wypełnionej pułapki, dostaje ukryte pole (puste = <code>SPAM_SUSPECT</code>) z wartością <code>yes</code>. Widać je w Webflow, w mailu i w Make.', n: 'wymaga <code>d2-form-honeypot</code>; opcja JS <code>spamMark</code>; to wskazówka, nie dowód: menedżer haseł może wypełnić pułapkę za człowieka, więc takie zgłoszenia się odkłada, nie kasuje; zdarzenie <code>form:spam</code> z <code>action: marked</code>' },
      { a: 'd2-form-spam-text', v: '', el: 'Div w formularzu (opcjonalny)', d: 'v1.14: własny element na ten komunikat, ukryty w Designerze. Bez niego moduł dodaje prosty Div na końcu formularza.' },
      { a: 'd2-form-consent-text', v: 'visible (albo puste) | full | both | false', el: 'formularz, wrapper albo <code>&lt;body&gt;</code>', d: 'v1.21, domyślnie wyłączone. Zaznaczona zgoda <code>X</code> dokłada do zgłoszenia pola <code>X_text</code> (zdanie obok pola) i <code>X_text_mode</code>. <code>visible</code>: zdanie takie, jak wygląda w chwili wysłania. <code>full</code>: cała treść, razem z częścią zwiniętą pod „Rozwiń”. <code>both</code>: gdy część jest zwinięta, zdanie z ekranu, a po nim „Pełna treść pod „Rozwiń”: …”; poza tym jak <code>full</code>. Zgoda = <code>d2-consent-item</code> albo nazwa od <code>consent</code> / <code>zgod</code>; checkbox zbiorczy treści nie daje.', n: '<code>X_text_mode</code>: <code>short</code> = czegoś nie ma w polu: zwiniętej części, ukrytych słów pod ikoną albo nietypowym napisem, elementu z <code>d2-consent-text-skip</code>, <code>full</code> = cała treść i cała była na ekranie, <code>full_folded</code> = cała treść, ale część była zwinięta albo ucięta w CSS, <code>both</code> = oba teksty. Brak zdania, ponad 2000 znaków albo dwa różne zdania pod tą samą nazwą = brak pola i ostrzeżenie w konsoli. Własne pole <code>X_text</code> strony zostaje bez zmian. <b>Przed włączeniem na każdej stronie</b> porównaj zapisane zdanie ze zgodą na ekranie: każda zgoda, formularz i wersja językowa, wynik do opisu wdrożenia' },
      { a: 'd2-consent-text', v: 'nazwa zgody (name albo data-name)', el: 'Text ze zdaniem zgody, w formularzu', d: 'v1.21: wskazuje zdanie, gdy etykieta pola ma samą nazwę. Bez wskazania moduł nie zgaduje i nie wysyła treści.' },
      { a: 'd2-consent-text-skip', v: '', el: 'element w środku zdania zgody', d: 'v1.21: ten fragment nie wchodzi do <code>X_text</code>.' },
      { a: 'd2-consent-text-field', v: '', el: '<code>&lt;input type="hidden"&gt;</code>', set: true, d: 'v1.21: znacznik pól dodanych przez moduł.' },
      { a: 'd2-consent-master', v: 'grupa', el: 'Checkbox', d: 'Checkbox „zaznacz wszystkie” — steruje zgodami z tą samą grupą, pokazuje stan częściowy.', n: 'przy stanie częściowym wizual dostaje klasę <code>d2-consent-indeterminate</code>' },
      { a: 'd2-consent-item', v: 'grupa', el: 'Checkbox zgody', d: 'Zgoda należąca do grupy mastera — zmiany aktualizują master w obie strony.' },
      { a: 'd2-form-data-*', v: 'wartość', el: 'karta / dowolny kontener', d: 'Context capture: klik w kontener wstrzykuje <code>*</code> jako ukryte pole formularza, np. <code>d2-form-data-product="M23"</code>.', n: 'działa w capture phase — przed otwarciem popupu' },
      { a: 'd2-form-data-target', v: 'nazwa formularza', el: 'ten sam kontener', d: 'Do którego formularza trafiają dane (bez niego: do wszystkich).' },
      { a: 'd2-form-data-prefix', v: 'prefiks', el: 'ten sam kontener', d: 'Doklejany do nazw wstrzykiwanych pól.' },
      { a: 'd2-password-toggle', v: 'selektor (opc.)', el: 'Button przy haśle', d: 'Przełącza widoczność pola hasła (bez wartości szuka inputa obok).' },
      { a: 'd2-password-show', v: 'tekst', el: 'ten przycisk', d: 'Etykieta, gdy hasło ukryte.' },
      { a: 'd2-password-hide', v: 'tekst', el: 'ten przycisk', d: 'Etykieta, gdy hasło widoczne.' },
      { a: 'd2-pw', v: 'visible', el: 'input hasła', set: true, d: 'Ustawiany na inpucie, gdy hasło jest odsłonięte — hook CSS i marker dla przełącznika.' },
      { a: 'd2-attribution', v: '', el: 'tag <code>&lt;script&gt;</code> loadera', d: 'v1.11, opt-in per strona: jedna warstwa źródeł wejść w loaderze. Pola <code>UTM_*</code> to jeden spójny zestaw z ostatniego wejścia ze źródłem (bez mieszania kampanii). Dochodzą pola <code>ATTRIBUTION_PATH</code> (historia wejść, np. <code>2026-10-02 google/cpc/x [gclid] &gt; 2026-11-16 newsletter/email/nov</code>, ostatnie 10, maks. 500 znaków) i <code>ATTRIBUTION_STATUS</code> (<code>stored</code> / <code>url</code> / <code>no-consent</code> / <code>none</code>). Bez zgody analitycznej tylko bieżąca odsłona, w pamięci. Ze zgodą <code>localStorage d2_attribution</code> (20 wizyt, 13 miesięcy). Wartości GCLID/FBCLID/MSCLKID tylko przy zgodzie reklamowej. Stare cookies <code>utm_*</code> są usuwane.', n: 'alias <code>data-d2-attribution</code>; <code>d2-attribution-days="30"</code> skraca historię; wymaga loadera ≥ 1.11 na tym tagu' },
      { a: 'd2-attribution-fill', v: '', el: '<code>&lt;form&gt;</code> spoza d2-forms (albo jego rodzic)', d: 'Formularz WordPress / Shopify / embed dostaje te same ukryte pola atrybucji, odświeżane przy wysłaniu.', n: 'tylko z <code>d2-attribution</code> na loaderze; łapie formularze obecne przy DOMContentLoaded — dodany później wymaga <code>digi2.attribution.fill(form)</code>; v1.13.1: pola starego skryptu z nazwą w <code>name</code> (<code>utm_source_hidden</code>) i pola strony <code>PAGE_URL</code> / <code>page_url</code>, <code>page_title</code>, <code>gaclientid_hidden</code> / <code>GACLIENTID</code> / <code>GA_CLIENT_ID</code> (ID GA tylko przy zgodzie analitycznej <code>granted</code> — d2-forms wysyła je zawsze poza <code>denied</code>, więc na stronie bez banera zgód d2-forms je wyśle, a <code>fill()</code> nie) dostają wartości, jeśli formularz je ma — nowych pól strony nie dodaje; stare pola zastępują <code>UTM_SOURCE</code>… / <code>PAGE_TITLE</code> obok nich (sprawdź, co czyta scenariusz Make)' },
      { a: 'd2-attribution-page-url-params', v: 'klucz|klucz', el: 'tag <code>&lt;script&gt;</code> loadera', d: 'v1.13.1: klucze query, które zostają w <code>PAGE_URL</code> z warstwy atrybucji (<code>digi2.attribution.pageUrl()</code>) obok <code>utm_*</code> (zgoda analityczna) i identyfikatorów kliknięć (zgoda reklamowa). Każdy inny parametr, np. <code>email</code> z linku, i <code>#hash</code> są usuwane.', n: 'alias <code>data-d2-attribution-page-url-params</code>; d2-forms dokłada klucze z <code>pageUrlParams</code> / <code>d2-form-page-url-params</code>' },
      { a: 'd2-attribution-consent-required', v: '(flaga) | false', el: 'tag <code>&lt;script&gt;</code> loadera', d: 'v1.15: bez zgody analitycznej lead nie niesie źródła: <code>UTM_*</code>, GCLID/FBCLID/MSCLKID, <code>ATTRIBUTION_PATH</code>, PAGE_REFERRER i ID GA idą puste, a d2-forms nie podaje <code>lead_source</code> do datalayer. <code>ATTRIBUTION_STATUS</code> zostaje <code>no-consent</code>. Brak odpowiedzi i odmowa działają tak samo. Zgoda na stronie od razu wypełnia pola: UTM i ścieżka z bieżącej odsłony i z wcześniejszych odsłon, na których zgoda już była. Odsłona sprzed zgody nie wraca (bez zgody nic nie jest zapisywane): wejście z reklamy na stronę A i zgoda dopiero na B = lead bez UTM z A. W d2-forms własne pole PAGE_REFERRER / REFERRER formularza też jest czyszczone i po zgodzie danej na tej odsłonie zostaje puste do jej końca: d2-forms nie wypełnia pola strony i nie dodaje obok drugiego. Żeby po zgodzie wrócił referrer, usuń to pole, a d2-forms doda własne PAGE_REFERRER (opcja <code>pageMeta</code>, domyślnie włączona). <code>fill()</code> i <code>&lt;form d2-attribution-fill&gt;</code> (WordPress, Shopify) takiego pola nie ruszają, więc bez zgody dalej wyśle referrer — tam je usuń.', n: 'alias <code>data-d2-attribution-consent-required</code>; tylko z <code>d2-attribution</code>; <code>false</code> wyłącza; <code>get()</code> / <code>value()</code> dalej widzą bieżącą odsłonę dla reguł popupów; bez atrybutu zachowanie bez zmian' }
    ],

    api: {
      desc: 'Reguły wbudowane: <code>required</code>, <code>email</code>, <code>phone</code>, <code>url</code>, <code>number</code>, <code>integer</code>, <code>letters</code>, <code>numbers</code>, <code>alphanumeric</code>, <code>noSpaces</code>, <code>noSpecialChars</code> oraz parametryczne: <code>minLength</code>, <code>maxLength</code>, <code>min</code>, <code>max</code>, <code>pattern</code>, <code>equals</code>, <code>matchField</code>. Auto-wstrzykiwane ukryte pola: UTM_SOURCE/MEDIUM/CAMPAIGN/CONTENT/TERM, GCLID, FBCLID, MSCLKID, GOOGLE_ANALYTICS_ID, PAGE_URL, PAGE_TITLE, PAGE_REFERRER (+ IP_ADDRESS przy ipTracking). Z flagą <code>d2-attribution</code> na loaderze pola UTM i kliknięć biorą się z <code>digi2.attribution</code> (bez cookies, zapis dopiero po zgodzie). Dochodzą wtedy ATTRIBUTION_PATH i ATTRIBUTION_STATUS, odświeżane przy wysłaniu. API: <code>digi2.attribution.get()</code>, <code>.fields()</code>, <code>.path()</code>, <code>.status()</code>, <code>.fill(form)</code>, <code>.consent(kategoria)</code>, <code>.clear()</code>, <code>.pageUrl()</code>, <code>.onChange(fn)</code>, <code>.leadSourceAllowed()</code> (v1.15), zdarzenie <code>attribution:change</code>. Od v1.11.2 pola, które formularz już ma, dostają wartości z warstwy: ta sama nazwa, alias (GOOGLE_ADS_ID, META_ADS_ID) albo <code>data-input-name="utm_source_hidden"</code> starego skryptu w stopce. Przed włączeniem flagi usuń skrypt strony zapisujący <code>utm_*</code> / <code>gclid</code> w cookies. Z flagą PAGE_URL nie zawiera identyfikatorów kliknięć bez zgody reklamowej ani <code>utm_*</code> bez zgody analitycznej. <b>v1.13 (audyt 2026-12-09), bez flagi:</b> cookies <code>utm_*</code> i <code>gaclientid</code> zapisują się dopiero przy zgodzie <code>analytics_storage</code>, <code>gclid</code> / <code>fbclid</code> / <code>msclkid</code> przy <code>ad_storage</code> (stan z <code>digi2.consent()</code> loadera), a jawna odmowa je kasuje; zgoda późniejsza łapana przy <code>consent:updated</code>, wysłaniu i <code>pagehide</code>. Bez zgody pola dostają UTM z adresu tej odsłony, a wartości kliknięć nie. Przy odmowie <code>analytics_storage</code> pole GOOGLE_ANALYTICS_ID jest puste, także gdy zostało stare <code>_ga</code>. <code>ipTracking</code> pyta usługę IP dopiero przy zgodzie <code>analytics_storage</code> (zgoda później → pobranie po <code>consent:updated</code>). PAGE_URL = origin + ścieżka + <code>utm_*</code> / kliknięcia według zgody + klucze z <code>pageUrlParams</code> / <code>d2-form-page-url-params</code>; reszta query (e-mail, token z linku) i <code>#hash</code> odpada. PAGE_REFERRER bez query. Wartość UTM ucięta do 200 znaków; cookies z <code>Secure</code> na https; nazwy pól i komunikaty w podsumowaniu błędów jako tekst. Ścieżka tylko w ASCII: polskie litery bez ogonków, inne znaki spoza ASCII oraz <code>/ &lt; &gt; :</code> → „-”.',
      code: "digi2.onReady(function () {\n  digi2.forms.create('kontakt', {\n    formSelector: '#email-form',   // albo d2-form=\"kontakt\" na wrapperze\n    resetAfterSuccess: 30,         // wróć z ekranu „Dziękujemy\" do pustego\n                                   // formularza po 30 s (albo d2-form-reset=\"30\")\n    validateOn: 'both',            // 'blur' | 'submit' | 'both'\n    // honeypot: true,             // v1.14: pułapka na boty (albo d2-form-honeypot)\n    // minTime: 3,                 // v1.14: minimalny czas w sekundach (albo d2-form-min-time)\n    // spamMessage: '…',           // v1.14: komunikat po wypełnieniu pułapki\n    // waitMessage: '…',           // v1.14: tekst, gdy wysyłka czeka na minTime\n    liveRevalidate: true,          // pole z błędem waliduje się przy każdym wciśnięciu\n                                   // klawisza — komunikat znika od razu po poprawieniu\n\n    // śledzenie (domyślnie włączone poza IP)\n    // v1.13: cookies utm_* / gaclientid dopiero przy zgodzie analytics_storage,\n    // gclid / fbclid / msclkid przy ad_storage; jawna odmowa je kasuje.\n    // Bez zgody pola dostają UTM z adresu tej odsłony, bez wartości kliknięć.\n    utmTracking: true,\n    clickIdTracking: true,         // gclid / fbclid / msclkid\n    gaClientId: true,\n    ipTracking: false,\n    pageUrlParams: ['lokal'],      // v1.13: dodatkowe klucze w PAGE_URL (albo 'lokal|id');\n                                   // reszta query i #hash nie trafia do CRM\n    customFields: { ZRODLO: 'strona-glowna' },\n\n    validation: {\n      NAME:    { required: true, minLength: 2, letters: true },\n      EMAIL:   { required: true, email: true },\n      PHONE:   { required: true, phone: true },\n      MESSAGE: { required: false }\n    },\n    errorMessages: {\n      required: 'To pole jest wymagane.',\n      email: 'Podaj poprawny adres e-mail.'\n    },\n    autoErrorElements: true,\n    errorColor: '#e11d48',\n    inputOnError: { borderColor: '#e11d48' },\n    inputOnValid: { borderColor: '' },\n\n    onSubmit: function (dane, formEl) { /* wszystko poprawne */ }\n  });\n\n  // własna reguła\n  digi2.forms.addRule('nip', function (v) { return /^\\d{10}$/.test(v.replace(/[^0-9]/g, '')); });\n});"
    },

    examples: [
      { title: 'Atrybucja: historia wejść w leadzie (d2-attribution)', desc: 'Flaga na loaderze włącza warstwę dla całej strony. Formularze d2-forms dostają pola same, inne formularze przez d2-attribution-fill.', lang: 'html', code: '<script src="https://cdn.jsdelivr.net/gh/Digi2-Agency/digi2-essentials@v1.11.0/dist/digi2-loader.min.js"\n        d2-attribution d2-forms></script>\n\n<!-- formularz spoza d2-forms (np. WordPress) -->\n<form d2-attribution-fill> … </form>\n\n<!-- lead w Make dostaje m.in.:\n  UTM_SOURCE=newsletter  UTM_MEDIUM=email  UTM_CAMPAIGN=nov\n  ATTRIBUTION_PATH=2026-10-02 google/cpc/x [gclid] > 2026-11-16 newsletter/email/nov\n  ATTRIBUTION_STATUS=stored -->' },
      { title: 'Czerwone ramki na niezaznaczonych zgodach (CSS)', lang: 'html', code: '<style>\n  /* moduł dodaje d2-error na labelu zgody */\n  .d2-error .w-checkbox-input {\n    border-color: #e11d48 !important;\n    box-shadow: none !important;\n  }\n</style>' }
    ]
  },

  /* ════════════════════════ POPUPS ════════════════════════ */
  popups: {
    name: 'Popups — modale',
    short: 'Popupy',
    cat: 'Komponenty UI',
    flag: 'd2-popups',
    icon: 'popup',
    size: '26,1 KB min',
    auto: false,
    tagline: '22 animacje i kilkanaście triggerów: klik, czas, exit intent, scroll, bezczynność…',
    desc: 'System popupów z animacjami (fade, zoom, blur, slide, bounce, elastic…) i bogatym zestawem wyzwalaczy: przycisk, opóźnienie, exit intent, procent scrolla, bezczynność, rage click, przechwycenie linku i inne. Do tego cookie „nie pokazuj ponownie”, harmonogram czasowy i ograniczanie do wybranych podstron. Popup rejestrujesz jednym <code>create()</code> w JS — triggery i harmonogram ogarniasz atrybutami.',

    kreator: {
      hasJs: true,
      fields: [
        { k: 'name', label: 'Nazwa popupu', type: 'text', def: 'contact-popup', hint: 'Używana w d2-show-popup i w create().' },
        { k: 'sel', label: 'ID overlaya (popupSelector)', type: 'text', def: '#contact-popup' },
        { k: 'close', label: 'Klasa przycisku zamykania', type: 'text', def: '.popup__close' },
        { k: 'anim', label: 'Animacja', type: 'select', def: 'fade', opts: [['fade','Fade'],['zoom','Zoom'],['blur','Blur'],['zoom-blur','Zoom + blur'],['slide-up','Slide up'],['slide-down','Slide down'],['slide-left','Slide left'],['slide-right','Slide right'],['bounce','Bounce'],['elastic','Elastic'],['flip','Flip']] },
        { k: 'dur', label: 'Czas animacji (s)', type: 'number', def: 0.4 },
        { k: 'lock', label: 'Blokuj scroll strony', type: 'check', def: true },
        { k: 'trigger', label: 'Wyzwalacz', type: 'select', def: 'click', opts: [['click','Przycisk (d2-show-popup)'],['delay','Po czasie na stronie'],['exit','Exit intent'],['scroll','Po % przescrollowania'],['idle','Po bezczynności']] },
        { k: 'delayS', label: 'Po ilu sekundach', type: 'number', def: 5, sub: true, showIf: function(s){ return s.trigger === 'delay'; } },
        { k: 'scrollPct', label: 'Procent scrolla', type: 'number', def: 50, sub: true, showIf: function(s){ return s.trigger === 'scroll'; } },
        { k: 'idleS', label: 'Sekundy bezczynności', type: 'number', def: 20, sub: true, showIf: function(s){ return s.trigger === 'idle'; } },
        { k: 'cookie', label: 'Nie pokazuj ponownie (cookie)', type: 'check', def: false },
        { k: 'cookieDays', label: 'Przez ile dni', type: 'number', def: 7, sub: true, showIf: function(s){ return s.cookie; } }
      ],
      build: function(s){
        var id = (s.sel || '#contact-popup').replace('#', '');
        var tree = [
          { l: 'Div Block — overlay', t: 'div', a: [['id', id]], n: 'Position: Fixed, pełny ekran, Display: none', c: [
            { l: 'Div — modal', t: 'div', c: [
              { l: 'Button — X', t: 'button', n: 'klasa: ' + (s.close || '.popup__close').replace('.', '') },
              { l: 'Twoja treść / formularz', t: 'form', n: 'np. formularz z modułu Forms' }
            ]}
          ]}
        ];
        if (s.trigger === 'click') tree.push({ l: 'Button — otwiera popup', t: 'button', a: [['d2-show-popup', s.name || 'contact-popup']], n: 'dowolne miejsce na stronie' });

        var js = "digi2.onReady(function () {\n  digi2.popups.create('" + (s.name || 'contact-popup') + "', {\n    popupSelector: '" + (s.sel || '#contact-popup') + "',\n    closeTriggerSelector: '" + (s.close || '.popup__close') + "',\n    animation: '" + s.anim + "',\n    animationDuration: " + (s.dur || 0.4) + ",\n    lockScrollOnShow: " + (s.lock ? 'true' : 'false');
        if (s.trigger === 'delay') js += ",\n    openAfterDelay: " + (s.delayS || 5);
        if (s.trigger === 'exit') js += ",\n    openOnExitIntent: true";
        if (s.trigger === 'scroll') js += ",\n    openAfterScrollPercent: " + (s.scrollPct || 50);
        if (s.trigger === 'idle') js += ",\n    openAfterIdle: " + (s.idleS || 20);
        js += s.cookie ? ",\n    cookieName: '" + (s.name || 'popup') + "_seen',\n    cookieDurationDays: " + (s.cookieDays || 7) : ",\n    cookieName: null // pokazuj przy każdej wizycie";
        js += "\n  });\n});";

        return { tree: tree, js: js, note: 'Klik w tło overlaya zamyka popup automatycznie. <b>ID nadajesz w Element Settings</b> (pole ID), nie w custom attributes.' };
      }
    },

    structures: [
      { title: 'Popup + przycisk otwierający', tree: [
        { l: 'Div Block — overlay', t: 'div', a: [['id', 'contact-popup'], ['d2-popup-schedule', '2026-07-01, 2026-07-31']], n: 'Fixed, inset 0, Display: none; schedule opcjonalny', c: [
          { l: 'Div — modal (wyśrodkowany)', t: 'div', c: [
            { l: 'Button — X', t: 'button', n: 'klasa .popup__close' },
            { l: 'Heading + treść / formularz', t: 'heading' }
          ]}
        ]},
        { l: 'Button — „Zapytaj o mieszkanie”', t: 'button', a: [['d2-show-popup', 'contact-popup']] },
        { l: 'Button — z opóźnieniem', t: 'button', a: [['d2-show-popup', 'contact-popup'], ['d2-show-popup-delay', '3']], n: 'otwiera 3 s po kliku' }
      ]}
    ],

    attrs: [
      { a: 'd2-show-popup', v: 'nazwa', el: 'Button / Link', d: 'Klik otwiera popup o tej nazwie (nazwa z <code>create()</code>).', n: 'fallback: data-d2-show-popup; responsywnie: nazwa;inna@911' },
      { a: 'd2-show-popup-delay', v: 'sekundy', el: 'ten sam przycisk', d: 'Otwiera popup N sekund po kliknięciu.' },
      { a: 'd2-popups-modal', v: '(puste)', el: 'overlay popupu pisanego przez stronę (spoza biblioteki)', d: 'Zasada „jeden popup naraz” obejmuje też ten element: gdy jest widoczny, popupy otwierane automatycznie (opóźnienie, exit intent, krok sekwencji) czekają i wchodzą ~2 s po jego zniknięciu, bez limitu czasu. Baner zgód (<code>#consentsBanner</code>, <code>.d2c</code>) działa tak samo bez oznaczania. Nieoznaczony widoczny <code>[aria-modal="true"]</code> albo <code>&lt;dialog open&gt;</code> wstrzymuje popupy najwyżej 45 s.', n: 'fallback: data-d2-popups-modal; sprawdzane co 1 s (po minucie co 5 s); ukryty przodek (hidden, aria-hidden, inert, display:none, opacity:0) = zamknięty; klik nadal otwiera od razu; JS: digi2.popups.isScreenBusy()' },
      { a: 'd2-popup-schedule', v: 'od, do', el: 'overlay popupu', d: 'Okno czasowe dostępności, np. <code>2026-07-01 18:00, 2026-07-15 23:59</code>; zakres może być otwarty z jednej strony.' },
      { a: 'd2-popup-exclude', v: 'fragmenty|url', el: 'overlay popupu', d: 'Nie pokazuj na adresach zawierających te fragmenty (rozdzielone <code>|</code>).', n: 'v1.13: fragment porównywany ze ścieżką strony; z <code>?</code> albo <code>=</code> także z query, z <code>#</code> także z hashem; pełny <code>https://…</code> = adres bez hasha (do v1.12 cały href, więc <code>?from=/kontakt</code> też pasował). Domena bez <code>https://</code> (<code>digi2.pl/kontakt</code>) już nie pasuje: sama ścieżka albo pełny adres' },
      { a: 'd2-popup-include', v: 'fragmenty|url', el: 'overlay popupu', d: 'Pokazuj tylko na adresach zawierających te fragmenty.', n: 'dopasowanie jak w <code>d2-popup-exclude</code> (v1.13)' },
      { a: 'd2-popup-utm', v: 'klucz:wartość|wartość', el: 'overlay popupu', d: 'Pokazuj tylko ruchowi z danej kampanii, np. <code>utm_source:facebook|instagram</code>. Sam klucz albo <code>*</code> = dowolna niepusta wartość. Dopasowanie dokładne, bez względu na wielkość liter. Klucz to dowolny parametr URL — <code>ref:partner-a</code> też zadziała.', n: 'wartość pamiętana w cookie od wejścia, więc bramka działa też na kolejnych podstronach — od v1.13 tylko po zgodzie (<code>gclid</code> i inne identyfikatory kliknięć: <code>ad_storage</code>, reszta: <code>analytics_storage</code>; odmowa kasuje cookie; bez zgody bramka działa tylko na stronie wejścia); <code>utmCookie: false</code> wyłącza zapis. Z <code>d2-attribution</code> na loaderze: <code>utm_*</code> z ostatniego źródła wizyty (zapis dopiero po zgodzie), inne klucze tylko z adresu bieżącej odsłony, bez cookie' },
      { a: 'd2-popup-utm-exclude', v: 'klucz:wartość|wartość', el: 'overlay popupu', d: 'Nigdy nie pokazuj temu ruchowi, np. <code>utm_medium:cpc</code>. Wyklucznie wygrywa z <code>d2-popup-utm</code>.' },
      { a: 'd2-popup-start-on', v: 'nazwa zdarzenia', el: 'overlay popupu', d: 'Wstrzymaj <strong>automatyczne</strong> wyzwalacze do tego momentu — zwykle do końca animacji intro. Razem z <code>openAfterDelay: 7</code> znaczy „7 s po zniknięciu loadera”, a nie „7 s od wejścia”. Klik, hover i <code>digi2.popups.show()</code> działają normalnie.', n: 'moment zgłaszasz przez <code>digi2.signal(\'intro:done\')</code> (zapamiętany) albo <code>dispatchEvent</code> na window/document' },
      { a: 'd2-popup-min-pageviews', v: 'liczba', el: 'overlay popupu', d: 'Nie otwieraj <strong>automatycznie</strong>, dopóki odwiedzający nie zobaczy tylu podstron w tej sesji. To bramka, więc łączy się z dowolnym wyzwalaczem — inaczej niż <code>openAfterPageViews</code>, które samo jest wyzwalaczem i odpala w momencie osiągnięcia liczby.', n: 'klik (<code>d2-show-popup</code>, <code>show()</code>) przechodzi zawsze; licznik siedzi w sessionStorage i liczy jedną odsłonę na dokument, niezależnie od liczby popupów' },
      { a: 'd2-popup-start-timeout', v: 'sekundy | never', el: 'overlay popupu', d: 'Bezpiecznik bramki: po tylu sekundach popup rusza nawet bez zdarzenia. Domyślnie 10 s; <code>never</code> = czekaj bez końca.', n: 'ustaw odrobinę dłużej niż trwa animacja — bramka otwarta za wcześnie to dokładnie ten błąd, który naprawiasz' }
    ],

    api: {
      desc: 'Pełna lista opcji create() — animacje: none, fade, zoom, zoom-in, blur, zoom-blur, slide-up/down/left/right, slide-full-*, flip, flip-y, rotate, bounce, elastic, drop, swing, unfold, reveal.',
      code: "digi2.onReady(function () {\n  digi2.popups.create('newsletter', {\n    popupSelector: '#newsletter-popup',\n    closeTriggerSelector: '.popup__close',\n    animation: 'slide-up',\n    animationDuration: 0.4,\n    lockScrollOnShow: true,\n\n    // wyzwalacze (dowolna kombinacja)\n    openAfterDelay: 5,             // sekundy od wejścia\n    openOnExitIntent: false,       // desktop: mysz poza okno, mobile: szybki scroll w górę\n    openAfterScrollPercent: null,  // 0–100\n    openAfterScrollPastElement: null, // '#cennik'\n    openAfterIdle: null,           // sekundy bezczynności\n    openAfterPageViews: null,      // po N odsłonach w sesji\n    openOnRageClick: null,         // true lub liczba klików\n    minPageViews: null,            // bramka: nie otwieraj automatycznie przed N odsłonami\n    interceptLinks: false,         // true | selektor | { device, selector }\n                                   // (v1.13: tylko linki http(s), protokół po sparsowaniu)\n\n    // bramka startowa (albo atrybutem d2-popup-start-on)\n    startOn: 'intro:done',         // czekaj na koniec animacji intro\n                                   // { event: 'intro:done', timeout: 12 } — inny bezpiecznik\n                                   // { event: 'intro:done', timeout: false } — bez bezpiecznika\n\n    // pokazywanie\n    cookieName: 'nl_seen',         // null = pokazuj zawsze\n    cookieDurationDays: 7,\n    setCookieOnClose: true,        // false → zamknięcie NIE wycisza popupu\n                                   // (wraca, aż wywołasz markSeen())\n    schedule: { from: '2026-07-01 00:00', to: '2026-07-31 23:59' },\n    excludeUrls: ['/kontakt'],\n\n    // kierowanie na ruch (albo atrybutami d2-popup-utm / -utm-exclude)\n    utm: 'utm_source:facebook|instagram',  // tylko ten ruch\n    utmExclude: 'utm_medium:cpc',          // nigdy ten ruch\n    utmCookie: true,                       // zapamiętaj kampanię na kolejne podstrony\n                                           // (v1.13: dopiero po zgodzie, odmowa kasuje)\n    utmCookieDays: 365,\n\n    // dostępność (domyślnie włączone)\n    manageFocus: true,             // fokus na przycisk zamknięcia (nigdy w pole), przez 2 s odzyskiwany po kotwicy Webflow, Tab w środku, powrót po zamknięciu\n    closeOnEsc: true,              // Esc zamyka jak X (z cookie)\n\n    onOpen: function () {},\n    onClose: function () {}\n  });\n\n  // ── Sekwencja dwóch popupów + wideo w środku ──\n  var welcome = digi2.popups.create('welcome', {\n    popupSelector: '#popup-welcome',\n    cookieName: 'popup_welcome_closed',\n    cookieDurationDays: 1,\n    openOnLoad: true,\n    onClose: function () { video.showIfPending(); }\n  });\n\n  var video = digi2.popups.create('video', {\n    popupSelector: '#popup-video',\n    cookieName: 'popup_video_watched',\n    cookieDurationDays: 1,\n    openAfterDelay: 30,\n    canShow: function () { return !welcome.isVisible; }, // odłóż, gdy tamten otwarty\n    video: {\n      cookieOnEnd: true,   // UWAGA: włącza setCookieOnClose:false —\n                           // cookie leci dopiero po OBEJRZENIU filmu do końca,\n                           // samo zamknięcie NIE wycisza popupu\n      closeOnEnd: true\n    }\n  });\n\n  // Chcesz „raz na dobę niezależnie od obejrzenia\"? Dopisz jawnie:\n  //   setCookieOnClose: true\n});\n\n// ── Jeden popup kilka razy w trakcie wizyty ──\n// Liczby to sekundy: pierwsza od wejścia, każda kolejna od ZAMKNIĘCIA\n// poprzedniego pokazu. afterPageChange = czekaj na inną podstronę\n// i dopiero tam zacznij odliczać.\ndigi2.popups.create('promo', {\n  popupSelector: '#popup-promo',\n  cookieName: null,               // ma wracać do nowych i powracających\n  sequence: [4, { after: 60, afterPageChange: true }, 180, 180]\n});\n// Sam ustawia setCookieOnClose:false — popup, który ma wracać, nie może\n// traktować zamknięcia jako „widziałem\", bo kolejne pokazy zostałyby pominięte.\n\n// ── Łańcuch RÓŻNYCH popupów przez całą wizytę ──\ndigi2.popups.sequence([\n  { popup: 'welcome',    after: 4 },\n  { popup: 'oferta',     after: 60, afterPageChange: true },\n  { popup: 'newsletter', after: 180 }\n], { startOn: 'intro:done' });  // zegar łańcucha też czeka na intro\n// Zegar stoi, gdy karta jest w tle; stan przeżywa przejścia między\n// podstronami (sessionStorage), a nowa sesja startuje łańcuch od nowa.\n// Krok, którego popup nie pasuje do ruchu (utm), jest pomijany — inaczej\n// łańcuch stałby w tym miejscu do końca wizyty.\n// Krok czeka też, gdy inny popup jest otwarty: zaplanowany popup nie\n// wchodzi na formularz, który odwiedzający sam otworzył.\n\n// ── Zasada: jeden popup naraz ──\n// Popup otwarty automatycznie (openAfterDelay, exit intent, scroll,\n// bezczynność, krok sekwencji) NIE zasłania i NIE zamyka tego, co jest\n// na ekranie — czeka i wchodzi ~0,6 s po zwolnieniu ekranu. Popup otwarty\n// świadomie przez odwiedzającego (d2-show-popup, openTriggerSelector,\n// digi2.popups.show()) ma pierwszeństwo: to, co jest na ekranie, zamyka się\n// pierwsze, a nowy popup wchodzi dopiero po tym zamknięciu.\n// Odłożony popup przy swojej kolejce sprawdza wszystko od nowa (cookie,\n// harmonogram, canShow) — czeka na wolny ekran, nie na gwarantowany pokaz.\n// Otwarty lightbox też zajmuje ekran, ale tylko dla popupów automatycznych:\n// czekają i wchodzą ~0,6 s po lightbox:close. Popup otwarty przez\n// odwiedzającego może wejść nad galerię.\n// Tak samo baner zgód (#consentsBanner, .d2c) i popup strony oznaczony\n// data-d2-popups-modal (albo d2-popups-modal) — tak długo, jak są widoczne — oraz\n// widoczny [aria-modal=\"true\"] / <dialog open> spoza biblioteki, ale\n// najwyżej 45 s (potem ostrzeżenie w konsoli). Automatyczny popup czeka\n// (sprawdzanie co 1 s, po minucie co 5 s) i wchodzi ~2 s po ich zniknięciu.\n// Ukrycie przodka (hidden, aria-hidden, inert, display:none, opacity:0)\n// też liczy się jako zamknięcie. Klik nadal otwiera od razu.\n// Własny skrypt popupu strony pyta zamiast trzymać listę selektorów:\nif (!digi2.popups.isScreenBusy()) { /* otwórz swój popup */ }\n// Strona bez d2-lightbox niczego nie czeka: popupy najpierw pytają loader,\n// czy moduł lightbox jest załadowany (v1.8.2; w v1.8.1 automatyczne popupy\n// na takiej stronie nigdy się nie otwierały).\n\n// ── Wspólna blokada scrolla: digi2.scrollLock ──\n// Popupy i lightbox trzymają JEDNĄ blokadę. Pierwszy właściciel zapamiętuje\n// overflow strony, ostatni zwalniający go przywraca, w dowolnej kolejności\n// zamykania — także gdy przeglądarka nie zgłosi końca animacji.\n// Własna nakładka strony (np. pełnoekranowy tooltip mapy) korzysta z tego\n// samego zamiast zapamiętywać overflow sama:\ndigi2.scrollLock.acquire('moja-nakladka');   // idempotentne per właściciel\ndigi2.scrollLock.release('moja-nakladka');   // nie zdejmuje cudzych blokad\ndigi2.scrollLock.isLocked();\ndigi2.scrollLock.owners();                   // np. ['lightbox', 'popup:form#1']\n\n// destroy() na otwartym popupie chowa go i zwalnia blokadę\n// (bez popup:close / onClose); popup odłożony za nim dostaje ekran.\ndigi2.popups.destroy('newsletter');"
    },

    examples: [
      { title: 'Popup tylko dla gościa z historią (d2-ma ma.5)', desc: 'Warunek d2-ma na nakładce działa jak <code>canShow</code>: otwarcie czeka, aż profil gościa spełni warunek (np. segment), a d2-ma samo wznawia odłożony popup (także gdy moduł popupów załaduje się później niż d2-ma — wtedy popup sam pyta <code>digi2.ma.allows()</code> przy otwarciu). Wyzwalacze zostają w opcjach popupu. Bez d2-ma na stronie atrybut nic nie robi.', code: '<div class="popup__overlay" d2-ma-show-segment="2-pokoje" d2-ma-show-visits="2+">…</div>' },
      { title: 'Popup tylko dla ruchu z kampanii', desc: 'Bramka na źródło ruchu: popup zobaczy wyłącznie ktoś, kto przyszedł z Facebooka lub Instagrama — także na trzeciej podstronie, bo kampania zapamiętywana jest w cookie od wejścia.', code: '<!-- overlay popupu -->\n<div id="promo-fb" d2-popup-utm="utm_source:facebook|instagram">…</div>\n\n<!-- odwrotnie: nigdy dla ruchu płatnego -->\n<div id="promo-organic" d2-popup-utm-exclude="utm_medium:cpc">…</div>' },
      { title: 'Popup z formularzem i nazwą produktu z karty CMS', desc: 'Współpraca trzech modułów: popups otwiera, forms waliduje i wstrzykuje nazwę klikniętego produktu.', code: '<!-- karta w Collection List -->\n<div d2-form-data-product="{{ Nazwa }}" d2-form-data-target="kontakt">\n  <button d2-show-popup="contact-popup">Zapytaj o mieszkanie</button>\n</div>\n\n<!-- overlay popupu (ID: contact-popup) z formularzem d2-form="kontakt" -->' }
    ]
  },

  /* ════════════════════════ TOASTS ════════════════════════ */
  toasts: {
    name: 'Toasts — powiadomienia',
    short: 'Toasty',
    cat: 'Komponenty UI',
    flag: 'd2-toasts',
    icon: 'toast',
    size: '4,8 KB min',
    auto: false,
    tagline: 'Lekkie powiadomienia: success / error / warning / info, 6 pozycji, auto-znikanie.',
    desc: 'Powiadomienia „toast” generowane w całości z JS — bez struktury w Webflow. Pięć typów (default, success, error, warning, info), sześć pozycji na ekranie, animacja slide lub fade, przycisk zamknięcia i callbacki. Idealne jako potwierdzenie wysłania formularza albo feedback po skopiowaniu.',

    structures: [
      { title: 'Struktura generowana przez moduł', desc: 'Niczego nie budujesz w Designerze — tak wygląda DOM, który tworzy moduł (do stylowania po klasach).', tree: [
        { l: 'Div .d2-toast-container--top-right', t: 'div', n: 'tworzony automatycznie w body', c: [
          { l: 'Div .d2-toast.d2-toast--success', t: 'toast', c: [
            { l: 'Span .d2-toast-icon', t: 'text' },
            { l: 'Span .d2-toast-msg', t: 'text' },
            { l: 'Button .d2-toast-close', t: 'button' }
          ]}
        ]}
      ]}
    ],

    attrs: [],

    api: {
      desc: 'Pozycje: top-left, top-center, top-right, bottom-left, bottom-center, bottom-right. Pozycja przyjmuje składnię responsywną.',
      code: "digi2.onReady(function () {\n  // skróty typów\n  digi2.toasts.success('Wiadomość wysłana!');\n  digi2.toasts.error('Coś poszło nie tak.');\n  digi2.toasts.warning('Sprawdź dane.');\n  digi2.toasts.info('Nowa oferta w sprzedaży.');\n\n  // pełna kontrola\n  var id = digi2.toasts.show('Zapisano zmiany', {\n    type: 'success',\n    duration: 4000,          // 0 = nie znika samo\n    position: 'bottom-center',\n    dismissible: true,\n    animation: 'slide',      // slide | fade\n    html: false,             // v1.13: domyślnie treść jako tekst; true = własny HTML\n                             // (nigdy z tekstem gościa, z adresu ani z CMS)\n    onDismiss: function () {}\n  });\n  digi2.toasts.dismiss(id);\n\n  // globalne ustawienia (np. inna pozycja na mobile)\n  digi2.toasts.config({ position: 'top-right;bottom-center@767', duration: 3500 });\n});"
    },

    examples: [
      { title: 'Toast po poprawnym submicie formularza', lang: 'js', code: "digi2.forms.create('kontakt', {\n  onSubmit: function (dane, form) {\n    digi2.toasts.success('Dziękujemy! Odezwiemy się wkrótce.', {\n      position: 'bottom-center',\n      duration: 4000\n    });\n  }\n});" }
    ]
  }

  }
};
