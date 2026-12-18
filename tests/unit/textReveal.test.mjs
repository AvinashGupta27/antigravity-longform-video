import test from "node:test";
import assert from "node:assert/strict";

import {
  getVisibleGraphemeCount,
  splitGraphemes,
} from "../../packages/primitives/src/utils/textReveal.mjs";

test("textReveal: splits combining marks and joined emoji as single graphemes", () => {
  assert.deepEqual(
    splitGraphemes("A e\u0301 👨‍👩‍👧‍👦 👍🏽"),
    ["A", " ", "e\u0301", " ", "👨‍👩‍👧‍👦", " ", "👍🏽"],
  );
});

test("textReveal: accepts an empty string and preserves whitespace", () => {
  assert.deepEqual(splitGraphemes(""), []);
  assert.deepEqual(splitGraphemes("  two words  "), [
    " ",
    " ",
    "t",
    "w",
    "o",
    " ",
    "w",
    "o",
    "r",
    "d",
    "s",
    " ",
    " ",
  ]);
});

test("textReveal: rejects non-string input", () => {
  for (const value of [null, undefined, 42, {}]) {
    assert.throws(() => splitGraphemes(value), TypeError);
  }
});

test("textReveal: calculates visible graphemes and clamps progress", () => {
  assert.equal(getVisibleGraphemeCount(0, 4), 0);
  assert.equal(getVisibleGraphemeCount(0.25, 4), 1);
  assert.equal(getVisibleGraphemeCount(0.5, 4), 2);
  assert.equal(getVisibleGraphemeCount(1, 4), 4);
  assert.equal(getVisibleGraphemeCount(-1, 4), 0);
  assert.equal(getVisibleGraphemeCount(2, 4), 4);
  assert.equal(getVisibleGraphemeCount(0.8, 0), 0);
});

test("textReveal: rejects invalid progress and grapheme counts", () => {
  for (const value of [Number.NaN, Number.POSITIVE_INFINITY, "0.5"]) {
    assert.throws(() => getVisibleGraphemeCount(value, 4), TypeError);
  }
  for (const value of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => getVisibleGraphemeCount(0.5, value), RangeError);
  }
});
