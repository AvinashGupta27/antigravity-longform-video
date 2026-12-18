# Architecture Overview

> **Phase 1 Status:** The repository layout and Node.js security foundation are implemented. **Phase 2 Status:** Strict project/style config validation, theme presets, partial override resolution, and WCAG contrast reporting are implemented. React/Remotion stage, text, word-emphasis, still-image, video, and stage-transition primitives are partially implemented; composition registration, rendering, automatic scene sequencing, audio, assets, WhisperX integration, and remaining CLI packages are planned.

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
| cli/lib/ | Path sandboxing, SHA-256 protected manifest, overwrite & backup guard | **Implemented (Phase 1)** |
| packages/core/src/config/ | Strict project/style config schemas and Ajv validators | **Implemented (Phase 2.1)** |
| packages/core/src/theme/ | Built-in presets, partial override resolution, WCAG contrast helpers, deterministic bundled-font loader | **Implemented (Phase 2.2–2.3)** |
| packages/primitives/ | Frame-driven stages (RevealMask, SlideStage), text (TypewriterText, WordEmphasis), still/video media (ImageStage, VideoStage), and entrance/exit effects (TransitionStage) | **Implemented (Phase 3.1–3.6; partial)** |
| packages/audio/ | Speech-interval ducking, SFX spacing validation, and mastering profiles | Planned |
| packages/assets/ | Canonical JSON asset registry and deduplication | Planned |
| packages/qc/ | Reliability invariants and FFmpeg checks | Planned |
| tools/whisperx/ | Isolated read-only voiceover alignment runner | Planned |
| tools/media-dedup/ | Optional perceptual image/video/audio fingerprinting helper | Planned |
