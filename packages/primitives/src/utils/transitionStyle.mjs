import { easeOutCubic, getFrameProgress } from "./frameProgress.mjs";

const TRANSITION_TYPES = Object.freeze(["cut", "fade", "slide", "wipe"]);
const DIRECTIONS = Object.freeze(["left", "right", "up", "down"]);

function validateEffect(effect, label, isExit) {
  if (effect === undefined) return;
  if (effect === null || typeof effect !== "object" || Array.isArray(effect)) {
    throw new TypeError(label + " must be a transition configuration object.");
  }
  if (!TRANSITION_TYPES.includes(effect.type)) {
    throw new RangeError(label + ".type must be one of: " + TRANSITION_TYPES.join(", ") + ".");
  }
  if (isExit && (!Number.isSafeInteger(effect.startFrame) || effect.startFrame < 0)) {
    throw new RangeError(label + ".startFrame must be a non-negative safe integer.");
  }
  if (effect.type === "cut") return;

  if (!Number.isSafeInteger(effect.durationInFrames) || effect.durationInFrames < 1) {
    throw new RangeError(label + ".durationInFrames must be a positive safe integer.");
  }
  if (effect.type === "slide" || effect.type === "wipe") {
    const direction = effect.direction ?? "left";
    if (!DIRECTIONS.includes(direction)) {
      throw new RangeError(label + ".direction must be one of: " + DIRECTIONS.join(", ") + ".");
    }
  }
  if (
    effect.type === "slide" &&
    effect.distancePx !== undefined &&
    (!Number.isFinite(effect.distancePx) || effect.distancePx < 0)
  ) {
    throw new RangeError(label + ".distancePx must be a finite non-negative number.");
  }
}

function formatInset(top, right, bottom, left) {
  return "inset(" + top + "% " + right + "% " + bottom + "% " + left + "%)";
}

function wipeStyle(progress, direction, entering) {
  const hidden = entering ? 100 * (1 - progress) : 100 * progress;
  if (direction === "left") return { clipPath: formatInset(0, hidden, 0, 0) };
  if (direction === "right") return { clipPath: formatInset(0, 0, 0, hidden) };
  if (direction === "up") return { clipPath: formatInset(0, 0, hidden, 0) };
  return { clipPath: formatInset(hidden, 0, 0, 0) };
}

function slideStyle(progress, direction, distancePx, entering) {
  const remaining = entering ? 1 - progress : progress;
  const distance = distancePx * remaining;
  const x = direction === "left" ? -distance : direction === "right" ? distance : 0;
  const y = direction === "up" ? -distance : direction === "down" ? distance : 0;
  return { transform: "translate3d(" + x + "px, " + y + "px, 0)" };
}

function getEffectStyle(frame, effect, entering) {
  if (effect === undefined || effect.type === "cut") {
    if (!entering && effect?.type === "cut" && frame >= effect.startFrame) {
      return { opacity: 0 };
    }
    return {};
  }

  const startFrame = entering ? 0 : effect.startFrame;
  if (!entering && frame < startFrame) return {};

  const rawProgress = getFrameProgress(frame, {
    delayInFrames: startFrame,
    durationInFrames: effect.durationInFrames,
  });
  const progress = easeOutCubic(rawProgress);

  if (effect.type === "fade") {
    return { opacity: entering ? progress : 1 - progress };
  }

  const direction = effect.direction ?? "left";
  if (effect.type === "slide") {
    return slideStyle(progress, direction, effect.distancePx ?? 48, entering);
  }

  return wipeStyle(progress, direction, entering);
}

/**
 * Computes deterministic CSS styles for frame-driven entrance and exit effects.
 * Exit effects override entrance effects when they target the same CSS property.
 */
export function getTransitionStyle(frame, options = {}) {
  if (!Number.isSafeInteger(frame) || frame < 0) {
    throw new RangeError("frame must be a non-negative safe integer.");
  }
  if (options === null || typeof options !== "object" || Array.isArray(options)) {
    throw new TypeError("options must be an object.");
  }

  const { enter, exit } = options;
  validateEffect(enter, "enter", false);
  validateEffect(exit, "exit", true);

  return {
    ...getEffectStyle(frame, enter, true),
    ...getEffectStyle(frame, exit, false),
  };
}
