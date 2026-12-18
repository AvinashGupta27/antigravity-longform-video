# Motion Primitives — Phases 3.1–3.10

## Current scope

The typed React primitives are stage components:

- `RevealMask`: directional clip-path reveal (`left`, `right`, `up`, `down`).
- `SlideStage`: directional stage entrance with configurable distance, timing, and optional fade.
- `TypewriterText`: progressive text reveal at a constant grapheme-cluster pace.
- `WordEmphasis`: highlights individual word tokens within caller-supplied frame intervals.
- `ImageStage`: still-image stage rendered through Remotion's loading-aware `Img` component.
- `VideoStage`: video stage rendered through Remotion's `Video` component from `@remotion/media`.
- `TransitionStage`: frame-driven fade, slide, wipe, and hard-cut entrance/exit effects around one stage.
- `SceneSeries`: orders scenes in one composition and places incoming animated transitions over the preceding scene.

## Synthetic composition registration

`demo/src/index.tsx` is the Remotion entry point and calls `registerRoot(Root)`. `demo/src/Root.tsx` registers `SyntheticSceneDemo` as a `1280 × 720`, `30 FPS` composition. The duration is derived from the three-scene timeline in `demo/src/demoConfig.mjs`: two incoming 18-frame overlaps reduce the combined sequence to 234 frames (7.8 seconds).

The demo uses only inline CSS and typography. It contains no real channel assets, voiceovers, downloaded media, or user-project paths. See [SYNTHETIC_DEMO.md](./SYNTHETIC_DEMO.md) for its isolation boundary and render commands.

## CLI workflow and safety

The repository pins `@remotion/cli` to `4.0.550`. Use the npm scripts from the repository root:

- `npm run remotion:compositions`: discover composition IDs.
- `npm run remotion:studio`: open the demo in Remotion Studio.
- `npm run render:demo:preview`: fast preview profile.
- `npm run render:demo:high-quality`: higher-quality synthetic demo profile.

The root `remotion.config.ts` calls `Config.setOverwriteOutput(false)`, and both fixed-path render scripts also pass `--overwrite=false`. Existing demo output is never silently replaced. The demo outputs are under the Git-ignored `renders/` directory.

These scripts are demonstration-only. The high-quality demo remains 1280×720 and is not a production master. Generic production rendering must first validate an external project workspace and output path using the path sandbox and protected-file modules; that wrapper is not implemented yet.

## External render preflight

The repository includes a read-only external-workspace render preflight. It validates project/style configuration, checks protected SHA-256 originals, and rejects unsafe, profile-mismatched, or existing MP4 output paths. It does not invoke Remotion or write output. See [RENDER_PREFLIGHT.md](./RENDER_PREFLIGHT.md).
