import type { CSSProperties } from "react";
import { useMemo } from "react";
import { useCurrentFrame } from "remotion";

import { getFrameProgress } from "../utils/frameProgress.mjs";
import {
  getVisibleGraphemeCount,
  splitGraphemes,
} from "../utils/textReveal.mjs";

export interface TypewriterTextProps {
  /** Full text to reveal. Grapheme clusters are kept intact. */
  text: string;
  /** Number of frames used to reveal the full string. Defaults to 30. */
  durationInFrames?: number;
  /** Frames to wait before the reveal starts. Defaults to 0. */
  delayInFrames?: number;
  className?: string;
  style?: CSSProperties;
}

const visuallyHiddenStyle: CSSProperties = {
  position: "absolute",
  width: "1px",
  height: "1px",
  padding: 0,
  margin: "-1px",
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  whiteSpace: "nowrap",
  border: 0,
};

/**
 * Reveals text at a constant grapheme-cluster pace using Remotion's current frame.
 * The complete string remains available to assistive technology throughout playback.
 * Must be rendered inside a Remotion composition or Player context.
 */
export function TypewriterText({
  text,
  durationInFrames = 30,
  delayInFrames = 0,
  className,
  style,
}: TypewriterTextProps) {
  const frame = useCurrentFrame();
  const graphemes = useMemo(() => splitGraphemes(text), [text]);
  const progress = getFrameProgress(frame, {
    delayInFrames,
    durationInFrames,
  });
  const visibleCount = getVisibleGraphemeCount(progress, graphemes.length);
  const visibleText = graphemes.slice(0, visibleCount).join("");

  return (
    <span className={className} style={style}>
      <span aria-hidden="true">{visibleText}</span>
      <span style={visuallyHiddenStyle}>{text}</span>
    </span>
  );
}
