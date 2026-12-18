import test from "node:test";
import assert from "node:assert/strict";

import { resolveVideoOptions } from "../../packages/primitives/src/utils/videoOptions.mjs";

test("videoOptions: supplies safe defaults and keeps video muted", () => {
  assert.deepEqual(resolveVideoOptions(), {
    fit: "contain",
    playbackRate: 1,
    trimBefore: undefined,
    durationInFrames: undefined,
    muted: true,
    loop: false,
  });
});

test("videoOptions: accepts supported fit modes and explicit playback settings", () => {
  const options = resolveVideoOptions({
    fit: "cover",
    playbackRate: 1.5,
    trimBefore: 24,
    durationInFrames: 90,
    muted: false,
    loop: true,
  });

  assert.deepEqual(options, {
    fit: "cover",
    playbackRate: 1.5,
    trimBefore: 24,
    durationInFrames: 90,
    muted: false,
    loop: true,
  });
});

test("videoOptions: rejects non-positive or non-finite playback rates", () => {
  for (const playbackRate of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, "2"]) {
    assert.throws(() => resolveVideoOptions({ playbackRate }), RangeError);
  }
});

test("videoOptions: validates source trim and parent duration frames", () => {
  for (const trimBefore of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => resolveVideoOptions({ trimBefore }), RangeError);
  }
  for (const durationInFrames of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => resolveVideoOptions({ durationInFrames }), RangeError);
  }
});

test("videoOptions: validates boolean playback flags", () => {
  assert.throws(() => resolveVideoOptions({ muted: "true" }), TypeError);
  assert.throws(() => resolveVideoOptions({ loop: 1 }), TypeError);
});
