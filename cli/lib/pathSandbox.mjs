import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_TEMPLATE_ROOT = path.resolve(MODULE_DIR, "..", "..");

const EXECUTABLE_OR_SCRIPT_EXTENSIONS = new Set([
  ".js",
  ".mjs",
  ".cjs",
  ".ts",
  ".tsx",
  ".jsx",
  ".py",
  ".ps1",
  ".psm1",
  ".bat",
  ".cmd",
  ".sh",
  ".bash",
  ".zsh",
  ".vbs",
  ".wsf",
  ".exe",
  ".dll",
  ".msi",
  ".com",
  ".wasm",
  ".node",
  ".pif",
  ".lnk",
]);

const WINDOWS_RESERVED_DEVICE_NAMES = new Set([
  "CON",
  "PRN",
  "AUX",
  "NUL",
  "COM1",
  "COM2",
  "COM3",
  "COM4",
  "COM5",
  "COM6",
  "COM7",
  "COM8",
  "COM9",
  "LPT1",
  "LPT2",
  "LPT3",
  "LPT4",
  "LPT5",
  "LPT6",
  "LPT7",
  "LPT8",
  "LPT9",
]);

const SECRET_PATTERNS = [
  // Authorization headers with scheme (Bearer/Basic/Token)
  /((?:authorization|x-authorization)\s*[:=]\s*["']?(?:Bearer|Basic|Token)\s+)([^\s"',;}{]+)/gi,
  // Standalone Bearer tokens
  /(Bearer\s+)([A-Za-z0-9._~+/=-]{8,})/gi,
  // Common provider token prefixes (OpenAI/Stripe-like sk-, Google AIza, GitHub ghp_/gho_/github_pat_, ElevenLabs xi-)
  /\b(sk-[A-Za-z0-9_-]{12,}|AIza[0-9A-Za-z_-]{16,}|gh[pousr]_[A-Za-z0-9_]{16,}|github_pat_[A-Za-z0-9_]{20,}|xi-[A-Za-z0-9_-]{12,})\b/g,
  // Key=value or JSON "key": "value" patterns for API keys, tokens, passwords, cookies
  /((?:api[_-]?key|secret|token|password|passwd|cookie|authorization|x-api-key)\s*[:=]\s*["']?)(?!\[REDACTED)([^\s"',;}{]+)/gi,
];

/**
 * Redacts potential API keys, bearer tokens, passwords, and cookies from log or error strings.
 */
export function redactSensitiveText(input) {
  if (typeof input !== "string" || input.length === 0) {
    return "";
  }
  let masked = input;
  masked = masked.replace(SECRET_PATTERNS[0], "$1[REDACTED]");
  masked = masked.replace(SECRET_PATTERNS[1], "$1[REDACTED]");
  masked = masked.replace(SECRET_PATTERNS[2], "[REDACTED_TOKEN]");
  masked = masked.replace(SECRET_PATTERNS[3], "$1[REDACTED]");
  return masked;
}

/**
 * Creates a safe logger whose log/warn/error outputs automatically redact credentials.
 */
export function createSafeLogger(sink = console) {
  const formatArgs = (args) =>
    args.map((arg) =>
      typeof arg === "string"
        ? redactSensitiveText(arg)
        : arg instanceof Error
          ? redactSensitiveText(arg.message)
          : redactSensitiveText(JSON.stringify(arg)),
    );

  return {
    info: (...args) => sink.log(...formatArgs(args)),
    warn: (...args) => sink.warn(...formatArgs(args)),
    error: (...args) => sink.error(...formatArgs(args)),
  };
}

/**
 * Creates a typed security error with credential-redacted message text.
 */
export function createSecurityError(code, message, details = {}) {
  const err = new Error(redactSensitiveText(`[${code}] ${message}`));
  err.code = code;
  err.isSecurityError = true;
  err.details = details;
  return err;
}

/**
 * Normalizes a filesystem path for reliable containment comparison across Windows and POSIX.
 */
export function normalizePathForCompare(absPath) {
  const resolved = path.resolve(absPath);
  const trimmed =
    resolved.length > path.parse(resolved).root.length
      ? resolved.replace(/[\\/]+$/, "")
      : resolved;
  return process.platform === "win32" ? trimmed.toLowerCase() : trimmed;
}

/**
 * Checks whether `childAbs` is equal to or strictly inside `parentAbs`.
 */
export function isPathInsideDir(childAbs, parentAbs) {
  const normChild = normalizePathForCompare(childAbs);
  const normParent = normalizePathForCompare(parentAbs);
  if (normChild === normParent) {
    return true;
  }
  const sep = normParent.endsWith(path.sep) ? "" : path.sep;
  return normChild.startsWith(normParent + sep);
}

/**
 * Resolves real path even when leaf segments do not exist yet, and follows
 * dangling symlinks/junctions so escape targets outside the workspace are detected.
 */
export function resolveRealPathWithMissingTail(targetAbs, visitedDepth = 0) {
  if (visitedDepth > 16) {
    throw createSecurityError(
      "SYMLINK_LOOP",
      "Exceeded maximum symlink resolution depth.",
    );
  }

  const normalized = path.resolve(targetAbs);
  const parts = [];
  let cursor = normalized;

  while (true) {
    try {
      const lst = fs.lstatSync(cursor);
      if (lst.isSymbolicLink()) {
        const linkRaw = fs.readlinkSync(cursor);
        const linkTarget = path.resolve(path.dirname(cursor), linkRaw);
        const resolvedTarget = resolveRealPathWithMissingTail(
          linkTarget,
          visitedDepth + 1,
        );
        return parts.length > 0
          ? path.join(resolvedTarget, ...parts.reverse())
          : resolvedTarget;
      }

      const realBase = fs.realpathSync.native(cursor);
      return parts.length > 0
        ? path.join(realBase, ...parts.reverse())
        : realBase;
    } catch (err) {
      if (err && err.code === "ENOENT") {
        const parent = path.dirname(cursor);
        if (parent === cursor) {
          return normalized;
        }
        parts.push(path.basename(cursor));
        cursor = parent;
        continue;
      }
      if (err && err.isSecurityError) {
        throw err;
      }
      throw createSecurityError(
        "PATH_RESOLUTION_FAILED",
        `Unable to resolve path "${normalized}": ${err?.message ?? String(err)}`,
      );
    }
  }
}

/**
 * Returns the canonical resolved template repository root directory.
 */
export function getTemplateRoot(explicitTemplateRoot = DEFAULT_TEMPLATE_ROOT) {
  return resolveRealPathWithMissingTail(path.resolve(explicitTemplateRoot));
}

function isWorkspaceRootAlias(rawPath) {
  if (typeof rawPath !== "string") {
    return false;
  }
  const trimmed = rawPath.trim();
  return trimmed === "" || /^(?:\.[\\/]*)+$/.test(trimmed);
}

/**
 * Validates that a caller-supplied relative path contains no absolute roots,
 * drive letters, UNC prefixes, NUL bytes, Windows reserved device names, or `..` traversal.
 */
export function assertSafeRelativePath(relPath) {
  if (typeof relPath !== "string" || relPath.trim().length === 0) {
    throw createSecurityError(
      "EMPTY_PATH",
      "Target relative path must be a non-empty string.",
    );
  }
  if (relPath.includes("\0")) {
    throw createSecurityError(
      "INVALID_NULL_BYTE",
      "Path contains illegal NUL byte.",
    );
  }

  const trimmed = relPath.trim();
  if (
    path.isAbsolute(trimmed) ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("\\") ||
    /^[a-zA-Z]:/.test(trimmed)
  ) {
    throw createSecurityError(
      "ABSOLUTE_PATH_INJECTION",
      `Absolute paths and drive letters are not allowed in workspace-relative paths: "${trimmed}"`,
    );
  }

  const rawSegments = trimmed.split(/[\\/]+/).filter(Boolean);
  const normalizedSegments = [];
  for (const seg of rawSegments) {
    if (seg === ".") {
      continue;
    }
    if (seg === "..") {
      throw createSecurityError(
        "PATH_TRAVERSAL",
        `Parent directory traversal ("..") is forbidden: "${trimmed}"`,
      );
    }
    const stripped = seg.replace(/[. ]+$/, "");
    const baseName = stripped.split(".")[0].toUpperCase();
    if (WINDOWS_RESERVED_DEVICE_NAMES.has(baseName)) {
      throw createSecurityError(
        "RESERVED_DEVICE_NAME",
        `Windows reserved device name is forbidden in relative paths: "${seg}"`,
      );
    }
    normalizedSegments.push(seg);
  }

  if (normalizedSegments.length === 0) {
    throw createSecurityError(
      "EMPTY_PATH",
      "Target relative path resolved to empty segments.",
    );
  }

  return normalizedSegments.join(path.sep);
}

/**
 * Ensures the external user project directory exists and is physically separate
 * from the public template repository.
 */
export function assertExternalWorkspaceOnly({
  projectDir,
  templateRoot = DEFAULT_TEMPLATE_ROOT,
}) {
  if (typeof projectDir !== "string" || projectDir.trim().length === 0) {
    throw createSecurityError(
      "MISSING_PROJECT_DIR",
      "An external projectDir is required.",
    );
  }
  if (projectDir.includes("\0")) {
    throw createSecurityError(
      "INVALID_NULL_BYTE",
      "projectDir contains illegal NUL byte.",
    );
  }

  const projectAbs = path.resolve(projectDir);
  if (!fs.existsSync(projectAbs) || !fs.statSync(projectAbs).isDirectory()) {
    throw createSecurityError(
      "INVALID_PROJECT_DIR",
      `External project directory does not exist or is not a directory: "${projectAbs}"`,
    );
  }

  const realProjectDir = resolveRealPathWithMissingTail(projectAbs);
  const realTemplateRoot = getTemplateRoot(templateRoot);

  if (isPathInsideDir(realProjectDir, realTemplateRoot)) {
    throw createSecurityError(
      "TEMPLATE_WRITE_FORBIDDEN",
      `User project directory "${realProjectDir}" cannot reside inside the public template repository "${realTemplateRoot}".`,
    );
  }
  if (isPathInsideDir(realTemplateRoot, realProjectDir)) {
    throw createSecurityError(
      "TEMPLATE_OVERLAP_FORBIDDEN",
      `User project directory "${realProjectDir}" cannot wrap the public template repository "${realTemplateRoot}".`,
    );
  }

  return { realProjectDir, realTemplateRoot };
}

/**
 * Resolves a workspace-relative path and guarantees:
 * 1) No traversal, reserved device names, NUL bytes, or absolute-path injection
 * 2) Symlink/junction targets cannot escape the external workspace
 * 3) Target never falls inside the public template repository
 */
export function resolveSafeWorkspacePath({
  projectDir,
  targetPath,
  templateRoot = DEFAULT_TEMPLATE_ROOT,
  allowWorkspaceRoot = false,
}) {
  const { realProjectDir, realTemplateRoot } = assertExternalWorkspaceOnly({
    projectDir,
    templateRoot,
  });

  if (typeof targetPath === "string" && targetPath.includes("\0")) {
    throw createSecurityError(
      "INVALID_NULL_BYTE",
      "Path contains illegal NUL byte.",
    );
  }

  if (allowWorkspaceRoot && isWorkspaceRootAlias(targetPath)) {
    return {
      absPath: realProjectDir,
      realPath: realProjectDir,
      relativePath: ".",
      realProjectDir,
      realTemplateRoot,
    };
  }

  const safeRel = assertSafeRelativePath(targetPath);
  const candidateAbs = path.resolve(realProjectDir, safeRel);

  // Check every existing intermediate segment for symlink escapes too
  const relSegments = safeRel.split(path.sep);
  let walk = realProjectDir;
  for (const seg of relSegments) {
    walk = path.join(walk, seg);
    const resolvedWalk = resolveRealPathWithMissingTail(walk);
    if (isPathInsideDir(resolvedWalk, realTemplateRoot)) {
      throw createSecurityError(
        "TEMPLATE_WRITE_FORBIDDEN",
        `Refused path inside public template repository: "${targetPath}"`,
      );
    }
    if (!isPathInsideDir(resolvedWalk, realProjectDir)) {
      throw createSecurityError(
        "SYMLINK_ESCAPE",
        `Path "${targetPath}" resolves outside the external workspace via symlink or junction.`,
      );
    }
  }

  const realTarget = resolveRealPathWithMissingTail(candidateAbs);
  if (isPathInsideDir(realTarget, realTemplateRoot)) {
    throw createSecurityError(
      "TEMPLATE_WRITE_FORBIDDEN",
      `Refused write inside public template repository: "${realTarget}"`,
    );
  }
  if (!isPathInsideDir(realTarget, realProjectDir)) {
    throw createSecurityError(
      "WORKSPACE_ESCAPE",
      `Resolved path "${realTarget}" escapes external project directory "${realProjectDir}".`,
    );
  }

  const normalizedRel = path
    .relative(realProjectDir, realTarget)
    .split(path.sep)
    .join("/");

  return {
    absPath: candidateAbs,
    realPath: realTarget,
    relativePath: normalizedRel,
    realProjectDir,
    realTemplateRoot,
  };
}

/**
 * Computes SHA-256 of a regular file synchronously in bounded 64 KB chunks using O_NOFOLLOW where supported.
 */
export function sha256RegularFileSync(absPath, fsImpl = fs) {
  let lst;
  try {
    lst = fsImpl.lstatSync(absPath);
  } catch (err) {
    throw createSecurityError(
      "FILE_READ_ERROR",
      `Cannot inspect file "${path.basename(absPath)}": ${err?.message ?? String(err)}`,
    );
  }

  if (lst.isSymbolicLink()) {
    throw createSecurityError(
      "SYMLINK_TARGET_FORBIDDEN",
      `Refused to read symlink target directly: "${path.basename(absPath)}"`,
    );
  }
  if (!lst.isFile()) {
    throw createSecurityError(
      "NOT_A_REGULAR_FILE",
      `Target is not a regular file: "${path.basename(absPath)}"`,
    );
  }

  const noFollowFlag = fsImpl.constants?.O_NOFOLLOW ?? 0;
  const openFlags = (fsImpl.constants?.O_RDONLY ?? 0) | noFollowFlag;
  const fd = fsImpl.openSync(absPath, openFlags);
  try {
    const stat = fsImpl.fstatSync(fd);
    if (!stat.isFile()) {
      throw createSecurityError(
        "NOT_A_REGULAR_FILE",
        `Opened target is not a regular file: "${path.basename(absPath)}"`,
      );
    }
    const hash = crypto.createHash("sha256");
    const buf = Buffer.allocUnsafe(64 * 1024);
    let bytesRead = 0;
    do {
      bytesRead = fsImpl.readSync(fd, buf, 0, buf.length, null);
      if (bytesRead > 0) {
        hash.update(buf.subarray(0, bytesRead));
      }
    } while (bytesRead > 0);
    return hash.digest("hex");
  } finally {
    fsImpl.closeSync(fd);
  }
}

/**
 * Centralized staged-write helper reducing TOCTOU risk:
 * - Resolves and sandboxes destination inside external workspace
 * - Refuses symlink or directory targets
 * - Creates an exclusive staging temp file (O_CREAT | O_EXCL | O_NOFOLLOW where supported)
 * - Writes and fsyncs staged content, verifies staged SHA-256, re-checks target, then atomically renames
 * - Cleans up temp files on any error without exposing absolute host paths
 *
 * Residual limitation: On platforms where `O_NOFOLLOW` does not protect `renameSync` against
 * concurrent directory-parent swaps between final check and rename, kernel-level race elimination
 * is not absolute.
 */
export function stagedWriteWorkspaceFile({
  projectDir,
  targetPath,
  data,
  encoding = "utf8",
  templateRoot = DEFAULT_TEMPLATE_ROOT,
  mode = 0o600,
  _fs = fs,
}) {
  const resolved = resolveSafeWorkspacePath({
    projectDir,
    targetPath,
    templateRoot,
  });

  const payload = Buffer.isBuffer(data) ? data : Buffer.from(String(data), encoding);
  const expectedSha256 = crypto.createHash("sha256").update(payload).digest("hex");

  const destDir = path.dirname(resolved.realPath);
  _fs.mkdirSync(destDir, { recursive: true });

  // Re-verify existing destination (both literal and resolved paths) is neither symlink nor directory
  for (const checkPath of [resolved.absPath, resolved.realPath]) {
    let destStat = null;
    try {
      destStat = _fs.lstatSync(checkPath);
    } catch (err) {
      if (!err || err.code !== "ENOENT") {
        throw createSecurityError(
          "DESTINATION_INSPECT_FAILED",
          `Unable to inspect destination "${resolved.relativePath}": ${err?.code ?? "STAT_ERROR"}`,
        );
      }
    }
    if (destStat) {
      if (destStat.isSymbolicLink()) {
        throw createSecurityError(
          "SYMLINK_TARGET_FORBIDDEN",
          `Refused staged write to symlink target "${resolved.relativePath}".`,
        );
      }
      if (destStat.isDirectory()) {
        throw createSecurityError(
          "TARGET_IS_DIRECTORY",
          `Refused staged write to directory "${resolved.relativePath}".`,
        );
      }
    }
  }

  const tmpName = `.${path.basename(resolved.realPath)}.tmp.${process.pid}.${crypto.randomUUID()}`;
  const tmpAbs = path.join(destDir, tmpName);
  const noFollowFlag = _fs.constants?.O_NOFOLLOW ?? 0;
  const flags =
    (_fs.constants?.O_WRONLY ?? 1) |
    (_fs.constants?.O_CREAT ?? 64) |
    (_fs.constants?.O_EXCL ?? 128) |
    noFollowFlag;

  let fd = null;
  try {
    fd = _fs.openSync(tmpAbs, flags, mode);
    let offset = 0;
    while (offset < payload.length) {
      const written = _fs.writeSync(fd, payload, offset, payload.length - offset);
      if (written <= 0) {
        throw new Error("Short write to staging file.");
      }
      offset += written;
    }
    if (typeof _fs.fsyncSync === "function") {
      _fs.fsyncSync(fd);
    }
    _fs.closeSync(fd);
    fd = null;

    // Verify staged file hash before replacing target
    const stagedHash = sha256RegularFileSync(tmpAbs, _fs);
    if (stagedHash !== expectedSha256) {
      throw createSecurityError(
        "STAGED_WRITE_VERIFICATION_FAILED",
        `Staged write checksum mismatch for "${resolved.relativePath}".`,
      );
    }

    // Re-check destination path chain right before atomic rename
    const recheck = resolveSafeWorkspacePath({
      projectDir,
      targetPath: resolved.relativePath,
      templateRoot,
    });
    if (_fs.existsSync(recheck.realPath)) {
      const recheckStat = _fs.lstatSync(recheck.realPath);
      if (recheckStat.isSymbolicLink() || recheckStat.isDirectory()) {
        throw createSecurityError(
          "UNSAFE_DESTINATION_STATE",
          `Destination "${resolved.relativePath}" changed to unsafe type before replacement.`,
        );
      }
    }

    _fs.renameSync(tmpAbs, recheck.realPath);
    return {
      relativePath: resolved.relativePath,
      realPath: recheck.realPath,
      sha256: stagedHash,
      bytes: payload.length,
    };
  } catch (err) {
    if (err && err.isSecurityError) {
      throw err;
    }
    throw createSecurityError(
      "STAGED_WRITE_FAILED",
      `Failed writing workspace file "${resolved.relativePath}": ${err?.code ?? "WRITE_ERROR"}`,
    );
  } finally {
    if (fd !== null) {
      try {
        _fs.closeSync(fd);
      } catch {
        // Ignore close cleanup failure
      }
    }
    try {
      if (_fs.existsSync(tmpAbs)) {
        _fs.unlinkSync(tmpAbs);
      }
    } catch {
      // Ignore unlink cleanup failure
    }
  }
}

/**
 * Blocks attempts to write directly to an arbitrary path inside the template repository.
 */
export function assertNotInTemplateRepo(
  candidatePath,
  templateRoot = DEFAULT_TEMPLATE_ROOT,
) {
  const realTemplateRoot = getTemplateRoot(templateRoot);
  const realCandidate = resolveRealPathWithMissingTail(
    path.resolve(candidatePath),
  );
  if (isPathInsideDir(realCandidate, realTemplateRoot)) {
    throw createSecurityError(
      "TEMPLATE_WRITE_FORBIDDEN",
      `Operation blocked: "${realCandidate}" is inside the read-only template repository.`,
    );
  }
  return realCandidate;
}

/**
 * Rejects executing or dynamically loading downloaded scripts or untrusted external code.
 */
export function assertNoUntrustedScriptExecution({
  filePath,
  projectDir,
  templateRoot = DEFAULT_TEMPLATE_ROOT,
}) {
  const ext = path.extname(String(filePath ?? "").trim()).toLowerCase();
  if (EXECUTABLE_OR_SCRIPT_EXTENSIONS.has(ext)) {
    throw createSecurityError(
      "UNTRUSTED_SCRIPT_EXECUTION_BLOCKED",
      `Refused to execute or load untrusted script/executable extension "${ext}" from "${redactSensitiveText(String(filePath))}".`,
    );
  }
  if (projectDir) {
    resolveSafeWorkspacePath({
      projectDir,
      targetPath: filePath,
      templateRoot,
    });
  }
  return true;
}
