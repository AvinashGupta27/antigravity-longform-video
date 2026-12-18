import crypto from "node:crypto";
import fs from "node:fs";
import {
  assertSafeRelativePath,
  createSecurityError,
  normalizePathForCompare,
  resolveSafeWorkspacePath,
  stagedWriteWorkspaceFile,
} from "./pathSandbox.mjs";

export const PROTECTED_MANIFEST_SCHEMA_VERSION = "1.0.0";
export const DEFAULT_PROTECTED_MANIFEST_REL = ".protected-manifest.json";

const SHA256_HEX_RE = /^[0-9a-fA-F]{64}$/;

function isPlainObject(val) {
  return Boolean(val) && typeof val === "object" && !Array.isArray(val);
}

function normalizeRelPosix(relPath) {
  return assertSafeRelativePath(relPath).split(/[\\/]+/).join("/");
}

function normalizeEntryLookupKey(relPosix) {
  return process.platform === "win32" ? relPosix.toLowerCase() : relPosix;
}

/**
 * Computes a lowercase hex SHA-256 checksum for a file via streaming I/O.
 */
export function streamSha256File(absPath) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(absPath)) {
      reject(
        createSecurityError(
          "PROTECTED_FILE_MISSING",
          "Cannot compute SHA-256 for missing file.",
        ),
      );
      return;
    }
    const lst = fs.lstatSync(absPath);
    if (lst.isSymbolicLink()) {
      reject(
        createSecurityError(
          "SYMLINK_TARGET_FORBIDDEN",
          "Refused to hash symlink target directly.",
        ),
      );
      return;
    }
    if (!lst.isFile()) {
      reject(
        createSecurityError(
          "PROTECTED_NOT_A_FILE",
          "Protected target is not a regular file.",
        ),
      );
      return;
    }

    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(absPath);
    stream.on("error", (err) =>
      reject(
        createSecurityError(
          "HASH_READ_ERROR",
          `Failed reading file for SHA-256: ${err?.code ?? "READ_ERROR"}`,
        ),
      ),
    );
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

/**
 * Creates an empty protected-files manifest object.
 */
export function createEmptyProtectedManifest(nowIso = new Date().toISOString()) {
  return {
    schemaVersion: PROTECTED_MANIFEST_SCHEMA_VERSION,
    updatedAtIso: nowIso,
    entries: {},
  };
}

/**
 * Strictly validates a parsed protected manifest object.
 * Fails closed on null, arrays, unsupported schema versions, invalid SHA-256,
 * unsafe relative paths, duplicate normalized paths, or missing typed fields.
 */
export function validateProtectedManifestSchema(manifest, contextLabel = DEFAULT_PROTECTED_MANIFEST_REL) {
  if (!isPlainObject(manifest)) {
    throw createSecurityError(
      "INVALID_PROTECTED_MANIFEST",
      `Protected manifest "${contextLabel}" must be a plain JSON object.`,
    );
  }

  if (
    typeof manifest.schemaVersion !== "string" ||
    manifest.schemaVersion !== PROTECTED_MANIFEST_SCHEMA_VERSION
  ) {
    throw createSecurityError(
      "UNSUPPORTED_MANIFEST_SCHEMA",
      `Unsupported protected manifest schemaVersion "${String(manifest.schemaVersion)}". Expected "${PROTECTED_MANIFEST_SCHEMA_VERSION}".`,
    );
  }

  if (
    typeof manifest.updatedAtIso !== "string" ||
    Number.isNaN(Date.parse(manifest.updatedAtIso))
  ) {
    throw createSecurityError(
      "INVALID_PROTECTED_MANIFEST",
      `Protected manifest "${contextLabel}" has missing or invalid updatedAtIso.`,
    );
  }

  if (!isPlainObject(manifest.entries)) {
    throw createSecurityError(
      "INVALID_PROTECTED_MANIFEST",
      `Protected manifest "${contextLabel}" must define "entries" as a non-null plain object.`,
    );
  }

  const seenNormalizedKeys = new Set();

  for (const [entryKey, entry] of Object.entries(manifest.entries)) {
    if (!isPlainObject(entry)) {
      throw createSecurityError(
        "INVALID_PROTECTED_MANIFEST",
        `Manifest entry "${entryKey}" must be a plain object.`,
      );
    }

    const normKey = normalizeRelPosix(entryKey);
    if (typeof entry.relativePath !== "string" || entry.relativePath.trim().length === 0) {
      throw createSecurityError(
        "INVALID_PROTECTED_MANIFEST",
        `Manifest entry "${entryKey}" is missing a valid relativePath.`,
      );
    }
    const normEntryRel = normalizeRelPosix(entry.relativePath);
    const lookupKey = normalizeEntryLookupKey(normKey);
    const lookupEntryRel = normalizeEntryLookupKey(normEntryRel);

    if (lookupKey !== lookupEntryRel) {
      throw createSecurityError(
        "INVALID_PROTECTED_MANIFEST",
        `Manifest entry key "${entryKey}" does not match entry.relativePath "${entry.relativePath}".`,
      );
    }

    if (seenNormalizedKeys.has(lookupEntryRel)) {
      throw createSecurityError(
        "DUPLICATE_PROTECTED_PATH",
        `Duplicate or conflicting normalized path in protected manifest: "${normEntryRel}".`,
      );
    }
    seenNormalizedKeys.add(lookupEntryRel);

    if (typeof entry.role !== "string" || entry.role.trim().length === 0) {
      throw createSecurityError(
        "INVALID_PROTECTED_MANIFEST",
        `Manifest entry "${normEntryRel}" is missing a non-empty role.`,
      );
    }

    if (typeof entry.sha256 !== "string" || !SHA256_HEX_RE.test(entry.sha256)) {
      throw createSecurityError(
        "INVALID_SHA256",
        `Manifest entry "${normEntryRel}" has an invalid SHA-256 checksum.`,
      );
    }

    if (
      typeof entry.sizeBytes !== "number" ||
      !Number.isInteger(entry.sizeBytes) ||
      entry.sizeBytes < 0
    ) {
      throw createSecurityError(
        "INVALID_PROTECTED_MANIFEST",
        `Manifest entry "${normEntryRel}" has invalid sizeBytes.`,
      );
    }

    if (typeof entry.immutable !== "boolean") {
      throw createSecurityError(
        "INVALID_PROTECTED_MANIFEST",
        `Manifest entry "${normEntryRel}" must have a boolean "immutable" field.`,
      );
    }

    if (
      typeof entry.lockedAtIso !== "string" ||
      Number.isNaN(Date.parse(entry.lockedAtIso))
    ) {
      throw createSecurityError(
        "INVALID_PROTECTED_MANIFEST",
        `Manifest entry "${normEntryRel}" has missing or invalid lockedAtIso.`,
      );
    }

    if (
      entry.protectionClass !== undefined &&
      entry.protectionClass !== "immutable-original"
    ) {
      throw createSecurityError(
        "INVALID_PROTECTED_MANIFEST",
        `Manifest entry "${normEntryRel}" has unsupported protectionClass.`,
      );
    }
  }

  return manifest;
}

function findManifestEntryByNormalizedPath(manifest, relativePath) {
  const lookup = normalizeEntryLookupKey(normalizeRelPosix(relativePath));
  for (const entry of Object.values(manifest.entries)) {
    if (normalizeEntryLookupKey(normalizeRelPosix(entry.relativePath)) === lookup) {
      return entry;
    }
  }
  return null;
}

/**
 * Ensures `targetPath` does not resolve (directly, by alias, case-insensitively,
 * or via symlink/junction) to the configured protected manifest file itself.
 */
export function assertNotProtectedManifestPath({
  projectDir,
  templateRoot,
  targetPath,
  manifestRelPath = DEFAULT_PROTECTED_MANIFEST_REL,
}) {
  const manifestResolved = resolveSafeWorkspacePath({
    projectDir,
    targetPath: manifestRelPath,
    templateRoot,
  });
  const targetResolved = resolveSafeWorkspacePath({
    projectDir,
    targetPath,
    templateRoot,
  });

  const manifestPaths = [
    normalizePathForCompare(manifestResolved.absPath),
    normalizePathForCompare(manifestResolved.realPath),
  ];
  const targetPaths = [
    normalizePathForCompare(targetResolved.absPath),
    normalizePathForCompare(targetResolved.realPath),
  ];

  for (const t of targetPaths) {
    if (manifestPaths.includes(t)) {
      throw createSecurityError(
        "PROTECTED_MANIFEST_WRITE_BLOCKED",
        `Refused generic write or rollback targeting protected manifest "${manifestResolved.relativePath}".`,
        { relativePath: targetResolved.relativePath },
      );
    }
  }

  return { targetResolved, manifestResolved };
}

/**
 * Loads and strictly validates the protected-files manifest from inside `projectDir`.
 * Returns an empty manifest ONLY when the manifest file does not yet exist on disk;
 * existing corrupt, empty, or malformed manifests always fail closed.
 */
export function loadProtectedManifest({
  projectDir,
  templateRoot,
  manifestRelPath = DEFAULT_PROTECTED_MANIFEST_REL,
}) {
  const resolved = resolveSafeWorkspacePath({
    projectDir,
    targetPath: manifestRelPath,
    templateRoot,
  });

  if (!fs.existsSync(resolved.absPath) && !fs.existsSync(resolved.realPath)) {
    return createEmptyProtectedManifest();
  }

  const lst = fs.lstatSync(resolved.absPath);
  if (lst.isSymbolicLink() || !lst.isFile()) {
    throw createSecurityError(
      "UNSAFE_PROTECTED_MANIFEST",
      `Protected manifest "${resolved.relativePath}" must be a regular file, not a symlink or directory.`,
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(resolved.realPath, "utf8"));
  } catch (err) {
    throw createSecurityError(
      "CORRUPT_PROTECTED_MANIFEST",
      `Failed to parse protected manifest "${resolved.relativePath}": ${err?.message ?? "SYNTAX_ERROR"}`,
    );
  }

  return validateProtectedManifestSchema(parsed, resolved.relativePath);
}

/**
 * Failure-safe atomic writer for the protected-files manifest inside `projectDir`.
 * Uses exclusive temporary file creation, fsync, pre-rename hash verification,
 * atomic rename, and try/finally cleanup without exposing absolute host paths.
 */
export function saveProtectedManifest({
  projectDir,
  templateRoot,
  manifest,
  manifestRelPath = DEFAULT_PROTECTED_MANIFEST_REL,
  _fs = fs,
}) {
  const resolved = resolveSafeWorkspacePath({
    projectDir,
    targetPath: manifestRelPath,
    templateRoot,
  });

  const payload = {
    schemaVersion: manifest?.schemaVersion ?? PROTECTED_MANIFEST_SCHEMA_VERSION,
    updatedAtIso: new Date().toISOString(),
    entries: manifest?.entries,
  };

  validateProtectedManifestSchema(payload, resolved.relativePath);

  const written = stagedWriteWorkspaceFile({
    projectDir,
    targetPath: resolved.relativePath,
    data: JSON.stringify(payload, null, 2) + "\n",
    encoding: "utf8",
    templateRoot,
    _fs,
  });

  return written.realPath;
}

/**
 * Locks an original voiceover or verified asset by recording its SHA-256 hash.
 * Refuses to silently re-lock an already protected path if its hash has changed,
 * and rejects locking the protected manifest itself.
 */
export async function protectOriginalFile({
  projectDir,
  templateRoot,
  fileRelPath,
  role = "voiceover",
  manifestRelPath = DEFAULT_PROTECTED_MANIFEST_REL,
}) {
  const { targetResolved: target } = assertNotProtectedManifestPath({
    projectDir,
    templateRoot,
    targetPath: fileRelPath,
    manifestRelPath,
  });

  if (typeof role !== "string" || role.trim().length === 0) {
    throw createSecurityError(
      "INVALID_PROTECTED_ROLE",
      "Protected file role must be a non-empty string.",
    );
  }

  const sha256 = await streamSha256File(target.realPath);
  const sizeBytes = fs.statSync(target.realPath).size;
  const manifest = loadProtectedManifest({
    projectDir,
    templateRoot,
    manifestRelPath,
  });

  const existing = findManifestEntryByNormalizedPath(manifest, target.relativePath);
  if (existing && existing.sha256.toLowerCase() !== sha256.toLowerCase()) {
    throw createSecurityError(
      "PROTECTED_HASH_CONFLICT",
      `Protected file "${target.relativePath}" already has a different locked SHA-256. Refusing to overwrite lock.`,
      { relativePath: target.relativePath, expectedSha256: existing.sha256, actualSha256: sha256 },
    );
  }

  if (existing) {
    return existing;
  }

  const record = {
    relativePath: target.relativePath,
    role: role.trim(),
    protectionClass: "immutable-original",
    sha256,
    sizeBytes,
    immutable: true,
    lockedAtIso: new Date().toISOString(),
  };

  manifest.entries[target.relativePath] = record;
  saveProtectedManifest({
    projectDir,
    templateRoot,
    manifest,
    manifestRelPath,
  });

  return record;
}

/**
 * Verifies a single protected file against its locked SHA-256 checksum.
 */
export async function verifyProtectedFile({
  projectDir,
  templateRoot,
  fileRelPath,
  manifestRelPath = DEFAULT_PROTECTED_MANIFEST_REL,
}) {
  const target = resolveSafeWorkspacePath({
    projectDir,
    targetPath: fileRelPath,
    templateRoot,
  });

  const manifest = loadProtectedManifest({
    projectDir,
    templateRoot,
    manifestRelPath,
  });

  const entry = findManifestEntryByNormalizedPath(manifest, target.relativePath);
  if (!entry) {
    throw createSecurityError(
      "UNREGISTERED_PROTECTED_FILE",
      `File "${target.relativePath}" is not registered in protected manifest.`,
    );
  }

  if (!fs.existsSync(target.absPath) || !fs.existsSync(target.realPath)) {
    throw createSecurityError(
      "PROTECTED_FILE_MISSING",
      `Protected original file is missing: "${target.relativePath}"`,
    );
  }

  const lst = fs.lstatSync(target.absPath);
  if (lst.isSymbolicLink() || !lst.isFile()) {
    throw createSecurityError(
      "SYMLINK_TARGET_FORBIDDEN",
      `Protected file "${target.relativePath}" is not a regular file.`,
    );
  }

  const actualSha256 = await streamSha256File(target.realPath);
  if (actualSha256.toLowerCase() !== entry.sha256.toLowerCase()) {
    throw createSecurityError(
      "PROTECTED_INTEGRITY_MISMATCH",
      `Integrity mismatch for protected file "${target.relativePath}".`,
      {
        relativePath: target.relativePath,
        expectedSha256: entry.sha256,
        actualSha256,
      },
    );
  }

  return {
    ok: true,
    relativePath: target.relativePath,
    sha256: actualSha256,
    role: entry.role,
  };
}

/**
 * Verifies all entries in `.protected-manifest.json` without throwing on the first mismatch.
 * Still fails closed if the manifest itself is malformed or tampered.
 */
export async function verifyAllProtectedFiles({
  projectDir,
  templateRoot,
  manifestRelPath = DEFAULT_PROTECTED_MANIFEST_REL,
}) {
  const manifest = loadProtectedManifest({
    projectDir,
    templateRoot,
    manifestRelPath,
  });

  const entries = Object.values(manifest.entries);
  const verified = [];
  const mismatches = [];
  const missing = [];

  for (const entry of entries) {
    const resolved = resolveSafeWorkspacePath({
      projectDir,
      targetPath: entry.relativePath,
      templateRoot,
    });
    if (!fs.existsSync(resolved.absPath) || !fs.existsSync(resolved.realPath)) {
      missing.push(entry.relativePath);
      continue;
    }
    const lst = fs.lstatSync(resolved.absPath);
    if (lst.isSymbolicLink() || !lst.isFile()) {
      mismatches.push({
        relativePath: entry.relativePath,
        expectedSha256: entry.sha256,
        actualSha256: null,
        reason: "UNSAFE_NON_REGULAR_FILE",
      });
      continue;
    }
    const actualSha256 = await streamSha256File(resolved.realPath);
    if (actualSha256.toLowerCase() !== entry.sha256.toLowerCase()) {
      mismatches.push({
        relativePath: entry.relativePath,
        expectedSha256: entry.sha256,
        actualSha256,
      });
    } else {
      verified.push(entry.relativePath);
    }
  }

  return {
    ok: mismatches.length === 0 && missing.length === 0,
    total: entries.length,
    verified,
    mismatches,
    missing,
  };
}

/**
 * Blocks generic writes targeting:
 * 1) The protected manifest file itself (directly, by alias, or via symlink/junction)
 * 2) Any file registered in the protected manifest — failing closed even if `immutable`
 *    in JSON was tampered to `false`.
 */
export function assertWritableNotProtected({
  projectDir,
  templateRoot,
  targetPath,
  manifestRelPath = DEFAULT_PROTECTED_MANIFEST_REL,
}) {
  const { targetResolved } = assertNotProtectedManifestPath({
    projectDir,
    templateRoot,
    targetPath,
    manifestRelPath,
  });

  const manifest = loadProtectedManifest({
    projectDir,
    templateRoot,
    manifestRelPath,
  });

  const entry = findManifestEntryByNormalizedPath(
    manifest,
    targetResolved.relativePath,
  );
  if (entry) {
    throw createSecurityError(
      "PROTECTED_FILE_WRITE_BLOCKED",
      `Refused write/overwrite to manifest-protected original "${targetResolved.relativePath}" (role=${entry.role}).`,
      { relativePath: targetResolved.relativePath, sha256: entry.sha256 },
    );
  }

  return targetResolved;
}

/**
 * Runs an async operation while verifying protected file hashes both before and after execution.
 */
export async function withProtectedFileIntegrity(
  { projectDir, templateRoot, manifestRelPath = DEFAULT_PROTECTED_MANIFEST_REL },
  operationFn,
) {
  const before = await verifyAllProtectedFiles({
    projectDir,
    templateRoot,
    manifestRelPath,
  });
  if (!before.ok) {
    throw createSecurityError(
      "PRE_OP_INTEGRITY_FAILED",
      `Pre-operation protected hash verification failed (mismatches=${before.mismatches.length}, missing=${before.missing.length}).`,
      before,
    );
  }

  const result = await operationFn();

  const after = await verifyAllProtectedFiles({
    projectDir,
    templateRoot,
    manifestRelPath,
  });
  if (!after.ok) {
    throw createSecurityError(
      "POST_OP_INTEGRITY_FAILED",
      `Post-operation protected hash verification failed (mismatches=${after.mismatches.length}, missing=${after.missing.length}).`,
      after,
    );
  }

  return { result, verifiedCount: after.verified.length };
}
