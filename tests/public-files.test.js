// Everyone can read the files that reach client pages, so they carry no notes
// of the team: people, approvals, decisions, PR and CRM numbers, chats, other
// clients' sites (Piotr 2026-12-27, webflow chat). The release gate runs this.
// Same scope as tools/komentarze-strony.mjs in the webflow repo (PR 378).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ROOT = path.join(__dirname, '..');
const L = '(?<![\\p{L}\\d_])'; // left and right edge of a word, Polish letters included
const R = '(?![\\p{L}\\d_])';
const ACTS = 'akceptacj[aięeą]|decyzj[aięeą]|poleceni[ea]m?|zleceni[ea]m?|prośb[aęy]';
// This repo is public: only sites it already names. The webflow repo checks the
// published pages against the full list.
const CLIENTS = ['wielka-?16', 'mapeciaki', 'rajska-?77', 'nightwave', 'magiczny-?lukecin', 'osiedlebo', 'osiedle-tu', 'osiedlelatawcow',
  'bernardynska', 'toscom', 'nowytarg'];

// "iu" ignores the case; a rule that needs a capital letter ("Decyzja Jana",
// but not "czeka na decyzję obiektu") is "u" and spells both cases out.
const RULES = {
  person: new RegExp(L + '(Filip(a|owi|em|ie)?|Piotr(a|owi|em|ze)?|Grzegorz(a|owi|em|u)?|Grzesi(ek|a|em|owi|u)|Grześ(k(a|owi|iem|u))?)' + R, 'iu'),
  'PR number': /(?<![\p{L}\d_])PR[ -]?#?\d+|(pull|merge|issues?)(\/| #|\/#)\d+/u,
  'CRM or task number': new RegExp(L + 'CRM' + R + '|' + L + '[Zz][Aa][Dd][Aa][Nn][Ii][EeAaUu] [0-9a-f]{8}' + R, 'u'),
  approval: new RegExp('AKCEPTUJ[ĘE]' + R + '|' + L + 'AKCEPTACJ[AIĘEĄ]' + R, 'u'),
  'approval or decision of someone': new RegExp(L + '(' + ACTS + ') ?(klient|z \\d|z dnia)|' + L + 'akceptacj[aięeą] ?:|' + L + 'zaakceptowa(ł|n[aey] (\\d|przez))', 'iu'),
  'approval or decision of a named person': new RegExp(L + '(' + ACTS.replace(/(^|\|)(\p{L})/gu, (m, bar, c) => bar + '[' + c.toUpperCase() + c + ']') + ') \\p{Lu}\\p{Ll}', 'u'),
  'chat or session': new RegExp(L + '(z czatu|w czacie|czat (architekt|wlasciciel|webflow))|claude\\.ai/|Claude Code|session_[0-9A-Za-z]{10,}', 'iu'),
  'client site': new RegExp(L + '(' + CLIENTS.join('|') + ')' + R, 'iu'),
};

// Rule names and line numbers only: the text itself would put the name into logs.
const notes = (text) => text.split('\n').flatMap((line, i) => (
  Object.keys(RULES).filter((name) => RULES[name].test(line)).map((name) => 'line ' + (i + 1) + ': ' + name)));

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (
  e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

test('files that reach client pages carry no internal notes', () => {
  const files = walk(path.join(ROOT, 'dist')).concat(path.join(ROOT, 'webflow-scripts', 'consent', 'head-consent-default.html'));
  assert.ok(files.some((f) => f.endsWith('d2-cookies-banner.js')) && files.some((f) => f.endsWith('forms.min.js')));
  // The phone module lists number lengths by country ("PR1:10" is Puerto Rico).
  const found = files.flatMap((f) => notes(fs.readFileSync(f, 'utf8').replace('|PR1:10|', '|')).map((n) => path.relative(ROOT, f) + ' ' + n));
  assert.deepEqual(found, []);
});

const CAUGHT = {
  person: ['projekt Filipa', 'FILIP: tak', 'PIOTR: tak', 'piotr:', 'dla Grześka', 'Grześ', 'z Grześkiem', 'Grzesiowi', 'o Piotrze', 'Piotrowi', 'z Filipem', 'o Filipie', 'Grzegorzu', 'GRZEGORZA'],
  'PR number': ['webflow PR 225', 'PR #225', 'PR-225', 'PR225', 'github.com/x/y/pull/225', 'merge #225'],
  'CRM or task number': ['CRM 7dc5a212', 'zadanie 7dc5a212', 'Zadanie 5b620115', 'ZADANIE 5b620115'],
  approval: ['AKCEPTUJĘ demo', 'AKCEPTACJA: X', 'AKCEPTACJA KLIENTA'],
  'approval or decision of someone': ['Akceptacja: X', 'akceptacja: X', 'Akceptacja klienta', 'akceptacja z dnia 3.12', 'Decyzja klienta', 'DECYZJA KLIENTA',
    'Decyzja z 27.12', 'Prośba klienta', 'Polecenie klienta', 'Zlecenie z 3.12', 'Zaakceptował klient', 'zaakceptowane przez X', 'zaakceptowana 3.12'],
  'approval or decision of a named person': ['po akceptacji Jana', 'Decyzja Jana', 'decyzja Jana', 'Polecenie Jana', 'na prośbę Anny'],
  'chat or session': ['Z czatu webflow', 'z czatu', 'W czacie', 'czat wlasciciel', 'https://claude.ai/code', 'session_01T7DQq5b2HiiY'],
  'client site': ['wzór: wielka16.com', 'Wielka16', 'jak na mapeciaki.pl', 'Rajska77', 'magiczny-lukecin.webflow.io', 'www.toscom.pl', 'bernardynska.com'],
};
for (const [rule, texts] of Object.entries(CAUGHT)) {
  test('internal notes are caught: ' + rule, () => {
    texts.forEach((t) => assert.ok(notes('/* ok */\n/* ' + t + ' */').includes('line 2: ' + rule), t));
  });
}
test('every rule has its examples', () => assert.deepEqual(Object.keys(CAUGHT), Object.keys(RULES)));

test('texts of the modules and plain code are not reported', () => {
  ['Akceptuję wszystkie', 'Możesz zaakceptować wszystkie albo wybrać', 'prośba już czeka na decyzję.', 'Czeka na decyzję obiektu',
    'Po jej akceptacji napiszemy na', 'Taka prośba już czeka', 'PH:63:Filipiny', 'this._realCount', 'color:#225', 'PR:1:Portoryko',
    'digi2-essentials', 'zadanie wykonane', 'issue', 'merge(a,b)',
  ].forEach((t) => assert.deepEqual(notes(t), [], t));
});
