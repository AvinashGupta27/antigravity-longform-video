# Security Model

This document describes the security controls implemented in **Phase 1 / Phase 1.2** (`cli/lib/`) as well as known threat-model boundaries and residual limitations.

---

## 1. Threat Model & Boundaries

- **Accidental Data Loss:** Preventing scripts or AI agents from silently overwriting voiceovers, alignments, registries, or renders.
- **Template Repository Contamination:** Preventing user-project files, credentials, or large media binaries from being written inside `antigravity-longform-video/`.
- **Path Traversal & Symlink Escapes:** Blocking `../` escapes, absolute-path injection (`C:\...`, `/etc/...`, UNC paths), NUL bytes, Windows reserved device names (`CON`, `NUL`, `PRN`, `AUX`, `COM1`–`COM9`, `LPT1`–`LPT9`), and symlinks or Windows directory junctions pointing outside `<USER_PROJECT_DIR>`.
- **Untrusted Code Execution:** Preventing downloaded third-party scripts or binaries from being executed or dynamically imported.
- **Credential Exposure:** Preventing API keys, bearer tokens, passwords, or cookies from leaking into Git or CLI logs.

---

## 2. Implemented Modules (Node.js Built-Ins Only)

1. **[`cli/lib/pathSandbox.mjs`](../cli/lib/pathSandbox.mjs):**
   - `assertExternalWorkspaceOnly()` — rejects workspaces inside or wrapping the template repository.
   - `assertSafeRelativePath()` — normalizes mixed separators, strips benign `.` segments, and blocks `..`, NUL bytes, drive letters, UNC paths, leading `/` or `\`, and Windows reserved device names.
   - `resolveRealPathWithMissingTail()` — resolves real paths via `fs.realpathSync.native` and recursively resolves symlink/junction targets even when leaf paths do not exist yet.
   - `resolveSafeWorkspacePath()` — validates every intermediate segment so no symlinked parent directory can escape `<USER_PROJECT_DIR>`, and normalizes `.` / `./` when `allowWorkspaceRoot` is enabled.
   - `stagedWriteWorkspaceFile()` & `sha256RegularFileSync()` — centralized staged-write and bounded-memory chunked hashing helpers using exclusive temporary file creation (`O_CREAT | O_EXCL`), `O_NOFOLLOW` where supported, `fsyncSync`, pre-rename SHA-256 verification, and `try/finally` cleanup.
   - `assertNotInTemplateRepo()` — explicit template-write blocker.
   - `assertNoUntrustedScriptExecution()` — blocks execution/loading of script/executable extensions (`.js`, `.mjs`, `.py`, `.ps1`, `.sh`, `.exe`, `.wasm`, `.node`, etc.).
   - `redactSensitiveText()` & `createSafeLogger()` — masks API keys, bearer tokens, and passwords before logging.

2. **[`cli/lib/protectedManifest.mjs`](../cli/lib/protectedManifest.mjs):**
   - `streamSha256File()` — streaming SHA-256 checksums for regular files (rejecting symlinks and directories).
   - `validateProtectedManifestSchema()` — strictly validates top-level manifest structure, `schemaVersion`, `entries` plain object, required typed fields, 64-hex SHA-256 format, safe relative paths, and duplicate/conflicting normalized paths. Corrupt or malformed manifests fail closed rather than silently resetting.
   - `assertNotProtectedManifestPath()` & `assertWritableNotProtected()` — protects the configured manifest file itself (including path aliases, Windows case variations, and symlinks/junctions) and blocks generic writes to any manifest-registered protected original even if JSON `immutable` was tampered to `false`.
   - `saveProtectedManifest()` — uses `stagedWriteWorkspaceFile()` with `crypto.randomUUID()` temp names, `fsyncSync`, atomic rename, and `try/finally` cleanup without exposing absolute host paths.
   - `protectOriginalFile()`, `verifyProtectedFile()`, `verifyAllProtectedFiles()`, `withProtectedFileIntegrity()` — locks originals and detects missing or tampered files before and after operations.

3. **[`cli/lib/overwriteGuard.mjs`](../cli/lib/overwriteGuard.mjs):**
   - `enforceOverwriteGuard()` — defaults strictly to `"reject"`; blocks `.protected-manifest.json` and protected originals under all policies; rejects symlink or directory targets explicitly; creates collision-resistant (`timestamp + crypto.randomUUID()`) backups verified by SHA-256 before permitting `"backup"` overwrites.
   - `rollbackFromBackup()` — verifies backup SHA-256 prior to restore, refuses symlink/directory or protected destinations, stages regular-file rollback via `stagedWriteWorkspaceFile()`, and verifies the restored file checksum.

---

## 3. Residual Limitations & Threat Model Notes

- **User-Space TOCTOU Window:** Although `stagedWriteWorkspaceFile()` uses `O_CREAT | O_EXCL`, `O_NOFOLLOW` (where supported by the OS), pre-rename checksum verification, and re-checks before `renameSync`, Node.js user-space path validation cannot guarantee absolute race-free protection if a hostile local process with write privileges swaps parent directories between final validation and `renameSync` (and Windows `openSync` ignores POSIX `O_NOFOLLOW`).
- **Local Filesystem Compromise Outside Scope:** `.protected-manifest.json` is an integrity lockfile without a hardware/external HMAC key. If an attacker or user manually deletes `.protected-manifest.json` directly outside the CLI, OS-level file permissions and offline backups remain the authoritative boundary.
- **Directory Backups & Rollbacks:** Because atomic cross-platform directory replacement and symlink-safe directory verification are not guaranteed in the current architecture, `overwriteGuard.mjs` explicitly rejects directory targets (`DIRECTORY_TARGET_UNSUPPORTED`).
- **Extension-Based Script Check:** `assertNoUntrustedScriptExecution()` checks file extensions and does not inspect arbitrary file headers for extensionless shebang scripts; Phase 2+ runners must never execute or `import()` files from `<USER_PROJECT_DIR>/assets/`.
