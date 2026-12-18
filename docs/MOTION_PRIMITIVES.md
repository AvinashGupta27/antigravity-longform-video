# Motion Primitives — Phases 3.1–3.8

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

The demo uses only inline CSS and typography. It contains no real channel assets, voiceovers, downloaded media, or user-project paths. See [SYNTHETIC_DEMO.md](./SYNTHETIC_DEMO.md) for its isolation boundary and current rendering limitation.

## Execution status

This phase registers the React composition but does not add `@remotion/cli` or claim a rendered MP4. The CLI/Studio setup and short synthetic render check remain a separate planned step.

