import { planSceneTimeline } from "../../packages/primitives/src/utils/sceneTimeline.mjs";

export const SYNTHETIC_DEMO_SCENES = Object.freeze([
  Object.freeze({
    id: "opening",
    durationInFrames: 90,
  }),
  Object.freeze({
    id: "timing",
    durationInFrames: 90,
    transitionIn: Object.freeze({ type: "fade", durationInFrames: 18 }),
  }),
  Object.freeze({
    id: "sequence",
    durationInFrames: 90,
    transitionIn: Object.freeze({
      type: "wipe",
      direction: "left",
      durationInFrames: 18,
    }),
  }),
]);

export const SYNTHETIC_DEMO_TIMELINE = planSceneTimeline(SYNTHETIC_DEMO_SCENES);

export const SYNTHETIC_DEMO_COMPOSITION = Object.freeze({
  id: "SyntheticSceneDemo",
  width: 1280,
  height: 720,
  fps: 30,
  durationInFrames: SYNTHETIC_DEMO_TIMELINE.durationInFrames,
});
