import test from "node:test";
import assert from "node:assert/strict";

import {
  SYNTHETIC_DEMO_COMPOSITION,
  SYNTHETIC_DEMO_SCENES,
  SYNTHETIC_DEMO_TIMELINE,
} from "../../demo/src/demoConfig.mjs";

test("synthetic demo: registers a 16:9, 30 FPS composition", () => {
  assert.deepEqual(SYNTHETIC_DEMO_COMPOSITION, {
    id: "SyntheticSceneDemo",
    width: 1280,
    height: 720,
    fps: 30,
    durationInFrames: 234,
  });
});

test("synthetic demo: derives composition duration from its scene timeline", () => {
  assert.equal(SYNTHETIC_DEMO_TIMELINE.scenes.length, 3);
  assert.deepEqual(
    SYNTHETIC_DEMO_TIMELINE.scenes.map((scene) => scene.id),
    ["opening", "timing", "sequence"],
  );
  assert.deepEqual(
    SYNTHETIC_DEMO_TIMELINE.scenes.map((scene) => scene.startFrame),
    [0, 72, 144],
  );
  assert.equal(SYNTHETIC_DEMO_COMPOSITION.durationInFrames, 234);
});

test("synthetic demo: uses only two explicit incoming transitions", () => {
  assert.equal(SYNTHETIC_DEMO_SCENES[0].transitionIn, undefined);
  assert.deepEqual(SYNTHETIC_DEMO_SCENES[1].transitionIn, {
    type: "fade",
    durationInFrames: 18,
  });
  assert.deepEqual(SYNTHETIC_DEMO_SCENES[2].transitionIn, {
    type: "wipe",
    direction: "left",
    durationInFrames: 18,
  });
});

test("synthetic demo: timing metadata is immutable", () => {
  assert.ok(Object.isFrozen(SYNTHETIC_DEMO_SCENES));
  assert.ok(SYNTHETIC_DEMO_SCENES.every(Object.isFrozen));
  assert.ok(Object.isFrozen(SYNTHETIC_DEMO_TIMELINE));
  assert.ok(Object.isFrozen(SYNTHETIC_DEMO_COMPOSITION));
});
