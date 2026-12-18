import type { CSSProperties, PropsWithChildren } from "react";
import { useCurrentFrame } from "remotion";

import { easeOutCubic, getFrameProgress } from "../utils/frameProgress.mjs";

export type SlideDirection = "left" | "right" | "up" | "down";

export interface SlideStageProps extends PropsWithChildren {
  /** Entry direction. */
  direction?: SlideDirection;
  /** Travel distance in logical pixels. */
  distancePx?: number;
  /** Number of frames used for the entrance. Must be at least 1. */
  durationInFrames?: number;
  /** Frames to wait before the entrance starts. */
  delayInFrames?: number;
  /** Fade in while translating. */
  fadeIn?: boolean;
  className?: string;
  style?: CSSProperties;
}

/**
 * Moves a stage into place using the current Remotion frame.
 * The caller owns dimensions, layout, colors, and typography.
 */
export function SlideStage({
  children,
  direction = "up",
  distancePx = 48,
  durationInFrames = 18,
  delayInFrames = 0,
  fadeIn = true,
  className,
  style,
}: SlideStageProps) {
  if (!Number.isFinite(distancePx) || distancePx < 0) {
    throw new RangeError("distancePx must be a finite non-negative number.");
  }

  const frame = useCurrentFrame();
  const progress = easeOutCubic(
    getFrameProgress(frame, { delayInFrames, durationInFrames }),
  );
  const remaining = 1 - progress;
  const offset = distancePx * remaining;

  const translationByDirection: Record<SlideDirection, string> = {
    left: `translate3d(-${offset}px, 0, 0)`,
    right: `translate3d(${offset}px, 0, 0)`,
    up: `translate3d(0, -${offset}px, 0)`,
    down: `translate3d(0, ${offset}px, 0)`,
  };

  return (
    <div
      className={className}
      style={{
        ...style,
        transform: translationByDirection[direction],
        opacity: fadeIn ? progress : 1,
        willChange: "transform, opacity",
      }}
    >
      {children}
    </div>
  );
}
