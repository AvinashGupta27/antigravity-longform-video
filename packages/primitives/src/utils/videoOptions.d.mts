import type { ImageFit } from "./imageFit.mjs";

export interface VideoOptions {
  fit?: ImageFit;
  playbackRate?: number;
  trimBefore?: number;
  durationInFrames?: number;
  muted?: boolean;
  loop?: boolean;
}

export interface ResolvedVideoOptions {
  fit: ImageFit;
  playbackRate: number;
  trimBefore: number | undefined;
  durationInFrames: number | undefined;
  muted: boolean;
  loop: boolean;
}

export declare function resolveVideoOptions(
  options?: VideoOptions,
): ResolvedVideoOptions;
