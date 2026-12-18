# Long-Form Video Production with Antigravity (`antigravity-longform-video`)

> **Status:** **Minimum End-to-End Episode Pipeline Implemented (`feat/episode-production-pipeline`)** — Security, Configuration, Themes, Fonts, Motion Primitives, Episode Composition, Preview/Approval/Final CLI, Exact Asset Registry & Basic FFprobe/FFmpeg QC (`v0.1.0-alpha.1`)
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

> **Current Note:** Node.js (`>= 20.19.0`), npm, Git, and FFmpeg/FFprobe are required for full episode preview/final rendering and QC. Remotion 4.0.550, React 19.3.1, Ajv 8.20.0, external episode schema/alignment parsing, exact-file SHA-256 asset registry, and `npm run episode` (`register-asset`, `preview`, `approve`, `final`) are implemented. Multi-track audio ducking/mastering, WhisperX execution, perceptual deduplication, and advanced freeze/black/loudness QC remain planned.

| Component | Status | Role | Licensing Note |
| :--- | :--- | :--- | :--- |
| **Node.js (`>= 20.19.0`) & npm** | **Required (Phase 1+)** | Security modules, tests, and episode/render CLI | Node.js MIT |
| **Git (`2.x`)** | **Required (Phase 1+)** | Version control for template and user projects | GPLv2 |
| **React 19.3.1 + Remotion 4.0.550** | **Installed (Phase 3)** | Typed motion primitives, `EpisodeMaster` & `SyntheticSceneDemo` rendering | React MIT; Remotion has separate license and eligibility terms |
| **Remotion CLI / Studio** | **Installed (Phase 3.9+)** | Composition discovery, Studio preview, local MP4 rendering | Separate Remotion license; review the terms for the pinned 4.0.550 version |
| **FFmpeg & FFprobe** | **Required for preview/final QC** | Verify rendered MP4 codec, resolution, FPS, duration, audio presence, decode integrity | Install separately or pass `--ffprobe` / `--ffmpeg`; verify build and codec licenses |
| **WhisperX + PyTorch** | *Optional (Not Required)* | Existing WhisperX-style or word-level alignment JSON works directly; WhisperX runner planned | Separately installed in isolated Python `.venv` if used to generate alignments |
| **Perceptual Dedup (`Pillow`, `imagehash`, `fpcalc`)** | *Optional (Planned)* | Exact SHA-256 / sourceId / URL deduplication is active; perceptual hashing planned | Separately installed in isolated Python `.venv` |

---

## 4. External User Workspace Architecture

Your channel identity, voiceovers, scripts, downloaded stock clips, and rendered videos **never** live inside `antigravity-longform-video/`:

- **Public Template Repo (`antigravity-longform-video/`):** Read-only framework, themes, primitives, security guards, docs, and `.agents/` workflows.
- **External User Project (`<USER_PROJECT_DIR>/`):** Created outside this repo via a future `init-project` command (`templates/starter-project/`). All CLI writes are sandboxed strictly inside `<USER_PROJECT_DIR>` by [`cli/lib/pathSandbox.mjs`](./cli/lib/pathSandbox.mjs).

---

## 5. Planned Workflow Pillars (Under Development)

- **Channel Style & Episode Pipeline (*Minimal Usable Pipeline Implemented*):** External JSON configuration (`project.config.json`, `style.override.json`, `episodes/*.json`), immutable presets, WCAG contrast checks, bundled fonts, typed Remotion primitives, `EpisodeMaster` composition, allowlisted read-only asset server, `1280×720` preview rendering, human approval receipts, and full-resolution final exports are implemented. Multi-track SFX/music ducking and audio mastering profiles remain planned. See [`docs/STYLE_CUSTOMIZATION.md`](./docs/STYLE_CUSTOMIZATION.md) and [`docs/MOTION_PRIMITIVES.md`](./docs/MOTION_PRIMITIVES.md).
- **Asset Licensing & Exact Deduplication (*Implemented for Local Workspace Assets; Perceptual Planned*):** External JSON asset registry (`assets/registry/asset-registry.json`) with SHA-256, `sourceId`, and `sourceUrl` exact duplicate detection and `unverified`/`blocked` gating is implemented in `packages/assets/`. CSV export and perceptual pHash/fpcalc matching remain planned.
- **Voiceover Synchronization (*Alignment JSON Ingestion Implemented; WhisperX Runner Planned*):** Ingests existing WhisperX (`segments[].words[]`) or flat (`words[]`) JSON alignments without requiring WhisperX installation, locks source audio and alignments in `.protected-manifest.json`, and maps timestamps into scene-local `WordEmphasis` frame ranges.
- **Preview & Final-Render Gates (*Implemented*):** `1280×720` preview generation into `previews/`, explicit human approval receipts (`previews/*.approval.json`) verified against source/preview SHA-256 hashes, `--confirm-final-render` enforcement before `renders/` or `exports/` output, and FFprobe/FFmpeg video+audio+decode integrity checks.

---

## 6. Installation & Current Verified Commands

### Available Today (Phases 1–3.12 source and tests)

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

The synthetic composition is registered at `demo/src/index.tsx`. The repository includes `npm run remotion:compositions`, `npm run remotion:studio`, `npm run render:demo:preview`, and `npm run render:demo:high-quality`. It also includes a controlled synthetic preview executor:

```powershell
npm run render:external:preview -- --project-dir "<ABSOLUTE_EXTERNAL_PROJECT_DIR>" --output previews\synthetic-check.mp4
```

This renders only the repository-owned `SyntheticSceneDemo` into an external project's `previews/` folder. It rechecks protected SHA-256 files after rendering and verifies the output with FFprobe before publishing. The external project preview settings must resolve to exactly 1280×720 at 30 FPS. This is a synthetic renderer integration test, **not** an episode renderer or final-master workflow. See [`docs/RENDER_EXECUTION.md`](./docs/RENDER_EXECUTION.md).

### Safe external-workspace preflight

A read-only preflight remains available separately:

```bash
npm run render:preflight -- --project-dir "<ABSOLUTE_EXTERNAL_PROJECT_DIR>" --profile preview --output previews/episode-01.mp4
```

It validates configuration, protected hashes, output location, and overwrite policy without creating folders or invoking Remotion. See [`docs/RENDER_PREFLIGHT.md`](./docs/RENDER_PREFLIGHT.md).

### Episode Production Workflow (External Workspace)

Given an external workspace with `project.config.json`, optional `style.override.json`, `episodes/<id>.episode.json`, `voiceover/raw/*`, `voiceover/alignments/*.json`, and `assets/media/*`:

1. Register workspace media with exact duplicate detection & SHA-256 protection:
   ```powershell
   npm run episode -- register-asset --project-dir "<EXT_DIR>" --id diagram-01 --path assets/media/diagram.png --kind image --license "CC0-1.0"
   ```
2. Render a low-cost `1280×720` preview (locks originals + checks FFprobe/FFmpeg video, audio, duration, and decode integrity):
   ```powershell
   npm run episode -- preview --project-dir "<EXT_DIR>" --episode episodes/ep01.episode.json --output previews/ep01-preview.mp4
   ```
3. Record explicit human approval after reviewing the preview:
   ```powershell
   npm run episode -- approve --project-dir "<EXT_DIR>" --preview previews/ep01-preview.mp4 --approved-by "YourName"
   ```
4. Render the approved full-resolution master into `renders/` or `exports/`:
   ```powershell
   npm run episode -- final --project-dir "<EXT_DIR>" --episode episodes/ep01.episode.json --approval previews/ep01-preview.approval.json --output renders/ep01-final.mp4 --confirm-final-render
   ```

### Future Phases (Not Yet Operational)

Audio ducking/SFX mastering profiles (`packages/audio/`), WhisperX Python alignment runner (`tools/whisperx/`), CSV registry export & perceptual deduplication (`tools/media-dedup/`), FFmpeg freeze/black/EBU-R128 QC, ChatGPT starter prompt, and `init-project` remain **under development** and are documented in [`docs/ROADMAP.md`](./docs/ROADMAP.md).

---

## 7. Reporting Bugs & Contributing

- Security issues: See [`SECURITY.md`](./SECURITY.md).
- Code and documentation contributions: See [`CONTRIBUTING.md`](./CONTRIBUTING.md).
- License terms: Original code is **Apache-2.0** ([`LICENSE`](./LICENSE)); third-party notices and disclaimers are in [`NOTICE.md`](./NOTICE.md).
