import { resolveImageFit } from "./imageFit.mjs";

/**
 * Validates video-stage configuration without importing the media renderer.
 * Keeps this helper usable in Node unit tests and other non-React tooling.
 */
export function resolveVideoOptions({
  fit = "contain",
  playbackRate = 1,
  trimBefore,
  durationInFrames,
  muted = true,
  loop = false,
} = {}) {
  const resolvedFit = resolveImageFit(fit);

  if (!Number.isFinite(playbackRate) || playbackRate <= 0) {
    throw new RangeError("playbackRate must be a finite number greater than 0.");
  }
  if (trimBefore !== undefined && (!Number.isSafeInteger(trimBefore) || trimBefore < 0)) {
    throw new RangeError("trimBefore must be a non-negative safe integer when provided.");
  }
  if (
    durationInFrames !== undefined &&
    (!Number.isSafeInteger(durationInFrames) || durationInFrames < 1)
  ) {
    throw new RangeError("durationInFrames must be a positive safe integer when provided.");
  }
  if (typeof muted !== "boolean") {
    throw new TypeError("muted must be a boolean.");
  }
  if (typeof loop !== "boolean") {
    throw new TypeError("loop must be a boolean.");
  }

  return {
    fit: resolvedFit,
    playbackRate,
    trimBefore,
    durationInFrames,
    muted,
    loop,
  };
}
