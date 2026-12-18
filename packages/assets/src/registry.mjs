import fs from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";

import {
  assertSafeRelativePath,
  createSecurityError,
  getTemplateRoot,
  resolveSafeWorkspacePath,
  stagedWriteWorkspaceFile,
} from "../../../cli/lib/pathSandbox.mjs";
import { enforceOverwriteGuard } from "../../../cli/lib/overwriteGuard.mjs";
import {
  assertNotProtectedManifestPath,
  DEFAULT_PROTECTED_MANIFEST_REL,
  protectOriginalFile,
  streamSha256File,
} from "../../../cli/lib/protectedManifest.mjs";

export const DEFAULT_ASSET_REGISTRY_REL = "assets/registry/asset-registry.json";

const REGISTRY_SCHEMA = JSON.parse(
  fs.readFileSync(
    new URL("./schemas/asset-registry.schema.json", import.meta.url),
    "utf8",
  ),
);

const ajv = new Ajv2020({
  strict: true,
  allErrors: true,
  coerceTypes: false,
  useDefaults: false,
  removeAdditional: false,
  allowUnionTypes: false,
  validateSchema: true,
});

const validateRegistrySchema = ajv.compile(REGISTRY_SCHEMA);

function normalizeRelPosix(relPath) {
  return relPath.replaceAll("\\", "/");
}

function normalizeLookupPath(relPath) {
  const posix = normalizeRelPosix(relPath);
  return process.platform === "win32" ? posix.toLowerCase() : posix;
}

function normalizeSourceUrl(url) {
  if (typeof url !== "string" || !url.trim()) {
    return "";
  }
  return url.trim().replace(/\/+$/, "").toLowerCase();
}

export function createEmptyAssetRegistry(nowIso = new Date().toISOString()) {
  return {
    schemaVersion: 1,
    updatedAtIso: nowIso,
    assets: [],
  };
}

export function validateAssetRegistry(registry) {
  if (!validateRegistrySchema(registry)) {
    return {
      valid: false,
      errors: (validateRegistrySchema.errors ?? []).map((err) => ({
        path: err.instancePath || "/",
        message: err.message ?? "Invalid asset registry entry",
      })),
    };
  }

  const seenIds = new Set();
  const seenPaths = new Set();
  const errors = [];

  for (let i = 0; i < registry.assets.length; i += 1) {
    const asset = registry.assets[i];
    try {
      assertSafeRelativePath(asset.relativePath);
    } catch (error) {
      errors.push({
        path: `/assets/${i}/relativePath`,
        message: error.message,
      });
    }

    const idKey = asset.assetId.toLowerCase();
    if (seenIds.has(idKey)) {
      errors.push({
        path: `/assets/${i}/assetId`,
        message: `Duplicate assetId "${asset.assetId}".`,
      });
    }
    seenIds.add(idKey);

    const pathKey = normalizeLookupPath(asset.relativePath);
    if (seenPaths.has(pathKey)) {
      errors.push({
        path: `/assets/${i}/relativePath`,
        message: `Duplicate relativePath "${asset.relativePath}".`,
      });
    }
    seenPaths.add(pathKey);
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

function assertValidRegistry(registry) {
  const result = validateAssetRegistry(registry);
  if (!result.valid) {
    throw createSecurityError(
      "ASSET_REGISTRY_INVALID",
      `Asset registry failed validation: ${result.errors[0]?.message ?? "invalid schema"}`,
      { errors: result.errors },
    );
  }
}

function ensureRegistryDirectory({ projectDir, templateRoot, registryRelPath }) {
  const normalized = normalizeRelPosix(registryRelPath);
  const parent = path.posix.dirname(normalized);
  if (parent === "." || parent === "") {
    return;
  }

  let current = "";
  for (const segment of parent.split("/").filter(Boolean)) {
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
          "ASSET_REGISTRY_DIR_UNSAFE",
          `Asset registry parent "${resolved.relativePath}" must be a real directory.`,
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

export function loadAssetRegistry({
  projectDir,
  templateRoot = getTemplateRoot(),
  registryRelPath = DEFAULT_ASSET_REGISTRY_REL,
}) {
  const resolved = resolveSafeWorkspacePath({
    projectDir,
    targetPath: registryRelPath,
    templateRoot,
  });

  let stat;
  try {
    stat = fs.lstatSync(resolved.absPath);
  } catch (error) {
    if (error?.code === "ENOENT") {
      return createEmptyAssetRegistry();
    }
    throw createSecurityError(
      "ASSET_REGISTRY_READ_FAILED",
      `Unable to inspect asset registry "${resolved.relativePath}".`,
    );
  }

  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw createSecurityError(
      "ASSET_REGISTRY_UNSAFE",
      `Asset registry "${resolved.relativePath}" must be a regular file.`,
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(resolved.realPath, "utf8").replace(/^\uFEFF/, ""));
  } catch {
    throw createSecurityError(
      "ASSET_REGISTRY_INVALID_JSON",
      `Asset registry "${resolved.relativePath}" is not valid JSON.`,
    );
  }

  assertValidRegistry(parsed);
  return parsed;
}

export function saveAssetRegistry({
  projectDir,
  templateRoot = getTemplateRoot(),
  registry,
  registryRelPath = DEFAULT_ASSET_REGISTRY_REL,
  manifestRelPath = DEFAULT_PROTECTED_MANIFEST_REL,
  createBackup = true,
}) {
  assertNotProtectedManifestPath({
    projectDir,
    templateRoot,
    targetPath: registryRelPath,
    manifestRelPath,
  });

  const nextRegistry = {
    ...registry,
    schemaVersion: 1,
    updatedAtIso: new Date().toISOString(),
  };
  assertValidRegistry(nextRegistry);

  ensureRegistryDirectory({ projectDir, templateRoot, registryRelPath });

  enforceOverwriteGuard({
    projectDir,
    templateRoot,
    targetRelPath: registryRelPath,
    policy: createBackup ? "backup" : "reject",
    manifestRelPath,
  });

  const serialized = JSON.stringify(nextRegistry, null, 2) + "\n";
  stagedWriteWorkspaceFile({
    projectDir,
    targetPath: registryRelPath,
    data: serialized,
    encoding: "utf8",
    templateRoot,
  });

  return nextRegistry;
}

/**
 * Exact-file duplicate check across SHA-256 checksum, canonical sourceId, and sourceUrl.
 */
export function findDuplicateAsset({
  registry,
  sha256,
  sourceUrl,
  sourceId,
}) {
  assertValidRegistry(registry);

  const normalizedHash = typeof sha256 === "string" ? sha256.trim().toLowerCase() : "";
  const normalizedUrl = normalizeSourceUrl(sourceUrl);
  const normalizedSourceId = typeof sourceId === "string" ? sourceId.trim() : "";

  for (const asset of registry.assets) {
    if (normalizedHash && asset.sha256.toLowerCase() === normalizedHash) {
      return { duplicate: true, matchedBy: "sha256", existingAsset: asset };
    }
    if (normalizedSourceId && asset.sourceId && asset.sourceId === normalizedSourceId) {
      return { duplicate: true, matchedBy: "sourceId", existingAsset: asset };
    }
    if (normalizedUrl && asset.sourceUrl && normalizeSourceUrl(asset.sourceUrl) === normalizedUrl) {
      return { duplicate: true, matchedBy: "sourceUrl", existingAsset: asset };
    }
  }

  return { duplicate: false, matchedBy: null, existingAsset: null };
}

/**
 * Registers a local workspace media/audio asset after exact-file duplicate detection
 * and optionally locks it in `.protected-manifest.json`.
 */
export async function registerWorkspaceAsset({
  projectDir,
  templateRoot = getTemplateRoot(),
  assetId,
  relativePath,
  kind,
  license,
  sourceUrl,
  sourceId,
  attribution,
  status = "verified",
  lockOriginal = true,
  registryRelPath = DEFAULT_ASSET_REGISTRY_REL,
  manifestRelPath = DEFAULT_PROTECTED_MANIFEST_REL,
}) {
  const safePath = assertSafeRelativePath(relativePath);
  const posixRel = normalizeRelPosix(safePath);
  if (!posixRel.startsWith("assets/") && !posixRel.startsWith("voiceover/")) {
    throw createSecurityError(
      "ASSET_PATH_OUTSIDE_ASSETS_DIR",
      'Registered assets must live under the workspace "assets/" or "voiceover/" directory.',
    );
  }

  const resolved = resolveSafeWorkspacePath({
    projectDir,
    targetPath: posixRel,
    templateRoot,
  });

  let stat;
  try {
    stat = fs.lstatSync(resolved.absPath);
  } catch {
    throw createSecurityError(
      "ASSET_FILE_MISSING",
      `Asset file "${resolved.relativePath}" does not exist.`,
    );
  }
  if (stat.isSymbolicLink() || !stat.isFile() || stat.size <= 0) {
    throw createSecurityError(
      "ASSET_FILE_UNSAFE",
      `Asset file "${resolved.relativePath}" must be a non-empty regular file.`,
    );
  }

  const sha256 = await streamSha256File(resolved.realPath);
  const registry = loadAssetRegistry({
    projectDir,
    templateRoot,
    registryRelPath,
  });

  const dup = findDuplicateAsset({
    registry,
    sha256,
    sourceUrl,
    sourceId,
  });
  if (dup.duplicate) {
    throw createSecurityError(
      "DUPLICATE_ASSET_DETECTED",
      `Asset "${resolved.relativePath}" duplicates existing registered asset "${dup.existingAsset.assetId}" (matched by ${dup.matchedBy}).`,
      { matchedBy: dup.matchedBy, existingAsset: dup.existingAsset },
    );
  }

  const entry = {
    assetId,
    relativePath: resolved.relativePath,
    kind,
    sha256,
    sizeBytes: stat.size,
    license,
    status,
    registeredAtIso: new Date().toISOString(),
    ...(sourceUrl ? { sourceUrl } : {}),
    ...(sourceId ? { sourceId } : {}),
    ...(attribution ? { attribution } : {}),
  };

  const nextRegistry = saveAssetRegistry({
    projectDir,
    templateRoot,
    registry: {
      ...registry,
      assets: [...registry.assets, entry],
    },
    registryRelPath,
    manifestRelPath,
  });

  if (lockOriginal) {
    await protectOriginalFile({
      projectDir,
      templateRoot,
      fileRelPath: resolved.relativePath,
      role: kind === "audio" ? "audio-asset" : "media-asset",
      manifestRelPath,
    });
  }

  return {
    asset: entry,
    registryCount: nextRegistry.assets.length,
  };
}

/**
 * Resolves an assetId from the workspace registry and verifies its file hash & status.
 */
export async function resolveAndVerifyRegisteredAsset({
  projectDir,
  templateRoot = getTemplateRoot(),
  assetId,
  registryRelPath = DEFAULT_ASSET_REGISTRY_REL,
}) {
  const registry = loadAssetRegistry({
    projectDir,
    templateRoot,
    registryRelPath,
  });
  const entry = registry.assets.find((item) => item.assetId === assetId);
  if (!entry) {
    throw createSecurityError(
      "ASSET_NOT_REGISTERED",
      `Referenced assetId "${assetId}" was not found in "${registryRelPath}".`,
    );
  }
  if (entry.status === "blocked" || entry.status === "unverified") {
    throw createSecurityError(
      "ASSET_RIGHTS_UNVERIFIED",
      `Asset "${assetId}" has status "${entry.status}" and cannot be rendered until verified.`,
    );
  }

  const resolved = resolveSafeWorkspacePath({
    projectDir,
    targetPath: entry.relativePath,
    templateRoot,
  });

  let stat;
  try {
    stat = fs.lstatSync(resolved.absPath);
  } catch {
    throw createSecurityError(
      "ASSET_FILE_MISSING",
      `Registered asset "${assetId}" (${entry.relativePath}) does not exist.`,
    );
  }
  if (stat.isSymbolicLink() || !stat.isFile() || stat.size <= 0) {
    throw createSecurityError(
      "ASSET_FILE_UNSAFE",
      `Registered asset "${assetId}" (${entry.relativePath}) must be a non-empty regular file, not a symlink or directory.`,
    );
  }

  const actualSha256 = await streamSha256File(resolved.realPath);
  if (actualSha256.toLowerCase() !== entry.sha256.toLowerCase()) {
    throw createSecurityError(
      "ASSET_HASH_MISMATCH",
      `Registered asset "${assetId}" (${entry.relativePath}) does not match its recorded SHA-256.`,
    );
  }

  return {
    asset: entry,
    resolved,
  };
}
