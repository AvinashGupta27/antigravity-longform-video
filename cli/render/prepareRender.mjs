import fs from "node:fs";
import path from "node:path";

import {
  createSecurityError,
  resolveSafeWorkspacePath,
} from "../lib/pathSandbox.mjs";
import { enforceOverwriteGuard } from "../lib/overwriteGuard.mjs";
import { verifyAllProtectedFiles } from "../lib/protectedManifest.mjs";
import {
  validateProjectConfig,
  validateStyleOverride,
} from "../../packages/core/src/config/validateConfig.mjs";

export const RENDER_PROFILES = Object.freeze(["preview", "final"]);
export const DEFAULT_PROJECT_CONFIG_REL = "project.config.json";

function readValidatedJson({
  projectDir,
  templateRoot,
  relativePath,
  validator,
  label,
}) {
  const resolved = resolveSafeWorkspacePath({
    projectDir,
    targetPath: relativePath,
    templateRoot,
  });

  let stat;
  try {
    stat = fs.lstatSync(resolved.absPath);
  } catch (error) {
    if (error?.code === "ENOENT") {
      throw createSecurityError(
        "RENDER_CONFIG_MISSING",
        `Required ${label} file "${resolved.relativePath}" does not exist.`,
      );
    }
    throw createSecurityError(
      "RENDER_CONFIG_READ_FAILED",
      `Unable to inspect required ${label} "${resolved.relativePath}".`,
    );
  }

  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw createSecurityError(
      "RENDER_CONFIG_UNSAFE",
      `Required ${label} "${resolved.relativePath}" must be a regular file, not a symlink or directory.`,
    );
  }

  let raw;
  try {
    raw = fs.readFileSync(resolved.realPath, "utf8");
  } catch {
    throw createSecurityError(
      "RENDER_CONFIG_READ_FAILED",
      `Unable to read required ${label} "${resolved.relativePath}".`,
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(raw.replace(/^\uFEFF/, ""));
  } catch {
    throw createSecurityError(
      "RENDER_CONFIG_INVALID_JSON",
      `Required ${label} "${resolved.relativePath}" is not valid JSON.`,
    );
  }

  const validation = validator(parsed);
  if (!validation.valid) {
    throw createSecurityError(
      "RENDER_CONFIG_SCHEMA_INVALID",
      `Required ${label} "${resolved.relativePath}" failed schema validation.`,
      { errors: validation.errors },
    );
  }

  return parsed;
}

function resolveProfileDimensions(video, profile) {
  if (profile === "final") {
    return {
      width: video.width,
      height: video.height,
      fps: video.fps,
      scale: 1,
    };
  }

  const scale = Math.min(1, 1280 / video.width, 720 / video.height);
  const evenDimension = (value) => Math.max(2, Math.floor((value * scale) / 2) * 2);

  return {
    width: evenDimension(video.width),
    height: evenDimension(video.height),
    fps: video.fps,
    scale,
  };
}

function assertOutputLocation(outputRelPath, profile) {
  if (typeof outputRelPath !== "string" || !outputRelPath.trim()) {
    throw createSecurityError(
      "RENDER_OUTPUT_REQUIRED",
      "A workspace-relative MP4 output path is required.",
    );
  }

  const normalized = outputRelPath.replaceAll("\\", "/");
  const segments = normalized.split("/");
  const allowedRoots =
    profile === "preview" ? new Set(["previews"]) : new Set(["renders", "exports"]);

  if (!allowedRoots.has(segments[0])) {
    throw createSecurityError(
      "RENDER_OUTPUT_LOCATION_INVALID",
      profile === "preview"
        ? 'Preview output must be under the workspace "previews/" directory.'
        : 'Final output must be under the workspace "renders/" or "exports/" directory.',
    );
  }

  if (path.posix.extname(normalized).toLowerCase() !== ".mp4") {
    throw createSecurityError(
      "RENDER_OUTPUT_EXTENSION_INVALID",
      "The render output must use the .mp4 extension.",
    );
  }
}

/**
 * Validates an external workspace and prepares a non-writing render preflight.
 *
 * This function deliberately does not create directories, write files, or invoke
 * Remotion. It proves the requested output path is safe and unused before a
 * later renderer is allowed to start.
 */
export async function prepareRenderPreflight({
  projectDir,
  outputRelPath,
  profile,
  configRelPath = DEFAULT_PROJECT_CONFIG_REL,
  overwritePolicy = "reject",
  templateRoot,
}) {
  if (!RENDER_PROFILES.includes(profile)) {
    throw createSecurityError(
      "RENDER_PROFILE_INVALID",
      'Render profile must be either "preview" or "final".',
    );
  }
  if (overwritePolicy !== "reject" && overwritePolicy !== "backup") {
    throw createSecurityError(
      "RENDER_OVERWRITE_POLICY_INVALID",
      'Render overwrite policy must be either "reject" or "backup".',
    );
  }

  const projectConfig = readValidatedJson({
    projectDir,
    templateRoot,
    relativePath: configRelPath,
    validator: validateProjectConfig,
    label: "project configuration",
  });

  let styleOverrideLoaded = false;
  if (projectConfig.style.overrideFile) {
    readValidatedJson({
      projectDir,
      templateRoot,
      relativePath: projectConfig.style.overrideFile,
      validator: validateStyleOverride,
      label: "style override",
    });
    styleOverrideLoaded = true;
  }

  const protection = await verifyAllProtectedFiles({
    projectDir,
    templateRoot,
  });
  if (!protection.ok) {
    throw createSecurityError(
      "RENDER_PROTECTED_FILES_INVALID",
      "Render preflight stopped because protected workspace files are missing or have changed.",
      {
        total: protection.total,
        verifiedCount: protection.verified.length,
        missing: protection.missing,
        mismatches: protection.mismatches.map((item) => ({
          relativePath: item.relativePath,
          reason: item.reason ?? "SHA256_MISMATCH",
        })),
      },
    );
  }

  assertOutputLocation(outputRelPath, profile);

  // Resolve through the shared sandbox before applying the default reject policy.
  // This detects traversal and symlink/junction escapes without creating anything.
  const output = resolveSafeWorkspacePath({
    projectDir,
    targetPath: outputRelPath,
    templateRoot,
  });

  if (overwritePolicy === "reject") {
    enforceOverwriteGuard({
      projectDir,
      templateRoot,
      targetRelPath: output.relativePath,
      policy: "reject",
    });
  } else {
    enforceOverwriteGuard({
      projectDir,
      templateRoot,
      targetRelPath: output.relativePath,
      policy: "skip-if-fresh",
    });
  }

  const dimensions = resolveProfileDimensions(projectConfig.video, profile);

  return Object.freeze({
    status: "ready",
    writesPerformed: false,
    renderStarted: false,
    profile,
    project: Object.freeze({
      name: projectConfig.project.name,
      configPath: configRelPath,
      styleOverrideLoaded,
    }),
    video: Object.freeze(dimensions),
    output: Object.freeze({
      relativePath: output.relativePath,
      overwritePolicy,
    }),
    protectedFiles: Object.freeze({
      total: protection.total,
      verifiedCount: protection.verified.length,
    }),
  });
}
