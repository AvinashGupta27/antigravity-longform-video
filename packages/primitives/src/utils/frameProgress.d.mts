export interface FrameProgressOptions {
  delayInFrames?: number;
  durationInFrames?: number;
}

export declare function getFrameProgress(
  frame: number,
  options?: FrameProgressOptions,
): number;

export declare function easeOutCubic(progress: number): number;
