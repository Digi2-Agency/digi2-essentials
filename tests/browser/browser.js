// Which Chromium the release gate runs on — any machine, any installed build.
//
// The gate used to require exactly the Chromium build pinned by the installed
// @playwright/test (e.g. chromium_headless_shell-1248). On a machine that had
// other builds, or only Google Chrome, it stopped before running a single
// test. Order, first one that exists wins:
//
//   1. D2_GATE_BROWSER=/path/to/chrome     — explicit binary
//   2. D2_GATE_BROWSER=chrome | msedge | chromium — a Playwright channel
//   3. the build pinned by @playwright/test, when it is downloaded (default)
//   4. the newest other Chromium in the Playwright cache (any version)
//   5. installed Google Chrome (channel "chrome"), then Microsoft Edge
//
// What the gate asserts does not depend on the build: behaviour is checked
// through the DOM, computed styles and the dataLayer; pixel comparisons are
// strict only with D2_GATE_PIXELS=strict (see visual.js).
const fs = require('fs');
const os = require('os');
const path = require('path');

const EXE_NAMES = new Set([
  'chrome-headless-shell', 'chrome-headless-shell.exe', 'headless_shell', 'headless_shell.exe',
  'chrome', 'chrome.exe', 'Google Chrome for Testing', 'Chromium',
]);

function cacheDir() {
  if (process.env.PLAYWRIGHT_BROWSERS_PATH && process.env.PLAYWRIGHT_BROWSERS_PATH !== '0') {
    return process.env.PLAYWRIGHT_BROWSERS_PATH;
  }
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright');
  if (process.platform === 'win32') return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'ms-playwright');
  return path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'ms-playwright');
}

function isFile(p) {
  try { return fs.statSync(p).isFile(); } catch (e) { return false; }
}

// First executable with a known name, at most `depth` levels down.
function findExe(dir, depth) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return null; }
  for (const e of entries) {
    if (e.isFile() && EXE_NAMES.has(e.name)) return path.join(dir, e.name);
  }
  if (depth <= 0) return null;
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const hit = findExe(path.join(dir, e.name), depth - 1);
    if (hit) return hit;
  }
  return null;
}

// Playwright's own pinned build: chromium-NNNN (headed) and, for headless,
// chromium_headless_shell-NNNN with the same number. Both must be there.
function pinnedPresent(chromium) {
  let exe;
  try { exe = chromium.executablePath(); } catch (e) { return false; }
  if (!exe || !isFile(exe)) return false;
  const m = exe.match(/chromium-(\d+)/);
  if (!m) return true;
  const shell = path.join(cacheDir(), 'chromium_headless_shell-' + m[1]);
  return fs.existsSync(shell) ? !!findExe(shell, 6) : false;
}

// Other builds in the cache, newest revision first; headless shell preferred.
function cachedBuilds() {
  let dirs;
  try { dirs = fs.readdirSync(cacheDir()); } catch (e) { return []; }
  return dirs
    .map((d) => {
      const m = d.match(/^(chromium_headless_shell|chromium)-(\d+)$/);
      return m ? { dir: d, shell: m[1] !== 'chromium', rev: Number(m[2]) } : null;
    })
    .filter(Boolean)
    .sort((a, b) => (b.rev - a.rev) || (Number(b.shell) - Number(a.shell)))
    .map((b) => findExe(path.join(cacheDir(), b.dir), 6))
    .filter(Boolean);
}

const CHROME_PATHS = {
  darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'],
  linux: ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium', '/usr/bin/chromium-browser', '/opt/microsoft/msedge/msedge'],
  win32: [
    path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  ],
};

// → { label, use } — `use` goes into Playwright's `use` (channel or
// launchOptions.executablePath); {} = Playwright's default.
function pickBrowser(chromium) {
  const want = process.env.D2_GATE_BROWSER;
  if (want) {
    if (/^(chrome|chrome-beta|msedge|chromium)$/.test(want)) return { label: 'channel ' + want, use: { channel: want } };
    if (!isFile(want)) throw new Error('D2_GATE_BROWSER=' + want + ': no such file');
    return { label: want, use: { executablePath: want } };
  }
  if (pinnedPresent(chromium)) return { label: 'pinned Playwright Chromium', use: {} };
  const cached = cachedBuilds();
  if (cached.length) return { label: cached[0], use: { executablePath: cached[0] } };
  const system = (CHROME_PATHS[process.platform] || []).find(isFile);
  if (system) return { label: system, use: { executablePath: system } };
  throw new Error('No Chromium found. Install one: npx playwright install chromium '
    + '(any version), or Google Chrome, or set D2_GATE_BROWSER=/path/to/chrome');
}

module.exports = { pickBrowser, cachedBuilds, pinnedPresent, cacheDir };
