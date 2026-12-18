function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Parses WhisperX-style `{ segments: [{ words: [...] }] }` or flat `{ words: [...] }`
 * alignment JSON without requiring WhisperX to be installed locally.
 * Unaligned word entries (missing finite timestamps) are counted and excluded
 * from frame-active word emphasis instead of failing rendering.
 */
export function parseWordAlignment(alignmentJson, fps) {
  if (!isPlainObject(alignmentJson)) {
    throw new TypeError("Alignment JSON must be a plain object.");
  }
  if (typeof fps !== "number" || !Number.isFinite(fps) || fps <= 0) {
    throw new RangeError("fps must be a positive finite number.");
  }

  let rawWords = null;
  if (Array.isArray(alignmentJson.segments)) {
    rawWords = [];
    for (const segment of alignmentJson.segments) {
      if (!isPlainObject(segment)) {
        throw new TypeError("Each alignment segment must be an object.");
      }
      if (Array.isArray(segment.words)) {
        rawWords.push(...segment.words);
      }
    }
  } else if (Array.isArray(alignmentJson.words)) {
    rawWords = alignmentJson.words;
  }

  if (!Array.isArray(rawWords)) {
    throw new TypeError(
      'Alignment JSON must contain either a "segments" array or a "words" array.',
    );
  }

  const aligned = [];
  let unalignedCount = 0;
  let maxEndSeconds = 0;

  for (const token of rawWords) {
    if (!isPlainObject(token)) {
      throw new TypeError("Each word alignment token must be an object.");
    }

    const rawText = typeof token.word === "string" ? token.word : token.text;
    if (typeof rawText !== "string" || rawText.trim().length === 0) {
      unalignedCount += 1;
      continue;
    }

    const startSeconds = token.start;
    const endSeconds = token.end;
    if (
      typeof startSeconds !== "number" ||
      typeof endSeconds !== "number" ||
      !Number.isFinite(startSeconds) ||
      !Number.isFinite(endSeconds) ||
      startSeconds < 0 ||
      endSeconds <= startSeconds
    ) {
      unalignedCount += 1;
      continue;
    }

    const startFrame = Math.max(0, Math.round(startSeconds * fps));
    const endFrame = Math.max(startFrame + 1, Math.round(endSeconds * fps));
    if (endSeconds > maxEndSeconds) {
      maxEndSeconds = endSeconds;
    }

    const normalized = {
      text: rawText.trim(),
      startSeconds,
      endSeconds,
      startFrame,
      endFrame,
      ...(typeof token.score === "number" && Number.isFinite(token.score)
        ? { score: token.score }
        : {}),
    };
    aligned.push(Object.freeze(normalized));
  }

  if (aligned.length === 0) {
    throw new Error("Alignment JSON must contain at least one timestamped word.");
  }

  aligned.sort((a, b) => a.startFrame - b.startFrame || a.endFrame - b.endFrame);

  return Object.freeze({
    words: Object.freeze(aligned),
    unalignedCount,
    totalDurationSeconds: maxEndSeconds,
  });
}

/**
 * Projects composition-level word timings into scene-local `[startFrame, endFrame)`
 * intervals compatible with `<WordEmphasis />` inside `<SceneSeries />`.
 */
export function mapAlignmentWordsToScenes(alignedWords, sceneTimelinePlan) {
  if (!Array.isArray(alignedWords)) {
    throw new TypeError("alignedWords must be an array.");
  }
  if (!sceneTimelinePlan || !Array.isArray(sceneTimelinePlan.scenes)) {
    throw new TypeError("sceneTimelinePlan with scenes array is required.");
  }

  const bySceneId = {};
  for (const sceneItem of sceneTimelinePlan.scenes) {
    const sceneStart = sceneItem.startFrame;
    const sceneEnd = sceneStart + sceneItem.durationInFrames;

    const localWords = [];
    for (const word of alignedWords) {
      if (word.endFrame <= sceneStart || word.startFrame >= sceneEnd) {
        continue;
      }
      const localStart = Math.max(0, word.startFrame - sceneStart);
      const localEnd = Math.min(
        sceneItem.durationInFrames,
        Math.max(localStart + 1, word.endFrame - sceneStart),
      );
      if (localEnd > localStart) {
        localWords.push(
          Object.freeze({
            text: word.text,
            startFrame: localStart,
            endFrame: localEnd,
          }),
        );
      }
    }

    bySceneId[sceneItem.id] = Object.freeze(localWords);
  }

  return Object.freeze(bySceneId);
}
