import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { protectOriginalFile } from "../../cli/lib/protectedManifest.mjs";
import { parseRenderPreflightArgs } from "../../cli/render/preflight.mjs";
import { prepareRenderPreflight } from "../../cli/render/prepareRender.mjs";

const validProjectConfig = {
  schemaVersion: 1,
  project: {
    name: "Isolated Test Project",
    description: "Temporary fixture used by render preflight tests.",
  },
  video: { width: 1920, height: 1080, fps: 30 },
  style: { preset: "clean-editorial-light", overrideFile: "style.override.json" },
};

const validStyleOverride = { schemaVersion: 1 };

function createFixture() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "aglf-render-preflight-"));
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
    JSON.stringify(validStyleOverride, null, 2),
  );
  return { base, templateRoot, projectDir };
}

test("render preflight: prepares a preview at a maximum 1280x720 without writing", async (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.base, { recursive: true, force: true }));

  const result = await prepareRenderPreflight({
    ...fixture,
    profile: "preview",
    outputRelPath: "previews/episode-01.mp4",
  });

  assert.equal(result.status, "ready");
  assert.equal(result.writesPerformed, false);
  assert.equal(result.renderStarted, false);
  assert.deepEqual(result.video, {
    width: 1280,
    height: 720,
    fps: 30,
    scale: 2 / 3,
  });
  assert.equal(result.output.relativePath, "previews/episode-01.mp4");
  assert.equal(result.output.overwritePolicy, "reject");
  assert.equal(result.protectedFiles.total, 0);
  assert.equal(result.project.styleOverrideLoaded, true);
  assert.equal(fs.existsSync(path.join(fixture.projectDir, "previews")), false);
});

test("render preflight: final profile preserves configured dimensions", async (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.base, { recursive: true, force: true }));

  const result = await prepareRenderPreflight({
    ...fixture,
    profile: "final",
    outputRelPath: "renders/episode-01-final.mp4",
  });

  assert.deepEqual(result.video, {
    width: 1920,
    height: 1080,
    fps: 30,
    scale: 1,
  });
  assert.equal(result.output.relativePath, "renders/episode-01-final.mp4");
});

test("render preflight: validates existing protected originals before planning", async (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.base, { recursive: true, force: true }));
  fs.mkdirSync(path.join(fixture.projectDir, "voiceover", "raw"), { recursive: true });
  fs.writeFileSync(path.join(fixture.projectDir, "voiceover", "raw", "original.wav"), "original");
  await protectOriginalFile({
    projectDir: fixture.projectDir,
    templateRoot: fixture.templateRoot,
    fileRelPath: "voiceover/raw/original.wav",
    role: "voiceover",
  });

  const result = await prepareRenderPreflight({
    ...fixture,
    profile: "preview",
    outputRelPath: "previews/episode-02.mp4",
  });

  assert.equal(result.protectedFiles.total, 1);
  assert.equal(result.protectedFiles.verifiedCount, 1);
});

test("render preflight: rejects modified protected media", async (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.base, { recursive: true, force: true }));
  fs.mkdirSync(path.join(fixture.projectDir, "voiceover"), { recursive: true });
  const protectedFile = path.join(fixture.projectDir, "voiceover", "original.wav");
  fs.writeFileSync(protectedFile, "original");
  await protectOriginalFile({
    projectDir: fixture.projectDir,
    templateRoot: fixture.templateRoot,
    fileRelPath: "voiceover/original.wav",
  });
  fs.writeFileSync(protectedFile, "modified");

  await assert.rejects(
    prepareRenderPreflight({
      ...fixture,
      profile: "preview",
      outputRelPath: "previews/episode-03.mp4",
    }),
    (error) => error.code === "RENDER_PROTECTED_FILES_INVALID",
  );
});

test("render preflight: rejects an existing output rather than overwriting it", async (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.base, { recursive: true, force: true }));
  fs.mkdirSync(path.join(fixture.projectDir, "previews"), { recursive: true });
  fs.writeFileSync(path.join(fixture.projectDir, "previews", "existing.mp4"), "keep");

  await assert.rejects(
    prepareRenderPreflight({
      ...fixture,
      profile: "preview",
      outputRelPath: "previews/existing.mp4",
    }),
    (error) => error.code === "OVERWRITE_REJECTED",
  );
  assert.equal(
    fs.readFileSync(path.join(fixture.projectDir, "previews", "existing.mp4"), "utf8"),
    "keep",
  );
});

test("render preflight: refuses to use a manifest-protected file as the output", async (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.base, { recursive: true, force: true }));
  fs.mkdirSync(path.join(fixture.projectDir, "previews"), { recursive: true });
  const protectedOutput = path.join(fixture.projectDir, "previews", "protected.mp4");
  fs.writeFileSync(protectedOutput, "immutable-original");
  await protectOriginalFile({
    projectDir: fixture.projectDir,
    templateRoot: fixture.templateRoot,
    fileRelPath: "previews/protected.mp4",
    role: "immutable-original",
  });

  await assert.rejects(
    prepareRenderPreflight({
      ...fixture,
      profile: "preview",
      outputRelPath: "previews/protected.mp4",
    }),
    (error) => error.code === "PROTECTED_FILE_WRITE_BLOCKED",
  );
  assert.equal(fs.readFileSync(protectedOutput, "utf8"), "immutable-original");
});

test("render preflight: rejects output paths outside profile-specific folders", async (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.base, { recursive: true, force: true }));

  await assert.rejects(
    prepareRenderPreflight({
      ...fixture,
      profile: "preview",
      outputRelPath: "renders/preview.mp4",
    }),
    (error) => error.code === "RENDER_OUTPUT_LOCATION_INVALID",
  );
  await assert.rejects(
    prepareRenderPreflight({
      ...fixture,
      profile: "final",
      outputRelPath: "previews/final.mp4",
    }),
    (error) => error.code === "RENDER_OUTPUT_LOCATION_INVALID",
  );
});

test("render preflight: rejects unsafe output paths and non-MP4 extensions", async (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.base, { recursive: true, force: true }));

  await assert.rejects(
    prepareRenderPreflight({
      ...fixture,
      profile: "preview",
      outputRelPath: "previews/../voiceover/output.mp4",
    }),
    (error) => error.code === "PATH_TRAVERSAL",
  );
  await assert.rejects(
    prepareRenderPreflight({
      ...fixture,
      profile: "preview",
      outputRelPath: "previews/output.mov",
    }),
    (error) => error.code === "RENDER_OUTPUT_EXTENSION_INVALID",
  );
});

test("render preflight: rejects invalid profiles and malformed project config", async (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.base, { recursive: true, force: true }));

  await assert.rejects(
    prepareRenderPreflight({
      ...fixture,
      profile: "ultra",
      outputRelPath: "previews/output.mp4",
    }),
    (error) => error.code === "RENDER_PROFILE_INVALID",
  );

  fs.writeFileSync(
    path.join(fixture.projectDir, "project.config.json"),
    JSON.stringify({ schemaVersion: 1, project: {} }),
  );
  await assert.rejects(
    prepareRenderPreflight({
      ...fixture,
      profile: "preview",
      outputRelPath: "previews/output.mp4",
    }),
    (error) => error.code === "RENDER_CONFIG_SCHEMA_INVALID",
  );
});

test("render preflight: rejects missing or invalid referenced style overrides", async (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.base, { recursive: true, force: true }));

  fs.rmSync(path.join(fixture.projectDir, "style.override.json"));
  await assert.rejects(
    prepareRenderPreflight({
      ...fixture,
      profile: "preview",
      outputRelPath: "previews/output.mp4",
    }),
    (error) => error.code === "RENDER_CONFIG_MISSING",
  );

  fs.writeFileSync(
    path.join(fixture.projectDir, "style.override.json"),
    JSON.stringify({ schemaVersion: 1, unknown: true }),
  );
  await assert.rejects(
    prepareRenderPreflight({
      ...fixture,
      profile: "preview",
      outputRelPath: "previews/output.mp4",
    }),
    (error) => error.code === "RENDER_CONFIG_SCHEMA_INVALID",
  );
});

test("render preflight: refuses project workspaces inside or overlapping the template repo", async (t) => {
  const fixture = createFixture();
  t.after(() => fs.rmSync(fixture.base, { recursive: true, force: true }));

  await assert.rejects(
    prepareRenderPreflight({
      ...fixture,
      projectDir: fixture.templateRoot,
      profile: "preview",
      outputRelPath: "previews/output.mp4",
    }),
    (error) => error.code === "TEMPLATE_WRITE_FORBIDDEN",
  );
});

test("render preflight CLI: requires explicit absolute project and output arguments", () => {
  assert.throws(
    () => parseRenderPreflightArgs([]),
    /Required options/,
  );
  assert.throws(
    () => parseRenderPreflightArgs([
      "--project-dir", "relative-project",
      "--profile", "preview",
      "--output", "previews/output.mp4",
    ]),
    /absolute path/,
  );
  assert.throws(
    () => parseRenderPreflightArgs([
      "--project-dir", path.resolve("project"),
      "--profile", "preview",
      "--output",
    ]),
    /Missing value for --output/,
  );
  assert.throws(
    () => parseRenderPreflightArgs([
      "--project-dir", path.resolve("project"),
      "--project-dir", path.resolve("other"),
      "--profile", "preview",
      "--output", "previews/output.mp4",
    ]),
    /more than once/,
  );
  assert.throws(
    () => parseRenderPreflightArgs([
      "--project-dir", path.resolve("project"),
      "--profile", "preview",
      "--output", "previews/output.mp4",
      "--unknown", "value",
    ]),
    /Unknown option/,
  );
  assert.deepEqual(parseRenderPreflightArgs(["--help"]), { help: true });
});
