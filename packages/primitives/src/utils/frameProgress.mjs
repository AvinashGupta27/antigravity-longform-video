/**
 * Returns normalized progress for a frame-driven entrance animation.
 * The animation starts at delayInFrames and reaches 1 after durationInFrames.
 */
export function getFrameProgress(
  frame,
  { delayInFrames = 0, durationInFrames = 30 } = {},
) {
  if (!Number.isFinite(frame) || frame < 0) {
    throw new RangeError("frame must be a finite non-negative number.");
  }
  if (!Number.isFinite(delayInFrames) || delayInFrames < 0) {
    throw new RangeError("delayInFrames must be a finite non-negative number.");
  }
  if (!Number.isFinite(durationInFrames) || durationInFrames < 1) {
    throw new RangeError("durationInFrames must be at least 1.");
  }

  const elapsed = frame - delayInFrames;
  return Math.min(1, Math.max(0, elapsed / durationInFrames));
}

/** Cubic ease-out for a normalized progress value. */
export function easeOutCubic(progress) {
  if (!Number.isFinite(progress)) {
    throw new TypeError("progress must be a finite number.");
  }
  const clamped = Math.min(1, Math.max(0, progress));
  return 1 - (1 - clamped) ** 3;
}
