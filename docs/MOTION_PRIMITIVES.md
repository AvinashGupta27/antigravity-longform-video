# Motion Primitives — Phases 3.1–3.4

## Current scope

The typed React primitives are stage components:

- `RevealMask`: directional clip-path reveal (`left`, `right`, `up`, `down`).
- `SlideStage`: directional stage entrance with configurable distance, timing, and optional fade.
- `TypewriterText`: progressive text reveal at a constant grapheme-cluster pace.
- `WordEmphasis`: highlights individual word tokens within caller-supplied frame intervals.
- `ImageStage`: still-image stage rendered through Remotion's loading-aware `Img` component.

Frame-driven components use Remotion's `useCurrentFrame()` and must run inside a Remotion composition or Player context. `ImageStage` uses Remotion's `Img` component and must also run inside a Remotion render context. None of these components create a composition, read project files, download assets, or render a complete video by themselves.

## API

Import from `packages/primitives/src/stages/index.ts`.

### Stage and motion components

The caller owns layout, dimensions, typography, colors, and child content. No channel-specific visual style is forced.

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

`WordEmphasis` accepts an ordered `words` array. Each token has:

- `text`: non-empty visible token text (punctuation can be included).
- `startFrame`: non-negative integer frame at which emphasis begins.
- `endFrame`: integer frame at which emphasis ends (exclusive).
- `separatorAfter`: optional exact text inserted after the token; defaults to one space between tokens.

Intervals use half-open boundaries: a token is active when `startFrame <= currentFrame < endFrame`. Gaps are allowed. Overlapping intervals are allowed and may highlight more than one word. Tokens must be ordered by non-decreasing `startFrame`. By default, active tokens use bold text; active/inactive inline styles and class names can be supplied by the caller.

The complete assembled sentence remains available to assistive technology while the animated token layer is hidden from it. This component accepts frame values only. Converting WhisperX timestamps (seconds) into frame intervals requires a separate adapter using the composition FPS and is not part of this slice.

### ImageStage

`ImageStage` accepts:

- required `src`: an image URL or a path obtained from Remotion's `staticFile()`.
- required `alt`: an accessible description; pass an empty string only when the image is decorative.
- `fit`: `cover` (default), `contain`, `fill`, `none`, or `scale-down`.
- `position`: CSS `object-position` value (default `center`).
- optional `className` and `style`.

The image fills its parent box by default. The parent or supplied style must define usable dimensions. The supplied `style` is merged last and can override defaults. Remotion's `Img` waits for the image to load before rendering a frame, unlike a plain native image element. This is a still-image primitive; it does not handle video clips, transitions, cropping metadata, or asset acquisition.

## Pure helpers

- `packages/primitives/src/utils/frameProgress.mjs`: `getFrameProgress(frame, options)` and `easeOutCubic(progress)`.
- `packages/primitives/src/utils/textReveal.mjs`: `splitGraphemes(text)` and `getVisibleGraphemeCount(progress, graphemeCount)`.
- `packages/primitives/src/utils/wordEmphasis.mjs`: `getActiveWordIndices(frame, words)`.
- `packages/primitives/src/utils/imageFit.mjs`: `resolveImageFit(fit)`.

The pure helpers are tested independently from Remotion's rendering context.

## Not implemented in these slices

- Remotion CLI, Studio, composition registration, or rendering commands.
- Video media components, scene transitions, or transition timing utilities.
- Audio routing, speech ducking, SFX scheduling, or mastering.
- WhisperX timestamp conversion or speech-synchronized rendering.
- Asset fetching, episode/project file access, or timeline generation.
- Remaining typography, media, comparison, and diagram primitives.

See [ROADMAP.md](./ROADMAP.md) for the remaining Phase 3 work.
