const IMAGE_FIT_VALUES = Object.freeze([
  "cover",
  "contain",
  "fill",
  "none",
  "scale-down",
]);

/**
 * Validates an image fit value and supplies the default.
 * The supported values mirror the native CSS object-fit property.
 */
export function resolveImageFit(fit = "cover") {
  if (typeof fit !== "string") {
    throw new TypeError("fit must be a string.");
  }
  if (!IMAGE_FIT_VALUES.includes(fit)) {
    throw new RangeError(
      `fit must be one of: ${IMAGE_FIT_VALUES.join(", ")}.`,
    );
  }

  return fit;
}
