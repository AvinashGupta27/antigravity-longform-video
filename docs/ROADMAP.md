# Implementation Roadmap

## Phase 1 — Clean Repository & Security Foundation (**COMPLETE**)
- Independent Apache-2.0 repository initialization (main branch, no external deps).
- Canonical directory skeleton separating engine, primitives, CLI, docs, templates, and .agents/.
- Cross-platform Node.js security modules (cli/lib/pathSandbox.mjs, cli/lib/protectedManifest.mjs, cli/lib/overwriteGuard.mjs) with native node --test unit coverage.
- Licensing policies, beginner-friendly README, and Antigravity discovery-compliant .agents/ rules & skills.

## Phase 2 — Config Schemas, Theme Presets & Self-Hosted Fonts (**COMPLETE**)
- **Implemented (Phase 2.1):** Static JSON Schema 2020-12 definitions and Ajv 8.20.0 strict validators, synthetic starter examples, and configuration documentation.
- **Implemented (Phase 2.2):** Three immutable theme presets, validated partial override resolution, WCAG contrast utilities, and tests.
- **Implemented (Phase 2.3):** Pinned Inter and JetBrains Mono variable WOFF2 assets (Latin and Latin Extended), exact SIL OFL 1.1 license texts, SHA-256 manifest, local-only stylesheet, deterministic font loader, and integrity tests. Other scripts fall back to host-installed fonts.

## Phase 3 — Typed React Primitives & Rendering Foundation (**IN PROGRESS**)
- **Implemented (Phase 3.1):** Exact-pinned React 19.3.1, React DOM 19.3.1, Remotion 4.0.550, TypeScript 7.0.2, strict TSX type-checking, frame-progress utilities, and the first RevealMask and SlideStage primitives with unit tests.
- **Implemented (Phase 3.2):** TypewriterText for frame-driven, grapheme-safe progressive text reveal, with assistive-technology text preservation and isolated unit tests.
- **Implemented (Phase 3.3):** WordEmphasis for caller-supplied frame-timed word highlighting, with explicit interval boundaries and unit tests.
- **Implemented (Phase 3.4):** ImageStage for loading-aware still-image rendering with validated fit modes, accessible alternative text, and unit tests.
- **Implemented (Phase 3.5):** VideoStage for loading-aware video rendering with the version-aligned @remotion/media package, safe playback defaults, frame trimming, fit modes, and unit tests.
- **Implemented (Phase 3.6):** TransitionStage for frame-driven fade, slide, wipe, and hard-cut entrance/exit effects, with deterministic pure style calculations and boundary tests.
- **Implemented (Phase 3.7):** SceneSeries for ordered scenes inside one Remotion composition, with calculated negative offsets for incoming fade/slide/wipe overlaps, safe overlap validation, total-frame calculation, and pure unit tests.
- **Implemented (Phase 3.8):** Remotion root registration and an isolated typed synthetic composition demonstrating multi-scene sequencing, fade/wipe transitions, and frame-derived composition duration.
- **Implemented (Phase 3.9):** Exact-pinned @remotion/cli 4.0.550, aligned with remotion and @remotion/media; local synthetic preview render verified with FFprobe.
- **Implemented (Phase 3.10):** Remotion config defaults to no-overwrite rendering; fixed-path preview and high-quality synthetic demo commands, cross-platform npm scripts, and documentation.
- **Implemented (Phase 3.11):** Read-only render preflight for external workspaces, JSON Schema validation, protected-file SHA-256 verification, profile-specific MP4 output roots, and no-overwrite checks.
- **Implemented (Phase 3.12):** Controlled external-workspace render execution for the repository-owned synthetic preview only, using temporary staging, no-shell Remotion CLI invocation, post-render protected-file verification, FFprobe metadata validation, and no-overwrite publication.
- **Planned:** External project composition registration, configurable story/scene props, licensed user asset loading, and a dedicated episode composition template.
- **Planned:** Human approval and explicit typed confirmation for final masters, post-render manifests, and production render logging.
- **Planned:** Production FFprobe/FFmpeg QC for audio, freezes, black frames, loudness, and delivery requirements.
- **Planned:** Four-layer audio router, speech-interval ducking, SFX spacing validator, and configurable mastering profiles.

## Phase 4 — Canonical Asset Registry & 5-Layer Deduplication (**PLANNED**)
- Canonical JSON asset registry and CSV exporter.
- Pre-download duplicate check CLI and optional Python perceptual/audio fingerprinting helper.

## Phase 5 — WhisperX Alignment, Rendering & QC CLI (**PLANNED**)
- Read-only WhisperX runner integrated with the protected manifest.
- Preview gate, final render CLI, FFmpeg freeze/black/loudness checks, and RGB frame inspection.
