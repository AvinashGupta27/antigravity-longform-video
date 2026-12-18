import type { CSSProperties, PropsWithChildren } from "react";
import { useCurrentFrame } from "remotion";

import { easeOutCubic, getFrameProgress } from "../utils/frameProgress.mjs";

export type RevealDirection = "left" | "right" | "up" | "down";

export interface RevealMaskProps extends PropsWithChildren {
  /** Direction in which the mask reveals the content. */
  direction?: RevealDirection;
  /** Number of frames used for the reveal. Must be at least 1. */
  durationInFrames?: number;
  /** Frames to wait before the reveal starts. */
  delayInFrames?: number;
  className?: string;
  style?: CSSProperties;
}

/**
 * Reveals its children with a frame-synchronised CSS clip-path.
 * Must be rendered inside a Remotion composition or Player context.
 */
export function RevealMask({
  children,
  direction = "left",
  durationInFrames = 18,
  delayInFrames = 0,
  className,
  style,
}: RevealMaskProps) {
  const frame = useCurrentFrame();
  const progress = easeOutCubic(
    getFrameProgress(frame, { delayInFrames, durationInFrames }),
  );
  const hiddenPercent = (1 - progress) * 100;

  const clipPathByDirection: Record<RevealDirection, string> = {
    left: `inset(0 ${hiddenPercent}% 0 0)`,
    right: `inset(0 0 0 ${hiddenPercent}%)`,
    up: `inset(${hiddenPercent}% 0 0 0)`,
    down: `inset(0 0 ${hiddenPercent}% 0)`,
  };

  return (
    <div
      className={className}
      style={{
        ...style,
        clipPath: clipPathByDirection[direction],
        willChange: "clip-path",
      }}
    >
      {children}
    </div>
  );
}
