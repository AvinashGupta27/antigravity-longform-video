# Synthetic Remotion Composition

This directory contains a deliberately self-contained Remotion composition used to exercise the repository's typed primitives and scene timeline.

## Composition

- ID: `SyntheticSceneDemo`
- Canvas: `1280 × 720`
- Frame rate: `30 FPS`
- Duration: `234 frames` (`7.8 seconds`)
- Scenes: opening, timing, sequence
- Transitions: one 18-frame fade and one 18-frame wipe

The duration is calculated from the same scene timing metadata used by `SceneSeries`; it is not maintained as a second hardcoded timeline value.

## Entry point and registration

`demo/src/index.tsx` calls Remotion's `registerRoot()` with the `Root` component. `Root` registers the synthetic composition using the pinned Remotion `Composition` API.

The root `remotion.config.ts` sets `Config.setOverwriteOutput(false)`. Remotion's local render default otherwise permits overwriting existing output files. The project also passes `--overwrite=false` explicitly in both demo render scripts. An existing output therefore causes the render to fail safely instead of silently replacing a previous file.

## Commands

Run from the repository root after installing dependencies:

| Command | Purpose |
| --- | --- |
| `npm run remotion:compositions` | List registered compositions. |
| `npm run remotion:studio` | Open Remotion Studio for the synthetic demo entry point. |
| `npm run render:demo:preview` | Faster, lower-size H.264 preview (CRF 28, veryfast preset, JPEG frame capture). |
| `npm run render:demo:high-quality` | Higher-quality H.264 demo render (CRF 18, medium preset, PNG frame capture). |

Both render commands write to fixed paths under `renders/`, which is ignored by Git:

- `renders/synthetic-demo-preview.mp4`
- `renders/synthetic-demo-high-quality.mp4`

They do not delete, rename, back up, or replace existing files. To render again, choose a new output filename in `package.json` or move the previous demo output yourself after verifying it. Do not add `--overwrite=true` to these commands.

The high-quality command is still a 1280×720 synthetic demonstration. It is not a production master or a substitute for a channel's configured resolution, narration, audio mix, asset validation, or QC.

## Isolation boundary

All visual content is generated from inline typography, shapes, and CSS gradients. This demo does not read or write user projects, use production media, load external URLs, acquire assets, or depend on any PROBE episode files. Render outputs are confined to the repository's ignored `renders/` directory by the fixed scripts.

The scripts are deliberately demo-specific. Generic production renders still need a dedicated command that validates an external user workspace and output path against the template boundary, symlinks, protected originals, and overwrite policy before invoking Remotion.

## Verification

The maintainer locally rendered the preview using Remotion CLI 4.0.550 and checked it with FFprobe:

- H.264, 1280×720, 30 FPS
- 234 frames / 7.8 seconds
- approximately 140 kB

The GitHub Actions workflow validates dependency installation, syntax, TypeScript, and unit tests; it does not render or inspect the MP4. Local render success should not be inferred from CI alone.
