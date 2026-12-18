import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  validateProjectConfig,
  validateStyleOverride,
} from "../../packages/core/src/config/index.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

function deepFreeze(obj) {
  if (obj && typeof obj === "object") {
    Object.freeze(obj);
    for (const val of Object.values(obj)) {
      deepFreeze(val);
    }
  }
  return obj;
}

function makeValidProjectConfig() {
  return {
    schemaVersion: 1,
    project: {
      name: "Synthetic Channel",
      description: "Synthetic test configuration.",
    },
    video: {
      width: 1920,
      height: 1080,
      fps: 30,
    },
    style: {
      preset: "clean-editorial-light",
      overrideFile: "style.override.json",
    },
  };
}

test("configValidation: validates starter-project synthetic examples", () => {
  const starterProjectRaw = fs.readFileSync(
    path.join(REPO_ROOT, "templates/starter-project/project.config.json"),
    "utf8",
  );
  const starterOverrideRaw = fs.readFileSync(
    path.join(REPO_ROOT, "templates/starter-project/style.override.json"),
    "utf8",
  );

  const projectResult = validateProjectConfig(JSON.parse(starterProjectRaw));
  assert.equal(projectResult.valid, true);
  assert.deepEqual(projectResult.errors, []);

  const overrideResult = validateStyleOverride(JSON.parse(starterOverrideRaw));
  assert.equal(overrideResult.valid, true);
  assert.deepEqual(overrideResult.errors, []);
});

test("configValidation: rejects missing required fields and reports field paths", () => {
  const missingTop = validateProjectConfig({
    schemaVersion: 1,
    project: { name: "Only Name" },
  });
  assert.equal(missingTop.valid, false);
  const paths = missingTop.errors.map((err) => err.path);
  assert.ok(paths.includes("/video"));
  assert.ok(paths.includes("/style"));

  const missingNested = validateProjectConfig({
    schemaVersion: 1,
    project: {},
    video: { width: 1920, height: 1080 },
    style: {},
  });
  assert.equal(missingNested.valid, false);
  const nestedPaths = missingNested.errors.map((err) => err.path);
  assert.ok(nestedPaths.includes("/project/name"));
  assert.ok(nestedPaths.includes("/video/fps"));
  assert.ok(nestedPaths.includes("/style/preset"));

  const missingOverrideVersion = validateStyleOverride({});
  assert.equal(missingOverrideVersion.valid, false);
  assert.ok(
    missingOverrideVersion.errors.some(
      (err) => err.path === "/schemaVersion",
    ),
  );
});

test("configValidation: rejects unknown properties at root and nested levels", () => {
  const projectWithExtra = makeValidProjectConfig();
  projectWithExtra.extraRoot = true;
  projectWithExtra.style.unknownThemeToken = "nope";
  const projRes = validateProjectConfig(projectWithExtra);
  assert.equal(projRes.valid, false);
  const projPaths = projRes.errors.map((e) => e.path);
  assert.ok(projPaths.includes("/extraRoot"));
  assert.ok(projPaths.includes("/style/unknownThemeToken"));

  const overrideWithExtra = {
    schemaVersion: 1,
    colors: { accentGlow: "#FFFFFF" },
    typography: { unknownSize: 20 },
    motion: { unknownCurve: "spring" },
    layout: { extraMargin: 10 },
    extraSection: {},
  };
  const ovRes = validateStyleOverride(overrideWithExtra);
  assert.equal(ovRes.valid, false);
  const ovPaths = ovRes.errors.map((e) => e.path);
  assert.ok(ovPaths.includes("/extraSection"));
  assert.ok(ovPaths.includes("/colors/accentGlow"));
  assert.ok(ovPaths.includes("/typography/unknownSize"));
  assert.ok(ovPaths.includes("/motion/unknownCurve"));
  assert.ok(ovPaths.includes("/layout/extraMargin"));
});

test("configValidation: rejects unsupported schemaVersion and unsupported presets", () => {
  for (const badVersion of [0, 2, "1", 1.5, null]) {
    const cfg = makeValidProjectConfig();
    cfg.schemaVersion = badVersion;
    const res = validateProjectConfig(cfg);
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.path === "/schemaVersion"));

    const ov = validateStyleOverride({ schemaVersion: badVersion });
    assert.equal(ov.valid, false);
    assert.ok(ov.errors.some((e) => e.path === "/schemaVersion"));
  }

  for (const badPreset of ["midnight-neon", "future-preset", "", 123]) {
    const cfg = makeValidProjectConfig();
    cfg.style.preset = badPreset;
    const res = validateProjectConfig(cfg);
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.path === "/style/preset"));
  }
});

test("configValidation: rejects invalid video dimensions, non-integer dimensions, and invalid FPS", () => {
  const invalidVideos = [
    { width: 319, height: 1080, fps: 30, expectedPath: "/video/width" },
    { width: 7681, height: 1080, fps: 30, expectedPath: "/video/width" },
    { width: 1920.5, height: 1080, fps: 30, expectedPath: "/video/width" },
    { width: "1920", height: 1080, fps: 30, expectedPath: "/video/width" },
    { width: 1920, height: 179, fps: 30, expectedPath: "/video/height" },
    { width: 1920, height: 4321, fps: 30, expectedPath: "/video/height" },
    { width: 1920, height: 1080.2, fps: 30, expectedPath: "/video/height" },
    { width: 1920, height: 1080, fps: 0.5, expectedPath: "/video/fps" },
    { width: 1920, height: 1080, fps: 121, expectedPath: "/video/fps" },
    { width: 1920, height: 1080, fps: "30", expectedPath: "/video/fps" },
    { width: 1920, height: 1080, fps: Number.NaN, expectedPath: "/video/fps" },
  ];

  for (const sample of invalidVideos) {
    const cfg = makeValidProjectConfig();
    cfg.video = {
      width: sample.width,
      height: sample.height,
      fps: sample.fps,
    };
    const res = validateProjectConfig(cfg);
    assert.equal(res.valid, false);
    assert.ok(
      res.errors.some((e) => e.path === sample.expectedPath),
      "Expected error at " + sample.expectedPath,
    );
  }
});

test("configValidation: rejects unsafe style.overrideFile filenames", () => {
  const unsafeFilenames = [
    "../style.override.json",
    "..\\style.override.json",
    "nested/style.override.json",
    "nested\\style.override.json",
    "/etc/style.override.json",
    "C:\\style.override.json",
    ".",
    "..",
    "CON",
    "nul.json",
    "COM1.json",
    "LPT9.json",
    "style\0.json",
    " style.json",
    "style.json ",
    "",
  ];

  for (const badName of unsafeFilenames) {
    const cfg = makeValidProjectConfig();
    cfg.style.overrideFile = badName;
    const res = validateProjectConfig(cfg);
    assert.equal(res.valid, false, "Should reject overrideFile=" + JSON.stringify(badName));
    assert.ok(res.errors.some((e) => e.path === "/style/overrideFile"));
  }
});

test("configValidation: rejects invalid project name and description bounds", () => {
  const blankName = makeValidProjectConfig();
  blankName.project.name = "   ";
  assert.equal(validateProjectConfig(blankName).valid, false);

  const longName = makeValidProjectConfig();
  longName.project.name = "a".repeat(121);
  assert.equal(validateProjectConfig(longName).valid, false);

  const longDesc = makeValidProjectConfig();
  longDesc.project.description = "a".repeat(501);
  assert.equal(validateProjectConfig(longDesc).valid, false);
});

test("configValidation: rejects invalid hexadecimal colors", () => {
  const invalidColors = [
    "red",
    "rgb(255, 255, 255)",
    "FFFFFF",
    "#12",
    "#12345",
    "#GGGGGG",
    "#123456789",
    "",
    123456,
  ];

  for (const badColor of invalidColors) {
    const res = validateStyleOverride({
      schemaVersion: 1,
      colors: { primary: badColor },
    });
    assert.equal(res.valid, false, "Should reject color=" + String(badColor));
    assert.ok(res.errors.some((e) => e.path === "/colors/primary"));
  }
});

test("configValidation: rejects invalid typography fonts, text sizes, and lineHeight", () => {
  const badTypos = [
    { bodyFont: "", path: "/typography/bodyFont" },
    { bodyFont: "   ", path: "/typography/bodyFont" },
    { bodyFont: "Inter; color: red", path: "/typography/bodyFont" },
    { monoFont: "../JetBrains", path: "/typography/monoFont" },
    { monoFont: 42, path: "/typography/monoFont" },
    { minimumTextPx: 7, path: "/typography/minimumTextPx" },
    { minimumTextPx: 257, path: "/typography/minimumTextPx" },
    { minimumTextPx: "32", path: "/typography/minimumTextPx" },
    { lineHeight: 0.79, path: "/typography/lineHeight" },
    { lineHeight: 3.1, path: "/typography/lineHeight" },
    { lineHeight: "1.4", path: "/typography/lineHeight" },
  ];

  for (const bad of badTypos) {
    const { path: expectedPath, ...typography } = bad;
    const res = validateStyleOverride({
      schemaVersion: 1,
      typography,
    });
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.path === expectedPath));
  }
});

test("configValidation: rejects invalid motion and layout values", () => {
  const invalidMotion = [
    { intensity: "extreme", path: "/motion/intensity" },
    { transition: "dissolve", path: "/motion/transition" },
    { digitalZoomEnabled: "false", path: "/motion/digitalZoomEnabled" },
  ];
  for (const bad of invalidMotion) {
    const { path: expectedPath, ...motion } = bad;
    const res = validateStyleOverride({ schemaVersion: 1, motion });
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.path === expectedPath));
  }

  const invalidLayout = [
    { bottomSafeMarginPx: -1, path: "/layout/bottomSafeMarginPx" },
    { bottomSafeMarginPx: 1001, path: "/layout/bottomSafeMarginPx" },
    { bottomSafeMarginPx: "112", path: "/layout/bottomSafeMarginPx" },
    { hudMode: "compact", path: "/layout/hudMode" },
  ];
  for (const bad of invalidLayout) {
    const { path: expectedPath, ...layout } = bad;
    const res = validateStyleOverride({ schemaVersion: 1, layout });
    assert.equal(res.valid, false);
    assert.ok(res.errors.some((e) => e.path === expectedPath));
  }
});

test("configValidation: supports valid partial overrides without requiring all sections", () => {
  const emptyOverride = validateStyleOverride({ schemaVersion: 1 });
  assert.equal(emptyOverride.valid, true);

  const colorOnly = validateStyleOverride({
    schemaVersion: 1,
    colors: { background: "#FAF8F5", primary: "#059669" },
  });
  assert.equal(colorOnly.valid, true);

  const motionOnly = validateStyleOverride({
    schemaVersion: 1,
    motion: { intensity: "subtle" },
  });
  assert.equal(motionOnly.valid, true);
});

test("configValidation: never mutates or coerces frozen inputs and avoids host paths in errors", () => {
  const validProject = deepFreeze({
    schemaVersion: 1,
    project: { name: "Frozen Project" },
    video: { width: 1280, height: 720, fps: 24 },
    style: { preset: "clean-editorial-light" },
  });
  const validRes = validateProjectConfig(validProject);
  assert.equal(validRes.valid, true);
  assert.equal("description" in validProject.project, false);
  assert.equal("overrideFile" in validProject.style, false);

  const frozenOverride = deepFreeze({
    schemaVersion: 1,
    colors: { background: "#FFF" },
  });
  const ovRes = validateStyleOverride(frozenOverride);
  assert.equal(ovRes.valid, true);
  assert.equal("typography" in frozenOverride, false);

  const invalidRes = validateProjectConfig(null);
  assert.equal(invalidRes.valid, false);
  const serialized = JSON.stringify(invalidRes);
  assert.equal(serialized.includes(REPO_ROOT), false);
});
