/**
 * Returns the input indexes whose half-open frame intervals contain the frame.
 * Overlapping intervals are allowed and may activate multiple words at once.
 */
export function getActiveWordIndices(frame, words) {
  if (!Number.isSafeInteger(frame) || frame < 0) {
    throw new RangeError("frame must be a non-negative safe integer.");
  }
  if (!Array.isArray(words)) {
    throw new TypeError("words must be an array.");
  }

  let previousStartFrame = -1;

  for (let index = 0; index < words.length; index += 1) {
    const word = words[index];

    if (word === null || typeof word !== "object" || Array.isArray(word)) {
      throw new TypeError(`words[${index}] must be an object.`);
    }
    if (typeof word.text !== "string" || word.text.length === 0) {
      throw new TypeError(`words[${index}].text must be a non-empty string.`);
    }
    if (!Number.isSafeInteger(word.startFrame) || word.startFrame < 0) {
      throw new RangeError(`words[${index}].startFrame must be a non-negative safe integer.`);
    }
    if (!Number.isSafeInteger(word.endFrame) || word.endFrame <= word.startFrame) {
      throw new RangeError(`words[${index}].endFrame must be a safe integer greater than startFrame.`);
    }
    if (word.startFrame < previousStartFrame) {
      throw new RangeError("words must be ordered by non-decreasing startFrame.");
    }
    if (word.separatorAfter !== undefined && typeof word.separatorAfter !== "string") {
      throw new TypeError(`words[${index}].separatorAfter must be a string when provided.`);
    }

    previousStartFrame = word.startFrame;
  }

  const activeIndexes = [];
  for (let index = 0; index < words.length; index += 1) {
    const { startFrame, endFrame } = words[index];
    if (frame >= startFrame && frame < endFrame) {
      activeIndexes.push(index);
    }
  }

  return activeIndexes;
}
