import test from "node:test";
import assert from "node:assert/strict";

import {
  buildEpisodeRenderPlan,
  mapAlignmentWordsToScenes,
  parseWordAlignment,
  validateEpisodeConfig,
} from "../../packages/core/src/episode/index.mjs";

test("episodeAlignment: parses WhisperX segments, detects unaligned words, and tolerates flat word lists", () => {
  const whisperxSample = {
    segments: [
      {
        start: 0.0,
        end: 2.0,
        text: "First beat 2026!",
        words: [
          { word: "First", start: 0.1, end: 0.5, score: 0.98 },
          { word: "beat", start: 0.6, end: 1.1, score: 0.94 },
          { word: "2026!" }, // unaligned token with no timestamps
        ],
      },
      {
        start: 2.0,
        end: 3.5,
        text: "Second scene.",
        words: [{ word: "Second", start: 2.2, end: 2.8 }],
      },
    ],
  };

  const parsed = parseWordAlignment(whisperxSample, 30);
  assert.equal(parsed.words.length, 3);
  assert.equal(parsed.unalignedCount, 1);
  assert.equal(parsed.words[0].text, "First");
  assert.equal(parsed.words[0].startFrame, 3);
  assert.equal(parsed.words[0].endFrame, 15);
  assert.equal(parsed.words[2].startFrame, 66);

  const flatSample = parseWordAlignment(
    {
      words: [{ text: "Alpha", start: 0.0, end: 0.4 }],
    },
    30,
  );
  assert.equal(flatSample.words.length, 1);
  assert.equal(flatSample.unalignedCount, 0);
});

test("episodeAlignment: maps narration words into scene-local frame intervals with overlap accounting", () => {
  const episode = {
    schemaVersion: 1,
    episodeId: "ep-01",
    title: "Synthetic Sync Episode",
    voiceover: {
      audioFile: "voiceover/raw/narration.wav",
      alignmentFile: "voiceover/alignments/narration.json",
    },
    scenes: [
      {
        id: "scene-1",
        headline: "Opening Beat",
        startSeconds: 0,
        endSeconds: 2,
      },
      {
        id: "scene-2",
        headline: "Second Beat",
        startSeconds: 2,
        endSeconds: 4,
        transitionIn: {
          type: "fade",
          durationInFrames: 15,
        },
      },
    ],
  };

  const alignmentJson = {
    words: [
      { word: "Intro", start: 0.2, end: 0.8 },
      { word: "Transition", start: 1.7, end: 2.3 },
      { word: "Closing", start: 2.6, end: 3.1 },
    ],
  };

  const plan = buildEpisodeRenderPlan({ episode, alignmentJson, fps: 30 });
  assert.equal(plan.durationInFrames, 105); // 60 + 60 - 15
  assert.equal(plan.scenes[0].startFrame, 0);
  assert.equal(plan.scenes[1].startFrame, 45);
  assert.equal(plan.scenes[1].offsetInFrames, -15);

  // Word at 2.6s (frame 78) inside scene-2 starting at frame 45 maps locally to frame 33..48
  const closingWord = plan.scenes[1].words.find((w) => w.text === "Closing");
  assert.ok(closingWord);
  assert.equal(closingWord.startFrame, 78 - 45);
  assert.equal(closingWord.endFrame, 93 - 45);

  // Pure helper preserves boundary exclusivity
  const mapped = mapAlignmentWordsToScenes(
    [{ text: "Edge", startSeconds: 1.5, endSeconds: 2.0, startFrame: 45, endFrame: 60 }],
    { scenes: [{ id: "a", startFrame: 0, durationInFrames: 45 }, { id: "b", startFrame: 45, durationInFrames: 45 }] },
  );
  assert.equal(mapped.a.length, 0);
  assert.equal(mapped.b.length, 1);
});

test("episodeAlignment: rejects invalid paths, missing timings, duplicate scene IDs, and unknown props", () => {
  const schemaInvalid = validateEpisodeConfig({
    schemaVersion: 1,
    episodeId: "bad ep",
    title: "   ",
    voiceover: {
      audioFile: "voiceover/raw/ok.wav",
      alignmentFile: "voiceover/alignments/ok.json",
    },
    scenes: [{ id: "s1", headline: "Headline", durationInFrames: 30 }],
    extra: true,
  });

  assert.equal(schemaInvalid.valid, false);
  const schemaPaths = schemaInvalid.errors.map((e) => e.path);
  assert.ok(schemaPaths.includes("/extra"));
  assert.ok(schemaPaths.includes("/episodeId"));
  assert.ok(schemaPaths.includes("/title"));

  const semanticInvalid = validateEpisodeConfig({
    schemaVersion: 1,
    episodeId: "ep-invalid-semantics",
    title: "Valid Title",
    voiceover: {
      audioFile: "../secret.wav",
      alignmentFile: "assets/wrong.json",
    },
    scenes: [
      { id: "dup", headline: "A" },
      {
        id: "dup",
        headline: "B",
        durationInFrames: 30,
        media: { kind: "image", alt: "none" },
      },
    ],
  });

  assert.equal(semanticInvalid.valid, false);
  const paths = semanticInvalid.errors.map((e) => e.path);
  assert.equal(paths.includes("/voiceover/audioFile"), true);
  assert.ok(paths.includes("/voiceover/alignmentFile"));
  assert.ok(paths.includes("/scenes/0"));
  assert.ok(paths.includes("/scenes/1/id"));
  assert.ok(paths.includes("/scenes/1/media"));

  const disabledLock = validateEpisodeConfig({
    schemaVersion: 1,
    episodeId: "ep-no-lock",
    title: "Valid Title",
    voiceover: {
      audioFile: "voiceover/raw/ok.wav",
      alignmentFile: "voiceover/alignments/ok.json",
      lockOriginal: false,
    },
    scenes: [{ id: "s1", headline: "Headline", durationInFrames: 30 }],
  });
  assert.equal(disabledLock.valid, false);
  assert.ok(
    disabledLock.errors.some((e) => e.path === "/voiceover/lockOriginal"),
  );
});
