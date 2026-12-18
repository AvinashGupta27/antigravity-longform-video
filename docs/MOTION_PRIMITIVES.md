# Motion Primitives — Phases 3.1–3.2

## Current scope

The typed React primitives are frame-driven stage components:

- `RevealMask`: directional clip-path reveal (`left`, `right`, `up`, `down`).
- `SlideStage`: directional stage entrance with configurable distance, timing, and optional fade.
- `TypewriterText`: progressive text reveal at a constant grapheme-cluster pace.

They use Remotion's `useCurrentFrame()` and must run inside a Remotion composition or Player context. They do not create a composition, read project files, download assets, or render video by themselves.

## API

Import from `packages/primitives/src/stages/index.ts`.

All three components accept optional `className` and `style` props. The caller owns layout, dimensions, typography, colors, and child content. No channel-specific visual style is forced.

`RevealMask` and `SlideStage` accept:

- `durationInFrames` (positive frame count; defaults to 18)
- `delayInFrames` (non-negative; defaults to 0)
- `direction` (`left`, `right`, `up`, `down`)

`SlideStage` also accepts `distancePx` (default 48) and `fadeIn` (default true).

`TypewriterText` accepts:

- required `text` string
- `durationInFrames` (defaults to 30)
- `delayInFrames` (defaults to 0)

The text reveal segments Unicode grapheme clusters with `Intl.Segmenter`, so combining marks and joined emoji are not revealed as broken fragments. Its visible animated text is hidden from assistive technology while the complete string remains available in a visually hidden text node. The reveal does not synchronize itself to speech; callers must choose timing or provide a future alignment-driven layer.

## Timing helpers

- `packages/primitives/src/utils/frameProgress.mjs`: `getFrameProgress(frame, options)` and `easeOutCubic(progress)`.
- `packages/primitives/src/utils/textReveal.mjs`: `splitGraphemes(text)` and `getVisibleGraphemeCount(progress, graphemeCount)`.

The helpers are pure apart from the standard `Intl.Segmenter` API and are tested independently from Remotion's rendering context.

## Not implemented in these slices

- Remotion CLI, Studio, composition registration, or rendering commands.
- Audio routing, speech ducking, SFX scheduling, or mastering.
- Asset fetching, episode/project file access, or timeline generation.
- Remaining typography, transition, media, comparison, and diagram primitives.

See [ROADMAP.md](./ROADMAP.md) for the remaining Phase 3 work.
