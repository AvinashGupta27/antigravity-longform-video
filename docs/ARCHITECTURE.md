# Architecture Overview

> **Phase 1 Status:** The repository layout and Node.js security foundation are implemented. **Phase 2 Status:** Strict project/style config validation, theme presets, partial override resolution, and WCAG contrast reporting are implemented. React/Remotion motion primitives, media stages, transitions, scene sequencing, the synthetic composition, exact-pinned CLI integration, safe synthetic render commands, local render verification, read-only external-workspace preflight, and a controlled external-workspace synthetic preview executor are implemented; user-project composition registration, controlled production rendering, audio, assets, WhisperX integration, and remaining CLI packages are planned.

## 1. Core Design Principles

1. **Typed React Compositions Over Dynamic JSON:** Long-form videos will be authored as typed React beat compositions (beat registry + scene router + reusable motion primitives) rendered through a Remotion adapter, rather than an opaque JSON runtime compiler.
2. **Physical Separation of Template vs. User Workspace:**
   - **Template Repository:** Read-only shared engine, primitives, CLI, .agents/ workflows, and starter scaffold.
   - **External User Project:** Holds project config, style overrides, immutable raw voiceovers, alignments, asset registry, media/audio files, episodes, previews, renders, and backups.
3. **Non-Destructive Pipeline:** Original voiceover audio is locked with SHA-256 hashes and never altered in place. Overwrites are rejected by default unless an explicit timestamped backup is created inside the external user workspace.
4. **Configuration-Driven Customization:** Palettes, typography, animation intensity, transitions, safe margins, audio mastering profiles, resolution/FPS live in external user JSON configs—never hardcoded into the template repository.

## 2. Core Package Boundaries

| Module | Responsibility | Status |
| :--- | :--- | :--- |
| cli/lib/ | Path sandboxing, SHA-256 protected manifest, and overwrite guard | **Implemented (Phase 1)** |
| packages/core/src/config/ | Strict project/style config schemas and Ajv validators | **Implemented (Phase 2.1)** |
| packages/core/src/theme/ | Built-in presets, partial override resolution, WCAG contrast helpers, deterministic bundled-font loader | **Implemented (Phase 2.2–2.3)** |
| packages/primitives/ | Frame-driven stages, text/media components, transition effects, and ordered in-composition scene sequencing | **Implemented (Phase 3.1–3.7; partial)** |
| demo/src/ | Remotion root registration and isolated synthetic composition entry point | **Implemented (Phase 3.8; local render verified)** |
| remotion.config.ts + package scripts | CLI composition discovery, Studio, and fixed-path no-overwrite synthetic render profiles | **Implemented (Phase 3.9–3.10)** |
| cli/render/ | Read-only external workspace preflight and controlled synthetic preview execution | **Implemented (Phase 3.11–3.12; production rendering not yet supported)** |
| packages/audio/ | Speech-interval ducking, SFX spacing validation, and mastering profiles | Planned |
| packages/assets/ | Canonical JSON asset registry and deduplication | Planned |
| packages/qc/ | Production FFmpeg checks | Planned |
| tools/whisperx/ | Isolated read-only voiceover alignment runner | Planned |
| tools/media-dedup/ | Optional perceptual image/video/audio fingerprinting helper | Planned |

## 3. Render Safety Boundary

The repository-level Remotion config disables output overwrites. The synthetic demo scripts also pass `--overwrite=false` and use fixed output filenames under the Git-ignored `renders/` directory. The external-workspace preflight validates project configuration, style override, protected hashes, and profile-specific output paths. The controlled synthetic preview runner executes only a fixed repository-owned composition, renders to a unique staging file under the external workspace, re-verifies protected hashes, inspects the video stream with FFprobe, then publishes via a no-overwrite hard link. It does not execute arbitrary project code or produce user episode content.

## 4. Composition Isolation

The repository's synthetic demo is a code-only Remotion composition. It imports the reusable stage primitives but does not load a user workspace, source video, voiceover, or network asset. Production episode files remain outside the template repository.
