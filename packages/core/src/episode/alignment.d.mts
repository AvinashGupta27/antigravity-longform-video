export interface AlignedWordToken {
  readonly text: string;
  readonly startSeconds: number;
  readonly endSeconds: number;
  readonly startFrame: number;
  readonly endFrame: number;
  readonly score?: number;
}

export interface ParsedWordAlignment {
  readonly words: readonly AlignedWordToken[];
  readonly unalignedCount: number;
  readonly totalDurationSeconds: number;
}

export interface SceneLocalWordTiming {
  readonly text: string;
  readonly startFrame: number;
  readonly endFrame: number;
}

export declare function parseWordAlignment(
  alignmentJson: unknown,
  fps: number,
): ParsedWordAlignment;

export declare function mapAlignmentWordsToScenes(
  alignedWords: readonly AlignedWordToken[],
  sceneTimelinePlan: {
    readonly scenes: readonly {
      readonly id: string;
      readonly startFrame: number;
      readonly durationInFrames: number;
    }[];
  },
): Readonly<Record<string, readonly SceneLocalWordTiming[]>>;
