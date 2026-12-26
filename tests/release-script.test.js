// scripts/release.sh: which dist/ files get purged. Runs the real script in a
// throwaway repository with its own bare origin; the gate and curl are stubs,
// so nothing is tagged, pushed or purged outside the temp directory.
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'release.sh');
const skip = process.platform === 'win32' ? 'needs a POSIX shell' : false;

// main: v1.0.0 (a=1, b=1) → v1.1.0 (a=2); a prerelease tag is on top of it.
function repo(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd2-release-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const work = path.join(dir, 'work'), bin = path.join(dir, 'bin'), purged = path.join(dir, 'purged');
  const env = Object.assign({}, process.env, {
    PATH: bin + path.delimiter + process.env.PATH, PURGED: purged,
    GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com',
  });
  Object.keys(env).forEach((k) => { if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|PREFIX)$/.test(k)) delete env[k]; });
  const git = (...a) => execFileSync('git', a, { cwd: work, env, stdio: 'pipe' }).toString().trim();
  const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(work, f)), { recursive: true }); fs.writeFileSync(path.join(work, f), s); };
  const commit = (m) => { git('add', '.'); git('commit', '-qm', m); };
  fs.mkdirSync(work); fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, 'curl'), '#!/bin/sh\nfor a in "$@"; do case "$a" in https:*) echo "$a" >> "$PURGED";; esac; done\nprintf \'{"status": "finished"}\\n200\'\n', { mode: 0o755 });
  execFileSync('git', ['init', '-q', '--bare', path.join(dir, 'origin.git')], { env });
  git('init', '-q', '-b', 'main'); git('remote', 'add', 'origin', path.join(dir, 'origin.git'));
  write('scripts/release.sh', fs.readFileSync(SCRIPT, 'utf8')); write('scripts/release-check.sh', 'exit 0\n');
  write('dist/a.js', '1'); write('dist/b.js', '1'); commit('1.0.0'); git('tag', '-a', 'v1.0.0', '-m', 'x');
  write('dist/a.js', '2'); commit('1.1.0'); git('tag', '-a', 'v1.1.0', '-m', 'x');
  git('tag', '-a', 'v1.9.0-ma.1', '-m', 'x');
  git('push', '-q', 'origin', 'main', '--tags');
  const release = (v) => {
    fs.rmSync(purged, { force: true });
    const r = spawnSync('bash', ['scripts/release.sh', v, 'x'], { cwd: work, env, encoding: 'utf8' });
    const urls = fs.existsSync(purged) ? fs.readFileSync(purged, 'utf8').trim().split('\n') : [];
    return { code: r.status, out: r.stdout + r.stderr, files: urls.map((u) => u.replace(/^.*@latest\//, '')) };
  };
  return { git, write, commit, release };
}

test('rollback from release/vX.Y.Z cut from the last good tag purges the bad files', { skip }, (t) => {
  const r = repo(t);
  r.git('checkout', '-q', '-b', 'release/v1.1.1', 'v1.0.0');
  const x = r.release('v1.1.1');
  assert.equal(x.code, 0, x.out);
  assert.deepEqual(x.files, ['dist/a.js']);
  assert.match(x.out, /changes since v1\.1\.0/);
});

test('the bad tag exists only on origin (another machine released it)', { skip }, (t) => {
  const r = repo(t);
  r.git('checkout', '-q', '-b', 'release/v1.1.1', 'v1.0.0');
  r.git('tag', '-d', 'v1.1.0');
  assert.deepEqual(r.release('v1.1.1').files, ['dist/a.js']);
});

test('a local tag that differs from origin does not count', { skip }, (t) => {
  const r = repo(t);
  r.git('checkout', '-q', '-b', 'release/v1.1.1', 'v1.0.0');
  r.git('tag', '-f', '-a', 'v1.1.0', '-m', 'moved here', 'v1.0.0');
  assert.deepEqual(r.release('v1.1.1').files, ['dist/a.js']);
});

test('a renamed file is purged under both names', { skip }, (t) => {
  const r = repo(t);
  r.write('dist/long.js', 'the same content\n'.repeat(20)); r.commit('1.2.0'); assert.equal(r.release('v1.2.0').code, 0);
  r.git('mv', 'dist/long.js', 'dist/new.js'); r.commit('1.3.0');
  assert.deepEqual(r.release('v1.3.0').files, ['dist/long.js', 'dist/new.js']);
});

test('a release from main purges only what changed since the last stable tag', { skip }, (t) => {
  const r = repo(t);
  r.write('dist/b.js', '2'); r.commit('1.2.0');
  const x = r.release('v1.2.0');
  assert.equal(x.code, 0, x.out);
  assert.deepEqual(x.files, ['dist/b.js']);
});

test('versions are compared as numbers: v1.10.0 is above v1.9.0', { skip }, (t) => {
  const r = repo(t);
  r.write('dist/a.js', '9'); r.commit('1.9.0'); assert.equal(r.release('v1.9.0').code, 0);
  r.write('dist/a.js', '10'); r.commit('1.10.0'); assert.equal(r.release('v1.10.0').code, 0);
  r.write('dist/b.js', '11'); r.commit('1.11.0');
  assert.deepEqual(r.release('v1.11.0').files, ['dist/b.js']);
});

test('no difference in dist/: nothing purged, and the script says so', { skip }, (t) => {
  const r = repo(t);
  r.write('README.md', 'x'); r.commit('docs');
  const x = r.release('v1.1.1');
  assert.equal(x.code, 0, x.out); assert.deepEqual(x.files, []); assert.match(x.out, /nothing to purge/);
});

test('a prerelease purges nothing', { skip }, (t) => {
  const r = repo(t);
  r.write('dist/a.js', '3'); r.commit('ma');
  const x = r.release('v1.9.0-ma.2');
  assert.equal(x.code, 0, x.out); assert.deepEqual(x.files, []);
});

test('no stable tag on origin: stops before the tag', { skip }, (t) => {
  const r = repo(t);
  r.git('push', '-q', 'origin', ':refs/tags/v1.0.0', ':refs/tags/v1.1.0');
  const x = r.release('v1.2.0');
  assert.equal(x.code, 1, x.out); assert.match(x.out, /not tagging/);
  assert.equal(r.git('tag', '-l', 'v1.2.0'), ''); assert.deepEqual(x.files, []);
});

test('origin cannot be asked: no tag', { skip }, (t) => {
  const r = repo(t);
  r.git('remote', 'set-url', 'origin', '/nonexistent/origin.git');
  assert.notEqual(r.release('v1.2.0').code, 0);
  assert.equal(r.git('tag', '-l', 'v1.2.0'), '');
});
