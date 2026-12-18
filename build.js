#!/usr/bin/env node

/**
 * digi2 Build Script
 *
 * Minifies all source files from webflow-scripts/ into dist/
 * Mirrors the folder structure: dist/digi2-loader.min.js, dist/modules/popups.min.js, etc.
 *
 * Usage:
 *   npm run build           — one-time build
 *   npm run build:watch     — rebuild on file changes
 */

const { minify } = require('terser');
const fs = require('fs');
const path = require('path');

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
const SRC_DIR = path.join(__dirname, 'webflow-scripts');
const DIST_DIR = path.join(__dirname, 'dist');
const WATCH_FLAG = process.argv.includes('--watch');

const TERSER_OPTIONS = {
  compress: {
    drop_console: false,   // keep console.warn/error for debugging
    passes: 2,
    dead_code: true,
    collapse_vars: true,
    reduce_vars: true,
  },
  mangle: {
    reserved: ['digi2'],   // don't mangle the global namespace
  },
  format: {
    comments: false,       // strip all comments
    semicolons: true,
  },
  sourceMap: false,
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getAllJsFiles(dir, base) {
  base = base || dir;
  let results = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results = results.concat(getAllJsFiles(fullPath, base));
    } else if (entry.name.endsWith('.js')) {
      results.push({
        src: fullPath,
        relative: path.relative(base, fullPath),
      });
    }
  }

  return results;
}

function ensureDir(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  return (bytes / 1024).toFixed(1) + ' KB';
}

// ---------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------

// Files served exactly as written, never minified: the consent banner is
// pinned on client pages with an SRI hash of its source (webflow repo,
// baner-zgod/d2-cookies.js), so dist/ must hold the same bytes.
const VERBATIM_DIRS = ['consent'];

function isVerbatim(relative) {
  return VERBATIM_DIRS.indexOf(relative.split(path.sep)[0]) !== -1;
}

function distName(relative) {
  return isVerbatim(relative) ? relative : relative.replace(/\.js$/, '.min.js');
}

async function buildFile(file) {
  if (isVerbatim(file.relative)) {
    const outPath = path.join(DIST_DIR, distName(file.relative));
    ensureDir(outPath);
    fs.copyFileSync(file.src, outPath);
    console.log(`  ${file.relative.padEnd(30)} ${formatBytes(fs.statSync(file.src).size).padStart(10)}    copied as is (SRI)`);
    return true;
  }
  const code = fs.readFileSync(file.src, 'utf8');
  const outPath = path.join(DIST_DIR, distName(file.relative));

  try {
    const result = await minify(code, TERSER_OPTIONS);

    ensureDir(outPath);
    fs.writeFileSync(outPath, result.code, 'utf8');

    const srcSize = Buffer.byteLength(code, 'utf8');
    const minSize = Buffer.byteLength(result.code, 'utf8');
    const savings = ((1 - minSize / srcSize) * 100).toFixed(0);

    console.log(
      `  ${file.relative.padEnd(30)} ${formatBytes(srcSize).padStart(10)} → ${formatBytes(minSize).padStart(10)}  (${savings}% smaller)`
    );
  } catch (err) {
    // Audit 2026-12-09: this used to log and go on, the process ended with 0
    // and the OLD dist file stayed in place — the release gate then compared
    // a stale build with itself and saw nothing wrong.
    console.error(`  ERROR: ${file.relative} — ${err.message}`);
    return false;
  }
  return true;
}

async function buildAll() {
  const start = Date.now();
  const files = getAllJsFiles(SRC_DIR);

  console.log(`\n  digi2 build — ${files.length} files\n`);

  // Minify only (no raw copies in dist)
  const failed = [];
  for (const file of files) {
    if (!(await buildFile(file))) failed.push(file.relative);
  }
  if (failed.length) {
    console.error(`\n  BUILD FAILED: ${failed.length} file(s) — ${failed.join(', ')}\n`);
    return false;
  }

  const elapsed = Date.now() - start;
  console.log(`\n  Done in ${elapsed}ms`);

  // Summary
  let totalSrc = 0;
  let totalMin = 0;
  for (const file of files) {
    totalSrc += fs.statSync(file.src).size;
    totalMin += fs.statSync(path.join(DIST_DIR, distName(file.relative))).size;
  }
  console.log(`  Total: ${formatBytes(totalSrc)} → ${formatBytes(totalMin)} (${((1 - totalMin / totalSrc) * 100).toFixed(0)}% smaller)\n`);
  return true;
}

// ---------------------------------------------------------------------------
// Watch mode
// ---------------------------------------------------------------------------

if (WATCH_FLAG) {
  console.log('  Watching webflow-scripts/ for changes...\n');
  buildAll();

  let debounce = null;
  fs.watch(SRC_DIR, { recursive: true }, (eventType, filename) => {
    if (!filename || !filename.endsWith('.js')) return;
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      console.log(`\n  Changed: ${filename}`);
      buildAll();
    }, 200);
  });
} else {
  // A failed file = exit code 1, so npm run build, the release gate and CI stop.
  buildAll().then((ok) => { if (!ok) process.exitCode = 1; }, (err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
