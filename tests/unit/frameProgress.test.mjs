import test from "node:test";
import assert from "node:assert/strict";

import {
  easeOutCubic,
  getFrameProgress,
} from "../../packages/primitives/src/utils/frameProgress.mjs";

test("frameProgress: clamps before, during, and after an animation", () => {
  assert.equal(getFrameProgress(0), 0);
  assert.equal(getFrameProgress(15), 0.5);
  assert.equal(getFrameProgress(30), 1);
  assert.equal(getFrameProgress(90), 1);
});

test("frameProgress: respects an explicit delay and duration", () => {
  const options = { delayInFrames: 10, durationInFrames: 20 };
  assert.equal(getFrameProgress(0, options), 0);
  assert.equal(getFrameProgress(10, options), 0);
  assert.equal(getFrameProgress(20, options), 0.5);
  assert.equal(getFrameProgress(30, options), 1);
});

test("frameProgress: rejects invalid frame timing inputs", () => {
  for (const value of [-1, Number.NaN, Number.POSITIVE_INFINITY, "4"]) {
    assert.throws(() => getFrameProgress(value), RangeError);
  }
  assert.throws(() => getFrameProgress(0, { delayInFrames: -1 }), RangeError);
  assert.throws(() => getFrameProgress(0, { durationInFrames: 0 }), RangeError);
  assert.throws(() => getFrameProgress(0, { durationInFrames: Number.NaN }), RangeError);
});

test("frameProgress: cubic ease-out preserves endpoints and accelerates early", () => {
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.ok(easeOutCubic(0.5) > 0.5);
  assert.equal(easeOutCubic(-1), 0);
  assert.equal(easeOutCubic(2), 1);
  assert.throws(() => easeOutCubic(Number.NaN), TypeError);
});
