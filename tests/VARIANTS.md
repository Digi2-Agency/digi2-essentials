# Macierz wariantów — przed pisaniem testów

Decyzja Filipa 2026-12-03: agent **najpierw** spisuje wszystkie warianty, w
jakich moduł może działać na stronie klienta, a dopiero potem pisze testy i
pokrywa **każdy** wiersz. Wariant bez testu ma w tabeli wpisany powód, nie
puste pole.

Każda wersja trafia od razu na `@latest`, czyli na wszystkie strony klientów.
Wariant, którego nikt nie spisał, wychodzi dopiero na produkcji (przykład z
v1.12.0: baner zgód d2-cookies na całym ekranie brany za nav przy
`d2-scroll-offset="auto"`).

## Jak

1. Skopiuj szablon niżej do opisu PR (albo do komentarza na górze pliku
   `tests/<moduł>.test.js` przy większej zmianie).
2. Przejdź każdą oś z listy kontrolnej. Wypisz wartości, które moduł
   rozróżnia, i te, które spotyka na stronach klientów.
3. Dla każdego wiersza: nazwa testu (`node:test` w `tests/<moduł>.test.js`
   albo `tests/browser/gate.spec.js`) albo powód, dlaczego testu nie ma.
4. Każdy nowy test sprawdź mutacją: bez zmiany w kodzie ma padać.

## Lista kontrolna osi

| Oś | Co spisać |
|---|---|
| Atrybuty | każdy `d2-<moduł>-*` i alias `data-d2-*`: brak, pusty, poprawny, nieznana wartość, wartość z `;`/`@` |
| Gdzie stoi atrybut | element, rodzic, cel, tag loadera, `<digi2-module>`, `<body>`; konflikt dwóch miejsc (kto wygrywa) |
| Opcje JS | domyślne, każda opcja z `init()`/`create()`, wywołanie przed i po auto-starcie, dwa `init()` |
| Wartości responsywne | `a;b@767` na desktopie i telefonie (`digi2.attr`), granica breakpointu |
| Kolejność ładowania | moduł przed DOM ready i po nim, loader przed i po `webflow.js`, moduł dociągnięty później (`Webflow.push`, `load`) |
| Webflow i jQuery | z `webflow.js` i bez, z jQuery i bez, interakcje Webflow (IX2), zakładki `.w-tab-link`, formularze `.w-form` |
| Brak elementów | brak celu, brak kontenera, element dodany po starcie (CMS, popup), usunięty w trakcie |
| Inne moduły i nakładki | baner zgód d2-cookies (przed decyzją i po), popup, lightbox, `scroll-lock`, `aria-modal` |
| Układ | header `fixed`/`sticky`/`static`, element wyższy niż ekran, strona dłuższa/krótsza niż ekran, `scrollY > 0` |
| Urządzenie | desktop 1280–1440, telefon 390, dotyk vs mysz, `prefers-reduced-motion` |
| Zdarzenia | propagacja kliku (GTM `linkClick`, cudze listenery), `preventDefault`, Ctrl/Cmd/środkowy klik, klawiatura |
| URL i stan | hash w adresie, `pushState`, parametry UTM, localStorage/cookies obecne i brak, zgoda udzielona/odmowa |
| dataLayer | każde zdarzenie: kiedy jest, kiedy go NIE ma, brak danych osobowych w treści |
| Błędy | wyjątek w callbacku strony, zły selektor, brak sieci (moduły z API) |

## Szablon

```markdown
### Macierz wariantów: <moduł> — <zmiana>

| # | Oś | Wariant | Oczekiwane | Test |
|---|---|---|---|---|
| 1 | Atrybuty | d2-x-y="a" na linku | ... | tests/x.test.js › '...' |
| 2 | Kolejność | webflow.js przed modułem | ... | ... |
| 3 | Urządzenie | telefon 390, reduced-motion | ... | brak: <powód> |
```

## Przykład: scroll (v1.12.0)

| # | Oś | Wariant | Test (`tests/scroll.test.js`) |
|---|---|---|---|
| 1 | Atrybuty | brak `d2-scroll-block` / `center` / `start` / nieznana wartość | default stays…, d2-scroll-block="center"…, an unknown value… |
| 2 | Gdzie stoi | link vs cel vs flaga strony vs opcja JS | the link attribute wins…, anchors: page offset from the flag… |
| 3 | Wartości responsywne | `100;56@767`, `center;start@767` na 1280 i 390 | responsive values… |
| 4 | Kolejność | Webflow przed modułem, po nim, przez `Webflow.push`, po `load` | Webflow bound after us…, Webflow.push… |
| 5 | Webflow i jQuery | bez jQuery; zwykła kotwica bez flagi zostaje Webflow | no jQuery…, Webflow: a plain anchor… |
| 6 | Brak elementów | brak celu | missing target… |
| 7 | Nakładki | baner zgód na cały ekran nad navem | PR #93 (offset auto: a full-screen fixed overlay…) |
| 8 | Układ | header fixed / sticky / static, nav poza `header` (`elementFromPoint`), cel wyższy niż ekran | d2-scroll-offset="auto"…, a sticky <header>…, a header that scrolls away…, a fixed <nav…, a target taller… |
| 9 | Urządzenie | reduced-motion (link i flaga strony) | prefers-reduced-motion…, anchors + reduced motion… |
| 10 | Zdarzenia | klik dochodzi do GTM i listenerów; Ctrl/Cmd | Webflow: one click…, anchors: ctrl/cmd… |
| 11 | URL | hash już w adresie, `updateHash:false`, inna strona | Webflow: hash is not pushed…, anchors: same-page path… |
| 12 | Kotwice Webflow | `href="#"`, `d2-scroll-ignore`, `data-cal-link`, zakładki, `target=_blank` | anchors: skipped links… |
