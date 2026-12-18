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

## Entry point

`demo/src/index.tsx` calls Remotion's `registerRoot()` with the `Root` component. `Root` registers the synthetic composition using the pinned Remotion `Composition` API.

## Isolation

All visual content is generated from inline typography, shapes, and CSS gradients. This demo does not read or write user projects, use production media, load external URLs, acquire assets, or depend on any PROBE episode files.

## Current limitation

This slice adds root registration and a typed synthetic composition only. The Remotion CLI/Studio package and a rendered MP4 integration check are not yet configured. Do not try to render this entry point until the CLI phase is complete. Unit tests validate the timing metadata and the repository CI type-checks the TSX, but those checks do not prove that an MP4 has rendered successfully.
