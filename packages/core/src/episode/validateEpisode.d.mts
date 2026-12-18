import type { SceneLocalWordTiming } from "./alignment.mjs";
import type { TransitionEffect } from "../../../primitives/src/utils/transitionStyle.mjs";
import type { ImageFit } from "../../../primitives/src/utils/imageFit.mjs";

export interface EpisodeSceneMedia {
  readonly assetId?: string;
  readonly path?: string;
  readonly kind: "image" | "video";
  readonly alt: string;
  readonly fit?: ImageFit;
  readonly trimBefore?: number;
  readonly playbackRate?: number;
  readonly muted?: boolean;
}

export interface PlannedEpisodeScene {
  readonly id: string;
  readonly index: number;
  readonly kicker: string;
  readonly headline: string;
  readonly caption: string;
  readonly startFrame: number;
  readonly durationInFrames: number;
  readonly overlapInFrames: number;
  readonly offsetInFrames: number;
  readonly revealMode: "mask" | "slide" | "typewriter" | "none";
  readonly transitionIn?: TransitionEffect;
  readonly media?: EpisodeSceneMedia;
  readonly words: readonly SceneLocalWordTiming[];
}

export interface EpisodeRenderPlan {
  readonly episodeId: string;
  readonly title: string;
  readonly fps: number;
  readonly durationInFrames: number;
  readonly durationSeconds: number;
  readonly unalignedWordCount: number;
  readonly alignedWordCount: number;
  readonly scenes: readonly PlannedEpisodeScene[];
}

export declare function validateEpisodeConfig(value: unknown): {
  valid: boolean;
  errors: Array<{ path: string; keyword: string; message: string }>;
};

export declare function buildEpisodeRenderPlan(params: {
  episode: unknown;
  alignmentJson: unknown;
  fps: number;
}): EpisodeRenderPlan;
