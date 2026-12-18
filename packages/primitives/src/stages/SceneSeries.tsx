import type { ReactNode } from "react";
import { Series } from "remotion";

import { planSceneTimeline } from "../utils/sceneTimeline.mjs";
import type { SceneTimelineInput } from "../utils/sceneTimeline.mjs";
import { TransitionStage } from "./TransitionStage";

export interface SceneDefinition extends SceneTimelineInput {
  /** Content rendered for this scene. */
  readonly children: ReactNode;
}

export interface SceneSeriesProps {
  /** Ordered scenes. Each duration is the complete span including any incoming overlap. */
  readonly scenes: readonly SceneDefinition[];
}

/**
 * Places ordered scenes on one Remotion timeline.
 * Animated transitionIn effects overlap the preceding scene and reveal the
 * incoming scene above it. Must be rendered inside a Remotion composition or Player.
 */
export function SceneSeries({ scenes }: SceneSeriesProps) {
  const timeline = planSceneTimeline(scenes);

  return (
    <Series>
      {timeline.scenes.map((item, index) => {
        const scene = scenes[index];
        const transition = scene.transitionIn;

        return (
          <Series.Sequence
            key={item.id}
            durationInFrames={item.durationInFrames}
            offset={item.offsetInFrames}
          >
            {transition && transition.type !== "cut" ? (
              <TransitionStage enter={transition}>{scene.children}</TransitionStage>
            ) : (
              scene.children
            )}
          </Series.Sequence>
        );
      })}
    </Series>
  );
}
