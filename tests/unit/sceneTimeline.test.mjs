import test from "node:test";
import assert from "node:assert/strict";

import { planSceneTimeline } from "../../packages/primitives/src/utils/sceneTimeline.mjs";

test("sceneTimeline: plans hard cuts without overlap", () => {
  const plan = planSceneTimeline([
    { id: "intro", durationInFrames: 90 },
    { id: "main", durationInFrames: 180, transitionIn: { type: "cut" } },
    { id: "outro", durationInFrames: 60 },
  ]);

  assert.deepEqual(plan.scenes, [
    { id: "intro", startFrame: 0, durationInFrames: 90, overlapInFrames: 0, offsetInFrames: 0 },
    { id: "main", startFrame: 90, durationInFrames: 180, overlapInFrames: 0, offsetInFrames: 0 },
    { id: "outro", startFrame: 270, durationInFrames: 60, overlapInFrames: 0, offsetInFrames: 0 },
  ]);
  assert.equal(plan.durationInFrames, 330);
});

test("sceneTimeline: overlaps incoming fade, slide, and wipe transitions", () => {
  const plan = planSceneTimeline([
    { id: "a", durationInFrames: 100 },
    { id: "b", durationInFrames: 80, transitionIn: { type: "fade", durationInFrames: 15 } },
    { id: "c", durationInFrames: 50, transitionIn: { type: "slide", durationInFrames: 10, direction: "left" } },
    { id: "d", durationInFrames: 40, transitionIn: { type: "wipe", durationInFrames: 8 } },
  ]);

  assert.deepEqual(
    plan.scenes.map(({ id, startFrame, overlapInFrames, offsetInFrames }) => ({
      id, startFrame, overlapInFrames, offsetInFrames,
    })),
    [
      { id: "a", startFrame: 0, overlapInFrames: 0, offsetInFrames: 0 },
      { id: "b", startFrame: 85, overlapInFrames: 15, offsetInFrames: -15 },
      { id: "c", startFrame: 155, overlapInFrames: 10, offsetInFrames: -10 },
      { id: "d", startFrame: 197, overlapInFrames: 8, offsetInFrames: -8 },
    ],
  );
  assert.equal(plan.durationInFrames, 237);
});

test("sceneTimeline: an entrance on the first scene does not create overlap", () => {
  const plan = planSceneTimeline([
    { id: "first", durationInFrames: 40, transitionIn: { type: "fade", durationInFrames: 12 } },
    { id: "second", durationInFrames: 30 },
  ]);

  assert.equal(plan.scenes[0].startFrame, 0);
  assert.equal(plan.scenes[0].overlapInFrames, 0);
  assert.equal(plan.scenes[0].offsetInFrames, 0);
  assert.equal(plan.scenes[1].startFrame, 40);
  assert.equal(plan.durationInFrames, 70);
});

test("sceneTimeline: accepts one scene and returns its full duration", () => {
  const plan = planSceneTimeline([{ id: "only", durationInFrames: 123 }]);
  assert.equal(plan.scenes.length, 1);
  assert.equal(plan.durationInFrames, 123);
});

test("sceneTimeline: rejects empty and non-array inputs", () => {
  assert.throws(() => planSceneTimeline([]), TypeError);
  assert.throws(() => planSceneTimeline(null), TypeError);
  assert.throws(() => planSceneTimeline({}), TypeError);
});

test("sceneTimeline: rejects malformed scenes and duplicate ids", () => {
  assert.throws(() => planSceneTimeline([null]), TypeError);
  assert.throws(() => planSceneTimeline([{}]), TypeError);
  assert.throws(() => planSceneTimeline([{ id: " ", durationInFrames: 10 }]), TypeError);
  assert.throws(
    () => planSceneTimeline([{ id: "same", durationInFrames: 10 }, { id: "same", durationInFrames: 10 }]),
    RangeError,
  );
});

test("sceneTimeline: rejects invalid durations and transitions", () => {
  for (const durationInFrames of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(
      () => planSceneTimeline([{ id: "a", durationInFrames }]),
      RangeError,
    );
  }

  assert.throws(
    () => planSceneTimeline([{ id: "a", durationInFrames: 20, transitionIn: { type: "unknown" } }]),
    RangeError,
  );
  assert.throws(
    () => planSceneTimeline([{ id: "a", durationInFrames: 20, transitionIn: { type: "fade", durationInFrames: 0 } }]),
    RangeError,
  );
  assert.throws(
    () => planSceneTimeline([{ id: "a", durationInFrames: 20, transitionIn: { type: "wipe", durationInFrames: 4, direction: "diagonal" } }]),
    RangeError,
  );
});

test("sceneTimeline: rejects an entrance longer than its own scene", () => {
  assert.throws(
    () => planSceneTimeline([
      { id: "a", durationInFrames: 10 },
      { id: "b", durationInFrames: 8, transitionIn: { type: "fade", durationInFrames: 9 } },
    ]),
    RangeError,
  );
});

test("sceneTimeline: rejects an overlap longer than the preceding scene", () => {
  assert.throws(
    () => planSceneTimeline([
      { id: "a", durationInFrames: 8 },
      { id: "b", durationInFrames: 30, transitionIn: { type: "fade", durationInFrames: 9 } },
    ]),
    RangeError,
  );
});

test("sceneTimeline: prevents adjacent transitions from covering a middle scene", () => {
  assert.throws(
    () => planSceneTimeline([
      { id: "a", durationInFrames: 50 },
      { id: "b", durationInFrames: 20, transitionIn: { type: "fade", durationInFrames: 12 } },
      { id: "c", durationInFrames: 40, transitionIn: { type: "wipe", durationInFrames: 9 } },
    ]),
    RangeError,
  );
});

test("sceneTimeline: preserves caller input and freezes the returned plan", () => {
  const transitionIn = Object.freeze({ type: "fade", durationInFrames: 10 });
  const scene = Object.freeze({ id: "b", durationInFrames: 40, transitionIn });
  const input = Object.freeze([
    Object.freeze({ id: "a", durationInFrames: 50 }),
    scene,
  ]);

  const plan = planSceneTimeline(input);

  assert.equal(scene.durationInFrames, 40);
  assert.deepEqual(input[1].transitionIn, { type: "fade", durationInFrames: 10 });
  assert.ok(Object.isFrozen(plan));
  assert.ok(Object.isFrozen(plan.scenes));
  assert.ok(Object.isFrozen(plan.scenes[0]));
});
