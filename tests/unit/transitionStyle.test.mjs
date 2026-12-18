import test from "node:test";
import assert from "node:assert/strict";

import { getTransitionStyle } from "../../packages/primitives/src/utils/transitionStyle.mjs";

test("transitionStyle: returns no styles when no effects are configured", () => {
  assert.deepEqual(getTransitionStyle(0), {});
  assert.deepEqual(getTransitionStyle(120, {}), {});
});

test("transitionStyle: fade entrance starts transparent and ends opaque", () => {
  const options = { enter: { type: "fade", durationInFrames: 10 } };
  assert.deepEqual(getTransitionStyle(0, options), { opacity: 0 });
  assert.equal(getTransitionStyle(10, options).opacity, 1);
  assert.ok(getTransitionStyle(5, options).opacity > 0);
  assert.ok(getTransitionStyle(5, options).opacity < 1);
});

test("transitionStyle: fade exit waits for startFrame and ends transparent", () => {
  const options = {
    exit: { type: "fade", durationInFrames: 10, startFrame: 20 },
  };
  assert.deepEqual(getTransitionStyle(19, options), {});
  assert.equal(getTransitionStyle(20, options).opacity, 1);
  assert.equal(getTransitionStyle(30, options).opacity, 0);
});

test("transitionStyle: slide entrance supports all directions and custom distance", () => {
  const expected = {
    left: "translate3d(-80px, 0px, 0)",
    right: "translate3d(80px, 0px, 0)",
    up: "translate3d(0px, -80px, 0)",
    down: "translate3d(0px, 80px, 0)",
  };

  for (const [direction, transform] of Object.entries(expected)) {
    assert.equal(
      getTransitionStyle(0, {
        enter: { type: "slide", durationInFrames: 12, direction, distancePx: 80 },
      }).transform,
      transform,
    );
  }
  assert.equal(
    getTransitionStyle(12, {
      enter: { type: "slide", durationInFrames: 12, direction: "left", distancePx: 80 },
    }).transform,
    "translate3d(0px, 0px, 0)",
  );
});

test("transitionStyle: slide exit moves toward the configured direction", () => {
  assert.equal(
    getTransitionStyle(30, {
      exit: {
        type: "slide",
        startFrame: 30,
        durationInFrames: 8,
        direction: "right",
        distancePx: 64,
      },
    }).transform,
    "translate3d(0px, 0px, 0)",
  );
  assert.equal(
    getTransitionStyle(38, {
      exit: {
        type: "slide",
        startFrame: 30,
        durationInFrames: 8,
        direction: "right",
        distancePx: 64,
      },
    }).transform,
    "translate3d(64px, 0px, 0)",
  );
});

test("transitionStyle: wipe entrance reveals from the requested edge", () => {
  const expected = {
    left: "inset(0% 100% 0% 0%)",
    right: "inset(0% 0% 0% 100%)",
    up: "inset(0% 0% 100% 0%)",
    down: "inset(100% 0% 0% 0%)",
  };

  for (const [direction, clipPath] of Object.entries(expected)) {
    assert.equal(
      getTransitionStyle(0, {
        enter: { type: "wipe", durationInFrames: 15, direction },
      }).clipPath,
      clipPath,
    );
  }
  assert.equal(
    getTransitionStyle(15, {
      enter: { type: "wipe", durationInFrames: 15, direction: "left" },
    }).clipPath,
    "inset(0% 0% 0% 0%)",
  );
});

test("transitionStyle: hard cut hides the stage exactly at exit startFrame", () => {
  const options = { exit: { type: "cut", startFrame: 44 } };
  assert.deepEqual(getTransitionStyle(43, options), {});
  assert.deepEqual(getTransitionStyle(44, options), { opacity: 0 });
  assert.deepEqual(getTransitionStyle(90, options), { opacity: 0 });
});

test("transitionStyle: exit properties override entrance properties on conflict", () => {
  const style = getTransitionStyle(8, {
    enter: { type: "fade", durationInFrames: 16 },
    exit: { type: "slide", durationInFrames: 8, startFrame: 4, direction: "down" },
  });

  assert.ok(style.opacity > 0);
  assert.equal(style.transform, "translate3d(0px, 42px, 0)");
});

test("transitionStyle: rejects invalid frames and transition configuration", () => {
  for (const frame of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => getTransitionStyle(frame), RangeError);
  }
  assert.throws(() => getTransitionStyle(0, null), TypeError);
  assert.throws(() => getTransitionStyle(0, { enter: { type: "zoom" } }), RangeError);
  assert.throws(() => getTransitionStyle(0, { enter: { type: "fade", durationInFrames: 0 } }), RangeError);
  assert.throws(() => getTransitionStyle(0, { enter: { type: "wipe", durationInFrames: 8, direction: "diagonal" } }), RangeError);
  assert.throws(() => getTransitionStyle(0, { enter: { type: "slide", durationInFrames: 8, distancePx: -1 } }), RangeError);
  assert.throws(() => getTransitionStyle(0, { exit: { type: "cut" } }), RangeError);
  assert.throws(() => getTransitionStyle(0, { exit: { type: "fade", startFrame: 0, durationInFrames: 1.5 } }), RangeError);
});

test("transitionStyle: leaves input configuration unchanged", () => {
  const enter = Object.freeze({ type: "slide", durationInFrames: 10, direction: "left" });
  const exit = Object.freeze({ type: "cut", startFrame: 100 });
  const options = Object.freeze({ enter, exit });

  assert.deepEqual(getTransitionStyle(0, options), {
    transform: "translate3d(-48px, 0px, 0)",
  });
  assert.equal(enter.direction, "left");
  assert.equal(exit.startFrame, 100);
});
