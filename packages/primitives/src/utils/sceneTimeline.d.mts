import type { TransitionEffect } from "./transitionStyle.mjs";

export interface SceneTimelineInput {
  readonly id: string;
  readonly durationInFrames: number;
  /** Effect used when this scene enters; animated effects overlap the prior scene. */
  readonly transitionIn?: TransitionEffect;
}

export interface SceneTimelineItem {
  readonly id: string;
  readonly startFrame: number;
  readonly durationInFrames: number;
  readonly overlapInFrames: number;
  /** Negative overlap for Remotion Series.Sequence; zero for the first scene or a cut. */
  readonly offsetInFrames: number;
}

export interface SceneTimelinePlan {
  readonly scenes: readonly SceneTimelineItem[];
  readonly durationInFrames: number;
}

export declare function planSceneTimeline(
  scenes: readonly SceneTimelineInput[],
): SceneTimelinePlan;
