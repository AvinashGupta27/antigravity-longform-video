import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  DEFAULT_ASSET_REGISTRY_REL,
  findDuplicateAsset,
  loadAssetRegistry,
  registerWorkspaceAsset,
  resolveAndVerifyRegisteredAsset,
} from "../../packages/assets/src/index.mjs";
import { verifyAllProtectedFiles } from "../../cli/lib/protectedManifest.mjs";

function makeTempWorkspace(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("assetRegistry: registers workspace assets, locks SHA-256 originals, and detects exact duplicates", async () => {
  const dir = makeTempWorkspace("aglf-assets-");
  try {
    fs.mkdirSync(path.join(dir, "assets/media"), { recursive: true });
    const bytes = Buffer.from("synthetic-image-payload-01", "utf8");
    fs.writeFileSync(path.join(dir, "assets/media/hero.png"), bytes);
    fs.writeFileSync(path.join(dir, "assets/media/hero-copy.png"), bytes);
    fs.writeFileSync(
      path.join(dir, "assets/media/different.png"),
      Buffer.from("synthetic-image-payload-02", "utf8"),
    );

    const first = await registerWorkspaceAsset({
      projectDir: dir,
      assetId: "hero-still",
      relativePath: "assets/media/hero.png",
      kind: "image",
      license: "CC0-1.0",
      sourceUrl: "https://example.invalid/media/hero/",
      sourceId: "example:photo:101",
      attribution: "Synthetic Photographer",
    });

    assert.equal(first.registryCount, 1);
    assert.equal(first.asset.assetId, "hero-still");
    assert.equal(first.asset.status, "verified");

    // Exact byte-identical file at a different path is caught by SHA-256 dedup
    await assert.rejects(
      () =>
        registerWorkspaceAsset({
          projectDir: dir,
          assetId: "hero-duplicate-bytes",
          relativePath: "assets/media/hero-copy.png",
          kind: "image",
          license: "CC0-1.0",
        }),
      (err) => err.code === "DUPLICATE_ASSET_DETECTED",
    );

    // Same sourceId or sourceUrl is caught before duplicating
    const registry = loadAssetRegistry({ projectDir: dir });
    const dupByUrl = findDuplicateAsset({
      registry,
      sourceUrl: "HTTPS://EXAMPLE.INVALID/media/hero",
    });
    assert.equal(dupByUrl.duplicate, true);
    assert.equal(dupByUrl.matchedBy, "sourceUrl");

    const dupById = findDuplicateAsset({
      registry,
      sourceId: "example:photo:101",
    });
    assert.equal(dupById.duplicate, true);
    assert.equal(dupById.matchedBy, "sourceId");

    // Protected manifest locked the registered asset
    const protection = await verifyAllProtectedFiles({ projectDir: dir });
    assert.equal(protection.ok, true);
    assert.equal(protection.total, 1);

    // Verify resolving registered asset succeeds when untampered
    const resolved = await resolveAndVerifyRegisteredAsset({
      projectDir: dir,
      assetId: "hero-still",
    });
    assert.equal(resolved.asset.relativePath, "assets/media/hero.png");

    // Registry exists inside external project only
    assert.equal(
      fs.existsSync(path.join(dir, DEFAULT_ASSET_REGISTRY_REL)),
      true,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("assetRegistry: rejects traversal, unverified assets, and post-registration hash tampering", async () => {
  const dir = makeTempWorkspace("aglf-assets-sec-");
  try {
    fs.mkdirSync(path.join(dir, "assets/media"), { recursive: true });
    fs.mkdirSync(path.join(dir, "other"), { recursive: true });
    fs.writeFileSync(path.join(dir, "other/outside.png"), "abc");
    fs.writeFileSync(path.join(dir, "assets/media/meme.png"), "meme-bytes");

    await assert.rejects(
      () =>
        registerWorkspaceAsset({
          projectDir: dir,
          assetId: "bad-dir",
          relativePath: "other/outside.png",
          kind: "image",
          license: "CC0-1.0",
        }),
      (err) => err.code === "ASSET_PATH_OUTSIDE_ASSETS_DIR",
    );

    await assert.rejects(
      () =>
        registerWorkspaceAsset({
          projectDir: dir,
          assetId: "escape",
          relativePath: "../escape.png",
          kind: "image",
          license: "CC0-1.0",
        }),
      (err) => err.code === "PATH_TRAVERSAL",
    );

    // Unverified asset cannot be rendered
    await registerWorkspaceAsset({
      projectDir: dir,
      assetId: "unverified-meme",
      relativePath: "assets/media/meme.png",
      kind: "image",
      license: "UNVERIFIED",
      status: "unverified",
      lockOriginal: false,
    });

    await assert.rejects(
      () =>
        resolveAndVerifyRegisteredAsset({
          projectDir: dir,
          assetId: "unverified-meme",
        }),
      (err) => err.code === "ASSET_RIGHTS_UNVERIFIED",
    );

    // Tampering a verified file fails SHA-256 verification
    fs.writeFileSync(path.join(dir, "assets/media/still.png"), "original-bytes");
    await registerWorkspaceAsset({
      projectDir: dir,
      assetId: "verified-still",
      relativePath: "assets/media/still.png",
      kind: "image",
      license: "CC0-1.0",
    });
    fs.writeFileSync(path.join(dir, "assets/media/still.png"), "tampered-bytes");

    await assert.rejects(
      () =>
        resolveAndVerifyRegisteredAsset({
          projectDir: dir,
          assetId: "verified-still",
        }),
      (err) => err.code === "ASSET_HASH_MISMATCH",
    );

    // UTF-8 BOM in asset-registry.json must parse cleanly without crashing
    const regPath = path.join(dir, DEFAULT_ASSET_REGISTRY_REL);
    const rawReg = fs.readFileSync(regPath, "utf8");
    fs.writeFileSync(regPath, "\uFEFF" + rawReg, "utf8");
    const loadedBom = loadAssetRegistry({ projectDir: dir });
    assert.ok(loadedBom.assets.length >= 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("assetRegistry: rejects symlinked registered asset even when link target resides inside workspace", async (t) => {
  const dir = makeTempWorkspace("aglf-assets-sym-");
  try {
    fs.mkdirSync(path.join(dir, "assets/media"), { recursive: true });
    const targetFile = path.join(dir, "assets/media/real.png");
    const linkFile = path.join(dir, "assets/media/link.png");
    fs.writeFileSync(targetFile, "inside-workspace-target");

    try {
      fs.symlinkSync(targetFile, linkFile, "file");
    } catch (error) {
      if (error?.code === "EPERM" || error?.code === "EACCES") {
        t.skip("Host OS policy requires elevation for file symlinks.");
        return;
      }
      throw error;
    }

    const reg = {
      schemaVersion: 1,
      updatedAtIso: new Date().toISOString(),
      assets: [
        {
          assetId: "sym-still",
          relativePath: "assets/media/link.png",
          kind: "image",
          sha256: "a".repeat(64),
          sizeBytes: 23,
          license: "CC0-1.0",
          status: "verified",
          registeredAtIso: new Date().toISOString(),
        },
      ],
    };
    fs.mkdirSync(path.join(dir, "assets/registry"), { recursive: true });
    fs.writeFileSync(path.join(dir, DEFAULT_ASSET_REGISTRY_REL), JSON.stringify(reg, null, 2));

    await assert.rejects(
      () => resolveAndVerifyRegisteredAsset({ projectDir: dir, assetId: "sym-still" }),
      (err) => err.code === "ASSET_FILE_UNSAFE",
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
