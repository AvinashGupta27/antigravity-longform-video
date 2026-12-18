import type { FC } from "react";
import { Composition } from "remotion";

import { EpisodeComposition } from "./EpisodeComposition";
import type { EpisodeCompositionProps } from "./EpisodeComposition";

const DEFAULT_EPISODE_PROPS: EpisodeCompositionProps = {
  video: {
    width: 1280,
    height: 720,
    fps: 30,
  },
  theme: {
    preset: "clean-editorial-light",
    colors: {
      background: "#FFFFFF",
      surface: "#F8FAFC",
      text: "#0B1220",
      mutedText: "#475569",
      border: "#768396",
      primary: "#0369A1",
      secondary: "#0E7490",
      success: "#047857",
      warning: "#B45309",
      danger: "#DC2626",
    },
    typography: {
      bodyFont: "Inter",
      monoFont: "JetBrains Mono",
      minimumTextPx: 32,
      lineHeight: 1.45,
    },
    motion: {
      intensity: "balanced",
      transition: "clip-wipe",
      digitalZoomEnabled: false,
    },
    layout: {
      bottomSafeMarginPx: 112,
      hudMode: "minimal",
    },
  },
  timeline: {
    episodeId: "default-episode",
    title: "Episode Preview",
    fps: 30,
    durationInFrames: 90,
    durationSeconds: 3,
    unalignedWordCount: 0,
    alignedWordCount: 0,
    scenes: [
      {
        id: "scene-01",
        index: 0,
        kicker: "Episode Template",
        headline: "Supply an external episode configuration via CLI props.",
        caption: "Narration audio, alignment words, and workspace media are injected dynamically.",
        startFrame: 0,
        durationInFrames: 90,
        overlapInFrames: 0,
        offsetInFrames: 0,
        revealMode: "mask",
        words: [],
      },
    ],
  },
  voiceoverUrl: "",
  sceneMediaUrls: {},
};

/**
 * Registers the external episode master composition with dynamic metadata
 * derived directly from validated workspace render props.
 */
export const EpisodeRoot: FC = () => (
  <Composition
    id="EpisodeMaster"
    component={EpisodeComposition as unknown as FC<Record<string, unknown>>}
    width={DEFAULT_EPISODE_PROPS.video.width}
    height={DEFAULT_EPISODE_PROPS.video.height}
    fps={DEFAULT_EPISODE_PROPS.video.fps}
    durationInFrames={DEFAULT_EPISODE_PROPS.timeline.durationInFrames}
    defaultProps={DEFAULT_EPISODE_PROPS as unknown as Record<string, unknown>}
    calculateMetadata={({ props }) => {
      const typed = props as unknown as EpisodeCompositionProps;
      return {
        width: typed.video.width,
        height: typed.video.height,
        fps: typed.video.fps,
        durationInFrames: typed.timeline.durationInFrames,
      };
    }}
  />
);
