export interface WordEmphasisTiming {
  text: string;
  startFrame: number;
  endFrame: number;
  /** Exact text inserted after this token; defaults to a single space between words. */
  separatorAfter?: string;
}

export declare function getActiveWordIndices(
  frame: number,
  words: readonly WordEmphasisTiming[],
): number[];
