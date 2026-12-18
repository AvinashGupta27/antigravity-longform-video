import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  FONT_MANIFEST,
  getBundledFont,
  getBundledFontStylesheet,
  getBundledFontStylesheetPath,
  listBundledFonts,
  verifyBundledFonts,
} from "../../packages/core/src/theme/index.mjs";

test("bundled fonts: exposes the two pinned variable families and weight ranges", () => {
  assert.deepEqual(listBundledFonts(), ["Inter", "JetBrains Mono"]);
  assert.equal(getBundledFont("Inter").weight, "100 900");
  assert.equal(getBundledFont("JetBrains Mono").weight, "100 800");
  assert.throws(() => getBundledFont("Unbundled Font"), RangeError);
  assert.equal(Object.isFrozen(FONT_MANIFEST), true);
  assert.equal(Object.isFrozen(getBundledFont("Inter").files), true);
});

test("bundled fonts: stylesheet references only local WOFF2 assets", () => {
  const css = getBundledFontStylesheet();
  assert.ok(css.includes("font-family: 'Inter'"));
  assert.ok(css.includes("font-family: 'JetBrains Mono'"));
  assert.ok(css.includes("font-display: swap"));
  assert.ok(css.includes("font-weight: 100 900"));
  assert.ok(css.includes("font-weight: 100 800"));
  assert.ok(css.includes(".woff2"));
  assert.equal(/https?:\/\//i.test(css), false);
  assert.ok(getBundledFontStylesheetPath().endsWith("fonts.css"));
});

test("bundled fonts: every WOFF2 file matches its pinned size and SHA-256", async () => {
  const report = await verifyBundledFonts();
  assert.equal(report.valid, true);
  assert.equal(report.files.length, 4);
  assert.ok(report.files.every((entry) => entry.valid));
  const fontRoot = new URL("../../assets-bundled/fonts/", import.meta.url);
  for (const asset of FONT_MANIFEST.families.flatMap((family) => family.files)) {
    const bytes = await readFile(new URL(asset.path, fontRoot));
    assert.deepEqual([...bytes.subarray(0, 4)], [0x77, 0x4f, 0x46, 0x32]);
    assert.equal(bytes.length, asset.sizeBytes);
  }
});
