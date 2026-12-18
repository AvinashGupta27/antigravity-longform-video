# Controlled Synthetic Preview Rendering (Phase 3.12)

Phase 3.12 connects the read-only render preflight to the pinned Remotion CLI for one controlled end-to-end test. It renders only the repository-owned `SyntheticSceneDemo` composition into an external workspace.

This is **not yet a production episode renderer**. It does not consume an episode storyboard, voiceover, media assets, captions, or project-specific scene code. It does not support final masters.

## Usage

Create or use an external project workspace with a schema-valid `project.config.json` and any referenced `style.override.json`. Then run from the template repository:

```powershell
npm run render:external:preview -- --project-dir "D:\\VideoProjects\\ChannelA" --output previews\\synthetic-check.mp4
```

FFprobe must be available on `PATH`. To use a specific executable:

```powershell
npm run render:external:preview -- --project-dir "D:\\VideoProjects\\ChannelA" --output previews\\synthetic-check.mp4 --ffprobe "C:\\ffmpeg\\bin\\ffprobe.exe"
```

## What the runner does

1. Runs the complete render preflight for the external workspace.
2. Requires the calculated preview dimensions to match the synthetic composition (1280×720 at 30 FPS).
3. Creates the output parent folders one segment at a time, rejecting symlinks, junctions, and non-directory segments.
4. Re-runs preflight after directory creation.
5. Renders the fixed `SyntheticSceneDemo` composition to a unique temporary MP4 in the same output folder. It calls the local Remotion CLI through `node` with an argument array and `shell: false`; it never constructs a shell command.
6. Uses a low-cost muted H.264 preview profile (CRF 28, veryfast preset, JPEG frame capture) and passes `--overwrite=false`.
7. Re-verifies all protected originals against the SHA-256 manifest.
8. Uses FFprobe to verify H.264, 1280×720, 30 FPS, 7.8 seconds, and a non-empty file.
9. Publishes the verified temporary render with an atomic same-volume hard link. If the final path appears during rendering, publication fails rather than overwriting it.
10. Removes its temporary staging output on failure.

The result reports only workspace-relative paths. It never writes into the template repository or production paths.

## Hard boundaries

- Only the repository-owned `demo/src/index.tsx` / `SyntheticSceneDemo` pair is accepted.
- Only the `preview` profile is supported; output must be under the external workspace's `previews/` directory.
- Project preview dimensions must resolve to exactly 1280×720 at 30 FPS.
- Existing output paths are rejected. There is no overwrite or force flag.
- This runner does not create or modify a project config or protected source file.
- A successful run verifies only the synthetic video, not an episode render.
- Final-render confirmation, external project composition entry points, scene/storyboard inputs, user media handling, audio routing, render manifests, and production FFprobe/QC policies remain separate planned work.

## Failure behavior

If preflight, rendering, post-render hash checks, FFprobe, metadata validation, or publication fails, the final output path is not published. A temporary staging file created by this process is removed where it remains a regular file. Existing destination files are never removed or replaced.
