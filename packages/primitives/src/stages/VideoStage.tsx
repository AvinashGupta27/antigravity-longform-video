import type { CSSProperties } from "react";
import { Video } from "@remotion/media";

import type { ImageFit } from "../utils/imageFit.mjs";
import { resolveVideoOptions } from "../utils/videoOptions.mjs";

export interface VideoStageProps {
  /** Video URL or a path returned by Remotion's staticFile(). */
  src: string;
  /** Accessible description; use an empty string for decorative footage. */
  alt: string;
  /** How the video frame fits the stage. Defaults to contain. */
  fit?: ImageFit;
  /** Playback speed. Must be greater than 0. Defaults to 1. */
  playbackRate?: number;
  /** Number of composition frames trimmed from the source beginning. Defaults to 0. */
  trimBefore?: number;
  /** Number of source frames selected from trimBefore; omitted uses the source duration. */
  durationInFrames?: number;
  /** Drop the source video's audio. Defaults to true. */
  muted?: boolean;
  /** Repeat the video when its source ends. Defaults to false. */
  loop?: boolean;
  className?: string;
  style?: CSSProperties;
}

/**
 * Renders video through Remotion's recommended @remotion/media Video component.
 * Audio is muted by default so a future audio router can own the soundtrack.
 * The parent owns stage dimensions; this component fills that box by default.
 * Must be rendered inside a Remotion composition or Player context.
 */
export function VideoStage({
  src,
  alt,
  fit = "contain",
  playbackRate = 1,
  trimBefore,
  durationInFrames,
  muted = true,
  loop = false,
  className,
  style,
}: VideoStageProps) {
  if (typeof src !== "string" || src.trim().length === 0) {
    throw new TypeError("src must be a non-empty string.");
  }
  if (typeof alt !== "string") {
    throw new TypeError("alt must be a string; use an empty string for decorative footage.");
  }

  const options = resolveVideoOptions({
    fit,
    playbackRate,
    trimBefore,
    durationInFrames,
    muted,
    loop,
  });

  return (
    <Video
      src={src}
      className={className}
      style={{
        display: "block",
        width: "100%",
        height: "100%",
        ...style,
      }}
      objectFit={options.fit}
      playbackRate={options.playbackRate}
      trimBefore={options.trimBefore}
      durationInFrames={options.durationInFrames}
      muted={options.muted}
      loop={options.loop}
      role={alt.length > 0 ? "img" : undefined}
      aria-label={alt.length > 0 ? alt : undefined}
      aria-hidden={alt.length === 0}
    />
  );
}
