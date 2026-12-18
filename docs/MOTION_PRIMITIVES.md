# Motion Primitives — Phase 3.1

## Current scope

The first typed React primitives are frame-driven stage components:

- `RevealMask`: directional clip-path reveal (`left`, `right`, `up`, `down`).
- `SlideStage`: directional stage entrance with configurable distance, timing, and optional fade.

They use Remotion's `useCurrentFrame()` and must run inside a Remotion composition or Player context. They do not create a composition, read project files, download assets, or render video by themselves.

## API

Import from `packages/primitives/src/stages/index.ts`.

Both components accept:
- `durationInFrames` (positive integer recommended; defaults to 18)
- `delayInFrames` (non-negative; defaults to 0)
- `direction` (`left`, `right`, `up`, `down`)
- optional `className` and `style`

`SlideStage` also accepts `distancePx` (default 48) and `fadeIn` (default true).

The caller owns layout, dimensions, typography, colors, and child content. No channel-specific visual style is forced.

## Timing helper

`packages/primitives/src/utils/frameProgress.mjs` exports:
- `getFrameProgress(frame, { delayInFrames, durationInFrames })`
- `easeOutCubic(progress)`

These pure functions are tested independently from Remotion's rendering context.

## Not implemented in this slice

- Remotion CLI, Studio, composition registration, or rendering commands.
- Audio routing, speech ducking, SFX scheduling, or mastering.
- Asset fetching, episode/project file access, or timeline generation.
- The remaining typography, media, comparison, and diagram primitives.

See [ROADMAP.md](./ROADMAP.md) for the remaining Phase 3 work.
