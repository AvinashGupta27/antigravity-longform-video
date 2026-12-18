import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

import {
  assertSafeRelativePath,
  createSecurityError,
  getTemplateRoot,
  redactSensitiveText,
  resolveSafeWorkspacePath,
  stagedWriteWorkspaceFile,
} from "../lib/pathSandbox.mjs";
import {
  enforceOverwriteGuard,
  rollbackFromBackup,
} from "../lib/overwriteGuard.mjs";
import {
  assertNotProtectedManifestPath,
  DEFAULT_PROTECTED_MANIFEST_REL,
  protectOriginalFile,
  streamSha256File,
  verifyAllProtectedFiles,
} from "../lib/protectedManifest.mjs";
import {
  DEFAULT_PROJECT_CONFIG_REL,
  prepareRenderPreflight,
} from "../render/prepareRender.mjs";
import {
  validateProjectConfig,
  validateStyleOverride,
} from "../../packages/core/src/config/index.mjs";
import {
  buildEpisodeRenderPlan,
  validateEpisodeConfig,
} from "../../packages/core/src/episode/index.mjs";
import {
  checkThemeContrast,
  getBundledFontStylesheetPath,
  resolveTheme,
  verifyBundledFonts,
} from "../../packages/core/src/theme/index.mjs";
import {
  DEFAULT_ASSET_REGISTRY_REL,
  resolveAndVerifyRegisteredAsset,
} from "../../packages/assets/src/index.mjs";
import { inspectRenderedMedia } from "../../packages/qc/src/index.mjs";
import { startAllowlistedAssetServer } from "./assetServer.mjs";

const EPISODE_ENTRY_REL = "packages/primitives/src/episode/entry.tsx";
const EPISODE_COMPOSITION_ID = "EpisodeMaster";
const EXPECTED_REMOTION_VERSION = "4.0.550";

function normalizeRelPosix(relPath) {
  return relPath.replaceAll("\\", "/");
}

function makeReceiptRelPath(mp4RelPath, suffix) {
  const normalized = normalizeRelPosix(mp4RelPath);
  const dir = path.posix.dirname(normalized);
  const ext = path.posix.extname(normalized);
  const base = path.posix.basename(normalized, ext);
  return dir === "." ? `${base}${suffix}` : path.posix.join(dir, `${base}${suffix}`);
}

function makeTempWorkspaceRelPath(targetRelPath, tag) {
  const normalized = normalizeRelPosix(targetRelPath);
  const dir = path.posix.dirname(normalized);
  const ext = path.posix.extname(normalized);
  const base = path.posix.basename(normalized, ext);
  const name = `.${base}.${tag}-${crypto.randomUUID()}${ext}`;
  return dir === "." ? name : path.posix.join(dir, name);
}

function ensureSafeWorkspaceDirectory({ projectDir, dirRelPath, templateRoot }) {
  const normalized = normalizeRelPosix(dirRelPath);
  if (!normalized || normalized === ".") {
    return;
  }

  let current = "";
  for (const segment of normalized.split("/").filter(Boolean)) {
    current = current ? `${current}/${segment}` : segment;
    const resolved = resolveSafeWorkspacePath({
      projectDir,
      targetPath: current,
      templateRoot,
    });
    try {
      const stat = fs.lstatSync(resolved.absPath);
      if (stat.isSymbolicLink() || !stat.isDirectory()) {
        throw createSecurityError(
          "WORKSPACE_DIRECTORY_UNSAFE",
          `Directory "${resolved.relativePath}" must be a real directory, not a symlink or file.`,
        );
      }
    } catch (error) {
      if (error?.code !== "ENOENT") {
        throw error;
      }
      fs.mkdirSync(resolved.absPath);
    }
  }
}

function removeIfRegularFile(absPath) {
  try {
    const stat = fs.lstatSync(absPath);
    if (!stat.isSymbolicLink() && stat.isFile()) {
      fs.unlinkSync(absPath);
    }
  } catch (error) {
    if (error?.code !== "ENOENT") {
      // Leave unexpected filesystem entries untouched.
    }
  }
}

function readRegularWorkspaceFile({ projectDir, targetPath, templateRoot, label }) {
  const resolved = resolveSafeWorkspacePath({
    projectDir,
    targetPath,
    templateRoot,
  });

  let stat;
  try {
    stat = fs.lstatSync(resolved.absPath);
  } catch (error) {
    if (error?.code === "ENOENT") {
      throw createSecurityError(
        "WORKSPACE_FILE_MISSING",
        `Required ${label} "${resolved.relativePath}" does not exist.`,
      );
    }
    throw createSecurityError(
      "WORKSPACE_FILE_READ_FAILED",
      `Unable to inspect ${label} "${resolved.relativePath}".`,
    );
  }

  if (stat.isSymbolicLink() || !stat.isFile() || stat.size <= 0) {
    throw createSecurityError(
      "WORKSPACE_FILE_UNSAFE",
      `Required ${label} "${resolved.relativePath}" must be a non-empty regular file.`,
    );
  }

  return resolved;
}

function readWorkspaceJson({ projectDir, targetPath, templateRoot, label }) {
  const resolved = readRegularWorkspaceFile({
    projectDir,
    targetPath,
    templateRoot,
    label,
  });

  let parsed;
  try {
    const raw = fs.readFileSync(resolved.realPath, "utf8").replace(/^\uFEFF/, "");
    parsed = JSON.parse(raw);
  } catch {
    throw createSecurityError(
      "WORKSPACE_INVALID_JSON",
      `File "${resolved.relativePath}" is not valid JSON.`,
    );
  }

  return { resolved, data: parsed };
}

async function hashOptionalWorkspaceRegularFile({
  projectDir,
  targetPath,
  templateRoot,
  label,
}) {
  const resolved = resolveSafeWorkspacePath({
    projectDir,
    targetPath,
    templateRoot,
  });

  let stat;
  try {
    stat = fs.lstatSync(resolved.absPath);
  } catch (error) {
    if (error?.code === "ENOENT") {
      return null;
    }
    throw createSecurityError(
      "WORKSPACE_FILE_READ_FAILED",
      `Unable to inspect ${label} "${resolved.relativePath}".`,
    );
  }

  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw createSecurityError(
      "WORKSPACE_FILE_UNSAFE",
      `${label} "${resolved.relativePath}" must be a regular file, not a symlink or directory.`,
    );
  }

  return await streamSha256File(resolved.realPath);
}

function mediaHashesEqual(left, right) {
  if (
    !left ||
    !right ||
    typeof left !== "object" ||
    typeof right !== "object" ||
    Array.isArray(left) ||
    Array.isArray(right)
  ) {
    return false;
  }

  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();
  if (leftKeys.length !== rightKeys.length) {
    return false;
  }

  for (let i = 0; i < leftKeys.length; i += 1) {
    const key = leftKeys[i];
    if (key !== rightKeys[i]) {
      return false;
    }
    const a = left[key];
    const b = right[key];
    if (
      !a ||
      !b ||
      a.relativePath !== b.relativePath ||
      String(a.sha256).toLowerCase() !== String(b.sha256).toLowerCase()
    ) {
      return false;
    }
  }
  return true;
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
  if (packageJson.version !== EXPECTED_REMOTION_VERSION) {
    throw createSecurityError(
      "REMOTION_VERSION_MISMATCH",
      `Expected @remotion/cli ${EXPECTED_REMOTION_VERSION}, found ${packageJson.version}.`,
    );
  }

  const cliPath = path.join(path.dirname(packageJsonPath), "remotion-cli.js");
  const stat = fs.lstatSync(cliPath);
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw createSecurityError(
      "REMOTION_CLI_UNSAFE",
      "The Remotion CLI entry point is missing or not a regular file.",
    );
  }

  return cliPath;
}

function runChildProcess(command, args, { cwd, label }) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(command, args, {
        cwd,
        env: process.env,
        shell: false,
        windowsHide: true,
        stdio: ["ignore", "inherit", "inherit"],
      });
    } catch {
      reject(createSecurityError("RENDER_PROCESS_START_FAILED", `Unable to start ${label}.`));
      return;
    }

    child.once("error", () => {
      reject(createSecurityError("RENDER_PROCESS_START_FAILED", `Unable to start ${label}.`));
    });
    child.once("close", (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(
        createSecurityError(
          "RENDER_PROCESS_FAILED",
          `${label} exited unsuccessfully (code ${code ?? "none"}, signal ${signal ?? "none"}).`,
        ),
      );
    });
  });
}

async function defaultEpisodeRemotionRender({
  templateRoot,
  outputPath,
  propsPath,
  profile,
}) {
  const cliPath = resolveRemotionCli(templateRoot);
  const configPath = path.join(templateRoot, "remotion.config.ts");

  const profileArgs =
    profile === "preview"
      ? [
          "--codec=h264",
          "--crf=28",
          "--x264-preset=veryfast",
          "--image-format=jpeg",
          "--jpeg-quality=80",
        ]
      : [
          "--codec=h264",
          "--crf=18",
          "--x264-preset=medium",
          "--image-format=png",
        ];

  const args = [
    cliPath,
    "render",
    EPISODE_ENTRY_REL,
    EPISODE_COMPOSITION_ID,
    outputPath,
    ...profileArgs,
    `--props=${propsPath}`,
    "--overwrite=false",
    `--config=${configPath}`,
  ];

  await runChildProcess(process.execPath, args, {
    cwd: templateRoot,
    label: `Remotion episode ${profile} render`,
  });
}

function assertOutputRootForProfile(outputRelPath, profile) {
  const safe = assertSafeRelativePath(outputRelPath);
  const normalized = normalizeRelPosix(safe);
  const firstSegment = normalized.split("/")[0];
  if (profile === "preview" && firstSegment !== "previews") {
    throw createSecurityError(
      "RENDER_OUTPUT_LOCATION_INVALID",
      'Preview outputs must live under "previews/".',
    );
  }
  if (profile === "final" && firstSegment !== "renders" && firstSegment !== "exports") {
    throw createSecurityError(
      "RENDER_OUTPUT_LOCATION_INVALID",
      'Final outputs must live under "renders/" or "exports/".',
    );
  }
  if (path.posix.extname(normalized).toLowerCase() !== ".mp4") {
    throw createSecurityError(
      "RENDER_OUTPUT_EXTENSION_INVALID",
      "Render output must use the .mp4 extension.",
    );
  }
  return normalized;
}

async function resolveEpisodeSceneMediaAndHashes({
  projectDir,
  templateRoot,
  episode,
  registryRelPath,
}) {
  const resolvedSceneMedia = new Map();
  const mediaHashes = {};

  for (const scene of episode.scenes) {
    if (!scene.media) {
      continue;
    }
    let mediaFile;
    if (scene.media.assetId) {
      const verified = await resolveAndVerifyRegisteredAsset({
        projectDir,
        templateRoot,
        assetId: scene.media.assetId,
        registryRelPath,
      });
      mediaFile = verified.resolved;
    } else if (scene.media.path) {
      mediaFile = readRegularWorkspaceFile({
        projectDir,
        targetPath: scene.media.path,
        templateRoot,
        label: `scene "${scene.id}" media`,
      });
    }
    if (mediaFile) {
      resolvedSceneMedia.set(scene.id, mediaFile);
      mediaHashes[scene.id] = {
        relativePath: mediaFile.relativePath,
        sha256: await streamSha256File(mediaFile.realPath),
      };
    }
  }

  return { resolvedSceneMedia, mediaHashes };
}

async function prepareEpisodeWorkspaceState({
  projectDir,
  templateRoot,
  episodeRelPath,
  outputRelPath,
  overwritePolicy = "reject",
  profile,
  configRelPath = DEFAULT_PROJECT_CONFIG_REL,
  registryRelPath = DEFAULT_ASSET_REGISTRY_REL,
  manifestRelPath = DEFAULT_PROTECTED_MANIFEST_REL,
}) {
  const { resolved: configResolved, data: projectConfig } = readWorkspaceJson({
    projectDir,
    targetPath: configRelPath,
    templateRoot,
    label: "project configuration",
  });
  const configValidation = validateProjectConfig(projectConfig);
  if (!configValidation.valid) {
    throw createSecurityError(
      "RENDER_CONFIG_SCHEMA_INVALID",
      `Invalid project configuration: ${configValidation.errors[0]?.message ?? "schema failure"}`,
      { errors: configValidation.errors },
    );
  }

  let styleOverride;
  let styleOverrideSha256 = null;
  if (projectConfig.style.overrideFile) {
    const { resolved: overrideResolved, data: overrideData } = readWorkspaceJson({
      projectDir,
      targetPath: projectConfig.style.overrideFile,
      templateRoot,
      label: "style override",
    });
    const ovValidation = validateStyleOverride(overrideData);
    if (!ovValidation.valid) {
      throw createSecurityError(
        "RENDER_CONFIG_SCHEMA_INVALID",
        `Invalid style override: ${ovValidation.errors[0]?.message ?? "schema failure"}`,
        { errors: ovValidation.errors },
      );
    }
    styleOverride = overrideData;
    styleOverrideSha256 = await streamSha256File(overrideResolved.realPath);
  }

  const theme = resolveTheme(projectConfig.style.preset, styleOverride);
  const contrastReport = checkThemeContrast(theme);

  const { resolved: episodeResolved, data: episode } = readWorkspaceJson({
    projectDir,
    targetPath: episodeRelPath,
    templateRoot,
    label: "episode definition",
  });

  if (episode?.voiceover?.lockOriginal === false) {
    throw createSecurityError(
      "ORIGINAL_PROTECTION_REQUIRED",
      "Original voiceover, alignment, and asset protection cannot be disabled (voiceover.lockOriginal cannot be false).",
    );
  }

  const episodeValidation = validateEpisodeConfig(episode);
  if (!episodeValidation.valid) {
    throw createSecurityError(
      "EPISODE_SCHEMA_INVALID",
      `Invalid episode configuration: ${episodeValidation.errors[0]?.message ?? "schema failure"}`,
      { errors: episodeValidation.errors },
    );
  }

  const voiceoverResolved = readRegularWorkspaceFile({
    projectDir,
    targetPath: episode.voiceover.audioFile,
    templateRoot,
    label: "voiceover audio",
  });
  const { resolved: alignmentResolved, data: alignmentJson } = readWorkspaceJson({
    projectDir,
    targetPath: episode.voiceover.alignmentFile,
    templateRoot,
    label: "voiceover alignment",
  });

  const { resolvedSceneMedia, mediaHashes } = await resolveEpisodeSceneMediaAndHashes({
    projectDir,
    templateRoot,
    episode,
    registryRelPath,
  });

  // Always lock every voiceover, alignment, and consumed scene-media file in .protected-manifest.json.
  await protectOriginalFile({
    projectDir,
    templateRoot,
    fileRelPath: voiceoverResolved.relativePath,
    role: "voiceover",
    manifestRelPath,
  });
  await protectOriginalFile({
    projectDir,
    templateRoot,
    fileRelPath: alignmentResolved.relativePath,
    role: "alignment",
    manifestRelPath,
  });
  for (const mediaResolved of resolvedSceneMedia.values()) {
    await protectOriginalFile({
      projectDir,
      templateRoot,
      fileRelPath: mediaResolved.relativePath,
      role: "media-asset",
      manifestRelPath,
    });
  }

  const preflight = await prepareRenderPreflight({
    projectDir,
    outputRelPath,
    profile,
    configRelPath,
    overwritePolicy,
    templateRoot,
  });

  const timeline = buildEpisodeRenderPlan({
    episode,
    alignmentJson,
    fps: preflight.video.fps,
  });

  const [
    projectConfigSha256,
    assetRegistrySha256,
    episodeSha256,
    alignmentSha256,
    voiceoverSha256,
  ] = await Promise.all([
    streamSha256File(configResolved.realPath),
    hashOptionalWorkspaceRegularFile({
      projectDir,
      targetPath: registryRelPath,
      templateRoot,
      label: "asset registry",
    }),
    streamSha256File(episodeResolved.realPath),
    streamSha256File(alignmentResolved.realPath),
    streamSha256File(voiceoverResolved.realPath),
  ]);

  return {
    projectConfig,
    theme,
    contrastReport,
    video: preflight.video,
    episode,
    episodeResolved,
    voiceoverResolved,
    alignmentResolved,
    resolvedSceneMedia,
    timeline,
    hashes: {
      projectConfigSha256,
      styleOverrideSha256,
      assetRegistrySha256,
      episodeSha256,
      alignmentSha256,
      voiceoverSha256,
      mediaHashes,
    },
    protectedFiles: preflight.protectedFiles,
  };
}

async function registerBundledFontsWithServer(server, templateRoot) {
  const fontCheck = await verifyBundledFonts({
    fontRoot: path.join(templateRoot, "assets-bundled", "fonts"),
  });
  if (!fontCheck.valid) {
    return undefined;
  }

  const cssPath = getBundledFontStylesheetPath();
  const fontsDir = path.dirname(cssPath);
  for (const item of fontCheck.files) {
    const absFont = path.join(fontsDir, item.path);
    server.registerFile(`fonts/${item.path}`, absFont, "font/woff2");
  }
  return server.registerFile("fonts/fonts.css", cssPath, "text/css; charset=utf-8");
}

function validatePairDestinationsBeforeRender({
  projectDir,
  templateRoot,
  outputRelPath,
  metadataRelPath,
  overwritePolicy,
  manifestRelPath,
}) {
  if (overwritePolicy !== "reject" && overwritePolicy !== "backup") {
    throw createSecurityError(
      "RENDER_OVERWRITE_POLICY_INVALID",
      'Episode render overwrite policy must be "reject" or "backup".',
    );
  }

  for (const relPath of [outputRelPath, metadataRelPath]) {
    assertSafeRelativePath(relPath);
    assertNotProtectedManifestPath({
      projectDir,
      templateRoot,
      targetPath: relPath,
      manifestRelPath,
    });
    resolveSafeWorkspacePath({
      projectDir,
      targetPath: relPath,
      templateRoot,
    });
  }

  if (overwritePolicy === "reject") {
    enforceOverwriteGuard({
      projectDir,
      templateRoot,
      targetRelPath: outputRelPath,
      policy: "reject",
      manifestRelPath,
    });
    enforceOverwriteGuard({
      projectDir,
      templateRoot,
      targetRelPath: metadataRelPath,
      policy: "reject",
      manifestRelPath,
    });
  }
}

function publishPairTransactionally({
  projectDir,
  templateRoot,
  tempMp4,
  expectedMp4SizeBytes,
  outputRelPath,
  metadataRelPath,
  metadataData,
  overwritePolicy,
  manifestRelPath,
  publishMetadataFn,
}) {
  const mp4Guard = enforceOverwriteGuard({
    projectDir,
    templateRoot,
    targetRelPath: outputRelPath,
    policy: overwritePolicy,
    manifestRelPath,
  });
  const metaGuard = enforceOverwriteGuard({
    projectDir,
    templateRoot,
    targetRelPath: metadataRelPath,
    policy: overwritePolicy,
    manifestRelPath,
  });

  const finalTarget = resolveSafeWorkspacePath({
    projectDir,
    targetPath: outputRelPath,
    templateRoot,
  });

  let mp4Published = false;
  try {
    if (overwritePolicy === "backup") {
      try {
        fs.renameSync(tempMp4.realPath, finalTarget.absPath);
      } catch (error) {
        throw createSecurityError(
          "RENDER_PUBLISH_FAILED",
          `Failed to publish verified render "${outputRelPath}" after backup (${error?.code ?? "rename_error"}).`,
        );
      }
    } else {
      try {
        fs.linkSync(tempMp4.realPath, finalTarget.absPath);
      } catch (error) {
        throw createSecurityError(
          "RENDER_PUBLISH_FAILED",
          `Failed to publish verified render "${outputRelPath}" without risking overwrite (${error?.code ?? "link_error"}).`,
        );
      }
      fs.unlinkSync(tempMp4.realPath);
    }
    mp4Published = true;

    const publishedStat = fs.lstatSync(finalTarget.absPath);
    if (
      publishedStat.isSymbolicLink() ||
      !publishedStat.isFile() ||
      publishedStat.size !== expectedMp4SizeBytes
    ) {
      throw createSecurityError(
        "RENDER_PUBLISH_VERIFICATION_FAILED",
        "Published MP4 failed final regular-file and size verification.",
      );
    }

    if (typeof publishMetadataFn === "function") {
      publishMetadataFn({
        projectDir,
        targetPath: metadataRelPath,
        data: metadataData,
        encoding: "utf8",
        templateRoot,
      });
    } else {
      stagedWriteWorkspaceFile({
        projectDir,
        targetPath: metadataRelPath,
        data: metadataData,
        encoding: "utf8",
        templateRoot,
      });
    }

    return finalTarget;
  } catch (error) {
    if (mp4Published) {
      if (overwritePolicy === "backup" && mp4Guard?.backupDirRel) {
        try {
          rollbackFromBackup({
            projectDir,
            templateRoot,
            backupRelPath: path.posix.join(mp4Guard.backupDirRel, finalTarget.relativePath),
            targetRelPath: finalTarget.relativePath,
            expectedBackupSha256: mp4Guard.backupSha256,
            manifestRelPath,
            createPreRollbackSnapshot: false,
          });
        } catch {
          removeIfRegularFile(finalTarget.absPath);
        }
      } else {
        removeIfRegularFile(finalTarget.absPath);
      }
    }

    if (overwritePolicy === "backup" && metaGuard?.backupDirRel) {
      try {
        rollbackFromBackup({
          projectDir,
          templateRoot,
          backupRelPath: path.posix.join(metaGuard.backupDirRel, metadataRelPath),
          targetRelPath: metadataRelPath,
          expectedBackupSha256: metaGuard.backupSha256,
          manifestRelPath,
          createPreRollbackSnapshot: false,
        });
      } catch {
        // Best-effort metadata rollback
      }
    }

    throw error;
  }
}

async function executeEpisodeRender({
  projectDir,
  templateRoot,
  outputRelPath,
  metadataRelPath,
  buildMetadataPayload,
  profile,
  manifestRelPath,
  overwritePolicy,
  ffprobeExecutable,
  ffmpegExecutable,
  renderProcess,
  inspectMedia,
  publishMetadataFn,
  state,
}) {
  const normalizedOutputRel = assertOutputRootForProfile(outputRelPath, profile);

  validatePairDestinationsBeforeRender({
    projectDir,
    templateRoot,
    outputRelPath: normalizedOutputRel,
    metadataRelPath,
    overwritePolicy,
    manifestRelPath,
  });

  ensureSafeWorkspaceDirectory({
    projectDir,
    dirRelPath: path.posix.dirname(normalizedOutputRel),
    templateRoot,
  });
  ensureSafeWorkspaceDirectory({
    projectDir,
    dirRelPath: path.posix.dirname(metadataRelPath),
    templateRoot,
  });

  const tempMp4Rel = makeTempWorkspaceRelPath(normalizedOutputRel, `render-${profile}`);
  const tempPropsRel = makeTempWorkspaceRelPath(
    makeReceiptRelPath(normalizedOutputRel, ".props.json"),
    "props",
  );

  const tempMp4 = resolveSafeWorkspacePath({
    projectDir,
    targetPath: tempMp4Rel,
    templateRoot,
  });
  const tempProps = resolveSafeWorkspacePath({
    projectDir,
    targetPath: tempPropsRel,
    templateRoot,
  });

  const server = await startAllowlistedAssetServer();
  try {
    const voiceoverUrl = server.registerFile(
      `voiceover/${path.posix.basename(state.voiceoverResolved.relativePath)}`,
      state.voiceoverResolved.realPath,
    );

    const sceneMediaUrls = {};
    for (const [sceneId, mediaResolved] of state.resolvedSceneMedia.entries()) {
      sceneMediaUrls[sceneId] = server.registerFile(
        `media/${sceneId}/${path.posix.basename(mediaResolved.relativePath)}`,
        mediaResolved.realPath,
      );
    }

    const fontStylesheetUrl = await registerBundledFontsWithServer(server, templateRoot);

    const propsPayload = {
      video: state.video,
      theme: state.theme,
      timeline: state.timeline,
      voiceoverUrl,
      sceneMediaUrls,
      ...(fontStylesheetUrl ? { fontStylesheetUrl } : {}),
    };

    stagedWriteWorkspaceFile({
      projectDir,
      targetPath: tempProps.relativePath,
      data: JSON.stringify(propsPayload, null, 2),
      encoding: "utf8",
      templateRoot,
    });

    await renderProcess({
      templateRoot,
      outputPath: tempMp4.realPath,
      propsPath: tempProps.realPath,
      profile,
      props: propsPayload,
    });

    const tempStat = fs.lstatSync(tempMp4.absPath);
    if (tempStat.isSymbolicLink() || !tempStat.isFile() || tempStat.size <= 0) {
      throw createSecurityError(
        "RENDER_OUTPUT_INVALID",
        "Renderer did not produce a non-empty regular MP4 file.",
      );
    }

    const postRenderProtection = await verifyAllProtectedFiles({
      projectDir,
      templateRoot,
      manifestRelPath,
    });
    if (!postRenderProtection.ok) {
      throw createSecurityError(
        "RENDER_PROTECTED_FILES_CHANGED",
        "Protected workspace files changed or went missing during render.",
      );
    }

    const qcReport = await inspectMedia({
      filePath: tempMp4.realPath,
      expectedWidth: state.video.width,
      expectedHeight: state.video.height,
      expectedFps: state.video.fps,
      expectedDurationSeconds: state.timeline.durationSeconds,
      requireAudio: true,
      ffprobeExecutable,
      ffmpegExecutable,
    });

    const stagedMp4Sha256 = await streamSha256File(tempMp4.realPath);
    const metadataObject = buildMetadataPayload({
      outputRelPath: normalizedOutputRel,
      outputSha256: stagedMp4Sha256,
      qcReport,
    });
    const metadataData = JSON.stringify(metadataObject, null, 2) + "\n";

    const finalTarget = publishPairTransactionally({
      projectDir,
      templateRoot,
      tempMp4,
      expectedMp4SizeBytes: tempStat.size,
      outputRelPath: normalizedOutputRel,
      metadataRelPath,
      metadataData,
      overwritePolicy,
      manifestRelPath,
      publishMetadataFn,
    });

    return {
      finalTarget,
      outputSha256: stagedMp4Sha256,
      qcReport,
      postRenderProtection,
    };
  } finally {
    await server.close();
    removeIfRegularFile(tempProps.absPath);
    removeIfRegularFile(tempMp4.absPath);
  }
}

/**
 * Renders a low-cost preview MP4 (`<= 1280x720`) into external `previews/`
 * and writes an unapproved preview receipt transactionally.
 */
export async function renderEpisodePreview({
  projectDir,
  episodeRelPath,
  outputRelPath,
  configRelPath = DEFAULT_PROJECT_CONFIG_REL,
  registryRelPath = DEFAULT_ASSET_REGISTRY_REL,
  manifestRelPath = DEFAULT_PROTECTED_MANIFEST_REL,
  overwritePolicy = "reject",
  templateRoot = getTemplateRoot(),
  ffprobeExecutable,
  ffmpegExecutable,
  renderProcess = defaultEpisodeRemotionRender,
  inspectMedia = inspectRenderedMedia,
  publishMetadataFn,
}) {
  const normalizedOutputRel = assertOutputRootForProfile(outputRelPath, "preview");
  const receiptRelPath = makeReceiptRelPath(normalizedOutputRel, ".preview-receipt.json");

  const state = await prepareEpisodeWorkspaceState({
    projectDir,
    templateRoot,
    episodeRelPath,
    outputRelPath: normalizedOutputRel,
    overwritePolicy,
    profile: "preview",
    configRelPath,
    registryRelPath,
    manifestRelPath,
  });

  const { finalTarget, outputSha256, qcReport, postRenderProtection } =
    await executeEpisodeRender({
      projectDir,
      templateRoot,
      outputRelPath: normalizedOutputRel,
      metadataRelPath: receiptRelPath,
      buildMetadataPayload: ({ outputRelPath: publishedRel, outputSha256: sha, qcReport: qc }) => ({
        schemaVersion: 1,
        kind: "episode-preview-receipt",
        createdAtIso: new Date().toISOString(),
        approved: false,
        episodeId: state.episode.episodeId,
        episodeRelPath: state.episodeResolved.relativePath,
        previewRelPath: publishedRel,
        previewSha256: sha,
        hashes: state.hashes,
        video: state.video,
        timeline: {
          durationInFrames: state.timeline.durationInFrames,
          durationSeconds: state.timeline.durationSeconds,
          sceneCount: state.timeline.scenes.length,
          alignedWordCount: state.timeline.alignedWordCount,
          unalignedWordCount: state.timeline.unalignedWordCount,
        },
        contrastPass: state.contrastReport.pass,
        qcReport: qc,
      }),
      profile: "preview",
      manifestRelPath,
      overwritePolicy,
      ffprobeExecutable,
      ffmpegExecutable,
      renderProcess,
      inspectMedia,
      publishMetadataFn,
      state,
    });

  return Object.freeze({
    status: "preview_ready_for_approval",
    profile: "preview",
    episodeId: state.episode.episodeId,
    output: Object.freeze({
      relativePath: finalTarget.relativePath,
      sha256: outputSha256,
      receiptRelPath,
    }),
    qc: qcReport,
    contrastPass: state.contrastReport.pass,
    protectedFiles: Object.freeze({
      total: postRenderProtection.total,
      verifiedCount: postRenderProtection.verified.length,
    }),
  });
}

/**
 * Records explicit human approval of a verified preview MP4 after confirming
 * protected originals and every consumed workspace input remain unchanged.
 */
export async function approveEpisodePreview({
  projectDir,
  previewRelPath,
  approvedBy,
  notes = "",
  approvalRelPath,
  configRelPath = DEFAULT_PROJECT_CONFIG_REL,
  registryRelPath = DEFAULT_ASSET_REGISTRY_REL,
  manifestRelPath = DEFAULT_PROTECTED_MANIFEST_REL,
  templateRoot = getTemplateRoot(),
}) {
  if (typeof approvedBy !== "string" || approvedBy.trim().length === 0) {
    throw createSecurityError(
      "APPROVAL_REVIEWER_REQUIRED",
      "--approved-by must name the human reviewer approving the preview.",
    );
  }

  const normalizedPreviewRel = assertOutputRootForProfile(previewRelPath, "preview");
  const previewResolved = readRegularWorkspaceFile({
    projectDir,
    targetPath: normalizedPreviewRel,
    templateRoot,
    label: "preview MP4",
  });

  const receiptRelPath = makeReceiptRelPath(normalizedPreviewRel, ".preview-receipt.json");
  const { data: receipt } = readWorkspaceJson({
    projectDir,
    targetPath: receiptRelPath,
    templateRoot,
    label: "preview receipt",
  });

  if (
    receipt?.schemaVersion !== 1 ||
    receipt?.kind !== "episode-preview-receipt" ||
    !receipt?.hashes ||
    typeof receipt.hashes !== "object"
  ) {
    throw createSecurityError(
      "PREVIEW_RECEIPT_INVALID",
      "Preview receipt metadata is malformed or unsupported.",
    );
  }

  const actualPreviewSha256 = await streamSha256File(previewResolved.realPath);
  if (actualPreviewSha256.toLowerCase() !== String(receipt.previewSha256).toLowerCase()) {
    throw createSecurityError(
      "PREVIEW_HASH_MISMATCH",
      "Preview MP4 checksum no longer matches its preview receipt. Re-render preview before approving.",
    );
  }

  const protection = await verifyAllProtectedFiles({
    projectDir,
    templateRoot,
    manifestRelPath,
  });
  if (!protection.ok) {
    throw createSecurityError(
      "APPROVAL_PROTECTED_FILES_INVALID",
      "Protected workspace files failed SHA-256 verification before preview approval.",
    );
  }

  const { resolved: configResolved, data: projectConfig } = readWorkspaceJson({
    projectDir,
    targetPath: configRelPath,
    templateRoot,
    label: "project configuration",
  });
  const configValidation = validateProjectConfig(projectConfig);
  if (!configValidation.valid) {
    throw createSecurityError(
      "RENDER_CONFIG_SCHEMA_INVALID",
      "Project configuration failed validation before approval.",
    );
  }

  let currentStyleOverrideHash = null;
  if (projectConfig.style.overrideFile) {
    const overrideResolved = readRegularWorkspaceFile({
      projectDir,
      targetPath: projectConfig.style.overrideFile,
      templateRoot,
      label: "style override",
    });
    currentStyleOverrideHash = await streamSha256File(overrideResolved.realPath);
  }

  const episodeRead = readWorkspaceJson({
    projectDir,
    targetPath: receipt.episodeRelPath,
    templateRoot,
    label: "episode definition",
  });
  const episodeValidation = validateEpisodeConfig(episodeRead.data);
  if (!episodeValidation.valid) {
    throw createSecurityError(
      "EPISODE_SCHEMA_INVALID",
      "Episode configuration failed validation before approval.",
    );
  }

  const voiceoverResolved = readRegularWorkspaceFile({
    projectDir,
    targetPath: episodeRead.data.voiceover.audioFile,
    templateRoot,
    label: "voiceover audio",
  });
  const alignmentResolved = readRegularWorkspaceFile({
    projectDir,
    targetPath: episodeRead.data.voiceover.alignmentFile,
    templateRoot,
    label: "voiceover alignment",
  });

  const { mediaHashes } = await resolveEpisodeSceneMediaAndHashes({
    projectDir,
    templateRoot,
    episode: episodeRead.data,
    registryRelPath,
  });

  const [configHash, registryHash, epHash, voHash, alHash] = await Promise.all([
    streamSha256File(configResolved.realPath),
    hashOptionalWorkspaceRegularFile({
      projectDir,
      targetPath: registryRelPath,
      templateRoot,
      label: "asset registry",
    }),
    streamSha256File(episodeRead.resolved.realPath),
    streamSha256File(voiceoverResolved.realPath),
    streamSha256File(alignmentResolved.realPath),
  ]);

  if (
    configHash !== receipt.hashes.projectConfigSha256 ||
    currentStyleOverrideHash !== (receipt.hashes.styleOverrideSha256 ?? null) ||
    registryHash !== (receipt.hashes.assetRegistrySha256 ?? null) ||
    epHash !== receipt.hashes.episodeSha256 ||
    voHash !== receipt.hashes.voiceoverSha256 ||
    alHash !== receipt.hashes.alignmentSha256 ||
    !mediaHashesEqual(mediaHashes, receipt.hashes.mediaHashes)
  ) {
    throw createSecurityError(
      "APPROVAL_SOURCES_DRIFTED",
      "Episode sources, styling, registry, or media changed after the preview was rendered. Re-render the preview before approving.",
    );
  }

  const targetApprovalRel =
    approvalRelPath ?? makeReceiptRelPath(normalizedPreviewRel, ".approval.json");
  const normalizedApprovalRel = normalizeRelPosix(assertSafeRelativePath(targetApprovalRel));
  if (!normalizedApprovalRel.startsWith("previews/")) {
    throw createSecurityError(
      "APPROVAL_LOCATION_INVALID",
      'Approval records must be written under "previews/".',
    );
  }
  if (path.posix.extname(normalizedApprovalRel).toLowerCase() !== ".json") {
    throw createSecurityError(
      "APPROVAL_EXTENSION_INVALID",
      "Approval records must use the .json extension.",
    );
  }
  assertNotProtectedManifestPath({
    projectDir,
    templateRoot,
    targetPath: normalizedApprovalRel,
    manifestRelPath,
  });

  ensureSafeWorkspaceDirectory({
    projectDir,
    dirRelPath: path.posix.dirname(normalizedApprovalRel),
    templateRoot,
  });

  enforceOverwriteGuard({
    projectDir,
    templateRoot,
    targetRelPath: normalizedApprovalRel,
    policy: "reject",
    manifestRelPath,
  });

  const approvalRecord = {
    schemaVersion: 1,
    kind: "episode-human-approval",
    approved: true,
    approvedBy: approvedBy.trim(),
    approvedAtIso: new Date().toISOString(),
    notes: String(notes ?? ""),
    episodeId: receipt.episodeId,
    episodeRelPath: receipt.episodeRelPath,
    previewRelPath: receipt.previewRelPath,
    previewSha256: receipt.previewSha256,
    hashes: receipt.hashes,
  };

  stagedWriteWorkspaceFile({
    projectDir,
    targetPath: normalizedApprovalRel,
    data: JSON.stringify(approvalRecord, null, 2) + "\n",
    encoding: "utf8",
    templateRoot,
  });

  return Object.freeze({
    status: "approved",
    approvalRelPath: normalizedApprovalRel,
    previewRelPath: receipt.previewRelPath,
    episodeRelPath: receipt.episodeRelPath,
    approvedBy: approvalRecord.approvedBy,
    approvedAtIso: approvalRecord.approvedAtIso,
  });
}

/**
 * Renders the full-resolution final master MP4 into `renders/` or `exports/`
 * ONLY when explicit human approval, protected files, and CLI confirmation match current sources.
 */
export async function renderEpisodeFinal({
  projectDir,
  episodeRelPath,
  approvalRelPath,
  outputRelPath,
  confirmFinalRender = false,
  configRelPath = DEFAULT_PROJECT_CONFIG_REL,
  registryRelPath = DEFAULT_ASSET_REGISTRY_REL,
  manifestRelPath = DEFAULT_PROTECTED_MANIFEST_REL,
  overwritePolicy = "reject",
  templateRoot = getTemplateRoot(),
  ffprobeExecutable,
  ffmpegExecutable,
  renderProcess = defaultEpisodeRemotionRender,
  inspectMedia = inspectRenderedMedia,
  publishMetadataFn,
}) {
  if (confirmFinalRender !== true) {
    throw createSecurityError(
      "FINAL_CONFIRMATION_REQUIRED",
      "Final rendering requires explicit --confirm-final-render confirmation after preview approval.",
    );
  }
  if (!approvalRelPath || typeof approvalRelPath !== "string") {
    throw createSecurityError(
      "FINAL_APPROVAL_REQUIRED",
      "Final rendering requires an approved preview record (--approval previews/...approval.json).",
    );
  }

  const normalizedOutputRel = assertOutputRootForProfile(outputRelPath, "final");
  const reportRelPath = makeReceiptRelPath(normalizedOutputRel, ".render-report.json");

  const { data: approval } = readWorkspaceJson({
    projectDir,
    targetPath: approvalRelPath,
    templateRoot,
    label: "human approval record",
  });

  if (
    approval?.schemaVersion !== 1 ||
    approval?.kind !== "episode-human-approval" ||
    approval?.approved !== true ||
    typeof approval?.approvedBy !== "string" ||
    !approval.approvedBy.trim() ||
    !approval?.hashes ||
    typeof approval.hashes !== "object"
  ) {
    throw createSecurityError(
      "FINAL_APPROVAL_INVALID",
      "Approval record is invalid or has not been explicitly approved.",
    );
  }

  const state = await prepareEpisodeWorkspaceState({
    projectDir,
    templateRoot,
    episodeRelPath,
    outputRelPath: normalizedOutputRel,
    overwritePolicy,
    profile: "final",
    configRelPath,
    registryRelPath,
    manifestRelPath,
  });

  if (
    normalizeRelPosix(approval.episodeRelPath) !==
    normalizeRelPosix(state.episodeResolved.relativePath)
  ) {
    throw createSecurityError(
      "FINAL_APPROVAL_EPISODE_MISMATCH",
      "Approval record belongs to a different episode configuration.",
    );
  }

  const previewResolved = readRegularWorkspaceFile({
    projectDir,
    targetPath: approval.previewRelPath,
    templateRoot,
    label: "approved preview MP4",
  });
  const actualPreviewSha256 = await streamSha256File(previewResolved.realPath);
  if (actualPreviewSha256.toLowerCase() !== String(approval.previewSha256).toLowerCase()) {
    throw createSecurityError(
      "FINAL_APPROVAL_STALE",
      "Approved preview MP4 checksum no longer matches the approval record.",
    );
  }

  if (
    state.hashes.projectConfigSha256 !== approval.hashes.projectConfigSha256 ||
    state.hashes.styleOverrideSha256 !== (approval.hashes.styleOverrideSha256 ?? null) ||
    state.hashes.assetRegistrySha256 !== (approval.hashes.assetRegistrySha256 ?? null) ||
    state.hashes.episodeSha256 !== approval.hashes.episodeSha256 ||
    state.hashes.alignmentSha256 !== approval.hashes.alignmentSha256 ||
    state.hashes.voiceoverSha256 !== approval.hashes.voiceoverSha256 ||
    !mediaHashesEqual(state.hashes.mediaHashes, approval.hashes.mediaHashes)
  ) {
    throw createSecurityError(
      "FINAL_APPROVAL_STALE",
      "Episode sources, styling, registry, or media changed after human preview approval. Re-render and re-approve preview first.",
    );
  }

  const { finalTarget, outputSha256, qcReport, postRenderProtection } =
    await executeEpisodeRender({
      projectDir,
      templateRoot,
      outputRelPath: normalizedOutputRel,
      metadataRelPath: reportRelPath,
      buildMetadataPayload: ({ outputRelPath: publishedRel, outputSha256: sha, qcReport: qc }) => ({
        schemaVersion: 1,
        kind: "episode-final-render-report",
        renderedAtIso: new Date().toISOString(),
        episodeId: state.episode.episodeId,
        episodeRelPath: state.episodeResolved.relativePath,
        outputRelPath: publishedRel,
        outputSha256: sha,
        approvedBy: approval.approvedBy,
        approvedAtIso: approval.approvedAtIso,
        previewRelPath: approval.previewRelPath,
        previewSha256: approval.previewSha256,
        video: state.video,
        qcReport: qc,
      }),
      profile: "final",
      manifestRelPath,
      overwritePolicy,
      ffprobeExecutable,
      ffmpegExecutable,
      renderProcess,
      inspectMedia,
      publishMetadataFn,
      state,
    });

  return Object.freeze({
    status: "final_render_completed",
    profile: "final",
    episodeId: state.episode.episodeId,
    output: Object.freeze({
      relativePath: finalTarget.relativePath,
      sha256: outputSha256,
      reportRelPath,
    }),
    approvedBy: approval.approvedBy,
    qc: qcReport,
    protectedFiles: Object.freeze({
      total: postRenderProtection.total,
      verifiedCount: postRenderProtection.verified.length,
    }),
  });
}

export function formatEpisodeCliError(error) {
  const code = typeof error?.code === "string" ? error.code : "EPISODE_PIPELINE_FAILED";
  const message = redactSensitiveText(error?.message ?? "Episode command failed.");
  return `${code}: ${message}`;
}
