import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  inspectRenderedMedia,
  parseVolumedetectOutput,
  validateRenderedMediaMetadata,
} from "../../packages/qc/src/index.mjs";

test("mediaQc: accepts valid video+audio H.264 metadata and rejects missing audio, silence, duration drift, or mismatched streams", () => {
  const validProbe = {
    format: { duration: "4.020000" },
    streams: [
      {
        codec_type: "video",
        codec_name: "h264",
        width: 1280,
        height: 720,
        avg_frame_rate: "30/1",
        duration: "4.000000",
      },
      {
        codec_type: "audio",
        codec_name: "aac",
        sample_rate: "48000",
        channels: 2,
        duration: "4.010000",
      },
    ],
  };

  // Legitimate quiet audio (-52 dBFS peak, -64 dBFS mean) must pass
  const report = validateRenderedMediaMetadata({
    probe: validProbe,
    fileSizeBytes: 123456,
    expectedWidth: 1280,
    expectedHeight: 720,
    expectedFps: 30,
    expectedDurationSeconds: 4,
    requireAudio: true,
    audioVolume: { maxVolumeDb: -52.3, meanVolumeDb: -64.1 },
    decodeVerified: true,
  });

  assert.equal(report.pass, true);
  assert.equal(report.audio.present, true);
  assert.equal(report.audio.codec, "aac");
  assert.equal(report.audio.maxVolumeDb, -52.3);
  assert.equal(report.decodeIntegrityChecked, true);

  // Silent audio tracks (-inf and <= -80 dB) must be rejected
  assert.throws(
    () =>
      validateRenderedMediaMetadata({
        probe: validProbe,
        fileSizeBytes: 123456,
        expectedWidth: 1280,
        expectedHeight: 720,
        expectedFps: 30,
        expectedDurationSeconds: 4,
        requireAudio: true,
        audioVolume: { maxVolumeDb: Number.NEGATIVE_INFINITY, meanVolumeDb: Number.NEGATIVE_INFINITY },
      }),
    (err) => err.code === "QC_AUDIO_SILENT",
  );

  assert.throws(
    () =>
      validateRenderedMediaMetadata({
        probe: validProbe,
        fileSizeBytes: 123456,
        expectedWidth: 1280,
        expectedHeight: 720,
        expectedFps: 30,
        expectedDurationSeconds: 4,
        requireAudio: true,
        audioVolume: { maxVolumeDb: -91.0, meanVolumeDb: -91.0 },
      }),
    (err) => err.code === "QC_AUDIO_SILENT",
  );

  // Audio stream truncated relative to video fails A-V duration alignment
  assert.throws(
    () =>
      validateRenderedMediaMetadata({
        probe: {
          format: { duration: "4.000000" },
          streams: [
            validProbe.streams[0],
            { ...validProbe.streams[1], duration: "1.200000" },
          ],
        },
        fileSizeBytes: 123456,
        expectedWidth: 1280,
        expectedHeight: 720,
        expectedFps: 30,
        expectedDurationSeconds: 4,
        requireAudio: true,
      }),
    (err) => err.code === "QC_AUDIO_DURATION_MISMATCH",
  );

  // Parse FFmpeg volumedetect stderr lines accurately
  const parsedVol = parseVolumedetectOutput(
    "[Parsed_volumedetect_0 @ 000] mean_volume: -24.5 dB\n[Parsed_volumedetect_0 @ 000] max_volume: -6.1 dB\n",
  );
  assert.equal(parsedVol.meanVolumeDb, -24.5);
  assert.equal(parsedVol.maxVolumeDb, -6.1);
  const parsedInf = parseVolumedetectOutput(
    "[Parsed_volumedetect_0 @ 000] mean_volume: -inf dB\n[Parsed_volumedetect_0 @ 000] max_volume: -inf dB\n",
  );
  assert.equal(parsedInf.maxVolumeDb, Number.NEGATIVE_INFINITY);

  // Missing audio track must fail QC when audio is required
  assert.throws(
    () =>
      validateRenderedMediaMetadata({
        probe: {
          format: { duration: "4.0" },
          streams: [validProbe.streams[0]],
        },
        fileSizeBytes: 123456,
        expectedWidth: 1280,
        expectedHeight: 720,
        expectedFps: 30,
        expectedDurationSeconds: 4,
        requireAudio: true,
      }),
    (err) => err.code === "QC_AUDIO_MISSING",
  );

  // Wrong duration fails
  assert.throws(
    () =>
      validateRenderedMediaMetadata({
        probe: validProbe,
        fileSizeBytes: 123456,
        expectedWidth: 1280,
        expectedHeight: 720,
        expectedFps: 30,
        expectedDurationSeconds: 10,
      }),
    (err) => err.code === "QC_DURATION_MISMATCH",
  );

  // Wrong resolution fails
  assert.throws(
    () =>
      validateRenderedMediaMetadata({
        probe: validProbe,
        fileSizeBytes: 123456,
        expectedWidth: 1920,
        expectedHeight: 1080,
        expectedFps: 30,
        expectedDurationSeconds: 4,
      }),
    (err) => err.code === "QC_DIMENSIONS_MISMATCH",
  );
});

test("mediaQc: inspectRenderedMedia enforces regular-file check and surfaces FFmpeg decode failures", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aglf-qc-"));
  const filePath = path.join(dir, "sample.mp4");
  try {
    fs.writeFileSync(filePath, "synthetic-mp4-bytes");

    await assert.rejects(
      () =>
        inspectRenderedMedia({
          filePath: path.join(dir, "missing.mp4"),
          expectedWidth: 1280,
          expectedHeight: 720,
          expectedFps: 30,
          expectedDurationSeconds: 2,
          probeFn: async () => ({}),
          decodeFn: async () => ({ ok: true }),
          volumeFn: async () => ({ maxVolumeDb: -12, meanVolumeDb: -24 }),
        }),
      (err) => err.code === "QC_FILE_MISSING",
    );

    await assert.rejects(
      () =>
        inspectRenderedMedia({
          filePath,
          expectedWidth: 1280,
          expectedHeight: 720,
          expectedFps: 30,
          expectedDurationSeconds: 2,
          probeFn: async () => ({
            format: { duration: "2.0" },
            streams: [
              {
                codec_type: "video",
                codec_name: "h264",
                width: 1280,
                height: 720,
                avg_frame_rate: "30/1",
                duration: "2.0",
              },
              {
                codec_type: "audio",
                codec_name: "aac",
                sample_rate: "48000",
                channels: 2,
                duration: "2.0",
              },
            ],
          }),
          decodeFn: async () => {
            const err = new Error("corrupt frame");
            err.code = "QC_DECODE_FAILED";
            throw err;
          },
          volumeFn: async () => ({ maxVolumeDb: -12, meanVolumeDb: -24 }),
        }),
      (err) => err.code === "QC_DECODE_FAILED",
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
