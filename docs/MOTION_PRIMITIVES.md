# Motion Primitives — Phases 3.1–3.6

## Current scope

The typed React primitives are stage components:

- `RevealMask`: directional clip-path reveal (`left`, `right`, `up`, `down`).
- `SlideStage`: directional stage entrance with configurable distance, timing, and optional fade.
- `TypewriterText`: progressive text reveal at a constant grapheme-cluster pace.
- `WordEmphasis`: highlights individual word tokens within caller-supplied frame intervals.
- `ImageStage`: still-image stage rendered through Remotion's loading-aware `Img` component.
- `VideoStage`: video stage rendered through Remotion's `Video` component from `@remotion/media`.
- `TransitionStage`: frame-driven fade, slide, wipe, and hard-cut entrance/exit effects around one stage.

Frame-driven components use Remotion's `useCurrentFrame()` and must run inside a Remotion composition or Player context. Media components also require a Remotion render context. None of these components create a composition, sequence separate scenes, read project files, download assets, or render a complete video by themselves.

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

Intervals use half-open boundaries: a token is active when `startFrame <= currentFrame < endFrame`. Gaps are allowed. Overlapping intervals are allowed and may highlight more than one token. Tokens must be ordered by non-decreasing `startFrame`. By default, active tokens use bold text; active/inactive inline styles and class names can be supplied by the caller.

The complete assembled sentence remains available to assistive technology while the animated token layer is hidden from it. This component accepts frame values only. Converting WhisperX timestamps (seconds) into frame intervals requires a separate adapter using the composition FPS and is not part of this slice.

### ImageStage

`ImageStage` accepts:

- required `src`: an image URL or a path obtained from Remotion's `staticFile()`.
- required `alt`: an accessible description; pass an empty string only when the image is decorative.
- `fit`: `cover` (default), `contain`, `fill`, `none`, or `scale-down`.
- `position`: CSS `object-position` value (default `center`).
- optional `className` and `style`.

The image fills its parent box by default. The parent or supplied style must define usable dimensions. The supplied `style` is merged last and can override defaults. Remotion's `Img` waits for the image to load before rendering a frame, unlike a plain native image element. This is a still-image primitive; it does not handle video clips, transitions, cropping metadata, or asset acquisition.

### VideoStage

`VideoStage` accepts:

- required `src`: a video URL or a path obtained from Remotion's `staticFile()`.
- required `alt`: an accessible description; pass an empty string for decorative footage.
- `fit`: `contain` (default), `cover`, `fill`, `none`, or `scale-down`.
- `playbackRate`: finite positive speed multiplier (default `1`; reverse playback is not supported).
- `trimBefore`: optional non-negative trim measured in frames at the composition FPS.
- `durationInFrames`: optional positive number of source frames selected starting at `trimBefore`. At constant playback speed, the clip occupies `durationInFrames / playbackRate` frames on the parent timeline.
- `muted`: whether to drop source audio (default `true` so the future audio router can own the soundtrack).
- `loop`: whether to repeat the source when it ends (default `false`).
- optional `className` and `style`.

The component fills its parent box by default. Use `muted={false}` only when the source video's audio should be included in the composition. The style object is applied to the video canvas and can override the default dimensions. The `Video` component from `@remotion/media` is the recommended API for new Remotion compositions; it uses frame-accurate video extraction during rendering and supports buffering behavior in Player previews.

For local media, keep the file in the composition's public assets directory and pass a path from `staticFile()`. Remote video URLs must permit cross-origin requests for browser-based media access. The component does not download or register assets, inspect source licenses, create a timeline, or route audio tracks.

### TransitionStage

`TransitionStage` wraps one stage and evaluates styles against the current Remotion frame. It accepts:

- `children`: the scene or stage content.
- `enter`: optional entrance effect, evaluated from frame 0 of the current sequence.
- `exit`: optional exit effect, with a required `startFrame` relative to the current sequence.
- `className` and `style`: wrapper class and layout/decoration styles.

Supported effects:

- `{ type: "cut" }`: no entrance animation; for an exit, hides the stage immediately at `startFrame`.
- `{ type: "fade", durationInFrames }`: opacity entrance or exit.
- `{ type: "slide", durationInFrames, direction, distancePx }`: translation from/toward one edge; direction defaults to `left`, distance defaults to 48 px.
- `{ type: "wipe", durationInFrames, direction }`: clip-path reveal or conceal from one edge; direction defaults to `left`.

Animated effects use cubic ease-out progress. Exit styles take precedence over entrance styles when both set the same CSS property. The `style` prop controls layout and decoration; transition-controlled `opacity`, `transform`, and `clipPath` are applied after it.

Example:

```tsx
<TransitionStage
  enter={{ type: "wipe", direction: "left", durationInFrames: 18 }}
  exit={{ type: "fade", durationInFrames: 12, startFrame: 240 }}
  style={{ width: "100%", height: "100%" }}
>
  <ImageStage src={staticFile("scene.webp")} alt="City skyline" />
</TransitionStage>
```

This primitive controls a single wrapper only. It does not automatically sequence scenes, calculate overlap, create crossfades between separate scenes, or resolve which frame a scene should start/end on. The parent composition remains responsible for sequence placement and duration.

## Pure helpers

- `packages/primitives/src/utils/frameProgress.mjs`: `getFrameProgress(frame, options)` and `easeOutCubic(progress)`.
- `packages/primitives/src/utils/textReveal.mjs`: `splitGraphemes(text)` and `getVisibleGraphemeCount(progress, graphemeCount)`.
- `packages/primitives/src/utils/wordEmphasis.mjs`: `getActiveWordIndices(frame, words)`.
- `packages/primitives/src/utils/imageFit.mjs`: `resolveImageFit(fit)`.
- `packages/primitives/src/utils/videoOptions.mjs`: `resolveVideoOptions(options)`.
- `packages/primitives/src/utils/transitionStyle.mjs`: `getTransitionStyle(frame, options)`.

The pure helpers are tested independently from Remotion's rendering context.

## Not implemented in these slices

- Remotion CLI, Studio, composition registration, or rendering commands.
- Automatic scene sequencing, scene overlap, or crossfades between separate compositions.
- Audio routing, speech ducking, SFX scheduling, or mastering.
- WhisperX timestamp conversion or speech-synchronized rendering.
- Asset fetching, episode/project file access, or timeline generation.
- Remaining typography, media, comparison, and diagram primitives.

See [ROADMAP.md](./ROADMAP.md) for the remaining Phase 3 work.
