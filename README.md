# Long-Form Video Production with Antigravity (`antigravity-longform-video`)

> **Status:** **Phases 1–2 complete; Phase 3 in progress** — Security, Configuration, Themes, Fonts, Motion Primitives & Synthetic Composition Registration (`v0.1.0-alpha.1`)  
> **Disclaimer:** This is an independent open-source framework (Apache-2.0 for original code). It is **not** an official Google product and **not** an official Remotion product.

An independent, Antigravity-ready toolkit for producing configurable, narration-led, faceless long-form videos using programmatic animation, synchronized voiceovers, licensed assets, sound design, and automated quality control.

---

## 1. What This Project Does

`antigravity-longform-video` separates the **reusable production engine** (this public repository) from **your private channel workspace** (stored in an external directory on your machine). Once all phases are implemented, it will guide creators from voiceover alignment and licensed asset research through typed React motion compositions, `720p` human-gated previews, and high-resolution final exports.

---

## 2. How Antigravity & ChatGPT Work Together

- **What Antigravity Does:** Acts as your local engineering and production agent inside this workspace—running read-only environment audits, enforcing non-destructive file protection, verifying asset hashes/licenses, building typed scene compositions, running FFmpeg/frame QC checks, and keeping all user media strictly outside the template repository.
- **What ChatGPT Contributes:** Acts as your upstream creative partner for topic outlining, narration-script refinement, beat-by-beat visual metaphor brainstorming, and drafting structured storyboard tables before Antigravity implements code or acquires assets. *(A dedicated ChatGPT starter prompt is planned for a subsequent phase.)*

---

## 3. Required Tools vs. Optional Components

> **Current Note:** Node.js (`>= 20.19.0`), npm, and Git are required. Ajv, React, React DOM, and Remotion are pinned in the lockfile; TypeScript and React type definitions are pinned development tools. Remotion 4.0.550, its exact-version CLI, root registration, an isolated synthetic composition, safe demo-render commands, and a no-overwrite Remotion config are included. FFmpeg/FFprobe workflows, WhisperX, and asset-deduplication tools are not yet integrated.

| Component | Status | Role | Licensing Note |
| :--- | :--- | :--- | :--- |
| **Node.js (`>= 20.19.0`) & npm** | **Required (Phase 1+)** | Security modules, tests, & future CLI orchestration | Node.js MIT |
| **Git (`2.x`)** | **Required (Phase 1+)** | Version control for template & user projects | GPLv2 |
| **React 19.3.1 + Remotion 4.0.550** | **Installed (Phase 3.1–3.10)** | Typed motion primitives, composition registration, CLI rendering | React MIT; Remotion has separate license and eligibility terms |
| **Remotion CLI / Studio** | **Installed (Phase 3.9)** | Composition discovery, Studio preview, local MP4 rendering | Separate Remotion license; review the terms for the pinned 4.0.550 version |
| **FFmpeg & FFprobe** | *Planned (Audio/QC Phase)* | Video inspection, loudness measurement, freeze/black detection, muxing | Separately installed by user; verify build & codec licenses |
| **WhisperX + PyTorch** | *Optional (Alignment Phase)* | Local word-level transcription & forced alignment | Separately installed in isolated Python `.venv`; check model weight licenses |
| **Perceptual Dedup (`Pillow`, `imagehash`, `fpcalc`)** | *Optional (Asset Phase)* | Pre-download image/video/audio duplicate detection | Separately installed in isolated Python `.venv` |

---

## 4. External User Workspace Architecture

Your channel identity, voiceovers, scripts, downloaded stock clips, and rendered videos **never** live inside `antigravity-longform-video/`:

- **Public Template Repo (`antigravity-longform-video/`):** Read-only framework, themes, primitives, security guards, docs, and `.agents/` workflows.
- **External User Project (`<USER_PROJECT_DIR>/`):** Created outside this repo via a future `init-project` command (`templates/starter-project/`). All CLI writes are sandboxed strictly inside `<USER_PROJECT_DIR>` by [`cli/lib/pathSandbox.mjs`](./cli/lib/pathSandbox.mjs).

---

## 5. Planned Workflow Pillars (Under Development)

- **Channel Style Customization (*Partially Implemented*):** External JSON configuration, three immutable theme presets, WCAG contrast diagnostics, local Inter/JetBrains Mono WOFF2 fonts, typed React/Remotion motion primitives, scene sequencing, an isolated synthetic composition, safe synthetic CLI render commands, and a read-only external-workspace render preflight are implemented. Controlled production rendering and audio mastering profiles remain planned. See [`docs/STYLE_CUSTOMIZATION.md`](./docs/STYLE_CUSTOMIZATION.md), [`docs/MOTION_PRIMITIVES.md`](./docs/MOTION_PRIMITIVES.md), and [`docs/SYNTHETIC_DEMO.md`](./docs/SYNTHETIC_DEMO.md).
- **Asset Licensing & Deduplication (*Planned*):** Canonical JSON asset registry with CSV export, offline license snapshots, SHA-256 + canonical ID + perceptual hash duplicate checks **before** downloading, and strict `UNVERIFIED` blocking for memes or untrusted media. See [`docs/LICENSING_AND_COMPLIANCE.md`](./docs/LICENSING_AND_COMPLIANCE.md) and [`docs/ASSET_DEDUPLICATION.md`](./docs/ASSET_DEDUPLICATION.md).
- **Voiceover Synchronization (*Planned*):** Read-only WhisperX forced alignment locking original voiceover SHA-256 hashes (`.protected-manifest.json`) so source narration is never trimmed, stretched, or overwritten. See [`docs/WHISPERX_SETUP.md`](./docs/WHISPERX_SETUP.md).
- **Preview & Final-Render Gates (*Planned*):** Mandatory `1280×720` review preview + FFmpeg freeze/black/loudness inspection and human sign-off before high-resolution final export.

---

## 6. Installation & Current Verified Commands

### Available Today (Phases 1–3.10 source, tests, and synthetic render workflow)

1. Clone or open `antigravity-longform-video` locally.
2. Install the locked dependency set without running package lifecycle scripts:
   ```bash
   npm ci --ignore-scripts
   ```
3. Run syntax verification, TypeScript checking, and the native Node unit test suite:
   ```bash
   npm run check:syntax
   npm run check:types
   npm test
   ```

The synthetic composition is registered at `demo/src/index.tsx`. Its source and timeline metadata are type-checked and unit-tested. The repository includes `npm run remotion:compositions`, `npm run remotion:studio`, `npm run render:demo:preview`, and `npm run render:demo:high-quality`. Both render commands target the ignored `renders/` directory and explicitly refuse to overwrite existing files. A 7.8-second 1280×720 demo MP4 has been locally rendered and FFprobe-checked; CI does not render MP4s. See [`docs/SYNTHETIC_DEMO.md`](./docs/SYNTHETIC_DEMO.md).

### Safe external-workspace preflight

A read-only render preflight is available:

```bash
npm run render:preflight -- --project-dir "<ABSOLUTE_EXTERNAL_PROJECT_DIR>" --profile preview --output previews/episode-01.mp4
```

Use `--profile final` with an output under `renders/` or `exports/` to validate a final-profile request. The command validates project/style config, protected SHA-256 files, and an unused workspace-relative MP4 destination. It does not create folders, render, or overwrite files. See [`docs/RENDER_PREFLIGHT.md`](./docs/RENDER_PREFLIGHT.md). A controlled Remotion executor is a later phase.

### Future Phases (Not Yet Operational)

Production-workspace Remotion execution, final-render approval, FFmpeg/FFprobe quality control, WhisperX Python alignment, `init-project`, `check-asset`, and `run-qc` remain **under development** and are documented in [`docs/ROADMAP.md`](./docs/ROADMAP.md). Do not treat the fixed synthetic demo scripts as production render commands.
