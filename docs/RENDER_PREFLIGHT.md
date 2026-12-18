# Render Preflight (Phase 3.11)

The render preflight validates an external user workspace and confirms that a proposed MP4 output path is safe and unused. It is a non-writing preparation step; it does **not** invoke Remotion or create output folders.

## Requirements

- Node.js version matching the repository `engines` requirement.
- Dependencies installed in the template repository.
- An existing external project directory with a schema-valid `project.config.json`.
- If the project config names `style.override.json`, that file must exist and pass its schema.
- Any files registered in `.protected-manifest.json` must exist and match their locked SHA-256.

## Usage

Run from the template repository root. Supply an absolute external project directory, an explicit profile, and a workspace-relative MP4 path:

```powershell
npm run render:preflight -- --project-dir "D:\VideoProjects\ChannelA" --profile preview --output previews\episode-01.mp4
npm run render:preflight -- --project-dir "D:\VideoProjects\ChannelA" --profile final --output renders\episode-01-final.mp4
```

Use `--config` only when the project configuration has a different safe relative filename:

```powershell
npm run render:preflight -- --project-dir "D:\VideoProjects\ChannelA" --profile preview --output previews\episode-01.mp4 --config config\project.config.json
```

## Profiles

- `preview`: scales configured dimensions down, never up, to fit within 1280×720; preserves the configured FPS. Output must be under `previews/`.
- `final`: uses the dimensions and FPS from `project.config.json`. Output must be under `renders/` or `exports/`.

Both profiles require an `.mp4` output. Existing output files are rejected. The preflight does not offer a force-overwrite flag or create backups. Choose a fresh output filename when a destination already exists.

## Checks performed

1. Confirms that the external workspace is physically separate from the template repository.
2. Resolves config and output paths through the existing path sandbox, rejecting traversal and symlink/junction escapes.
3. Requires regular, non-symlink configuration files and validates them against the existing JSON Schemas.
4. Verifies every registered protected original against its SHA-256 hash.
5. Restricts output roots by profile and applies the existing default-reject overwrite guard.
6. Returns a JSON plan using workspace-relative paths only.

The operation is read-only: it creates no folders, writes no files, does not modify the project config, and does not launch a browser or renderer.

## Current boundary

This is the first production-render safety layer, not a completed production renderer. The controlled synthetic preview runner is implemented in Phase 3.12. External project composition entry-point selection, episode/story inputs, final-render approval, production render manifests, and production FFmpeg/FFprobe QC remain planned. Do not interpret a successful preflight as evidence that a video was rendered.
