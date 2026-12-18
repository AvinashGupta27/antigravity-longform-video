import { Fragment, useMemo } from "react";
import type { CSSProperties } from "react";
import { useCurrentFrame } from "remotion";

import {
  getActiveWordIndices,
  type WordEmphasisTiming,
} from "../utils/wordEmphasis.mjs";

export interface WordEmphasisProps {
  /** Ordered word tokens with half-open [startFrame, endFrame) intervals. */
  words: readonly WordEmphasisTiming[];
  /** Styling applied to active words; defaults to bold text. */
  activeStyle?: CSSProperties;
  /** Styling applied to inactive words. */
  inactiveStyle?: CSSProperties;
  activeClassName?: string;
  inactiveClassName?: string;
  className?: string;
  style?: CSSProperties;
}

const defaultActiveStyle: CSSProperties = { fontWeight: 700 };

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
 * Highlights word tokens while their supplied frame intervals are active.
 * Timing is frame-based; converting WhisperX seconds to frames belongs in an adapter.
 * Must be rendered inside a Remotion composition or Player context.
 */
export function WordEmphasis({
  words,
  activeStyle,
  inactiveStyle,
  activeClassName,
  inactiveClassName,
  className,
  style,
}: WordEmphasisProps) {
  const frame = useCurrentFrame();
  const activeIndexes = new Set(getActiveWordIndices(frame, words));
  const accessibleText = useMemo(
    () =>
      words
        .map((word, index) =>
          word.text + (word.separatorAfter ?? (index < words.length - 1 ? " " : "")),
        )
        .join(""),
    [words],
  );

  return (
    <span className={className} style={style}>
      <span aria-hidden="true">
        {words.map((word, index) => {
          const isActive = activeIndexes.has(index);
          const wordStyle = isActive
            ? { ...defaultActiveStyle, ...activeStyle }
            : inactiveStyle;

          return (
            <Fragment key={`${word.startFrame}:${index}`}>
              <span
                className={isActive ? activeClassName : inactiveClassName}
                style={wordStyle}
              >
                {word.text}
              </span>
              {word.separatorAfter ?? (index < words.length - 1 ? " " : "")}
            </Fragment>
          );
        })}
      </span>
      <span style={visuallyHiddenStyle}>{accessibleText}</span>
    </span>
  );
}
