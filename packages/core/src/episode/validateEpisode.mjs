import fs from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";

import { assertSafeRelativePath } from "../../../../cli/lib/pathSandbox.mjs";
import { planSceneTimeline } from "../../../primitives/src/utils/sceneTimeline.mjs";
import { mapAlignmentWordsToScenes, parseWordAlignment } from "./alignment.mjs";

const EPISODE_SCHEMA = JSON.parse(
  fs.readFileSync(
    new URL("./schemas/episode.schema.json", import.meta.url),
    "utf8",
  ),
);

const ajv = new Ajv2020({
  strict: true,
  allErrors: true,
  coerceTypes: false,
  useDefaults: false,
  removeAdditional: false,
  allowUnionTypes: false,
  validateSchema: true,
});

const validateEpisodeSchema = ajv.compile(EPISODE_SCHEMA);

function formatAjvPath(err) {
  const base = err?.instancePath ?? "";
  if (err?.keyword === "required" && typeof err.params?.missingProperty === "string") {
    return `${base}/${err.params.missingProperty}`;
  }
  if (err?.keyword === "additionalProperties" && typeof err.params?.additionalProperty === "string") {
    return `${base}/${err.params.additionalProperty}`;
  }
  return base || "/";
}

function resolveSceneDurationFrames(scene, fps, cursorSeconds) {
  if (Number.isInteger(scene.durationInFrames)) {
    return {
      durationInFrames: scene.durationInFrames,
      nextCursorSeconds: cursorSeconds + scene.durationInFrames / fps,
    };
  }

  const startSec = typeof scene.startSeconds === "number" ? scene.startSeconds : cursorSeconds;
  if (typeof scene.endSeconds === "number") {
    if (scene.endSeconds <= startSec) {
      throw new RangeError(`Scene "${scene.id}" endSeconds must be greater than startSeconds.`);
    }
    const durationInFrames = Math.max(1, Math.round((scene.endSeconds - startSec) * fps));
    return {
      durationInFrames,
      nextCursorSeconds: scene.endSeconds,
    };
  }

  throw new TypeError(`Scene "${scene.id}" must provide either durationInFrames or endSeconds.`);
}

/**
 * Validates an external episode definition without mutating or coercing inputs.
 */
export function validateEpisodeConfig(value) {
  if (!validateEpisodeSchema(value)) {
    return {
      valid: false,
      errors: (validateEpisodeSchema.errors ?? []).map((err) => ({
        path: formatAjvPath(err),
        keyword: String(err.keyword ?? "validation"),
        message: String(err.message ?? "Invalid episode configuration"),
      })),
    };
  }

  const errors = [];
  if (value.voiceover.lockOriginal === false) {
    errors.push({
      path: "/voiceover/lockOriginal",
      keyword: "const",
      message: "Original source protection cannot be disabled (lockOriginal cannot be false).",
    });
  }
  for (const field of ["audioFile", "alignmentFile"]) {
    try {
      const normalized = assertSafeRelativePath(value.voiceover[field]).replaceAll("\\", "/");
      if (!normalized.startsWith("voiceover/")) {
        errors.push({
          path: `/voiceover/${field}`,
          keyword: "path",
          message: `voiceover.${field} must reside under "voiceover/".`,
        });
      }
    } catch (error) {
      errors.push({
        path: `/voiceover/${field}`,
        keyword: "path",
        message: error.message,
      });
    }
  }

  const seenSceneIds = new Set();
  for (let i = 0; i < value.scenes.length; i += 1) {
    const scene = value.scenes[i];
    if (seenSceneIds.has(scene.id)) {
      errors.push({
        path: `/scenes/${i}/id`,
        keyword: "unique",
        message: `Duplicate scene id "${scene.id}".`,
      });
    }
    seenSceneIds.add(scene.id);

    const hasDuration = Number.isInteger(scene.durationInFrames);
    const hasEndSec = typeof scene.endSeconds === "number";
    if (!hasDuration && !hasEndSec) {
      errors.push({
        path: `/scenes/${i}`,
        keyword: "timing",
        message: 'Scene must specify either "durationInFrames" or "endSeconds".',
      });
    }
    if (
      typeof scene.startSeconds === "number" &&
      typeof scene.endSeconds === "number" &&
      scene.endSeconds <= scene.startSeconds
    ) {
      errors.push({
        path: `/scenes/${i}/endSeconds`,
        keyword: "timing",
        message: "Scene endSeconds must exceed startSeconds.",
      });
    }

    if (scene.media) {
      if (!scene.media.assetId && !scene.media.path) {
        errors.push({
          path: `/scenes/${i}/media`,
          keyword: "required",
          message: 'Scene media requires either "assetId" or "path".',
        });
      }
      if (scene.media.path) {
        try {
          const normalized = assertSafeRelativePath(scene.media.path).replaceAll("\\", "/");
          if (!normalized.startsWith("assets/")) {
            errors.push({
              path: `/scenes/${i}/media/path`,
              keyword: "path",
              message: 'Direct media paths must reside under "assets/".',
            });
          }
        } catch (error) {
          errors.push({
            path: `/scenes/${i}/media/path`,
            keyword: "path",
            message: error.message,
          });
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Builds a deterministic scene timeline and aligned word breakdown from validated
 * episode config, alignment JSON, and target FPS.
 */
export function buildEpisodeRenderPlan({ episode, alignmentJson, fps }) {
  const validation = validateEpisodeConfig(episode);
  if (!validation.valid) {
    const first = validation.errors[0];
    throw new Error(`Invalid episode config at ${first?.path ?? "/"}: ${first?.message ?? "invalid"}`);
  }

  const parsedAlignment = parseWordAlignment(alignmentJson, fps);

  let cursorSeconds = 0;
  const timelineInputs = episode.scenes.map((scene) => {
    const { durationInFrames, nextCursorSeconds } = resolveSceneDurationFrames(
      scene,
      fps,
      cursorSeconds,
    );
    cursorSeconds = nextCursorSeconds;
    return {
      id: scene.id,
      durationInFrames,
      ...(scene.transitionIn ? { transitionIn: scene.transitionIn } : {}),
    };
  });

  const timeline = planSceneTimeline(timelineInputs);
  const wordsBySceneId = mapAlignmentWordsToScenes(parsedAlignment.words, timeline);

  const plannedScenes = timeline.scenes.map((item, index) => {
    const source = episode.scenes[index];
    const showWords = source.showAlignedWords ?? true;
    return Object.freeze({
      id: source.id,
      index,
      kicker: source.kicker ?? "",
      headline: source.headline,
      caption: source.caption ?? "",
      startFrame: item.startFrame,
      durationInFrames: item.durationInFrames,
      overlapInFrames: item.overlapInFrames,
      offsetInFrames: item.offsetInFrames,
      revealMode: source.revealMode ?? "mask",
      ...(source.transitionIn ? { transitionIn: source.transitionIn } : {}),
      ...(source.media ? { media: source.media } : {}),
      words: showWords ? wordsBySceneId[source.id] : Object.freeze([]),
    });
  });

  return Object.freeze({
    episodeId: episode.episodeId,
    title: episode.title,
    fps,
    durationInFrames: timeline.durationInFrames,
    durationSeconds: Number((timeline.durationInFrames / fps).toFixed(4)),
    unalignedWordCount: parsedAlignment.unalignedCount,
    alignedWordCount: parsedAlignment.words.length,
    scenes: Object.freeze(plannedScenes),
  });
}
