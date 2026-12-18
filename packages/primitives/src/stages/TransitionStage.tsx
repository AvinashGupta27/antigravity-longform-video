import type { CSSProperties, ReactNode } from "react";
import { useCurrentFrame } from "remotion";

import { getTransitionStyle } from "../utils/transitionStyle.mjs";
import type {
  ExitTransitionEffect,
  TransitionEffect,
} from "../utils/transitionStyle.mjs";

export interface TransitionStageProps {
  children: ReactNode;
  /** Optional entrance effect, evaluated from the start of the current sequence. */
  enter?: TransitionEffect;
  /** Optional exit effect, starting at the specified sequence-local frame. */
  exit?: ExitTransitionEffect;
  className?: string;
  /** Layout and decoration styles; animated opacity/transform/clipPath are controlled by the transition. */
  style?: CSSProperties;
}

/**
 * Applies deterministic entrance and exit styles to one scene/stage.
 * It does not sequence scenes or create overlap between separate compositions.
 * Must be rendered inside a Remotion composition or Player context.
 */
export function TransitionStage({
  children,
  enter,
  exit,
  className,
  style,
}: TransitionStageProps) {
  const frame = useCurrentFrame();
  const transitionStyle = getTransitionStyle(frame, { enter, exit });

  return (
    <div
      className={className}
      style={{
        display: "block",
        ...style,
        ...transitionStyle,
      }}
    >
      {children}
    </div>
  );
}
