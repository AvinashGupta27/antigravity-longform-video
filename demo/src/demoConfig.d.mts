import type {
  SceneTimelineInput,
  SceneTimelinePlan,
} from "../../packages/primitives/src/utils/sceneTimeline.mjs";

export declare const SYNTHETIC_DEMO_SCENES: readonly SceneTimelineInput[];
export declare const SYNTHETIC_DEMO_TIMELINE: SceneTimelinePlan;
export declare const SYNTHETIC_DEMO_COMPOSITION: Readonly<{
  id: string;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
}>;
