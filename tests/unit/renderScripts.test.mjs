import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const packageJson = JSON.parse(
  fs.readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
);
const remotionConfig = fs.readFileSync(
  new URL("../../remotion.config.ts", import.meta.url),
  "utf8",
);

test("render workflow: disables Remotion output overwrites globally", () => {
  assert.match(remotionConfig, /Config\.setOverwriteOutput\(false\)/);
  assert.equal(packageJson.dependencies["@remotion/cli"], "4.0.550");
  assert.equal(packageJson.dependencies.remotion, "4.0.550");
  assert.equal(packageJson.dependencies["@remotion/media"], "4.0.550");
});

test("render workflow: composition discovery and Studio target only the demo entry point", () => {
  assert.match(
    packageJson.scripts["remotion:compositions"],
    /^remotion compositions demo\/src\/index\.tsx .*remotion\.config\.ts$/,
  );
  assert.match(
    packageJson.scripts["remotion:studio"],
    /^remotion studio demo\/src\/index\.tsx .*remotion\.config\.ts$/,
  );
});

test("render workflow: preview profile is fast, muted, fixed-path, and non-overwriting", () => {
  const command = packageJson.scripts["render:demo:preview"];
  for (const token of [
    "demo/src/index.tsx",
    "SyntheticSceneDemo",
    "renders/synthetic-demo-preview.mp4",
    "--codec=h264",
    "--crf=28",
    "--x264-preset=veryfast",
    "--image-format=jpeg",
    "--jpeg-quality=80",
    "--muted",
    "--overwrite=false",
    "--config=remotion.config.ts",
  ]) {
    assert.ok(command.includes(token), `Preview command must include ${token}`);
  }
  assert.equal(command.includes("--overwrite=true"), false);
});

test("render workflow: high-quality demo profile uses PNG frames and refuses overwrites", () => {
  const command = packageJson.scripts["render:demo:high-quality"];
  for (const token of [
    "demo/src/index.tsx",
    "SyntheticSceneDemo",
    "renders/synthetic-demo-high-quality.mp4",
    "--codec=h264",
    "--crf=18",
    "--x264-preset=medium",
    "--image-format=png",
    "--muted",
    "--overwrite=false",
    "--config=remotion.config.ts",
  ]) {
    assert.ok(command.includes(token), `High-quality command must include ${token}`);
  }
  assert.equal(command.includes("--overwrite=true"), false);
});

test("render workflow: demo outputs stay under ignored renders directory", () => {
  const ignore = fs.readFileSync(new URL("../../.gitignore", import.meta.url), "utf8");
  assert.match(ignore, /^renders\/$/m);
  assert.ok(packageJson.scripts["render:demo:preview"].includes("renders/"));
  assert.ok(packageJson.scripts["render:demo:high-quality"].includes("renders/"));
});
