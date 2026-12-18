# Architecture Overview

> **Current Status:** Phases 1–2, reusable Remotion primitives, external episode schema & alignment ingestion, exact-file asset registry, allowlisted external episode composition (`EpisodeMaster`), human-gated preview -> approval -> final CLI (`cli/episode/`), and core FFprobe/FFmpeg metadata & decode QC (`packages/qc/`) are implemented. Multi-track audio routing (`packages/audio/`), WhisperX runner (`tools/whisperx/`), and perceptual media dedup (`tools/media-dedup/`) remain planned.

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
| `cli/lib/` | Path sandboxing, SHA-256 protected manifest, and overwrite guard | **Implemented (Phase 1)** |
| `cli/render/` | Read-only external workspace preflight and controlled synthetic preview execution | **Implemented (Phase 3.11–3.12)** |
| `cli/episode/` | Allowlisted external asset server, episode preview/approve/final pipeline & CLI | **Implemented (Consolidated Episode Pipeline)** |
| `packages/core/src/config/` | Strict project/style config schemas and Ajv validators | **Implemented (Phase 2.1)** |
| `packages/core/src/theme/` | Built-in presets, partial override resolution, WCAG contrast helpers, bundled-font loader | **Implemented (Phase 2.2–2.3)** |
| `packages/core/src/episode/` | Episode schema, WhisperX/flat alignment JSON parser, scene-local word timing mapper | **Implemented (Consolidated Episode Pipeline)** |
| `packages/primitives/` | Frame-driven stages, transitions, `SceneSeries`, and `EpisodeMaster` composition | **Implemented (Phase 3 + EpisodeComposition)** |
| `packages/assets/` | Workspace asset registry JSON schema, exact SHA-256/ID/URL dedup, hash verification | **Implemented (Core Registry)** |
| `packages/qc/` | FFprobe metadata/audio-presence verification and FFmpeg decode integrity checks | **Implemented (Core QC)** |
| `demo/src/` | Remotion root registration and isolated synthetic composition entry point | **Implemented (Phase 3.8)** |
| `remotion.config.ts` + scripts | CLI composition discovery, Studio, fixed-path demo & external episode commands | **Implemented** |
| `packages/audio/` | Speech-interval ducking, SFX spacing validation, and mastering profiles | Planned |
| `tools/whisperx/` | Isolated read-only voiceover alignment runner | Planned |
| `tools/media-dedup/` | Optional perceptual image/video/audio fingerprinting helper | Planned |

## 3. Render Safety Boundary

The repository-level Remotion config disables output overwrites. The synthetic demo scripts also pass `--overwrite=false` and use fixed output filenames under the Git-ignored `renders/` directory. The external-workspace preflight validates project configuration, style override, protected hashes, and profile-specific output paths. The controlled synthetic preview runner executes only a fixed repository-owned composition, renders to a unique staging file under the external workspace, re-verifies protected hashes, inspects the video stream with FFprobe, then publishes via a no-overwrite hard link. It does not execute arbitrary project code or produce user episode content.

## 4. Composition Isolation

The repository's synthetic demo is a code-only Remotion composition. It imports the reusable stage primitives but does not load a user workspace, source video, voiceover, or network asset. Production episode files remain outside the template repository.
