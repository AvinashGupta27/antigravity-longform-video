import test from "node:test";
import assert from "node:assert/strict";

import { getActiveWordIndices } from "../../packages/primitives/src/utils/wordEmphasis.mjs";

const words = [
  { text: "A", startFrame: 0, endFrame: 5 },
  { text: "small", startFrame: 5, endFrame: 11 },
  { text: "step", startFrame: 12, endFrame: 18 },
];

test("wordEmphasis: uses inclusive start and exclusive end boundaries", () => {
  assert.deepEqual(getActiveWordIndices(0, words), [0]);
  assert.deepEqual(getActiveWordIndices(4, words), [0]);
  assert.deepEqual(getActiveWordIndices(5, words), [1]);
  assert.deepEqual(getActiveWordIndices(11, words), []);
  assert.deepEqual(getActiveWordIndices(12, words), [2]);
  assert.deepEqual(getActiveWordIndices(18, words), []);
});

test("wordEmphasis: leaves gaps and empty token lists inactive", () => {
  assert.deepEqual(getActiveWordIndices(11, words), []);
  assert.deepEqual(getActiveWordIndices(100, []), []);
});

test("wordEmphasis: supports overlapping intervals deterministically", () => {
  const overlapping = [
    { text: "first", startFrame: 2, endFrame: 8 },
    { text: "second", startFrame: 5, endFrame: 10 },
    { text: "third", startFrame: 10, endFrame: 14 },
  ];

  assert.deepEqual(getActiveWordIndices(5, overlapping), [0, 1]);
  assert.deepEqual(getActiveWordIndices(10, overlapping), [2]);
});

test("wordEmphasis: rejects invalid frame and word collection inputs", () => {
  for (const frame of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => getActiveWordIndices(frame, words), RangeError);
  }
  for (const value of [null, {}, "words"]) {
    assert.throws(() => getActiveWordIndices(0, value), TypeError);
  }
});

test("wordEmphasis: rejects malformed tokens and invalid intervals", () => {
  const invalidTokens = [
    [null],
    [{ text: "", startFrame: 0, endFrame: 1 }],
    [{ text: "x", startFrame: -1, endFrame: 1 }],
    [{ text: "x", startFrame: 2, endFrame: 2 }],
    [{ text: "x", startFrame: 0, endFrame: 1.5 }],
    [{ text: "x", startFrame: 1, endFrame: 2 }, { text: "y", startFrame: 0, endFrame: 3 }],
    [{ text: "x", startFrame: 0, endFrame: 1, separatorAfter: 2 }],
  ];

  for (const tokens of invalidTokens) {
    assert.throws(() => getActiveWordIndices(0, tokens));
  }
});

test("wordEmphasis: does not mutate timing input", () => {
  const input = Object.freeze([
    Object.freeze({ text: "immutable", startFrame: 3, endFrame: 9, separatorAfter: "!" }),
  ]);

  assert.deepEqual(getActiveWordIndices(4, input), [0]);
  assert.equal(input[0].separatorAfter, "!");
});
