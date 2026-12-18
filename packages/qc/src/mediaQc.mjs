import { spawn } from "node:child_process";
import fs from "node:fs";

import { createSecurityError } from "../../../cli/lib/pathSandbox.mjs";

export const DEFAULT_DURATION_TOLERANCE_SECONDS = 0.5;
export const DEFAULT_SILENCE_MAX_VOLUME_DB = -80;

function parseFrameRate(value) {
  if (typeof value !== "string" || value.length === 0) {
    return Number.NaN;
  }
  if (value.includes("/")) {
    const [num, den] = value.split("/").map(Number);
    if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) {
      return Number.NaN;
    }
    return num / den;
  }
  return Number(value);
}

export function parseVolumedetectOutput(stderrText) {
  if (typeof stderrText !== "string") {
    return { maxVolumeDb: null, meanVolumeDb: null };
  }

  const parseMetric = (regex) => {
    const match = stderrText.match(regex);
    if (!match) {
      return null;
    }
    const raw = match[1].toLowerCase();
    if (raw === "-inf") {
      return Number.NEGATIVE_INFINITY;
    }
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  };

  return {
    meanVolumeDb: parseMetric(/mean_volume:\s*(-inf|[+-]?\d+(?:\.\d+)?)\s*dB/i),
    maxVolumeDb: parseMetric(/max_volume:\s*(-inf|[+-]?\d+(?:\.\d+)?)\s*dB/i),
  };
}

export async function runFfprobe(
  filePath,
  ffprobeExecutable = process.env.FFPROBE_PATH || "ffprobe",
) {
  const args = [
    "-v",
    "error",
    "-show_format",
    "-show_streams",
    "-of",
    "json",
    filePath,
  ];

  let stdout = "";
  let child;
  try {
    child = spawn(ffprobeExecutable, args, {
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    throw createSecurityError(
      "QC_FFPROBE_UNAVAILABLE",
      "FFprobe is required for media QC. Install FFmpeg/FFprobe or pass --ffprobe.",
    );
  }

  return await new Promise((resolve, reject) => {
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
      if (stdout.length > 512 * 1024) {
        child.kill();
        reject(
          createSecurityError(
            "QC_FFPROBE_OUTPUT_TOO_LARGE",
            "FFprobe metadata exceeded 512 KB limit.",
          ),
        );
      }
    });
    child.once("error", () => {
      reject(
        createSecurityError(
          "QC_FFPROBE_UNAVAILABLE",
          "FFprobe could not be started. Install FFmpeg/FFprobe or pass --ffprobe.",
        ),
      );
    });
    child.once("close", (code) => {
      if (code !== 0) {
        reject(
          createSecurityError(
            "QC_FFPROBE_FAILED",
            "FFprobe failed to read the rendered media file.",
          ),
        );
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch {
        reject(
          createSecurityError(
            "QC_FFPROBE_INVALID_JSON",
            "FFprobe returned invalid JSON metadata.",
          ),
        );
      }
    });
  });
}

export async function runFfmpegDecodeCheck(
  filePath,
  ffmpegExecutable = process.env.FFMPEG_PATH || "ffmpeg",
) {
  const args = ["-v", "error", "-i", filePath, "-f", "null", "-"];
  let stderr = "";
  let child;

  try {
    child = spawn(ffmpegExecutable, args, {
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "ignore", "pipe"],
    });
  } catch {
    throw createSecurityError(
      "QC_FFMPEG_UNAVAILABLE",
      "FFmpeg is required for decode integrity checks.",
    );
  }

  return await new Promise((resolve, reject) => {
    child.stderr.on("data", (chunk) => {
      if (stderr.length < 16 * 1024) {
        stderr += chunk.toString("utf8");
      }
    });
    child.once("error", () => {
      reject(
        createSecurityError(
          "QC_FFMPEG_UNAVAILABLE",
          "FFmpeg could not be started for decode integrity check.",
        ),
      );
    });
    child.once("close", (code) => {
      if (code !== 0 || stderr.trim().length > 0) {
        reject(
          createSecurityError(
            "QC_DECODE_FAILED",
            "FFmpeg reported decode errors during basic integrity verification.",
            {
              exitCode: code,
              errorSummary: stderr.trim().slice(0, 400),
            },
          ),
        );
        return;
      }
      resolve({ ok: true });
    });
  });
}

export async function runFfmpegAudioVolumeCheck(
  filePath,
  ffmpegExecutable = process.env.FFMPEG_PATH || "ffmpeg",
) {
  const args = [
    "-hide_banner",
    "-nostats",
    "-i",
    filePath,
    "-vn",
    "-af",
    "volumedetect",
    "-f",
    "null",
    "-",
  ];
  let stderr = "";
  let child;

  try {
    child = spawn(ffmpegExecutable, args, {
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "ignore", "pipe"],
    });
  } catch {
    throw createSecurityError(
      "QC_FFMPEG_UNAVAILABLE",
      "FFmpeg is required for audio silence verification.",
    );
  }

  return await new Promise((resolve, reject) => {
    child.stderr.on("data", (chunk) => {
      if (stderr.length < 64 * 1024) {
        stderr += chunk.toString("utf8");
      }
    });
    child.once("error", () => {
      reject(
        createSecurityError(
          "QC_FFMPEG_UNAVAILABLE",
          "FFmpeg could not be started for audio volume detection.",
        ),
      );
    });
    child.once("close", (code) => {
      if (code !== 0) {
        reject(
          createSecurityError(
            "QC_AUDIO_ANALYSIS_FAILED",
            "FFmpeg volumedetect analysis exited unsuccessfully.",
          ),
        );
        return;
      }
      const parsed = parseVolumedetectOutput(stderr);
      if (parsed.maxVolumeDb === null) {
        reject(
          createSecurityError(
            "QC_AUDIO_ANALYSIS_FAILED",
            "FFmpeg volumedetect did not report audio volume levels.",
          ),
        );
        return;
      }
      resolve(parsed);
    });
  });
}

/**
 * Validates FFprobe stream/container metadata, A-V duration alignment, and
 * non-silent audio signal presence without exposing host filesystem paths.
 */
export function validateRenderedMediaMetadata({
  probe,
  fileSizeBytes,
  expectedWidth,
  expectedHeight,
  expectedFps,
  expectedDurationSeconds,
  requireAudio = true,
  durationToleranceSeconds = DEFAULT_DURATION_TOLERANCE_SECONDS,
  audioDurationToleranceSeconds = DEFAULT_DURATION_TOLERANCE_SECONDS,
  silenceMaxVolumeThresholdDb = DEFAULT_SILENCE_MAX_VOLUME_DB,
  audioVolume = null,
  decodeVerified = false,
}) {
  if (!Number.isSafeInteger(fileSizeBytes) || fileSizeBytes <= 0) {
    throw createSecurityError(
      "QC_OUTPUT_EMPTY",
      "Rendered output file is empty.",
    );
  }

  const streams = Array.isArray(probe?.streams) ? probe.streams : [];
  const videoStream = streams.find((s) => s.codec_type === "video");
  if (!videoStream) {
    throw createSecurityError(
      "QC_VIDEO_MISSING",
      "Rendered MP4 does not contain a video stream.",
    );
  }

  const width = Number(videoStream.width);
  const height = Number(videoStream.height);
  if (width !== expectedWidth || height !== expectedHeight) {
    throw createSecurityError(
      "QC_DIMENSIONS_MISMATCH",
      `Video dimensions ${width}x${height} do not match expected ${expectedWidth}x${expectedHeight}.`,
    );
  }

  const fps = parseFrameRate(videoStream.avg_frame_rate || videoStream.r_frame_rate);
  if (!Number.isFinite(fps) || Math.abs(fps - expectedFps) > 0.05) {
    throw createSecurityError(
      "QC_FPS_MISMATCH",
      `Video frame rate ${fps} does not match expected ${expectedFps} FPS.`,
    );
  }

  if (videoStream.codec_name !== "h264") {
    throw createSecurityError(
      "QC_CODEC_MISMATCH",
      `Expected H.264 video stream, found "${videoStream.codec_name ?? "unknown"}".`,
    );
  }

  const containerDurationSeconds = Number(probe?.format?.duration ?? videoStream.duration);
  const videoDurationSeconds = Number(videoStream.duration ?? probe?.format?.duration);
  if (
    !Number.isFinite(containerDurationSeconds) ||
    containerDurationSeconds <= 0 ||
    (typeof expectedDurationSeconds === "number" &&
      Math.abs(containerDurationSeconds - expectedDurationSeconds) > durationToleranceSeconds)
  ) {
    throw createSecurityError(
      "QC_DURATION_MISMATCH",
      `Media duration ${containerDurationSeconds}s is outside expected ${expectedDurationSeconds}s +/- ${durationToleranceSeconds}s.`,
    );
  }

  const audioStream = streams.find((s) => s.codec_type === "audio");
  if (requireAudio && !audioStream) {
    throw createSecurityError(
      "QC_AUDIO_MISSING",
      "Rendered episode MP4 is missing an audio track.",
    );
  }

  let audioDurationSeconds = null;
  if (audioStream) {
    const rawAudioDuration = Number(audioStream.duration);
    if (Number.isFinite(rawAudioDuration) && rawAudioDuration > 0) {
      audioDurationSeconds = Number(rawAudioDuration.toFixed(4));
      if (
        Number.isFinite(videoDurationSeconds) &&
        Math.abs(rawAudioDuration - videoDurationSeconds) > audioDurationToleranceSeconds
      ) {
        throw createSecurityError(
          "QC_AUDIO_DURATION_MISMATCH",
          `Audio duration ${rawAudioDuration}s differs from video duration ${videoDurationSeconds}s beyond ${audioDurationToleranceSeconds}s tolerance.`,
        );
      }
    }
  }

  if (requireAudio && audioVolume) {
    const { maxVolumeDb } = audioVolume;
    if (
      maxVolumeDb === Number.NEGATIVE_INFINITY ||
      (typeof maxVolumeDb === "number" && maxVolumeDb <= silenceMaxVolumeThresholdDb)
    ) {
      throw createSecurityError(
        "QC_AUDIO_SILENT",
        `Rendered audio track is silent (max_volume ${maxVolumeDb} dB <= ${silenceMaxVolumeThresholdDb} dB).`,
      );
    }
  }

  return Object.freeze({
    pass: true,
    fileSizeBytes,
    durationSeconds: Number(containerDurationSeconds.toFixed(4)),
    video: Object.freeze({
      codec: videoStream.codec_name,
      width,
      height,
      fps: Number(fps.toFixed(4)),
      durationSeconds: Number.isFinite(videoDurationSeconds)
        ? Number(videoDurationSeconds.toFixed(4))
        : Number(containerDurationSeconds.toFixed(4)),
    }),
    audio: audioStream
      ? Object.freeze({
          present: true,
          codec: audioStream.codec_name ?? "unknown",
          sampleRate: Number(audioStream.sample_rate) || null,
          channels: Number(audioStream.channels) || null,
          durationSeconds: audioDurationSeconds,
          maxVolumeDb:
            audioVolume?.maxVolumeDb === Number.NEGATIVE_INFINITY
              ? "-inf"
              : (audioVolume?.maxVolumeDb ?? null),
          meanVolumeDb:
            audioVolume?.meanVolumeDb === Number.NEGATIVE_INFINITY
              ? "-inf"
              : (audioVolume?.meanVolumeDb ?? null),
        })
      : Object.freeze({
          present: false,
          codec: null,
          sampleRate: null,
          channels: null,
          durationSeconds: null,
          maxVolumeDb: null,
          meanVolumeDb: null,
        }),
    decodeIntegrityChecked: decodeVerified,
  });
}

/**
 * Full FFprobe + FFmpeg integrity and audio silence inspection for an output MP4 file.
 */
export async function inspectRenderedMedia({
  filePath,
  expectedWidth,
  expectedHeight,
  expectedFps,
  expectedDurationSeconds,
  requireAudio = true,
  durationToleranceSeconds = DEFAULT_DURATION_TOLERANCE_SECONDS,
  audioDurationToleranceSeconds = DEFAULT_DURATION_TOLERANCE_SECONDS,
  silenceMaxVolumeThresholdDb = DEFAULT_SILENCE_MAX_VOLUME_DB,
  runDecodeCheck = true,
  runAudioVolumeCheck = requireAudio,
  ffprobeExecutable,
  ffmpegExecutable,
  probeFn = runFfprobe,
  decodeFn = runFfmpegDecodeCheck,
  volumeFn = runFfmpegAudioVolumeCheck,
}) {
  let stat;
  try {
    stat = fs.lstatSync(filePath);
  } catch {
    throw createSecurityError(
      "QC_FILE_MISSING",
      "Rendered media file could not be accessed for quality checks.",
    );
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw createSecurityError(
      "QC_FILE_UNSAFE",
      "Rendered media target must be a regular file.",
    );
  }

  const probe = await probeFn(filePath, ffprobeExecutable);
  let decodeVerified = false;
  if (runDecodeCheck) {
    await decodeFn(filePath, ffmpegExecutable);
    decodeVerified = true;
  }

  let audioVolume = null;
  if (runAudioVolumeCheck) {
    audioVolume = await volumeFn(filePath, ffmpegExecutable);
  }

  return validateRenderedMediaMetadata({
    probe,
    fileSizeBytes: stat.size,
    expectedWidth,
    expectedHeight,
    expectedFps,
    expectedDurationSeconds,
    requireAudio,
    durationToleranceSeconds,
    audioDurationToleranceSeconds,
    silenceMaxVolumeThresholdDb,
    audioVolume,
    decodeVerified,
  });
}
