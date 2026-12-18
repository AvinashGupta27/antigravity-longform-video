import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  createSecurityError,
  resolveSafeWorkspacePath,
  sha256RegularFileSync,
  stagedWriteWorkspaceFile,
} from "./pathSandbox.mjs";
import {
  assertNotProtectedManifestPath,
  assertWritableNotProtected,
  DEFAULT_PROTECTED_MANIFEST_REL,
} from "./protectedManifest.mjs";

export const VALID_OVERWRITE_POLICIES = new Set([
  "reject",
  "skip-if-fresh",
  "backup",
  "overwrite",
]);

/**
 * Validates and normalizes overwrite policy, defaulting strictly to `"reject"`.
 */
export function normalizeOverwritePolicy(policy = "reject") {
  if (!VALID_OVERWRITE_POLICIES.has(policy)) {
    throw createSecurityError(
      "INVALID_OVERWRITE_POLICY",
      `Invalid overwrite policy "${String(policy)}". Allowed: reject, skip-if-fresh, backup, overwrite.`,
    );
  }
  return policy;
}

function formatBackupTimestamp(date = new Date()) {
  const pad = (n, len = 2) => String(n).padStart(len, "0");
  return [
    date.getUTCFullYear(),
    pad(date.getUTCMonth() + 1),
    pad(date.getUTCDate()),
    "-",
    pad(date.getUTCHours()),
    pad(date.getUTCMinutes()),
    pad(date.getUTCSeconds()),
    "-",
    pad(date.getUTCMilliseconds(), 3),
  ].join("");
}

function assertRegularFileNotSymlinkOrDir(resolvedPath, label, fsImpl = fs) {
  for (const candidate of [resolvedPath.absPath, resolvedPath.realPath]) {
    let lst = null;
    try {
      lst = fsImpl.lstatSync(candidate);
    } catch (err) {
      if (err && err.code === "ENOENT") {
        continue;
      }
      throw createSecurityError(
        "FILE_INSPECT_FAILED",
        `Unable to inspect ${label} "${resolvedPath.relativePath}": ${err?.code ?? "STAT_ERROR"}`,
      );
    }
    if (lst.isSymbolicLink()) {
      throw createSecurityError(
        "SYMLINK_TARGET_FORBIDDEN",
        `Refused ${label} symlink "${resolvedPath.relativePath}".`,
      );
    }
    if (lst.isDirectory()) {
      throw createSecurityError(
        "DIRECTORY_TARGET_UNSUPPORTED",
        `Directory ${label} "${resolvedPath.relativePath}" is not supported; only regular files are permitted.`,
      );
    }
    if (!lst.isFile()) {
      throw createSecurityError(
        "NOT_A_REGULAR_FILE",
        `${label} "${resolvedPath.relativePath}" is not a regular file.`,
      );
    }
  }
}

function readRegularFileNoFollowSync(absPath, label, fsImpl = fs) {
  const noFollowFlag = fsImpl.constants?.O_NOFOLLOW ?? 0;
  const openFlags = (fsImpl.constants?.O_RDONLY ?? 0) | noFollowFlag;
  const fd = fsImpl.openSync(absPath, openFlags);
  try {
    const stat = fsImpl.fstatSync(fd);
    if (!stat.isFile()) {
      throw createSecurityError(
        "NOT_A_REGULAR_FILE",
        `${label} is not a regular file.`,
      );
    }
    const chunks = [];
    const buf = Buffer.allocUnsafe(64 * 1024);
    let bytesRead = 0;
    do {
      bytesRead = fsImpl.readSync(fd, buf, 0, buf.length, null);
      if (bytesRead > 0) {
        chunks.push(Buffer.from(buf.subarray(0, bytesRead)));
      }
    } while (bytesRead > 0);
    return Buffer.concat(chunks);
  } finally {
    fsImpl.closeSync(fd);
  }
}

function createVerifiedFileBackup({
  projectDir,
  templateRoot,
  sourceResolved,
  backupRootRel,
  suffixTag = "",
  manifestRelPath,
  _fs = fs,
}) {
  assertRegularFileNotSymlinkOrDir(sourceResolved, "backup source", _fs);

  const uniqueDir = suffixTag
    ? `${formatBackupTimestamp()}-${crypto.randomUUID()}-${suffixTag}`
    : `${formatBackupTimestamp()}-${crypto.randomUUID()}`;

  const safeBackupRoot = resolveSafeWorkspacePath({
    projectDir,
    targetPath: backupRootRel,
    templateRoot,
  });

  const candidateBackupRel = path.posix.join(
    safeBackupRoot.relativePath,
    uniqueDir,
    sourceResolved.relativePath,
  );

  assertNotProtectedManifestPath({
    projectDir,
    templateRoot,
    targetPath: candidateBackupRel,
    manifestRelPath,
  });

  const preCopyHash = sha256RegularFileSync(sourceResolved.realPath, _fs);
  const sourceBytes = readRegularFileNoFollowSync(
    sourceResolved.realPath,
    sourceResolved.relativePath,
    _fs,
  );
  const bufferHash = crypto.createHash("sha256").update(sourceBytes).digest("hex");
  if (bufferHash !== preCopyHash) {
    throw createSecurityError(
      "BACKUP_VERIFICATION_FAILED",
      `Source file "${sourceResolved.relativePath}" changed while reading for backup.`,
    );
  }

  const written = stagedWriteWorkspaceFile({
    projectDir,
    targetPath: candidateBackupRel,
    data: sourceBytes,
    templateRoot,
    _fs,
  });

  try {
    const backupHash = sha256RegularFileSync(written.realPath, _fs);
    if (backupHash !== preCopyHash) {
      throw createSecurityError(
        "BACKUP_VERIFICATION_FAILED",
        `Backup SHA-256 verification failed for "${sourceResolved.relativePath}".`,
      );
    }

    const postSourceHash = sha256RegularFileSync(sourceResolved.realPath, _fs);
    if (postSourceHash !== preCopyHash) {
      throw createSecurityError(
        "BACKUP_VERIFICATION_FAILED",
        `Source file "${sourceResolved.relativePath}" changed during backup copy.`,
      );
    }

    return {
      backupAbs: written.realPath,
      backupRelPath: written.relativePath,
      backupSha256: backupHash,
    };
  } catch (err) {
    try {
      if (_fs.existsSync(written.realPath)) {
        _fs.unlinkSync(written.realPath);
      }
    } catch {
      // Ignore cleanup error
    }
    throw err;
  }
}

/**
 * Enforces non-destructive write rules inside an external user workspace:
 * - Rejects paths escaping `projectDir` or inside `templateRoot`
 * - Rejects writes targeting `.protected-manifest.json` or any manifest-protected original
 * - Rejects symlink or directory targets (regular files only)
 * - Defaults to `"reject"` when the target already exists
 * - Creates collision-resistant, SHA-256-verified backups before permitting `"backup"` overwrites
 */
export function enforceOverwriteGuard({
  projectDir,
  templateRoot,
  targetRelPath,
  policy = "reject",
  isFreshAndValid = false,
  backupRootRel = "backups",
  manifestRelPath = DEFAULT_PROTECTED_MANIFEST_REL,
  dryRun = false,
  _fs = fs,
}) {
  const activePolicy = normalizeOverwritePolicy(policy);

  // 1. Sandbox path, protect manifest itself, and block writes to protected originals
  const target = assertWritableNotProtected({
    projectDir,
    templateRoot,
    targetPath: targetRelPath,
    manifestRelPath,
  });

  const existsLiteral = _fs.existsSync(target.absPath);
  const existsReal = _fs.existsSync(target.realPath);
  if (!existsLiteral && !existsReal) {
    return {
      action: "proceed",
      exists: false,
      targetAbs: target.realPath,
      targetRelPath: target.relativePath,
      backupAbs: null,
      backupRelPath: null,
      backupSha256: null,
    };
  }

  assertRegularFileNotSymlinkOrDir(target, "target", _fs);

  if (activePolicy === "reject") {
    throw createSecurityError(
      "OVERWRITE_REJECTED",
      `Refusing to silently overwrite existing file "${target.relativePath}". Specify policy "backup" or "skip-if-fresh".`,
      { targetRelPath: target.relativePath },
    );
  }

  if (activePolicy === "skip-if-fresh") {
    if (isFreshAndValid) {
      return {
        action: "skip",
        exists: true,
        targetAbs: target.realPath,
        targetRelPath: target.relativePath,
        backupAbs: null,
        backupRelPath: null,
        backupSha256: null,
      };
    }
    throw createSecurityError(
      "OVERWRITE_STALE_REJECTED",
      `Existing target "${target.relativePath}" is stale under "skip-if-fresh". Re-run with policy "backup" to preserve a copy first.`,
      { targetRelPath: target.relativePath },
    );
  }

  if (activePolicy === "backup") {
    if (dryRun) {
      const safeBackupRoot = resolveSafeWorkspacePath({
        projectDir,
        targetPath: backupRootRel,
        templateRoot,
      });
      const dryRel = path.posix.join(
        safeBackupRoot.relativePath,
        `${formatBackupTimestamp()}-${crypto.randomUUID()}`,
        target.relativePath,
      );
      const dryResolved = resolveSafeWorkspacePath({
        projectDir,
        targetPath: dryRel,
        templateRoot,
      });
      return {
        action: "proceed",
        exists: true,
        targetAbs: target.realPath,
        targetRelPath: target.relativePath,
        backupAbs: dryResolved.realPath,
        backupRelPath: dryResolved.relativePath,
        backupSha256: sha256RegularFileSync(target.realPath, _fs),
      };
    }

    const backupInfo = createVerifiedFileBackup({
      projectDir,
      templateRoot,
      sourceResolved: target,
      backupRootRel,
      manifestRelPath,
      _fs,
    });

    return {
      action: "proceed",
      exists: true,
      targetAbs: target.realPath,
      targetRelPath: target.relativePath,
      backupAbs: backupInfo.backupAbs,
      backupRelPath: backupInfo.backupRelPath,
      backupSha256: backupInfo.backupSha256,
    };
  }

  return {
    action: "proceed",
    exists: true,
    targetAbs: target.realPath,
    targetRelPath: target.relativePath,
    backupAbs: null,
    backupRelPath: null,
    backupSha256: null,
  };
}

/**
 * Restores a regular file from a verified backup inside the external workspace:
 * - Rejects symlink or directory backups/destinations
 * - Never restores onto `.protected-manifest.json` or any manifest-protected original
 * - Verifies backup SHA-256 before restoring
 * - Stages rollback in a temporary file beside the destination and verifies before atomic rename
 */
export function rollbackFromBackup({
  projectDir,
  templateRoot,
  backupRelPath,
  targetRelPath,
  expectedBackupSha256,
  manifestRelPath = DEFAULT_PROTECTED_MANIFEST_REL,
  createPreRollbackSnapshot = true,
  backupRootRel = "backups",
  _fs = fs,
}) {
  const backup = resolveSafeWorkspacePath({
    projectDir,
    targetPath: backupRelPath,
    templateRoot,
  });

  if (!_fs.existsSync(backup.absPath) && !_fs.existsSync(backup.realPath)) {
    throw createSecurityError(
      "BACKUP_NOT_FOUND",
      `Backup file not found: "${backup.relativePath}"`,
    );
  }

  assertRegularFileNotSymlinkOrDir(backup, "backup", _fs);

  const target = assertWritableNotProtected({
    projectDir,
    templateRoot,
    targetPath: targetRelPath,
    manifestRelPath,
  });

  if (_fs.existsSync(target.absPath) || _fs.existsSync(target.realPath)) {
    assertRegularFileNotSymlinkOrDir(target, "rollback destination", _fs);
  }

  const backupHash = sha256RegularFileSync(backup.realPath, _fs);
  if (
    expectedBackupSha256 &&
    backupHash.toLowerCase() !== String(expectedBackupSha256).toLowerCase()
  ) {
    throw createSecurityError(
      "BACKUP_VERIFICATION_FAILED",
      `Backup file "${backup.relativePath}" failed expected SHA-256 check prior to rollback.`,
    );
  }

  const backupBytes = readRegularFileNoFollowSync(
    backup.realPath,
    backup.relativePath,
    _fs,
  );
  const readHash = crypto.createHash("sha256").update(backupBytes).digest("hex");
  if (readHash !== backupHash) {
    throw createSecurityError(
      "BACKUP_VERIFICATION_FAILED",
      `Backup file "${backup.relativePath}" changed during rollback read.`,
    );
  }

  let preRollbackBackupRelPath = null;
  if (
    createPreRollbackSnapshot &&
    (_fs.existsSync(target.absPath) || _fs.existsSync(target.realPath))
  ) {
    const snapInfo = createVerifiedFileBackup({
      projectDir,
      templateRoot,
      sourceResolved: target,
      backupRootRel,
      suffixTag: "pre-rollback",
      manifestRelPath,
      _fs,
    });
    preRollbackBackupRelPath = snapInfo.backupRelPath;
  }

  const restored = stagedWriteWorkspaceFile({
    projectDir,
    targetPath: target.relativePath,
    data: backupBytes,
    templateRoot,
    _fs,
  });

  const postRestoreHash = sha256RegularFileSync(restored.realPath, _fs);
  if (postRestoreHash !== backupHash) {
    throw createSecurityError(
      "ROLLBACK_VERIFICATION_FAILED",
      `Restored target "${target.relativePath}" failed post-restore SHA-256 verification.`,
    );
  }

  return {
    restored: true,
    fromBackupRelPath: backup.relativePath,
    targetRelPath: target.relativePath,
    restoredSha256: postRestoreHash,
    preRollbackBackupRelPath,
  };
}
