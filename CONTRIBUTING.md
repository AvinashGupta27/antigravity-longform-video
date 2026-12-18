# Contributing to `antigravity-longform-video`

Thank you for helping build an open, safe, non-destructive long-form video production framework.

---

## Contribution Rules

1. **License Compatibility:** All original code contributions must be compatible with the **Apache-2.0** license (`LICENSE`). Do not copy or vendor code from repositories with incompatible, non-commercial (`CC BY-NC`), or unspecified licenses.
2. **Zero Private Data or Unverified Media:** Never commit personal scripts, channel names, voiceovers, renders, API keys, `.env` files, or unverified stock footage/SFX/memes.
3. **Synthetic Test Fixtures Only:** Automated tests must run exclusively against temporary synthetic fixtures in `os.tmpdir()` or `tests/fixtures/` without touching real user directories.
4. **Cross-Platform Support:** Node.js utilities and tests must work cleanly on both Windows (including PowerShell and NTFS paths/junctions) and Linux/macOS.
5. **Security Boundary Compliance:** Any new CLI command writing to user projects must route all file paths through `cli/lib/pathSandbox.mjs`, `cli/lib/protectedManifest.mjs`, and `cli/lib/overwriteGuard.mjs`.
6. **Honest Documentation:** Never document unimplemented commands or planned modules as operational. Mark incomplete phases clearly as planned.

---

## Local Verification (Phase 1)

Run all unit tests and syntax checks using Node.js (`>= 20.19.0`):

```bash
npm test
```

All tests use Node's native test runner (`node --test`) and require zero third-party npm packages in Phase 1.
