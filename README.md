# Long-Form Video Production with Antigravity (`antigravity-longform-video`)

> **Status:** **Phases 1–2 complete; Phase 3 in progress** — Security, Configuration, Themes, Fonts, Motion Primitives, Synthetic Composition, and Controlled Preview Rendering (`v0.1.0-alpha.1`)  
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

> **Current Note:** Node.js (`>= 20.19.0`), npm, and Git are required. Ajv, React, React DOM, and Remotion are pinned in the lockfile; TypeScript and React type definitions are pinned development tools. Remotion CLI 4.0.550, root registration, an isolated synthetic composition, safe demo-render commands, external-workspace preflight, and a controlled synthetic preview executor are included. Production FFmpeg/FFprobe QC, WhisperX, and asset-deduplication tools are not yet integrated.

| Component | Status | Role | Licensing Note |
| :--- | :--- | :--- | :--- |
| **Node.js (`>= 20.19.0`) & npm** | **Required (Phase 1+)** | Security modules, tests, and render orchestration | Node.js MIT |
| **Git (`2.x`)** | **Required (Phase 1+)** | Version control for template and user projects | GPLv2 |
| **React 19.3.1 + Remotion 4.0.550** | **Installed (Phase 3.1–3.12)** | Typed motion primitives, composition registration, CLI rendering | React MIT; Remotion has separate license and eligibility terms |
| **Remotion CLI / Studio** | **Installed (Phase 3.9)** | Composition discovery, Studio preview, local MP4 rendering | Separate Remotion license; review the terms for the pinned 4.0.550 version |
| **FFmpeg & FFprobe** | **Required for Phase 3.12 local preview verification** | Verify rendered MP4 codec, resolution, FPS, and duration | Install separately or set `FFPROBE_PATH`; verify build and codec licenses |
| **WhisperX + PyTorch** | *Optional (Alignment Phase)* | Local word-level transcription and forced alignment | Separately installed in isolated Python `.venv`; check model weight licenses |
| **Perceptual Dedup (`Pillow`, `imagehash`, `fpcalc`)** | *Optional (Asset Phase)* | Pre-download image/video/audio duplicate detection | Separately installed in isolated Python `.venv` |

---

## 4. External User Workspace Architecture

Your channel identity, voiceovers, scripts, downloaded stock clips, and rendered videos **never** live inside `antigravity-longform-video/`:

- **Public Template Repo (`antigravity-longform-video/`):** Read-only framework, themes, primitives, security guards, docs, and `.agents/` workflows.
- **External User Project (`<USER_PROJECT_DIR>/`):** Created outside this repo via a future `init-project` command (`templates/starter-project/`). All CLI writes are sandboxed strictly inside `<USER_PROJECT_DIR>` by [`cli/lib/pathSandbox.mjs`](./cli/lib/pathSandbox.mjs).

---

## 5. Planned Workflow Pillars (Under Development)

- **Channel Style Customization (*Partially Implemented*):** External JSON configuration, three immutable theme presets, WCAG contrast diagnostics, local Inter/JetBrains Mono WOFF2 fonts, typed React/Remotion motion primitives, scene sequencing, an isolated synthetic composition, safe synthetic CLI render commands, and read-only external-workspace preflight are implemented. Controlled production rendering and audio mastering profiles remain planned. See [`docs/STYLE_CUSTOMIZATION.md`](./docs/STYLE_CUSTOMIZATION.md), [`docs/MOTION_PRIMITIVES.md`](./docs/MOTION_PRIMITIVES.md), and [`docs/SYNTHETIC_DEMO.md`](./docs/SYNTHETIC_DEMO.md).
- **Asset Licensing & Deduplication (*Planned*):** Canonical JSON asset registry with CSV export, offline license snapshots, SHA-256 + canonical ID + perceptual hash duplicate checks **before** downloading, and strict `UNVERIFIED` blocking for memes or untrusted media. See [`docs/LICENSING_AND_COMPLIANCE.md`](./docs/LICENSING_AND_COMPLIANCE.md) and [`docs/ASSET_DEDUPLICATION.md`](./docs/ASSET_DEDUPLICATION.md).
- **Voiceover Synchronization (*Planned*):** Read-only WhisperX forced alignment locking original voiceover SHA-256 hashes (`.protected-manifest.json`) so source narration is never trimmed, stretched, or overwritten. See [`docs/WHISPERX_SETUP.md`](./docs/WHISPERX_SETUP.md).
- **Preview & Final-Render Gates (*Planned*):** Production `1280×720` review previews, FFmpeg/FFprobe inspection, and human sign-off before high-resolution final export.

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

### Future Phases (Not Yet Operational)

External project composition registration, story/scene props, user-media loading, final-render approval, production render manifests, audio routing, production FFmpeg QC, WhisperX Python alignment, `init-project`, `check-asset`, and `run-qc` remain **under development** and are documented in [`docs/ROADMAP.md`](./docs/ROADMAP.md). Do not use the synthetic demo renderer to produce or deliver production episodes.

---

## 7. Reporting Bugs & Contributing

- Security issues: See [`SECURITY.md`](./SECURITY.md).
- Code and documentation contributions: See [`CONTRIBUTING.md`](./CONTRIBUTING.md).
- License terms: Original code is **Apache-2.0** ([`LICENSE`](./LICENSE)); third-party notices and disclaimers are in [`NOTICE.md`](./NOTICE.md).
