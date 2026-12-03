// Screenshots in the release gate.
//
// Pixel baselines depend on the OS, the Chromium build and the fonts installed
// (2026-12-03: a Mac had no darwin baselines, and a Linux container rendered
// "DejaVu Sans" differently from the machine that made the -linux.png files).
// So a picture alone can no longer fail the gate on an arbitrary machine:
//
//   default              — the screenshot is attached to the run report
//                          (tests/browser/.results/) for a human to look at;
//                          what the picture guarded is asserted in the spec
//                          through the DOM and computed styles, every run.
//   D2_GATE_PIXELS=strict — toHaveScreenshot against the baseline for this
//                          platform, as before (a machine whose fonts and
//                          Chromium match the baselines; missing baseline = red).
const { test, expect } = require('@playwright/test');

const STRICT = process.env.D2_GATE_PIXELS === 'strict';

async function look(target, name) {
  if (STRICT) {
    await expect(target).toHaveScreenshot(name);
    return;
  }
  const png = await target.screenshot({ animations: 'disabled', caret: 'hide' });
  await test.info().attach(name, { body: png, contentType: 'image/png' });
}

module.exports = { look, STRICT };
