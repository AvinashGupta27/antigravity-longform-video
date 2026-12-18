---
trigger: always_on
description: Mandatory non-destructive workspace, path-sandboxing, voiceover protection, and credential safety rules for all agent operations.
---

# Non-Destructive Production Rules

1. **External Workspace Only:** Never write user voiceovers, episodes, downloaded assets, renders, backups, or `.env` files inside `antigravity-longform-video/`. Require an external `--project-dir`.
2. **Read-Only Audit First:** Before installing dependencies or writing files, inspect existing workspaces, runtimes, and protected manifests read-only.
3. **Never Silently Overwrite:** Default overwrite policy is `reject`. When updating mutable artifacts inside `<USER_PROJECT_DIR>`, create a timestamped backup inside `<USER_PROJECT_DIR>/backups/` first via `cli/lib/overwriteGuard.mjs`.
4. **Original Voiceovers Are Immutable:** Never trim, stretch, re-encode, normalize, or overwrite source voiceover audio. Lock originals via `cli/lib/protectedManifest.mjs` and verify SHA-256 hashes before and after operations.
5. **Path Sandboxing & Symlink Checks:** Validate every target path through `cli/lib/pathSandbox.mjs` (`resolveSafeWorkspacePath`) to block `..` traversal, absolute-path injection, template-repo writes, and symlink escapes.
6. **Zero Untrusted Script Execution:** Never execute or dynamically import scripts downloaded with external repositories or asset bundles.
7. **Credential Protection:** Never read, print, log, or commit API keys, tokens, passwords, cookies, or `.env` files.
8. **Honest Reporting:** Never claim unimplemented features, unverified dependencies, or skipped checks passed.
