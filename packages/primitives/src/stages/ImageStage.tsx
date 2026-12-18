import type { CSSProperties } from "react";
import { Img } from "remotion";

import { resolveImageFit } from "../utils/imageFit.mjs";
import type { ImageFit } from "../utils/imageFit.mjs";

export interface ImageStageProps {
  /** Image URL or a path returned by Remotion's staticFile(). */
  src: string;
  /** Accessible description; use an empty string for a decorative image. */
  alt: string;
  /** How the source image fits its stage. Defaults to cover. */
  fit?: ImageFit;
  /** CSS object-position value. Defaults to center. */
  position?: CSSProperties["objectPosition"];
  className?: string;
  style?: CSSProperties;
}

/**
 * Renders a still image through Remotion's loading-aware Img component.
 * The parent owns the stage dimensions; this image fills that box by default.
 * Must be rendered inside a Remotion composition or Player context.
 */
export function ImageStage({
  src,
  alt,
  fit = "cover",
  position = "center",
  className,
  style,
}: ImageStageProps) {
  if (typeof src !== "string" || src.trim().length === 0) {
    throw new TypeError("src must be a non-empty string.");
  }
  if (typeof alt !== "string") {
    throw new TypeError("alt must be a string; use an empty string for decorative images.");
  }
  if (typeof position !== "string" || position.trim().length === 0) {
    throw new TypeError("position must be a non-empty CSS object-position value.");
  }

  const resolvedFit = resolveImageFit(fit);

  return (
    <Img
      src={src}
      alt={alt}
      className={className}
      style={{
        display: "block",
        width: "100%",
        height: "100%",
        objectFit: resolvedFit,
        objectPosition: position,
        ...style,
      }}
    />
  );
}
