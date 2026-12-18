import test from "node:test";
import assert from "node:assert/strict";

import { resolveImageFit } from "../../packages/primitives/src/utils/imageFit.mjs";

test("imageFit: defaults to cover", () => {
  assert.equal(resolveImageFit(), "cover");
});

test("imageFit: accepts all supported object-fit values", () => {
  for (const fit of ["cover", "contain", "fill", "none", "scale-down"]) {
    assert.equal(resolveImageFit(fit), fit);
  }
});

test("imageFit: rejects non-string and unsupported values", () => {
  for (const fit of [null, 1, {}, true]) {
    assert.throws(() => resolveImageFit(fit), TypeError);
  }
  for (const fit of ["", "stretch", "crop", "CONTAIN"]) {
    assert.throws(() => resolveImageFit(fit), RangeError);
  }
});
