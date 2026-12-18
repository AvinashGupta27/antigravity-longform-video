export type TransitionDirection = "left" | "right" | "up" | "down";

export type TransitionEffect =
  | { type: "cut" }
  | { type: "fade"; durationInFrames: number }
  | {
      type: "slide";
      durationInFrames: number;
      direction?: TransitionDirection;
      distancePx?: number;
    }
  | {
      type: "wipe";
      durationInFrames: number;
      direction?: TransitionDirection;
    };

export type ExitTransitionEffect = TransitionEffect & {
  startFrame: number;
};

export interface TransitionStyle {
  opacity?: number;
  transform?: string;
  clipPath?: string;
}

export interface TransitionStyleOptions {
  enter?: TransitionEffect;
  exit?: ExitTransitionEffect;
}

export declare function getTransitionStyle(
  frame: number,
  options?: TransitionStyleOptions,
): TransitionStyle;
