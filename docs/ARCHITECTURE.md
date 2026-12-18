# Architecture Overview

> **Phase 1 Status:** The repository layout and Node.js security foundation (`cli/lib/`) are implemented. TypeScript engine packages (`packages/*`) and CLI subcommands (`cli/commands/*`) are planned for subsequent phases.

---

## 1. Core Design Principles

1. **Typed React Compositions Over Dynamic JSON:** Long-form episodes will be authored as typed React beat compositions (`beatRegistry` + `SceneRouter` + reusable motion primitives) rendered through a Remotion adapter, rather than an opaque JSON runtime compiler.
2. **Physical Separation of Template vs. User Workspace:**
   - **Template Repository (`antigravity-longform-video/`):** Read-only shared engine, primitives, CLI, `.agents/` workflows, and starter scaffold.
   - **External User Project (`<USER_PROJECT_DIR>/`):** Holds `project.config.json`, style overrides, immutable raw voiceovers, WhisperX alignments, `asset-registry.json`, media/audio files, user episodes, previews, renders, and backups.
3. **Non-Destructive Pipeline:** Original voiceover audio is locked with SHA-256 hashes and never altered in place. Overwrites are rejected by default unless an explicit timestamped backup is created inside `<USER_PROJECT_DIR>/backups/`.
4. **Configuration-Driven Customization:** Palettes, typography, animation intensity, transitions, safe margins, audio mastering profiles, and resolution/FPS live in external user JSON configs—never hardcoded into the template repository.

---

## 2. Planned Package Boundaries

| Module | Responsibility | Status |
| :--- | :--- | :--- |
| `cli/lib/` | Path sandboxing, SHA-256 protected manifest, overwrite & backup guard | **Implemented (Phase 1)** |
| `packages/core/` | Config schemas, timeline/frame math, theme presets, security helpers | Planned |
| `packages/primitives/` | Reusable stages, `clipPath` transitions, kinetic typography, diagrams, media frames | Planned |
| `packages/audio/` | Speech-interval ducking, SFX spacing validation, configurable mastering profiles | Planned |
| `packages/assets/` | Canonical JSON asset registry + CSV export + 5-layer pre-download deduplicator | Planned |
| `packages/qc/` | Reliability invariants, FFmpeg freeze/black/loudness checks, RGB frame analyzer | Planned |
| `tools/whisperx/` | Isolated Python 3.12 read-only voiceover alignment runner | Planned |
| `tools/media-dedup/` | Optional perceptual image/video/audio fingerprinting helper | Planned |
