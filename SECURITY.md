# Security Policy

## Supported Scope

`antigravity-longform-video` is currently in **Phase 1 (Repository & Security Foundation)**.

---

## Core Security Invariants

1. **Strict Workspace Isolation:** All user voiceovers, episodes, media assets, renders, backups, and `.env` files must live in an external `--project-dir` outside this template repository.
2. **Template Immutability During User Projects:** CLI tools and AI agents must refuse any user-project write targeting paths inside `antigravity-longform-video/`.
3. **Path Traversal & Symlink Protection:** `cli/lib/pathSandbox.mjs` rejects `..` traversal, absolute path injections, and symlink/junction escapes outside the external project directory.
4. **Non-Destructive File Operations:** `cli/lib/overwriteGuard.mjs` rejects overwrites by default and requires explicit timestamped backups inside the external workspace before replacing unprotected files.
5. **Immutable Original Voiceover Locks:** `cli/lib/protectedManifest.mjs` locks original audio and verified assets using SHA-256 checksums and blocks any modification or overwrite.
6. **Zero Execution of Untrusted Code:** Downloaded repositories, media packs, or external scripts must never be executed automatically.
7. **Credential Hygiene:** API keys, cookies, tokens, and `.env` files must never be committed to Git or logged in stdout/stderr.

---

## Reporting a Vulnerability

If you discover a path-sandbox bypass, hash-verification flaw, secret-exposure issue, or unsafe dependency pattern:

1. **Do not** open a public issue containing exploit payloads, private credentials, or private media paths.
2. Open a private security advisory on the repository host (once published) or contact the maintainers privately with:
   - Affected file path and function name
   - Minimal synthetic reproduction steps
   - Expected vs. actual security boundary behavior
