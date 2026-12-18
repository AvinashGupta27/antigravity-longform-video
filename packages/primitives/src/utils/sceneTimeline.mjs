import { getTransitionStyle } from "./transitionStyle.mjs";

function resolveTransitionOverlap(transition) {
  if (transition === undefined) return 0;

  // Reuse the canonical transition validator so the timeline and renderer
  // accept exactly the same transition types and timing constraints.
  getTransitionStyle(0, { enter: transition });

  if (transition.type === "cut") return 0;
  return transition.durationInFrames;
}

/**
 * Plans an ordered scene timeline.
 *
 * Each scene's duration is its complete sequence span. An animated
 * transitionIn on scenes after the first overlaps the preceding scene.
 * The first scene may animate in, but has no preceding scene to overlap.
 */
export function planSceneTimeline(scenes) {
  if (!Array.isArray(scenes) || scenes.length === 0) {
    throw new TypeError("scenes must be a non-empty array.");
  }

  const ids = new Set();
  const overlaps = [];
  const durations = [];

  for (let index = 0; index < scenes.length; index += 1) {
    const scene = scenes[index];

    if (scene === null || typeof scene !== "object" || Array.isArray(scene)) {
      throw new TypeError("scenes[" + index + "] must be an object.");
    }
    if (typeof scene.id !== "string" || scene.id.trim().length === 0) {
      throw new TypeError("scenes[" + index + "].id must be a non-empty string.");
    }
    if (ids.has(scene.id)) {
      throw new RangeError("Scene ids must be unique. Duplicate id: " + scene.id + ".");
    }
    ids.add(scene.id);

    if (!Number.isSafeInteger(scene.durationInFrames) || scene.durationInFrames < 1) {
      throw new RangeError(
        "scenes[" + index + "].durationInFrames must be a positive safe integer.",
      );
    }

    const overlap = resolveTransitionOverlap(scene.transitionIn);
    if (overlap > scene.durationInFrames) {
      throw new RangeError(
        "scenes[" + index + "].transitionIn cannot be longer than its scene.",
      );
    }

    durations.push(scene.durationInFrames);
    overlaps.push(index === 0 ? 0 : overlap);
  }

  for (let index = 1; index < scenes.length; index += 1) {
    if (overlaps[index] > durations[index - 1]) {
      throw new RangeError(
        "scenes[" + index + "].transitionIn cannot exceed the preceding scene duration.",
      );
    }
  }

  // Prevent a short middle scene from being covered by two transitions at once.
  for (let index = 1; index < scenes.length - 1; index += 1) {
    if (overlaps[index] + overlaps[index + 1] > durations[index]) {
      throw new RangeError(
        "Incoming and outgoing overlaps cannot exceed scenes[" + index + "] duration.",
      );
    }
  }

  const plannedScenes = [];
  let previousEndFrame = 0;

  for (let index = 0; index < scenes.length; index += 1) {
    const overlap = overlaps[index];
    const offsetInFrames = overlap === 0 ? 0 : -overlap;
    const startFrame = index === 0 ? 0 : previousEndFrame + offsetInFrames;
    const endFrame = startFrame + durations[index];

    if (!Number.isSafeInteger(startFrame) || !Number.isSafeInteger(endFrame)) {
      throw new RangeError("The resulting scene timeline exceeds the safe frame range.");
    }

    plannedScenes.push(
      Object.freeze({
        id: scenes[index].id,
        startFrame,
        durationInFrames: durations[index],
        overlapInFrames: overlap,
        offsetInFrames,
      }),
    );

    previousEndFrame = endFrame;
  }

  return Object.freeze({
    scenes: Object.freeze(plannedScenes),
    durationInFrames: previousEndFrame,
  });
}
