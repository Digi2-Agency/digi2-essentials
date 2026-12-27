// Consent banner (d2-cookies) in dist/consent/: the exact bytes the client
// pages pin with an SRI hash. Moved from the webflow repo (baner-zgod/) in
// the stage 1 of the move, decision of Piotr 2026-12-18 (webflow chat).
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'webflow-scripts', 'consent', 'd2-cookies-banner.js');
const DIST = path.join(ROOT, 'dist', 'consent', 'd2-cookies-banner.js');
const VERSIONS = JSON.parse(fs.readFileSync(path.join(ROOT, 'webflow-scripts', 'consent', 'versions.json'), 'utf8'));

// Written here on purpose, not read from versions.json only: a changed file
// must fail until someone updates both on purpose (new SRI = every page that
// pins the banner has to change its tag).
const EXPECTED = { version: '0.1.15', sri: 'sha384-cOMME2xZe0qiC+WjjrZtClxepW6qCNStncsk2ObINapEL9QlAenAPHbKp+r7iMol' };

const sri = (file) => 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(file)).digest('base64');

test('dist/consent holds the source byte for byte (no minification, no CRLF)', () => {
  assert.ok(fs.readFileSync(DIST).equals(fs.readFileSync(SRC)), 'dist differs from webflow-scripts/consent');
  assert.ok(!fs.readFileSync(DIST).includes(Buffer.from('\r')), 'CR in the served file');
});

test('the served file has the SRI recorded in the repo', () => {
  assert.equal(sri(DIST), EXPECTED.sri);
  assert.equal(VERSIONS.current, EXPECTED.version);
  assert.equal(VERSIONS.versions[VERSIONS.current].sri, EXPECTED.sri);
});

// The install tag in the docs is copied to client pages: with a wrong hash the
// browser refuses the file, with a tag that does not exist it gets 404, and the
// page has no banner either way. While the current banner waits under
// "Niewydane", the docs keep the last released one; moving the entry under a
// version (first step of a release) makes this fail until the docs follow.
const CHANGELOG = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
const waiting = CHANGELOG.split(/^## /m).find((s) => s.startsWith('Niewydane')) || '';
const isWaiting = waiting.includes('Baner zgód ' + EXPECTED.version);
for (const [doc, version] of [
  ['README.md', /the current version is \*\*([\d.]+)\*\*/],
  ['docs.html', /Current version: (\d+\.\d+\.\d+)/],
  ['docs/data2.js', /Obecna wersja: (\d+\.\d+\.\d+)/],
]) {
  test('the install tag in ' + doc + ' is a released one with its own SRI, the version is the current one', () => {
    const text = fs.readFileSync(path.join(ROOT, doc), 'utf8');
    const hashes = text.match(/sha384-[A-Za-z0-9+/]{64}/g) || [];
    assert.ok(hashes.length > 0, 'no SRI in ' + doc);
    const [shown] = Object.entries(VERSIONS.versions).find(([, v]) => v.sri === hashes[0]) || [];
    assert.ok(shown, 'unknown SRI in ' + doc);
    hashes.forEach((h) => assert.equal(h, hashes[0]));
    assert.equal(shown === EXPECTED.version, !isWaiting, doc + ' shows banner ' + shown);
    assert.match(text, new RegExp('(This SRI is banner|Ta suma to baner) ' + shown.replace(/\./g, '\\.') + ','));
    const tags = [...text.matchAll(/digi2-essentials@(v[\d.]+)\/dist\/consent/g)].map((m) => m[1]);
    assert.ok(tags.length > 0, 'no install tag in ' + doc);
    tags.forEach((t) => assert.ok(CHANGELOG.includes('\n## ' + t + ' '), t + ' is not a released version'));
    assert.equal((text.match(version) || [])[1], EXPECTED.version);
  });
}

test('the file says the version it is', () => {
  assert.match(fs.readFileSync(DIST, 'utf8'), new RegExp("version: '" + EXPECTED.version.replace(/\./g, '\\.') + "'"));
});

// Everyone can read these files on a client page: no names of people, PR or
// CRM numbers, no other client's site (Piotr 2026-12-27, webflow chat).
test('files that reach client pages carry no internal notes', () => {
  const NOTES = new RegExp([
    '(?<!\\p{L})(Filip|Piotr|Grzegorz|Grzesiek|Grześ)(a|owi|em|ie|ka|kiem)?(?!\\p{L})',
    '\\bPR ?#?\\d+', '(?<!\\p{L})CRM(?!\\p{L})', '(?<!\\p{L})zadani[ea] [0-9a-f]{8}\\b',
    'AKCEPTUJ[ĘE](?!\\p{L})', '(?<!\\p{L})[Aa]kceptacj[aięeą] ?(:|\\p{Lu}\\p{Ll}|z \\d|z dnia)', 'zaakceptowa(ł|n[aey] (\\d|przez))',
    '(?<!\\p{L})(decyzj[aięeą]|poleceni[ea]m?|zleceni[ea]m?|prośb[aęy]) (\\p{Lu}\\p{Ll}|klient|z \\d)',
    '(?<!\\p{L})(z czatu|w czacie|czat (architekt|wlasciciel|webflow))', 'claude\\.ai/', 'Claude Code', 'session_[0-9A-Za-z]{10,}',
    'wielka16',
  ].join('|'), 'u');
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  const files = walk(path.join(ROOT, 'dist')).concat(path.join(ROOT, 'webflow-scripts', 'consent', 'head-consent-default.html'));
  assert.ok(files.includes(DIST));
  // The phone module lists number lengths by country ("PR1:10"), not PR numbers.
  const found = files.map((f) => [path.relative(ROOT, f), (fs.readFileSync(f, 'utf8').replace(/\|PR1:10\|/g, '|').match(NOTES) || [])[0]])
    .filter(([, note]) => note);
  assert.deepEqual(found, []);
});

test('the banner is not a loader module (loaded async, and d2-cookies is modules/cookies.js)', () => {
  const loader = fs.readFileSync(path.join(ROOT, 'webflow-scripts', 'digi2-loader.js'), 'utf8');
  const list = loader.slice(loader.indexOf('var KNOWN_MODULES'), loader.indexOf('];', loader.indexOf('var KNOWN_MODULES')));
  assert.doesNotMatch(list, /consent|banner/);
  assert.ok(!fs.existsSync(path.join(ROOT, 'dist', 'modules', 'd2-cookies-banner.min.js')));
});

test('.gitattributes keeps the bytes on every machine', () => {
  const attrs = fs.readFileSync(path.join(ROOT, '.gitattributes'), 'utf8');
  assert.match(attrs, /^webflow-scripts\/consent\/\*\.js -text$/m);
  assert.match(attrs, /^dist\/consent\/\*\.js -text$/m);
});
