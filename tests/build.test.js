// Build and dist/ integrity (audit 2026-12-09, CRM ed09dc41).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');

function walk(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walk(p, base) : [path.relative(base, p).split(path.sep).join('/')];
  });
}

// A dist file with no source cannot be rebuilt, reviewed or fixed, yet
// jsDelivr serves it with every tag. Each exception needs a reason here.
const NO_SOURCE = {
  // Since v1.0.0, source never committed. The loader still allows it
  // (loader-allowlist, #96) because sites may use d2-floating-dock; whether to
  // drop it is Piotr's decision (CRM ed09dc41).
  'modules/floating-dock.min.js': 'legacy, decision pending',
};

test('every file in dist/ is built from a source (or listed with a reason), no stray files', () => {
  const dist = walk(path.join(ROOT, 'dist')).sort();
  const built = new Set(walk(path.join(ROOT, 'webflow-scripts'))
    .filter((f) => f.endsWith('.js'))
    .map((f) => f.replace(/\.js$/, '.min.js')));
  const orphans = dist.filter((f) => !built.has(f) && !NO_SOURCE[f]);
  assert.deepEqual(orphans, [], 'files in dist/ without a source in webflow-scripts/');
  const missing = [...built].filter((f) => !dist.includes(f));
  assert.deepEqual(missing, [], 'sources without a built file in dist/');
});

test('the build exits with 1 when a file does not minify — the old dist file is not left as if fine', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd2-build-'));
  try {
    fs.copyFileSync(path.join(ROOT, 'build.js'), path.join(tmp, 'build.js'));
    fs.mkdirSync(path.join(tmp, 'webflow-scripts'));
    fs.writeFileSync(path.join(tmp, 'webflow-scripts', 'ok.js'), 'var a = 1; console.log(a);\n');
    const env = Object.assign({}, process.env, { NODE_PATH: path.join(ROOT, 'node_modules') });
    const good = spawnSync(process.execPath, ['build.js'], { cwd: tmp, env, encoding: 'utf8' });
    assert.equal(good.status, 0, good.stderr);
    assert.ok(fs.existsSync(path.join(tmp, 'dist', 'ok.min.js')));

    // The audit case: an older build of this file is already in dist/.
    fs.writeFileSync(path.join(tmp, 'dist', 'broken.min.js'), 'var stale=1;');
    fs.writeFileSync(path.join(tmp, 'webflow-scripts', 'broken.js'), 'function ( {\n');
    const bad = spawnSync(process.execPath, ['build.js'], { cwd: tmp, env, encoding: 'utf8' });
    assert.equal(bad.status, 1, 'exit code');
    assert.match(bad.stderr, /BUILD FAILED: 1 file\(s\) — broken\.js/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
