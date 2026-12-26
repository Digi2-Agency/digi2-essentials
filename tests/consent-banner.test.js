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
const EXPECTED = { version: '0.1.13', sri: 'sha384-h+/wdFofIUkK5FAqZxHxIZtEcZm45gCiEqBhpo5rKj4BY8zKGMPAXCe4sFvD7+Ef' };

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

// The install tag in the docs is copied to client pages: with an old hash the
// browser refuses the file and the page has no banner.
for (const [doc, version] of [
  ['README.md', /the current version is \*\*([\d.]+)\*\*/],
  ['docs.html', /Current version: (\d+\.\d+\.\d+)/],
  ['docs/data2.js', /Obecna wersja: (\d+\.\d+\.\d+)/],
]) {
  test('the install tag and the version in ' + doc + ' are the served ones', () => {
    const text = fs.readFileSync(path.join(ROOT, doc), 'utf8');
    const hashes = text.match(/sha384-[A-Za-z0-9+/]{64}/g) || [];
    assert.ok(hashes.length > 0, 'no SRI in ' + doc);
    hashes.forEach((h) => assert.equal(h, EXPECTED.sri));
    assert.equal((text.match(version) || [])[1], EXPECTED.version);
  });
}

test('the file says the version it is', () => {
  assert.match(fs.readFileSync(DIST, 'utf8'), new RegExp("version: '" + EXPECTED.version.replace(/\./g, '\\.') + "'"));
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
