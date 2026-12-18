/**
 * Splits text into user-perceived characters (grapheme clusters).
 * Requires the Intl.Segmenter implementation provided by supported modern runtimes.
 */
export function splitGraphemes(text) {
  if (typeof text !== "string") {
    throw new TypeError("text must be a string.");
  }
  if (typeof Intl.Segmenter !== "function") {
    throw new Error("Intl.Segmenter is required for grapheme-safe text reveals.");
  }

  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  return Array.from(segmenter.segment(text), (part) => part.segment);
}

/**
 * Returns the number of grapheme clusters visible at normalized progress.
 */
export function getVisibleGraphemeCount(progress, graphemeCount) {
  if (!Number.isFinite(progress)) {
    throw new TypeError("progress must be a finite number.");
  }
  if (!Number.isSafeInteger(graphemeCount) || graphemeCount < 0) {
    throw new RangeError("graphemeCount must be a non-negative safe integer.");
  }

  const clampedProgress = Math.min(1, Math.max(0, progress));
  return Math.floor(clampedProgress * graphemeCount);
}
