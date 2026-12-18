import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill } from "remotion";

import { SceneSeries } from "../../packages/primitives/src/stages/SceneSeries";
import type { SceneDefinition } from "../../packages/primitives/src/stages/SceneSeries";
import { TypewriterText } from "../../packages/primitives/src/stages/TypewriterText";
import { SYNTHETIC_DEMO_SCENES } from "./demoConfig.mjs";

interface DemoSceneProps {
  index: string;
  kicker: string;
  title: string;
  description: string;
  accent: string;
  background: string;
  children?: ReactNode;
}

const baseTextStyle: CSSProperties = {
  margin: 0,
  fontFamily: "Inter, Arial, sans-serif",
  color: "#F4F7FB",
};

function DemoScene({
  index,
  kicker,
  title,
  description,
  accent,
  background,
  children,
}: DemoSceneProps) {
  return (
    <AbsoluteFill
      style={{
        background,
        color: "#F4F7FB",
        padding: "76px 104px",
        boxSizing: "border-box",
        justifyContent: "center",
        fontFamily: "Inter, Arial, sans-serif",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 54,
          left: 104,
          right: 104,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderBottom: "1px solid rgba(255,255,255,0.16)",
          paddingBottom: 18,
          ...baseTextStyle,
          fontSize: 15,
          letterSpacing: 2,
          textTransform: "uppercase",
          opacity: 0.8,
        }}
      >
        <span>LONG-FORM MOTION SYSTEM</span>
        <span>{index} / 03</span>
      </div>

      <div style={{ maxWidth: 930 }}>
        <p
          style={{
            ...baseTextStyle,
            color: accent,
            fontSize: 19,
            fontWeight: 700,
            letterSpacing: 3,
            textTransform: "uppercase",
            marginBottom: 24,
          }}
        >
          {kicker}
        </p>
        <h1
          style={{
            ...baseTextStyle,
            fontSize: 76,
            lineHeight: 1.04,
            fontWeight: 750,
            letterSpacing: -3,
            marginBottom: 28,
          }}
        >
          {title}
        </h1>
        <p
          style={{
            ...baseTextStyle,
            fontSize: 27,
            lineHeight: 1.45,
            color: "rgba(244,247,251,0.78)",
            maxWidth: 790,
          }}
        >
          {description}
        </p>
        {children}
      </div>

      <div
        style={{
          position: "absolute",
          right: 104,
          bottom: 72,
          width: 72,
          height: 5,
          borderRadius: 8,
          background: accent,
        }}
      />
    </AbsoluteFill>
  );
}

const scenes: SceneDefinition[] = [
  {
    ...SYNTHETIC_DEMO_SCENES[0],
    children: (
      <DemoScene
        index="01"
        kicker="From idea to image"
        title="A story is built one deliberate scene at a time."
        description="A synthetic composition that demonstrates how reusable visual stages become a coherent video timeline."
        accent="#72D6C8"
        background="linear-gradient(135deg, #0A1526 0%, #132C43 100%)"
      />
    ),
  },
  {
    ...SYNTHETIC_DEMO_SCENES[1],
    children: (
      <DemoScene
        index="02"
        kicker="Frame-accurate motion"
        title="Timing turns separate moments into one sequence."
        description="The incoming scene overlaps the previous scene while its entrance animation runs on its own local frame."
        accent="#FFC777"
        background="linear-gradient(135deg, #22192B 0%, #463044 100%)"
      >
        <div style={{ marginTop: 38, color: "#FFC777", fontSize: 26, fontWeight: 700 }}>
          <TypewriterText
            text="Every frame has a purpose."
            durationInFrames={42}
          />
        </div>
      </DemoScene>
    ),
  },
  {
    ...SYNTHETIC_DEMO_SCENES[2],
    children: (
      <DemoScene
        index="03"
        kicker="One composition"
        title="Reusable primitives. Ordered scenes. A renderable story."
        description="This demo is intentionally synthetic: no channel assets, voiceovers, episode files, or external footage are used."
        accent="#9EBBFF"
        background="linear-gradient(135deg, #111A30 0%, #253D68 100%)"
      />
    ),
  },
];

export function SyntheticDemo() {
  return (
    <AbsoluteFill style={{ backgroundColor: "#0A1526" }}>
      <SceneSeries scenes={scenes} />
    </AbsoluteFill>
  );
}
