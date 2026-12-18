import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { protectOriginalFile } from "../../cli/lib/protectedManifest.mjs";
import {
  parseExternalPreviewArgs,
  renderExternalSyntheticPreview,
  validateSyntheticPreviewMetadata,
} from "../../cli/render/renderExternalPreview.mjs";

const validProjectConfig = {
  schemaVersion: 1,
  project: {
    name: "Synthetic Render Fixture",
    description: "Temporary workspace for renderer integration tests.",
  },
  video: { width: 1920, height: 1080, fps: 30 },
  style: { preset: "clean-editorial-light", overrideFile: "style.override.json" },
};

const validProbe = {
  streams: [{
    codec_type: "video",
    codec_name: "h264",
    width: 1280,
    height: 720,
    avg_frame_rate: "30/1",
    r_frame_rate: "30/1",
  }],
  format: { duration: "7.800000" },
};

function createFixture() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "aglf-render-exec-"));
  const templateRoot = path.join(base, "template");
  const projectDir = path.join(base, "external-project");
  fs.mkdirSync(templateRoot, { recursive: true });
  fs.mkdirSync(projectDir, { recursive: true });
  fs.writeFileSync(
    path.join(projectDir, "project.config.json"),
    JSON.stringify(validProjectConfig, null, 2),
  );
  fs.writeFileSync(
    path.join(projectDir, "style.override.json"),
    JSON.stringify({ schemaVersion: 1 }),
  );
  return { base, templateRoot, projectDir };
}

function fakeRender(content = "synthetic-mp4-data") {
  return async ({ outputPath }) => {
    fs.writeFileSync(outputPath, content);
  };
}

function fakeProbe(probe = validProbe) {
  return async () => probe;
}

test("render execution: publishes a verified synthetic preview under the external workspace", async (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.base, { recursive: true, force: true }));

  const result = await renderExternalSyntheticPreview({
    ...fixture,
    outputRelPath: "previews/episode-check.mp4",
    renderProcess: fakeRender(),
    probe: fakeProbe(),
  });

  const outputPath = path.join(fixture.projectDir, "previews", "episode-check.mp4");
  assert.equal(result.status, "completed");
  assert.equal(result.profile, "preview");
  assert.equal(result.compositionId, "SyntheticSceneDemo");
  assert.equal(result.writesPerformed, true);
  assert.equal(result.renderStarted, true);
  assert.equal(result.output.relativePath, "previews/episode-check.mp4");
  assert.deepEqual(result.video, {
    codec: "h264",
    width: 1280,
    height: 720,
    fps: 30,
    durationSeconds: 7.8,
    fileSizeBytes: Buffer.byteLength("synthetic-mp4-data"),
  });
  assert.equal(result.protectedFiles.reverifiedAfterRender, true);
  assert.equal(fs.readFileSync(outputPath, "utf8"), "synthetic-mp4-data");
  assert.equal(
    fs.readdirSync(path.dirname(outputPath)).some((name) => name.includes(".partial.mp4")),
    false,
  );
  assert.equal(fs.existsSync(path.join(fixture.templateRoot, "previews")), false);
});

test("render execution: rejects project preview dimensions incompatible with the synthetic composition", async (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.base, { recursive: true, force: true }));
  const configPath = path.join(fixture.projectDir, "project.config.json");
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  config.video = { width: 640, height: 360, fps: 30 };
  fs.writeFileSync(configPath, JSON.stringify(config));

  let renderCalls = 0;
  await assert.rejects(
    renderExternalSyntheticPreview({
      ...fixture,
      outputRelPath: "previews/episode-check.mp4",
      renderProcess: async () => { renderCalls += 1; },
      probe: fakeProbe(),
    }),
    (error) => error.code === "SYNTHETIC_PREVIEW_CONFIG_MISMATCH",
  );
  assert.equal(renderCalls, 0);
  assert.equal(fs.existsSync(path.join(fixture.projectDir, "previews")), false);
});

test("render execution: refuses existing output and never starts the renderer", async (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.base, { recursive: true, force: true }));
  fs.mkdirSync(path.join(fixture.projectDir, "previews"), { recursive: true });
  const target = path.join(fixture.projectDir, "previews", "existing.mp4");
  fs.writeFileSync(target, "keep-existing");

  let renderCalls = 0;
  await assert.rejects(
    renderExternalSyntheticPreview({
      ...fixture,
      outputRelPath: "previews/existing.mp4",
      renderProcess: async () => { renderCalls += 1; },
      probe: fakeProbe(),
    }),
    (error) => error.code === "OVERWRITE_REJECTED",
  );
  assert.equal(renderCalls, 0);
  assert.equal(fs.readFileSync(target, "utf8"), "keep-existing");
});

test("render execution: does not publish an output with mismatched FFprobe metadata", async (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.base, { recursive: true, force: true }));
  const badProbe = {
    ...validProbe,
    streams: [{ ...validProbe.streams[0], width: 1920 }],
  };

  await assert.rejects(
    renderExternalSyntheticPreview({
      ...fixture,
      outputRelPath: "previews/invalid.mp4",
      renderProcess: fakeRender(),
      probe: fakeProbe(badProbe),
    }),
    (error) => error.code === "RENDER_DIMENSIONS_MISMATCH",
  );
  assert.equal(fs.existsSync(path.join(fixture.projectDir, "previews", "invalid.mp4")), false);
  assert.equal(
    fs.readdirSync(path.join(fixture.projectDir, "previews")).some((name) => name.includes(".partial.mp4")),
    false,
  );
});

test("render execution: rechecks protected originals after the render finishes", async (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.base, { recursive: true, force: true }));
  fs.mkdirSync(path.join(fixture.projectDir, "voiceover"), { recursive: true });
  const original = path.join(fixture.projectDir, "voiceover", "raw.wav");
  fs.writeFileSync(original, "original voiceover");
  await protectOriginalFile({
    projectDir: fixture.projectDir,
    templateRoot: fixture.templateRoot,
    fileRelPath: "voiceover/raw.wav",
    role: "voiceover",
  });

  await assert.rejects(
    renderExternalSyntheticPreview({
      ...fixture,
      outputRelPath: "previews/integrity-failure.mp4",
      renderProcess: async ({ outputPath }) => {
        fs.writeFileSync(outputPath, "rendered");
        fs.writeFileSync(original, "modified voiceover");
      },
      probe: fakeProbe(),
    }),
    (error) => error.code === "RENDER_PROTECTED_FILES_CHANGED",
  );

  assert.equal(fs.existsSync(path.join(fixture.projectDir, "previews", "integrity-failure.mp4")), false);
  assert.equal(
    fs.readdirSync(path.join(fixture.projectDir, "previews")).some((name) => name.includes(".partial.mp4")),
    false,
  );
});

test("render execution: never publishes over a destination created during rendering", async (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.base, { recursive: true, force: true }));
  const target = path.join(fixture.projectDir, "previews", "race.mp4");

  await assert.rejects(
    renderExternalSyntheticPreview({
      ...fixture,
      outputRelPath: "previews/race.mp4",
      renderProcess: async ({ outputPath }) => {
        fs.writeFileSync(outputPath, "rendered");
        fs.writeFileSync(target, "concurrent-file");
      },
      probe: fakeProbe(),
    }),
    (error) => error.code === "OVERWRITE_REJECTED" || error.code === "RENDER_PUBLISH_FAILED",
  );

  assert.equal(fs.readFileSync(target, "utf8"), "concurrent-file");
});

test("render execution: refuses outputs outside previews and does not invoke Remotion", async (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.base, { recursive: true, force: true }));
  let renderCalls = 0;

  await assert.rejects(
    renderExternalSyntheticPreview({
      ...fixture,
      outputRelPath: "renders/final.mp4",
      renderProcess: async () => { renderCalls += 1; },
      probe: fakeProbe(),
    }),
    (error) => error.code === "RENDER_OUTPUT_LOCATION_INVALID",
  );
  assert.equal(renderCalls, 0);
});

test("render execution: rejects FFprobe metadata with incorrect frame rate, duration, or codec", () => {
  assert.throws(
    () => validateSyntheticPreviewMetadata({
      ...validProbe,
      streams: [{ ...validProbe.streams[0], avg_frame_rate: "25/1" }],
    }, 100),
    (error) => error.code === "RENDER_FPS_MISMATCH",
  );
  assert.throws(
    () => validateSyntheticPreviewMetadata({
      ...validProbe,
      format: { duration: "5.0" },
    }, 100),
    (error) => error.code === "RENDER_DURATION_MISMATCH",
  );
  assert.throws(
    () => validateSyntheticPreviewMetadata({
      ...validProbe,
      streams: [{ ...validProbe.streams[0], codec_name: "hevc" }],
    }, 100),
    (error) => error.code === "RENDER_CODEC_MISMATCH",
  );
});

test("render execution CLI: requires an absolute project and workspace-relative output", () => {
  assert.throws(() => parseExternalPreviewArgs([]), /Required options/);
  assert.throws(
    () => parseExternalPreviewArgs(["--project-dir", "relative", "--output", "previews/out.mp4"]),
    /absolute path/,
  );
  assert.throws(
    () => parseExternalPreviewArgs(["--project-dir", path.resolve("project"), "--output"]),
    /Missing value for --output/,
  );
  assert.throws(
    () => parseExternalPreviewArgs([
      "--project-dir", path.resolve("project"),
      "--project-dir", path.resolve("other"),
      "--output", "previews/out.mp4",
    ]),
    /more than once/,
  );
  assert.throws(
    () => parseExternalPreviewArgs([
      "--project-dir", path.resolve("project"),
      "--output", "previews/out.mp4",
      "--unknown", "value",
    ]),
    /Unknown option/,
  );
  assert.throws(
    () => parseExternalPreviewArgs([
      "--project-dir", path.resolve("project"),
      "--output", "previews/out.mp4",
      "--ffprobe", "ffprobe",
    ]),
    /absolute executable path/,
  );
  assert.deepEqual(parseExternalPreviewArgs(["--help"]), { help: true });
});

test("render execution CLI: parses an explicit FFprobe executable path", () => {
  const executable = process.platform === "win32"
    ? path.resolve("C:/ffmpeg/bin/ffprobe.exe")
    : path.resolve("/usr/bin/ffprobe");
  assert.deepEqual(
    parseExternalPreviewArgs([
      "--project-dir", path.resolve("project"),
      "--output", "previews/out.mp4",
      "--ffprobe", executable,
    ]),
    {
      help: false,
      projectDir: path.resolve("project"),
      outputRelPath: "previews/out.mp4",
      ffprobeExecutable: executable,
    },
  );
});
