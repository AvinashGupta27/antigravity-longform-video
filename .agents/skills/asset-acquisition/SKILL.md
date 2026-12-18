---
name: asset-acquisition
description: >-
  Guide safe, license-verified visual and audio asset discovery with mandatory
  pre-download duplicate detection, attribution tracking, and human review for memes.
---

# Asset Acquisition Skill

Use this skill whenever the user needs stock video, photography, screenshots, music, or sound effects for an external project.

## Steps

1. **Search Existing Workspace Assets First (Pre-Download Dedup):**
   - Inspect `<USER_PROJECT_DIR>/assets/registry/asset-registry.json` before searching or downloading externally.
   - Reject duplicate candidates matching canonical source ID, URL, SHA-256, perceptual image/keyframe hash, or audio fingerprint.
2. **Verify Licensing Before Downloading:**
   - Confirm explicit commercial/reuse terms (e.g., `CC0 1.0`, `CC BY` with required attribution text, verified platform free license, or official primary documentation).
   - Never treat public web accessibility as reuse permission.
   - Mark memes, reaction clips, and third-party brand logos as `UNVERIFIED` by default and require explicit human approval before use.
   - Never bypass CAPTCHAs, Cloudflare challenges, or paywalls.
3. **Preserve Provenance & Sandbox Paths:**
   - Store downloaded files strictly inside `<USER_PROJECT_DIR>/assets/` validated via `cli/lib/pathSandbox.mjs`.
   - Save an offline license snapshot (HTML/PDF) inside `<USER_PROJECT_DIR>/assets/license-snapshots/`.
   - Compute file SHA-256 (`cli/lib/protectedManifest.mjs`) and record metadata, attribution rules, and verification status in the canonical registry (and regenerate CSV export once Phase 4 is active).
4. **Exclude Unverified Audio:**
   - Never stage BGM or SFX without verified provenance and license clearance.
