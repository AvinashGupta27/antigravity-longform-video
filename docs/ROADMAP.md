# Implementation Roadmap

## Phase 1 — Clean Repository & Security Foundation (**COMPLETE**)
- Independent Apache-2.0 repository initialization (`main` branch, no external deps).
- Canonical directory skeleton separating engine, primitives, CLI, docs, templates, and `.agents/`.
- Cross-platform Node.js built-in security modules (`cli/lib/pathSandbox.mjs`, `cli/lib/protectedManifest.mjs`, `cli/lib/overwriteGuard.mjs`) with native `node --test` unit coverage.
- Licensing policies, beginner-friendly README, and Antigravity discovery-compliant `.agents/` rules & skills.

## Phase 2 — Config Schemas, Theme Presets & Self-Hosted Fonts (*In Progress*)
- **Implemented (Phase 2.1):** Static JSON Schema 2020-12 definitions and Ajv `8.20.0` strict validators (`validateProjectConfig`, `validateStyleOverride`) in [`packages/core/src/config/`](../packages/core/src/config/), synthetic starter examples in [`templates/starter-project/`](../templates/starter-project/), and [`docs/CONFIGURATION.md`](./CONFIGURATION.md).
- *Planned:* Default `clean-editorial-light` theme runtime resolver + alternative theme presets + WCAG contrast helpers.
- *Planned:* Bundled `SIL OFL 1.1` `.woff2` fonts (`assets-bundled/fonts/`) with license texts and deterministic font loader.

## Phase 3 — Typed React Primitives & Audio Engine (*Planned*)
- Generalized motion primitives (`RevealMask`, `SlideStage`, `CurvedCalloutArrow`, `KineticSplitHeadline`, `MaskedMediaFrame`, comparisons, and diagrams) in `packages/primitives`.
- Remotion rendering adapter & `templates/starter-project/` minimal typed React composition using synthetic fixtures only.
- 4-layer audio router, speech-interval ducking, SFX spacing validator, and configurable mastering profiles (`packages/audio`).

## Phase 4 — Canonical Asset Registry & 5-Layer Deduplication (*Planned*)
- Canonical JSON registry + CSV exporter (`packages/assets`).
- Pre-download duplicate check CLI (`longform check-asset`) and optional Python perceptual/audio fingerprinting (`tools/media-dedup`).

## Phase 5 — WhisperX Alignment, Rendering & QC CLI (*Planned*)
- Read-only WhisperX runner (`tools/whisperx`) integrated with `.protected-manifest.json`.
- `720p` preview gate, chunked `1440p`/`1080p` final render CLI, FFmpeg `freezedetect`/`blackdetect`/`ebur128` QC, and RGB frame inspection (`packages/qc`).
- ChatGPT starter prompt & end-to-end starter walkthrough.
