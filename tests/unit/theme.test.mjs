import test from "node:test";
import assert from "node:assert/strict";

import { validateProjectConfig } from "../../packages/core/src/config/index.mjs";

import {
  checkThemeContrast,
  getContrastRatio,
  getThemePreset,
  listThemePresets,
  relativeLuminance,
  resolveTheme,
} from "../../packages/core/src/theme/index.mjs";

const EXPECTED_PRESETS = [
  "clean-editorial-light",
  "warm-paper",
  "dark-telemetry",
];

test("theme: lists and retrieves exactly the supported built-in presets", () => {
  assert.deepEqual(
    listThemePresets().map((preset) => preset.name),
    EXPECTED_PRESETS,
  );
  for (const name of EXPECTED_PRESETS) {
    assert.equal(getThemePreset(name).name, name);
  }
  assert.throws(() => getThemePreset("unknown-theme"), RangeError);
});

test("theme: preset definitions are deeply immutable", () => {
  const preset = getThemePreset("clean-editorial-light");
  assert.equal(Object.isFrozen(preset), true);
  assert.equal(Object.isFrozen(preset.colors), true);
  assert.equal(Object.isFrozen(preset.typography), true);
  assert.throws(() => {
    preset.colors.background = "#000000";
  }, TypeError);
});

test("theme: every built-in preset passes declared text and UI contrast thresholds", () => {
  for (const name of EXPECTED_PRESETS) {
    const report = checkThemeContrast(getThemePreset(name));
    assert.equal(report.pass, true, name);
    assert.equal(report.checks.length, 16);
    assert.ok(report.checks.every((check) => check.pass), name);
  }
});

test("theme: relative luminance returns WCAG endpoints for black and white", () => {
  assert.equal(relativeLuminance("#000000"), 0);
  assert.equal(relativeLuminance("#FFFFFF"), 1);
  assert.throws(() => relativeLuminance("#00000080"), RangeError);
});

test("theme: opaque black and white produce a 21:1 contrast ratio", () => {
  assert.equal(getContrastRatio("#000000", "#FFFFFF"), 21);
});

test("theme: alpha foreground is composited over an opaque background", () => {
  const ratio = getContrastRatio("#00000080", "#FFFFFF");
  assert.ok(ratio > 3 && ratio < 5);
  assert.throws(
    () => getContrastRatio("#000000", "#FFFFFF80"),
    RangeError,
  );
});

test("theme: malformed colors are rejected", () => {
  for (const value of ["red", "#12", "#GGGGGG", 123, null]) {
    assert.throws(() => relativeLuminance(value), TypeError);
  }
});

test("theme: partial overrides merge without removing untouched preset tokens", () => {
  const override = Object.freeze({
    schemaVersion: 1,
    colors: Object.freeze({ primary: "#7C2D12" }),
  });
  const resolved = resolveTheme("clean-editorial-light", override);
  assert.equal(resolved.colors.primary, "#7C2D12");
  assert.equal(resolved.colors.background, "#FFFFFF");
  assert.equal(resolved.typography.bodyFont, "Inter");
  assert.equal(resolved.name, "clean-editorial-light");
});

test("theme: resolved themes are deeply frozen and inputs remain unchanged", () => {
  const override = {
    schemaVersion: 1,
    colors: { primary: "#7C2D12" },
  };
  const before = JSON.stringify(override);
  const resolved = resolveTheme("warm-paper", override);
  assert.equal(JSON.stringify(override), before);
  assert.equal(Object.isFrozen(resolved), true);
  assert.equal(Object.isFrozen(resolved.colors), true);
  assert.throws(() => {
    resolved.colors.primary = "#000000";
  }, TypeError);
});

test("theme: invalid partial overrides fail with structured validation details", () => {
  assert.throws(
    () =>
      resolveTheme("clean-editorial-light", {
        schemaVersion: 1,
        colors: { primary: "not-a-color" },
      }),
    (error) =>
      error.code === "INVALID_STYLE_OVERRIDE" &&
      Array.isArray(error.details) &&
      error.details.some((entry) => entry.path === "/colors/primary"),
  );
});

test("theme: contrast report identifies a failing text token", () => {
  const base = getThemePreset("clean-editorial-light");
  const poorTheme = {
    ...base,
    colors: {
      ...base.colors,
      text: "#777777",
    },
  };
  const report = checkThemeContrast(poorTheme);
  assert.equal(report.pass, false);
  assert.ok(
    report.checks.some(
      (check) =>
        check.foreground === "text" &&
        check.background === "background" &&
        check.pass === false,
    ),
  );
});

test("theme: translucent surface backgrounds fail explicitly instead of being treated as opaque", () => {
  const base = getThemePreset("clean-editorial-light");
  const theme = {
    ...base,
    colors: {
      ...base.colors,
      surface: "#FFFFFF80",
    },
  };
  const report = checkThemeContrast(theme);
  assert.equal(report.pass, false);
  assert.ok(
    report.checks.some(
      (check) =>
        check.background === "surface" &&
        check.ratio === null &&
        check.error?.includes("translucent background"),
    ),
  );
});

test("theme: project configuration schema accepts all shipped preset names", () => {
  for (const preset of EXPECTED_PRESETS) {
    const result = validateProjectConfig({
      schemaVersion: 1,
      project: { name: "Synthetic Theme Test" },
      video: { width: 1920, height: 1080, fps: 30 },
      style: { preset },
    });
    assert.equal(result.valid, true, preset);
  }
});
