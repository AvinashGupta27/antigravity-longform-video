import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

import {
  createSecurityError,
  getTemplateRoot,
  resolveSafeWorkspacePath,
  redactSensitiveText,
} from "../lib/pathSandbox.mjs";
import { enforceOverwriteGuard } from "../lib/overwriteGuard.mjs";
import { verifyAllProtectedFiles } from "../lib/protectedManifest.mjs";
import { prepareRenderPreflight } from "./prepareRender.mjs";
import { SYNTHETIC_DEMO_COMPOSITION } from "../../demo/src/demoConfig.mjs";

const COMPOSITION_ID = "SyntheticSceneDemo";
const ENTRY_POINT_REL = "demo/src/index.tsx";
const PREVIEW_PROFILE = Object.freeze({
  codec: "h264",
  crf: 28,
  x264Preset: "veryfast",
  imageFormat: "jpeg",
  jpegQuality: 80,
  muted: true,
});

function normalizeRelativePath(value) {
  return value.replaceAll("\\", "/");
}

function makeStagingRelativePath(outputRelPath) {
  const normalized = normalizeRelativePath(outputRelPath);
  const directory = path.posix.dirname(normalized);
  const extension = path.posix.extname(normalized);
  const basename = path.posix.basename(normalized, extension);
  const stagedName = `.${basename}.render-${crypto.randomUUID()}.partial${extension}`;
  return directory === "." ? stagedName : path.posix.join(directory, stagedName);
}

function ensureSafeOutputDirectory({ projectDir, outputRelPath, templateRoot }) {
  const normalized = normalizeRelativePath(outputRelPath);
  const parent = path.posix.dirname(normalized);
  const segments = parent.split("/").filter(Boolean);
  let current = "";

  for (const segment of segments) {
    current = current ? path.posix.join(current, segment) : segment;
    const resolved = resolveSafeWorkspacePath({
      projectDir,
      targetPath: current,
      templateRoot,
    });

    try {
      const stat = fs.lstatSync(resolved.absPath);
      if (stat.isSymbolicLink() || !stat.isDirectory()) {
        throw createSecurityError(
          "RENDER_OUTPUT_DIRECTORY_UNSAFE",
          `Render output parent "${resolved.relativePath}" must be a real directory, not a symlink or file.`,
        );
      }
    } catch (error) {
      if (error?.code !== "ENOENT") {
        throw error;
      }

      try {
        fs.mkdirSync(resolved.absPath);
      } catch (mkdirError) {
        if (mkdirError?.code !== "EEXIST") {
          throw createSecurityError(
            "RENDER_OUTPUT_DIRECTORY_CREATE_FAILED",
            `Unable to create render output directory "${resolved.relativePath}".`,
          );
        }
      }

      const created = resolveSafeWorkspacePath({
        projectDir,
        targetPath: current,
        templateRoot,
      });
      const stat = fs.lstatSync(created.absPath);
      if (stat.isSymbolicLink() || !stat.isDirectory()) {
        throw createSecurityError(
          "RENDER_OUTPUT_DIRECTORY_UNSAFE",
          `Render output parent "${created.relativePath}" changed during directory creation.`,
        );
      }
    }
  }
}

function resolveRemotionCli(templateRoot) {
  const requireFromTemplate = createRequire(path.join(templateRoot, "package.json"));
  let packageJsonPath;

  try {
    packageJsonPath = requireFromTemplate.resolve("@remotion/cli/package.json");
  } catch {
    throw createSecurityError(
      "REMOTION_CLI_MISSING",
      "The pinned @remotion/cli package is not installed in the template repository.",
    );
  }

  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
  if (packageJson.version !== "4.0.550") {
    throw createSecurityError(
      "REMOTION_VERSION_MISMATCH",
      "The renderer requires @remotion/cli version 4.0.550 to match the repository's pinned Remotion packages.",
    );
  }

  const cliPath = path.join(path.dirname(packageJsonPath), "remotion-cli.js");
  const cliStat = fs.lstatSync(cliPath);
  if (cliStat.isSymbolicLink() || !cliStat.isFile()) {
    throw createSecurityError(
      "REMOTION_CLI_UNSAFE",
      "The installed Remotion CLI entry point is missing or is not a regular file.",
    );
  }

  return cliPath;
}

function runChildProcess(command, args, { cwd, env = process.env, label }) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(command, args, {
        cwd,
        env,
        shell: false,
        windowsHide: true,
        stdio: ["ignore", "inherit", "inherit"],
      });
    } catch {
      reject(createSecurityError(
        "RENDER_PROCESS_START_FAILED",
        `Unable to start ${label}.`,
      ));
      return;
    }

    child.once("error", () => {
      reject(createSecurityError(
        "RENDER_PROCESS_START_FAILED",
        `Unable to start ${label}. Confirm the executable is installed and available.`,
      ));
    });

    child.once("close", (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(createSecurityError(
        "RENDER_PROCESS_FAILED",
        `${label} exited unsuccessfully (code ${code ?? "none"}, signal ${signal ?? "none"}).`,
      ));
    });
  });
}

async function runRemotionSyntheticPreview({ templateRoot, outputPath }) {
  const cliPath = resolveRemotionCli(templateRoot);
  const configPath = path.join(templateRoot, "remotion.config.ts");
  const args = [
    cliPath,
    "render",
    ENTRY_POINT_REL,
    COMPOSITION_ID,
    outputPath,
    `--codec=${PREVIEW_PROFILE.codec}`,
    `--crf=${PREVIEW_PROFILE.crf}`,
    `--x264-preset=${PREVIEW_PROFILE.x264Preset}`,
    `--image-format=${PREVIEW_PROFILE.imageFormat}`,
    `--jpeg-quality=${PREVIEW_PROFILE.jpegQuality}`,
    "--muted",
    "--overwrite=false",
    `--config=${configPath}`,
  ];

  await runChildProcess(process.execPath, args, {
    cwd: templateRoot,
    label: "Remotion synthetic preview render",
  });
}

function parseFrameRate(value) {
  if (typeof value !== "string" || value.length === 0) return Number.NaN;
  if (value.includes("/")) {
    const [numerator, denominator] = value.split("/").map(Number);
    if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
      return Number.NaN;
    }
    return numerator / denominator;
  }
  return Number(value);
}

export function validateSyntheticPreviewMetadata(probe, fileSizeBytes) {
  const stream = probe?.streams?.find((item) => item.codec_type === "video");
  const durationSeconds = Number(probe?.format?.duration);
  const fps = parseFrameRate(stream?.avg_frame_rate || stream?.r_frame_rate);
  const codec = stream?.codec_name;

  const expectedDuration =
    SYNTHETIC_DEMO_COMPOSITION.durationInFrames / SYNTHETIC_DEMO_COMPOSITION.fps;

  if (!stream || !Number.isSafeInteger(Number(stream.width)) || !Number.isSafeInteger(Number(stream.height))) {
    throw createSecurityError("RENDER_OUTPUT_INVALID", "The rendered file has no valid video stream.");
  }
  if (
    Number(stream.width) !== SYNTHETIC_DEMO_COMPOSITION.width ||
    Number(stream.height) !== SYNTHETIC_DEMO_COMPOSITION.height
  ) {
    throw createSecurityError(
      "RENDER_DIMENSIONS_MISMATCH",
      "The rendered synthetic preview dimensions do not match the registered composition.",
    );
  }
  if (!Number.isFinite(fps) || Math.abs(fps - SYNTHETIC_DEMO_COMPOSITION.fps) > 0.01) {
    throw createSecurityError(
      "RENDER_FPS_MISMATCH",
      "The rendered synthetic preview frame rate does not match the registered composition.",
    );
  }
  if (!Number.isFinite(durationSeconds) || Math.abs(durationSeconds - expectedDuration) > 0.15) {
    throw createSecurityError(
      "RENDER_DURATION_MISMATCH",
      "The rendered synthetic preview duration does not match the registered composition.",
    );
  }
  if (codec !== "h264") {
    throw createSecurityError(
      "RENDER_CODEC_MISMATCH",
      "The rendered synthetic preview is not encoded as H.264.",
    );
  }
  if (!Number.isSafeInteger(fileSizeBytes) || fileSizeBytes <= 0) {
    throw createSecurityError("RENDER_OUTPUT_EMPTY", "The rendered output is empty.");
  }

  return Object.freeze({
    codec,
    width: Number(stream.width),
    height: Number(stream.height),
    fps,
    durationSeconds,
    fileSizeBytes,
  });
}

async function probeRenderedFile(outputPath, ffprobeExecutable = process.env.FFPROBE_PATH || "ffprobe") {
  const args = [
    "-v", "error",
    "-select_streams", "v:0",
    "-show_entries", "stream=codec_type,codec_name,width,height,avg_frame_rate,r_frame_rate:format=duration",
    "-of", "json",
    outputPath,
  ];

  let stdout = "";
  let child;

  try {
    child = spawn(ffprobeExecutable, args, {
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    throw createSecurityError(
      "FFPROBE_UNAVAILABLE",
      "FFprobe is required to verify the rendered MP4. Install FFmpeg/FFprobe or set FFPROBE_PATH.",
    );
  }

  const result = await new Promise((resolve, reject) => {
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
      if (stdout.length > 256 * 1024) {
        child.kill();
        reject(createSecurityError("FFPROBE_OUTPUT_TOO_LARGE", "FFprobe returned unexpectedly large metadata."));
      }
    });
    child.once("error", () => {
      reject(createSecurityError(
        "FFPROBE_UNAVAILABLE",
        "FFprobe could not be started. Install FFmpeg/FFprobe or set FFPROBE_PATH.",
      ));
    });
    child.once("close", (code) => {
      if (code !== 0) {
        reject(createSecurityError(
          "FFPROBE_FAILED",
          "FFprobe could not read the rendered MP4. The temporary render will not be published.",
        ));
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch {
        reject(createSecurityError(
          "FFPROBE_INVALID_RESPONSE",
          "FFprobe returned invalid metadata for the rendered MP4.",
        ));
      }
    });
  });

  return result;
}

async function verifyProtectedWorkspace({ projectDir, templateRoot }) {
  const result = await verifyAllProtectedFiles({ projectDir, templateRoot });
  if (!result.ok) {
    throw createSecurityError(
      "RENDER_PROTECTED_FILES_CHANGED",
      "A protected original is missing or changed during rendering. The rendered temporary file will not be published.",
      {
        missing: result.missing,
        mismatches: result.mismatches.map((item) => ({
          relativePath: item.relativePath,
          reason: item.reason ?? "SHA256_MISMATCH",
        })),
      },
    );
  }
  return result;
}

function removeTemporaryOutput(tempPath) {
  try {
    const stat = fs.lstatSync(tempPath);
    if (!stat.isSymbolicLink() && stat.isFile()) {
      fs.unlinkSync(tempPath);
    }
  } catch (error) {
    if (error?.code !== "ENOENT") {
      // Leave an unexpected filesystem object untouched.
    }
  }
}

/**
 * Executes only the fixed, repository-owned SyntheticSceneDemo as an external
 * workspace preview. A production composition and final-render path are not
 * accepted by this runner.
 */
export async function renderExternalSyntheticPreview({
  projectDir,
  outputRelPath,
  templateRoot = getTemplateRoot(),
  renderProcess = runRemotionSyntheticPreview,
  probe = probeRenderedFile,
}) {
  const initialPlan = await prepareRenderPreflight({
    projectDir,
    outputRelPath,
    profile: "preview",
    templateRoot,
  });

  if (
    initialPlan.video.width !== SYNTHETIC_DEMO_COMPOSITION.width ||
    initialPlan.video.height !== SYNTHETIC_DEMO_COMPOSITION.height ||
    initialPlan.video.fps !== SYNTHETIC_DEMO_COMPOSITION.fps
  ) {
    throw createSecurityError(
      "SYNTHETIC_PREVIEW_CONFIG_MISMATCH",
      "This synthetic renderer requires a preview profile of exactly 1280×720 at 30 FPS. Production composition rendering is not implemented in this phase.",
    );
  }

  ensureSafeOutputDirectory({ projectDir, outputRelPath, templateRoot });

  // Re-run the full read-only checks after creating the parent directory.
  const plan = await prepareRenderPreflight({
    projectDir,
    outputRelPath,
    profile: "preview",
    templateRoot,
  });

  const output = resolveSafeWorkspacePath({
    projectDir,
    targetPath: plan.output.relativePath,
    templateRoot,
  });
  enforceOverwriteGuard({
    projectDir,
    templateRoot,
    targetRelPath: output.relativePath,
    policy: "reject",
  });

  const tempRelPath = makeStagingRelativePath(output.relativePath);
  const temp = resolveSafeWorkspacePath({
    projectDir,
    targetPath: tempRelPath,
    templateRoot,
  });
  enforceOverwriteGuard({
    projectDir,
    templateRoot,
    targetRelPath: temp.relativePath,
    policy: "reject",
  });

  try {
    await renderProcess({ templateRoot, outputPath: temp.realPath });

    const tempStat = fs.lstatSync(temp.absPath);
    if (tempStat.isSymbolicLink() || !tempStat.isFile() || tempStat.size <= 0) {
      throw createSecurityError(
        "RENDER_OUTPUT_INVALID",
        "Remotion did not produce a non-empty regular MP4 file.",
      );
    }

    await verifyProtectedWorkspace({ projectDir, templateRoot });

    const probeResult = await probe(temp.realPath);
    const metadata = validateSyntheticPreviewMetadata(probeResult, tempStat.size);

    // Re-resolve and reject the destination again immediately before publishing.
    ensureSafeOutputDirectory({ projectDir, outputRelPath, templateRoot });
    const finalTarget = resolveSafeWorkspacePath({
      projectDir,
      targetPath: output.relativePath,
      templateRoot,
    });
    enforceOverwriteGuard({
      projectDir,
      templateRoot,
      targetRelPath: finalTarget.relativePath,
      policy: "reject",
    });

    // Hard-link publication is atomic and fails if the destination appeared
    // while rendering. Staging and final files share the same directory/volume.
    try {
      fs.linkSync(temp.realPath, finalTarget.absPath);
    } catch {
      throw createSecurityError(
        "RENDER_PUBLISH_FAILED",
        "The verified render could not be published without risking an overwrite. The final destination was left untouched.",
      );
    }
    fs.unlinkSync(temp.realPath);

    const published = fs.lstatSync(finalTarget.absPath);
    if (published.isSymbolicLink() || !published.isFile() || published.size !== metadata.fileSizeBytes) {
      throw createSecurityError(
        "RENDER_PUBLISH_VERIFICATION_FAILED",
        "The published preview failed its final regular-file or size check.",
      );
    }

    return Object.freeze({
      status: "completed",
      profile: "preview",
      compositionId: COMPOSITION_ID,
      writesPerformed: true,
      renderStarted: true,
      output: Object.freeze({
        relativePath: finalTarget.relativePath,
        overwritePolicy: "reject",
      }),
      video: metadata,
      protectedFiles: Object.freeze({
        total: plan.protectedFiles.total,
        verifiedCount: plan.protectedFiles.verifiedCount,
        reverifiedAfterRender: true,
      }),
    });
  } catch (error) {
    removeTemporaryOutput(temp.absPath);
    throw error;
  }
}

export function parseExternalPreviewArgs(argv) {
  const values = {};
  const allowed = new Set(["--project-dir", "--output", "--ffprobe"]);

  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if (flag === "--help" || flag === "-h") return { help: true };
    if (!allowed.has(flag)) throw new Error(`Unknown option: ${flag}`);
    if (Object.hasOwn(values, flag)) throw new Error(`Option was supplied more than once: ${flag}`);
    const value = argv[index + 1];
    if (typeof value !== "string" || value.startsWith("--")) {
      throw new Error(`Missing value for ${flag}`);
    }
    values[flag] = value;
    index += 1;
  }

  if (!values["--project-dir"] || !values["--output"]) {
    throw new Error("Required options: --project-dir and --output.");
  }
  if (!path.isAbsolute(values["--project-dir"])) {
    throw new Error("--project-dir must be an absolute path.");
  }
  if (values["--ffprobe"] && !path.isAbsolute(values["--ffprobe"])) {
    throw new Error("--ffprobe must be an absolute executable path.");
  }

  return {
    help: false,
    projectDir: values["--project-dir"],
    outputRelPath: values["--output"],
    ...(values["--ffprobe"] ? { ffprobeExecutable: values["--ffprobe"] } : {}),
  };
}

export async function runExternalPreviewCli(argv = process.argv.slice(2), io = {
  stdout: process.stdout,
  stderr: process.stderr,
}) {
  const usage = `Usage:
  npm run render:external:preview -- --project-dir <absolute-path> --output <workspace-relative-mp4> [--ffprobe <absolute-path>]

Example:
  npm run render:external:preview -- --project-dir "D:\\VideoProjects\\ChannelA" --output previews\\episode-01-synthetic-check.mp4

This renders only the repository's SyntheticSceneDemo. It is a synthetic preview,
not a production episode renderer. It verifies the MP4 before publishing it.
`;

  try {
    const parsed = parseExternalPreviewArgs(argv);
    if (parsed.help) {
      io.stdout.write(usage);
      return 0;
    }

    const { ffprobeExecutable, ...renderArgs } = parsed;
    const result = await renderExternalSyntheticPreview({
      ...renderArgs,
      ...(ffprobeExecutable ? {
        probe: (outputPath) => probeRenderedFile(outputPath, ffprobeExecutable),
      } : {}),
    });
    io.stdout.write(JSON.stringify(result, null, 2) + String.fromCharCode(10));
    return 0;
  } catch (error) {
    const code = typeof error?.code === "string" ? error.code : "RENDER_EXECUTION_FAILED";
    const message = redactSensitiveText(error?.message ?? "External synthetic preview failed.");
    io.stderr.write(code + ": " + message + String.fromCharCode(10));
    return 1;
  }
}
