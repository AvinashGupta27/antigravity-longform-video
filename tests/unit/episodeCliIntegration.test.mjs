import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { runEpisodeCli } from "../../cli/episode/runEpisodeCli.mjs";

function findExecutable(name) {
  try {
    const cmd = process.platform === "win32" ? "where.exe" : "which";
    const out = execFileSync(cmd, [name], { encoding: "utf8" }).trim();
    return out.split(/\r?\n/)[0] || null;
  } catch {
    return null;
  }
}

const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAQElEQVR42u3PMQEAAAwCoNm/9HI83kEBJ009q+rq6urq6urq6urq6urq6urq6urq6urq6urq6urq6urq6ur6/wB+WgAB9wM6vQAAAABJRU5ErkJggg==";

test("episodeCliIntegration: runs genuine CLI workflow register-asset -> preview -> approve -> final with real Remotion & FFprobe/FFmpeg", async (t) => {
  const ffmpeg = findExecutable("ffmpeg");
  const ffprobe = findExecutable("ffprobe");
  if (!ffmpeg || !ffprobe) {
    t.skip("FFmpeg/FFprobe executables not available on PATH.");
    return;
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aglf-cli-e2e-"));
  try {
    fs.mkdirSync(path.join(dir, "episodes"), { recursive: true });
    fs.mkdirSync(path.join(dir, "voiceover/raw"), { recursive: true });
    fs.mkdirSync(path.join(dir, "voiceover/alignments"), { recursive: true });
    fs.mkdirSync(path.join(dir, "assets/media"), { recursive: true });

    fs.writeFileSync(
      path.join(dir, "project.config.json"),
      JSON.stringify(
        {
          schemaVersion: 1,
          project: { name: "CLI Integration Smoke" },
          video: { width: 1280, height: 720, fps: 30 },
          style: { preset: "clean-editorial-light", overrideFile: "style.override.json" },
        },
        null,
        2,
      ),
    );
    fs.writeFileSync(
      path.join(dir, "style.override.json"),
      JSON.stringify({ schemaVersion: 1, layout: { hudMode: "minimal" } }, null, 2),
    );

    // 1.0s non-silent WAV via FFmpeg
    execFileSync(ffmpeg, [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:duration=1.0",
      "-ar",
      "16000",
      "-ac",
      "1",
      "-c:a",
      "pcm_s16le",
      path.join(dir, "voiceover/raw/vo.wav"),
    ]);
    fs.writeFileSync(
      path.join(dir, "assets/media/card.png"),
      Buffer.from(TINY_PNG_BASE64, "base64"),
    );
    fs.writeFileSync(
      path.join(dir, "voiceover/alignments/vo.words.json"),
      JSON.stringify({
        words: [
          { word: "Cli", start: 0.1, end: 0.4 },
          { word: "Integration.", start: 0.5, end: 0.9 },
        ],
      }),
    );
    fs.writeFileSync(
      path.join(dir, "episodes/ep01.episode.json"),
      JSON.stringify({
        schemaVersion: 1,
        episodeId: "cli-int-01",
        title: "CLI E2E Episode",
        voiceover: {
          audioFile: "voiceover/raw/vo.wav",
          alignmentFile: "voiceover/alignments/vo.words.json",
        },
        scenes: [
          {
            id: "s1",
            headline: "CLI Integration Scene",
            startSeconds: 0,
            endSeconds: 1.0,
            media: {
              assetId: "card-01",
              kind: "image",
              alt: "Synthetic visual card",
            },
          },
        ],
      }),
    );

    const runCli = async (args) => {
      let stdout = "";
      let stderr = "";
      const code = await runEpisodeCli(args, {
        stdout: { write: (s) => (stdout += s) },
        stderr: { write: (s) => (stderr += s) },
      });
      return { code, stdout, stderr };
    };

    const reg = await runCli([
      "register-asset",
      "--project-dir",
      dir,
      "--id",
      "card-01",
      "--path",
      "assets/media/card.png",
      "--kind",
      "image",
      "--license",
      "CC0-1.0",
    ]);
    assert.equal(reg.code, 0, reg.stderr);

    const prev = await runCli([
      "preview",
      "--project-dir",
      dir,
      "--episode",
      "episodes/ep01.episode.json",
      "--output",
      "previews/cli-preview.mp4",
      "--ffprobe",
      ffprobe,
      "--ffmpeg",
      ffmpeg,
    ]);
    assert.equal(prev.code, 0, prev.stderr);
    const prevJson = JSON.parse(prev.stdout);
    assert.equal(prevJson.status, "preview_ready_for_approval");
    assert.equal(prevJson.qc.audio.present, true);
    assert.ok(typeof prevJson.qc.audio.maxVolumeDb === "number");

    const appr = await runCli([
      "approve",
      "--project-dir",
      dir,
      "--preview",
      "previews/cli-preview.mp4",
      "--approved-by",
      "AutoTestReviewer",
    ]);
    assert.equal(appr.code, 0, appr.stderr);

    const fin = await runCli([
      "final",
      "--project-dir",
      dir,
      "--episode",
      "episodes/ep01.episode.json",
      "--approval",
      "previews/cli-preview.approval.json",
      "--output",
      "renders/cli-final.mp4",
      "--confirm-final-render",
      "--ffprobe",
      ffprobe,
      "--ffmpeg",
      ffmpeg,
    ]);
    assert.equal(fin.code, 0, fin.stderr);
    const finJson = JSON.parse(fin.stdout);
    assert.equal(finJson.status, "final_render_completed");
    assert.equal(fs.existsSync(path.join(dir, "renders/cli-final.mp4")), true);
    assert.equal(fs.existsSync(path.join(dir, "renders/cli-final.render-report.json")), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
