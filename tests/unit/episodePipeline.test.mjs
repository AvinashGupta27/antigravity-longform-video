import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

import {
  approveEpisodePreview,
  renderEpisodeFinal,
  renderEpisodePreview,
} from "../../cli/episode/episodePipeline.mjs";
import { runEpisodeCli } from "../../cli/episode/runEpisodeCli.mjs";
import { startAllowlistedAssetServer } from "../../cli/episode/assetServer.mjs";
import { registerWorkspaceAsset } from "../../packages/assets/src/index.mjs";
import { verifyAllProtectedFiles } from "../../cli/lib/protectedManifest.mjs";

function createMinimalWavBuffer(durationSeconds = 2, sampleRate = 16000) {
  const numSamples = Math.floor(durationSeconds * sampleRate);
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);
  return buf;
}

const TINY_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC";

function createSyntheticWorkspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aglf-ep-e2e-"));
  fs.mkdirSync(path.join(dir, "episodes"), { recursive: true });
  fs.mkdirSync(path.join(dir, "voiceover/raw"), { recursive: true });
  fs.mkdirSync(path.join(dir, "voiceover/alignments"), { recursive: true });
  fs.mkdirSync(path.join(dir, "assets/media"), { recursive: true });

  fs.writeFileSync(
    path.join(dir, "project.config.json"),
    JSON.stringify(
      {
        schemaVersion: 1,
        project: { name: "Synthetic Episode Channel" },
        video: { width: 1920, height: 1080, fps: 30 },
        style: { preset: "clean-editorial-light", overrideFile: "style.override.json" },
      },
      null,
      2,
    ),
  );

  fs.writeFileSync(
    path.join(dir, "style.override.json"),
    JSON.stringify(
      {
        schemaVersion: 1,
        motion: { intensity: "balanced" },
        layout: { hudMode: "minimal" },
      },
      null,
      2,
    ),
  );

  fs.writeFileSync(
    path.join(dir, "voiceover/raw/ep01.wav"),
    createMinimalWavBuffer(3, 16000),
  );

  fs.writeFileSync(
    path.join(dir, "voiceover/alignments/ep01.words.json"),
    JSON.stringify(
      {
        segments: [
          {
            start: 0,
            end: 3,
            text: "Synthetic narration drives synced visuals.",
            words: [
              { word: "Synthetic", start: 0.1, end: 0.6 },
              { word: "narration", start: 0.7, end: 1.3 },
              { word: "drives", start: 1.6, end: 2.0 },
              { word: "synced", start: 2.1, end: 2.5 },
              { word: "visuals.", start: 2.5, end: 2.9 },
            ],
          },
        ],
      },
      null,
      2,
    ),
  );

  fs.writeFileSync(
    path.join(dir, "assets/media/diagram.png"),
    Buffer.from(TINY_PNG_BASE64, "base64"),
  );

  fs.writeFileSync(
    path.join(dir, "episodes/ep01.episode.json"),
    JSON.stringify(
      {
        schemaVersion: 1,
        episodeId: "ep-01",
        title: "Synthetic External Episode",
        voiceover: {
          audioFile: "voiceover/raw/ep01.wav",
          alignmentFile: "voiceover/alignments/ep01.words.json",
        },
        scenes: [
          {
            id: "intro",
            kicker: "Act I",
            headline: "External Episode Beat One",
            startSeconds: 0,
            endSeconds: 1.5,
            revealMode: "mask",
          },
          {
            id: "visual",
            kicker: "Act II",
            headline: "Visual With Verified Asset",
            startSeconds: 1.5,
            endSeconds: 3.0,
            revealMode: "slide",
            transitionIn: { type: "wipe", direction: "left", durationInFrames: 10 },
            media: {
              assetId: "diagram-01",
              kind: "image",
              alt: "Synthetic architectural diagram",
              fit: "contain",
            },
          },
        ],
      },
      null,
      2,
    ),
  );

  return dir;
}

const stubRenderProcess = async ({ outputPath, props, profile }) => {
  const voResp = await fetch(props.voiceoverUrl);
  assert.equal(voResp.status, 200);
  for (const mediaUrl of Object.values(props.sceneMediaUrls)) {
    const imgResp = await fetch(mediaUrl);
    assert.equal(imgResp.status, 200);
  }
  fs.writeFileSync(outputPath, `stub-mp4-${profile}-${props.video.width}x${props.video.height}`);
};

const stubInspectMedia = async ({ expectedWidth, expectedHeight, expectedFps, expectedDurationSeconds }) => ({
  pass: true,
  fileSizeBytes: 64,
  durationSeconds: expectedDurationSeconds,
  video: { codec: "h264", width: expectedWidth, height: expectedHeight, fps: expectedFps },
  audio: { present: true, codec: "aac", sampleRate: 48000, channels: 2, maxVolumeDb: -18, meanVolumeDb: -26 },
  decodeIntegrityChecked: true,
});

test("episodePipeline: full end-to-end preview -> human approval -> final render workflow with protection & QC", async () => {
  const dir = createSyntheticWorkspace();
  const capturedProfiles = [];
  const trackingRender = async (args) => {
    capturedProfiles.push({
      profile: args.profile,
      width: args.props.video.width,
      height: args.props.video.height,
    });
    return stubRenderProcess(args);
  };

  try {
    await registerWorkspaceAsset({
      projectDir: dir,
      assetId: "diagram-01",
      relativePath: "assets/media/diagram.png",
      kind: "image",
      license: "CC0-1.0",
    });

    await assert.rejects(
      () =>
        renderEpisodeFinal({
          projectDir: dir,
          episodeRelPath: "episodes/ep01.episode.json",
          approvalRelPath: "previews/ep01.approval.json",
          outputRelPath: "renders/ep01-final.mp4",
          confirmFinalRender: false,
          renderProcess: trackingRender,
          inspectMedia: stubInspectMedia,
        }),
      (err) => err.code === "FINAL_CONFIRMATION_REQUIRED",
    );

    const previewRes = await renderEpisodePreview({
      projectDir: dir,
      episodeRelPath: "episodes/ep01.episode.json",
      outputRelPath: "previews/ep01.mp4",
      renderProcess: trackingRender,
      inspectMedia: stubInspectMedia,
    });
    assert.equal(previewRes.status, "preview_ready_for_approval");
    assert.equal(capturedProfiles[0].width, 1280);
    assert.equal(capturedProfiles[0].height, 720);

    const locked = await verifyAllProtectedFiles({ projectDir: dir });
    assert.equal(locked.ok, true);
    assert.equal(locked.total, 3);

    const approvalRes = await approveEpisodePreview({
      projectDir: dir,
      previewRelPath: "previews/ep01.mp4",
      approvedBy: "HumanReviewer",
      notes: "Sync and framing verified.",
    });
    assert.equal(approvalRes.status, "approved");

    const finalRes = await renderEpisodeFinal({
      projectDir: dir,
      episodeRelPath: "episodes/ep01.episode.json",
      approvalRelPath: "previews/ep01.approval.json",
      outputRelPath: "renders/ep01-final.mp4",
      confirmFinalRender: true,
      renderProcess: trackingRender,
      inspectMedia: stubInspectMedia,
    });
    assert.equal(finalRes.status, "final_render_completed");
    assert.equal(capturedProfiles[1].width, 1920);
    assert.equal(capturedProfiles[1].height, 1080);

    await assert.rejects(
      () =>
        renderEpisodeFinal({
          projectDir: dir,
          episodeRelPath: "episodes/ep01.episode.json",
          approvalRelPath: "previews/ep01.approval.json",
          outputRelPath: "renders/ep01-final.mp4",
          confirmFinalRender: true,
          renderProcess: trackingRender,
          inspectMedia: stubInspectMedia,
        }),
      (err) => err.code === "OVERWRITE_REJECTED",
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("episodePipeline: rejects lockOriginal=false, ignores unrelated _probe.mp4, strips BOM, and checks style/registry/media drift", async () => {
  const dir = createSyntheticWorkspace();
  try {
    await registerWorkspaceAsset({
      projectDir: dir,
      assetId: "diagram-01",
      relativePath: "assets/media/diagram.png",
      kind: "image",
      license: "CC0-1.0",
    });

    // Unrelated _probe.mp4 files must NOT cause false overwrite rejections
    fs.mkdirSync(path.join(dir, "previews"), { recursive: true });
    fs.mkdirSync(path.join(dir, "renders"), { recursive: true });
    fs.writeFileSync(path.join(dir, "previews/_probe.mp4"), "unrelated");
    fs.writeFileSync(path.join(dir, "renders/_probe.mp4"), "unrelated");

    // Prefix workspace JSON files with UTF-8 BOM
    for (const rel of [
      "project.config.json",
      "style.override.json",
      "episodes/ep01.episode.json",
      "voiceover/alignments/ep01.words.json",
    ]) {
      const full = path.join(dir, rel);
      fs.writeFileSync(full, "\uFEFF" + fs.readFileSync(full, "utf8"), "utf8");
    }

    await renderEpisodePreview({
      projectDir: dir,
      episodeRelPath: "episodes/ep01.episode.json",
      outputRelPath: "previews/real-ep01.mp4",
      renderProcess: stubRenderProcess,
      inspectMedia: stubInspectMedia,
    });

    // Modifying style.override.json between preview and approve MUST fail approval
    const stylePath = path.join(dir, "style.override.json");
    const origStyle = fs.readFileSync(stylePath, "utf8");
    fs.writeFileSync(
      stylePath,
      JSON.stringify({ schemaVersion: 1, motion: { intensity: "subtle" } }, null, 2),
    );
    await assert.rejects(
      () =>
        approveEpisodePreview({
          projectDir: dir,
          previewRelPath: "previews/real-ep01.mp4",
          approvedBy: "Reviewer",
        }),
      (err) => err.code === "APPROVAL_SOURCES_DRIFTED",
    );
    fs.writeFileSync(stylePath, origStyle);

    // Registering a new asset changes asset-registry.json and MUST also fail un-repreviewed approval
    fs.writeFileSync(path.join(dir, "assets/media/extra.png"), "extra-bytes");
    await registerWorkspaceAsset({
      projectDir: dir,
      assetId: "extra-02",
      relativePath: "assets/media/extra.png",
      kind: "image",
      license: "CC0-1.0",
    });
    await assert.rejects(
      () =>
        approveEpisodePreview({
          projectDir: dir,
          previewRelPath: "previews/real-ep01.mp4",
          approvedBy: "Reviewer",
        }),
      (err) => err.code === "APPROVAL_SOURCES_DRIFTED",
    );

    // Re-preview after registry change, approve to nested custom directory, then drift style before final
    await renderEpisodePreview({
      projectDir: dir,
      episodeRelPath: "episodes/ep01.episode.json",
      outputRelPath: "previews/real-ep02.mp4",
      renderProcess: stubRenderProcess,
      inspectMedia: stubInspectMedia,
    });
    const approval = await approveEpisodePreview({
      projectDir: dir,
      previewRelPath: "previews/real-ep02.mp4",
      approvedBy: "Reviewer",
      approvalRelPath: "previews/nested/custom.approval.json",
    });
    assert.equal(approval.approvalRelPath, "previews/nested/custom.approval.json");

    fs.writeFileSync(
      stylePath,
      JSON.stringify({ schemaVersion: 1, layout: { hudMode: "full" } }, null, 2),
    );
    await assert.rejects(
      () =>
        renderEpisodeFinal({
          projectDir: dir,
          episodeRelPath: "episodes/ep01.episode.json",
          approvalRelPath: "previews/nested/custom.approval.json",
          outputRelPath: "renders/real-ep02-final.mp4",
          confirmFinalRender: true,
          renderProcess: stubRenderProcess,
          inspectMedia: stubInspectMedia,
        }),
      (err) => err.code === "FINAL_APPROVAL_STALE",
    );

    // Episode attempting to disable source locking must be rejected explicitly
    const noLockEp = JSON.parse(
      fs.readFileSync(path.join(dir, "episodes/ep01.episode.json"), "utf8").replace(/^\uFEFF/, ""),
    );
    noLockEp.voiceover.lockOriginal = false;
    fs.writeFileSync(path.join(dir, "episodes/nolock.episode.json"), JSON.stringify(noLockEp));
    await assert.rejects(
      () =>
        renderEpisodePreview({
          projectDir: dir,
          episodeRelPath: "episodes/nolock.episode.json",
          outputRelPath: "previews/nolock.mp4",
          renderProcess: stubRenderProcess,
          inspectMedia: stubInspectMedia,
        }),
      (err) => err.code === "ORIGINAL_PROTECTION_REQUIRED",
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("episodePipeline: transactional publish leaves no orphaned final MP4 when report write fails", async () => {
  const dir = createSyntheticWorkspace();
  try {
    await registerWorkspaceAsset({
      projectDir: dir,
      assetId: "diagram-01",
      relativePath: "assets/media/diagram.png",
      kind: "image",
      license: "CC0-1.0",
    });

    await renderEpisodePreview({
      projectDir: dir,
      episodeRelPath: "episodes/ep01.episode.json",
      outputRelPath: "previews/ep01.mp4",
      renderProcess: stubRenderProcess,
      inspectMedia: stubInspectMedia,
    });

    await approveEpisodePreview({
      projectDir: dir,
      previewRelPath: "previews/ep01.mp4",
      approvedBy: "Reviewer",
    });

    await assert.rejects(
      () =>
        renderEpisodeFinal({
          projectDir: dir,
          episodeRelPath: "episodes/ep01.episode.json",
          approvalRelPath: "previews/ep01.approval.json",
          outputRelPath: "renders/ep01-final.mp4",
          confirmFinalRender: true,
          renderProcess: stubRenderProcess,
          inspectMedia: stubInspectMedia,
          publishMetadataFn: () => {
            throw new Error("Simulated report write failure");
          },
        }),
      /Simulated report write failure/,
    );

    assert.equal(fs.existsSync(path.join(dir, "renders/ep01-final.mp4")), false);
    assert.equal(fs.existsSync(path.join(dir, "renders/ep01-final.render-report.json")), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("assetServer: enforces Host header, loopback CORS, and clean teardown with keep-alive socket", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aglf-asset-srv-"));
  const filePath = path.join(dir, "sample.txt");
  fs.writeFileSync(filePath, "hello-world");
  const server = await startAllowlistedAssetServer();

  try {
    const assetUrl = server.registerFile("sample.txt", filePath, "text/plain");
    const parsed = new URL(assetUrl);

    // Valid loopback request with loopback Origin gets echoed Origin + Vary
    const okRes = await fetch(assetUrl, {
      headers: { Origin: "http://127.0.0.1:3000" },
    });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.headers.get("access-control-allow-origin"), "http://127.0.0.1:3000");
    assert.equal(await okRes.text(), "hello-world");

    // Non-loopback Origin gets NO Access-Control-Allow-Origin header
    const extOriginRes = await fetch(assetUrl, {
      headers: { Origin: "https://evil.invalid" },
    });
    assert.equal(extOriginRes.headers.get("access-control-allow-origin"), null);
    await extOriginRes.text();

    // Wrong Host header must be rejected with 403
    const badHostStatus = await new Promise((resolve, reject) => {
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: Number(parsed.port),
          path: parsed.pathname,
          method: "GET",
          headers: { Host: "evil.invalid:80" },
        },
        (res) => {
          res.resume();
          resolve(res.statusCode);
        },
      );
      req.on("error", reject);
      req.end();
    });
    assert.equal(badHostStatus, 403);
  } finally {
    await server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("episodeCli: displays usage help and fails closed on missing arguments", async () => {
  let out = "";
  let err = "";
  const helpCode = await runEpisodeCli(["--help"], {
    stdout: { write: (s) => (out += s) },
    stderr: { write: (s) => (err += s) },
  });
  assert.equal(helpCode, 0);
  assert.match(out, /register-asset/);
  assert.match(out, /preview/);
  assert.match(out, /approve/);
  assert.match(out, /final/);
  assert.equal(err, "");

  let failErr = "";
  const failCode = await runEpisodeCli(["final", "--project-dir", "relative"], {
    stdout: { write: () => {} },
    stderr: { write: (s) => (failErr += s) },
  });
  assert.equal(failCode, 1);
  assert.match(failErr, /EPISODE_PIPELINE_FAILED/);
});
