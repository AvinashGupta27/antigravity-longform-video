import type { FC } from "react";
import { Composition } from "remotion";

import { SyntheticDemo } from "./SyntheticDemo";
import { SYNTHETIC_DEMO_COMPOSITION } from "./demoConfig.mjs";

/** Registers the repository's isolated, synthetic demonstration composition. */
export const Root: FC = () => (
  <Composition
    id={SYNTHETIC_DEMO_COMPOSITION.id}
    component={SyntheticDemo}
    width={SYNTHETIC_DEMO_COMPOSITION.width}
    height={SYNTHETIC_DEMO_COMPOSITION.height}
    fps={SYNTHETIC_DEMO_COMPOSITION.fps}
    durationInFrames={SYNTHETIC_DEMO_COMPOSITION.durationInFrames}
  />
);
