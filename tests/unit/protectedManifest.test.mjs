import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  assertWritableNotProtected,
  loadProtectedManifest,
  protectOriginalFile,
  saveProtectedManifest,
  verifyAllProtectedFiles,
  verifyProtectedFile,
  withProtectedFileIntegrity,
} from "../../cli/lib/protectedManifest.mjs";

describe("protectedManifest SHA-256 voiceover & asset locks", () => {
  let tmpBase;
  let fakeTemplateRoot;
  let projectDir;
  let syntheticVoRel;
  let syntheticVoAbs;

  beforeEach(() => {
    tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), "aglf-protect-"));
    fakeTemplateRoot = path.join(tmpBase, "template-repo");
    projectDir = path.join(tmpBase, "user-project");
    fs.mkdirSync(fakeTemplateRoot, { recursive: true });
    fs.mkdirSync(path.join(projectDir, "voiceover", "raw"), { recursive: true });

    syntheticVoRel = "voiceover/raw/synthetic-vo.wav";
    syntheticVoAbs = path.join(projectDir, "voiceover", "raw", "synthetic-vo.wav");
    fs.writeFileSync(syntheticVoAbs, Buffer.from("RIFF_SYNTHETIC_AUDIO_FIXTURE_001"));
  });

  afterEach(() => {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  });

  it("locks an original voiceover with SHA-256 and verifies integrity", async () => {
    const record = await protectOriginalFile({
      projectDir,
      templateRoot: fakeTemplateRoot,
      fileRelPath: syntheticVoRel,
      role: "voiceover",
    });

    assert.equal(record.relativePath, syntheticVoRel);
    assert.equal(record.sha256.length, 64);
    assert.equal(record.immutable, true);
    assert.equal(record.protectionClass, "immutable-original");

    const check = await verifyProtectedFile({
      projectDir,
      templateRoot: fakeTemplateRoot,
      fileRelPath: syntheticVoRel,
    });
    assert.equal(check.ok, true);
    assert.equal(check.sha256, record.sha256);

    const all = await verifyAllProtectedFiles({
      projectDir,
      templateRoot: fakeTemplateRoot,
    });
    assert.equal(all.ok, true);
    assert.equal(all.total, 1);
  });

  it("blocks writes targeting protected originals even if manifest immutable flag is tampered false", async () => {
    await protectOriginalFile({
      projectDir,
      templateRoot: fakeTemplateRoot,
      fileRelPath: syntheticVoRel,
    });

    // Tamper immutable: false in manifest JSON
    const manifestAbs = path.join(projectDir, ".protected-manifest.json");
    const tampered = JSON.parse(fs.readFileSync(manifestAbs, "utf8"));
    tampered.entries[syntheticVoRel].immutable = false;
    fs.writeFileSync(manifestAbs, JSON.stringify(tampered, null, 2), "utf8");

    assert.throws(
      () =>
        assertWritableNotProtected({
          projectDir,
          templateRoot: fakeTemplateRoot,
          targetPath: syntheticVoRel,
        }),
      (err) => err.code === "PROTECTED_FILE_WRITE_BLOCKED",
    );
  });

  it("blocks generic writes targeting the protected manifest itself via literals, aliases, and symlinks", async () => {
    await protectOriginalFile({
      projectDir,
      templateRoot: fakeTemplateRoot,
      fileRelPath: syntheticVoRel,
    });

    const aliases = [
      ".protected-manifest.json",
      "./.protected-manifest.json",
      ".\\.protected-manifest.json",
    ];
    if (process.platform === "win32") {
      aliases.push(".PROTECTED-MANIFEST.JSON");
    }

    for (const alias of aliases) {
      assert.throws(
        () =>
          assertWritableNotProtected({
            projectDir,
            templateRoot: fakeTemplateRoot,
            targetPath: alias,
          }),
        (err) => err.code === "PROTECTED_MANIFEST_WRITE_BLOCKED",
      );
    }

    // Also test custom configured manifest path
    const customRel = "security/custom-locks.json";
    await protectOriginalFile({
      projectDir,
      templateRoot: fakeTemplateRoot,
      fileRelPath: syntheticVoRel,
      manifestRelPath: customRel,
    });
    assert.throws(
      () =>
        assertWritableNotProtected({
          projectDir,
          templateRoot: fakeTemplateRoot,
          targetPath: "./security\\custom-locks.json",
          manifestRelPath: customRel,
        }),
      (err) => err.code === "PROTECTED_MANIFEST_WRITE_BLOCKED",
    );

    // Junction/symlink alias inside workspace resolving to directory containing manifest
    const linkDir = path.join(projectDir, "manifest-alias-dir");
    const linkTargetDir = path.join(projectDir, "security");
    const linkType = process.platform === "win32" ? "junction" : "dir";
    fs.symlinkSync(linkTargetDir, linkDir, linkType);

    assert.throws(
      () =>
        assertWritableNotProtected({
          projectDir,
          templateRoot: fakeTemplateRoot,
          targetPath: "manifest-alias-dir/custom-locks.json",
          manifestRelPath: customRel,
        }),
      (err) => err.code === "PROTECTED_MANIFEST_WRITE_BLOCKED",
    );
  });

  it("fails closed on malformed, tampered, or unsupported protected manifests", async () => {
    const manifestAbs = path.join(projectDir, ".protected-manifest.json");
    const validSha = "a".repeat(64);
    const baseEntry = {
      relativePath: syntheticVoRel,
      role: "voiceover",
      sha256: validSha,
      sizeBytes: 32,
      immutable: true,
      lockedAtIso: "2026-12-18T00:00:00.000Z",
    };

    // Malformed JSON
    fs.writeFileSync(manifestAbs, "{broken-json", "utf8");
    assert.throws(
      () => loadProtectedManifest({ projectDir, templateRoot: fakeTemplateRoot }),
      (err) => err.code === "CORRUPT_PROTECTED_MANIFEST",
    );

    // Top-level null / array
    for (const badTop of ["null", "[]", '"str"']) {
      fs.writeFileSync(manifestAbs, badTop, "utf8");
      assert.throws(
        () => loadProtectedManifest({ projectDir, templateRoot: fakeTemplateRoot }),
        (err) => err.code === "INVALID_PROTECTED_MANIFEST",
      );
    }

    // Unsupported schema version
    fs.writeFileSync(
      manifestAbs,
      JSON.stringify({ schemaVersion: "2.0.0", updatedAtIso: "2026-12-18T00:00:00.000Z", entries: {} }),
      "utf8",
    );
    assert.throws(
      () => loadProtectedManifest({ projectDir, templateRoot: fakeTemplateRoot }),
      (err) => err.code === "UNSUPPORTED_MANIFEST_SCHEMA",
    );

    // entries: null, entries: [], missing entries
    for (const badManifest of [
      { schemaVersion: "1.0.0", updatedAtIso: "2026-12-18T00:00:00.000Z", entries: null },
      { schemaVersion: "1.0.0", updatedAtIso: "2026-12-18T00:00:00.000Z", entries: [] },
      { schemaVersion: "1.0.0", updatedAtIso: "2026-12-18T00:00:00.000Z" },
    ]) {
      fs.writeFileSync(manifestAbs, JSON.stringify(badManifest), "utf8");
      assert.throws(
        () => loadProtectedManifest({ projectDir, templateRoot: fakeTemplateRoot }),
        (err) => err.code === "INVALID_PROTECTED_MANIFEST",
      );
    }

    // Missing entry fields
    fs.writeFileSync(
      manifestAbs,
      JSON.stringify({
        schemaVersion: "1.0.0",
        updatedAtIso: "2026-12-18T00:00:00.000Z",
        entries: { [syntheticVoRel]: { relativePath: syntheticVoRel, sha256: validSha } },
      }),
      "utf8",
    );
    assert.throws(
      () => loadProtectedManifest({ projectDir, templateRoot: fakeTemplateRoot }),
      (err) => err.code === "INVALID_PROTECTED_MANIFEST",
    );

    // Invalid SHA-256
    for (const badSha of ["abc", "z".repeat(64)]) {
      fs.writeFileSync(
        manifestAbs,
        JSON.stringify({
          schemaVersion: "1.0.0",
          updatedAtIso: "2026-12-18T00:00:00.000Z",
          entries: { [syntheticVoRel]: { ...baseEntry, sha256: badSha } },
        }),
        "utf8",
      );
      assert.throws(
        () => loadProtectedManifest({ projectDir, templateRoot: fakeTemplateRoot }),
        (err) => err.code === "INVALID_SHA256",
      );
    }

    // Invalid relative path
    fs.writeFileSync(
      manifestAbs,
      JSON.stringify({
        schemaVersion: "1.0.0",
        updatedAtIso: "2026-12-18T00:00:00.000Z",
        entries: { "../escape.wav": { ...baseEntry, relativePath: "../escape.wav" } },
      }),
      "utf8",
    );
    assert.throws(
      () => loadProtectedManifest({ projectDir, templateRoot: fakeTemplateRoot }),
      (err) => err.code === "PATH_TRAVERSAL",
    );

    // Duplicate conflicting normalized paths
    fs.writeFileSync(
      manifestAbs,
      JSON.stringify({
        schemaVersion: "1.0.0",
        updatedAtIso: "2026-12-18T00:00:00.000Z",
        entries: {
          "voiceover/raw/synthetic-vo.wav": { ...baseEntry },
          "voiceover\\raw\\synthetic-vo.wav": { ...baseEntry, relativePath: "voiceover\\raw\\synthetic-vo.wav" },
        },
      }),
      "utf8",
    );
    assert.throws(
      () => loadProtectedManifest({ projectDir, templateRoot: fakeTemplateRoot }),
      (err) => err.code === "DUPLICATE_PROTECTED_PATH",
    );
  });

  it("saves manifest atomically, preserves existing manifest on write failure, and avoids sensitive paths in errors", async () => {
    await protectOriginalFile({
      projectDir,
      templateRoot: fakeTemplateRoot,
      fileRelPath: syntheticVoRel,
    });

    const manifestAbs = path.join(projectDir, ".protected-manifest.json");
    const originalBytes = fs.readFileSync(manifestAbs, "utf8");
    const parsed = JSON.parse(originalBytes);

    // Faulty writeSync to simulate mid-write crash
    const faultyFs = {
      ...fs,
      writeSync: () => {
        const e = new Error("Simulated disk write failure");
        e.code = "ENOSPC";
        throw e;
      },
    };

    let caught = null;
    try {
      saveProtectedManifest({
        projectDir,
        templateRoot: fakeTemplateRoot,
        manifest: parsed,
        _fs: faultyFs,
      });
    } catch (err) {
      caught = err;
    }

    assert.ok(caught);
    assert.equal(caught.code, "STAGED_WRITE_FAILED");
    assert.equal(caught.message.includes(projectDir), false);
    assert.equal(fs.readFileSync(manifestAbs, "utf8"), originalBytes);

    const orphanedTemps = fs
      .readdirSync(projectDir)
      .filter((n) => n.includes(".tmp."));
    assert.equal(orphanedTemps.length, 0);
  });

  it("detects missing protected files and hash mismatches", async () => {
    await protectOriginalFile({
      projectDir,
      templateRoot: fakeTemplateRoot,
      fileRelPath: syntheticVoRel,
    });

    // Tamper with synthetic fixture bytes
    fs.writeFileSync(syntheticVoAbs, Buffer.from("TAMPERED_SYNTHETIC_AUDIO"));

    await assert.rejects(
      () =>
        verifyProtectedFile({
          projectDir,
          templateRoot: fakeTemplateRoot,
          fileRelPath: syntheticVoRel,
        }),
      (err) => err.code === "PROTECTED_INTEGRITY_MISMATCH",
    );

    await assert.rejects(
      () =>
        protectOriginalFile({
          projectDir,
          templateRoot: fakeTemplateRoot,
          fileRelPath: syntheticVoRel,
        }),
      (err) => err.code === "PROTECTED_HASH_CONFLICT",
    );

    const summary = await verifyAllProtectedFiles({
      projectDir,
      templateRoot: fakeTemplateRoot,
    });
    assert.equal(summary.ok, false);
    assert.equal(summary.mismatches.length, 1);
    assert.equal(summary.mismatches[0].relativePath, syntheticVoRel);

    // Delete protected file and check missing detection
    fs.unlinkSync(syntheticVoAbs);
    await assert.rejects(
      () =>
        verifyProtectedFile({
          projectDir,
          templateRoot: fakeTemplateRoot,
          fileRelPath: syntheticVoRel,
        }),
      (err) => err.code === "PROTECTED_FILE_MISSING",
    );
  });

  it("verifies protected hashes before and after wrapped operations", async () => {
    await protectOriginalFile({
      projectDir,
      templateRoot: fakeTemplateRoot,
      fileRelPath: syntheticVoRel,
    });

    const cleanRun = await withProtectedFileIntegrity(
      { projectDir, templateRoot: fakeTemplateRoot },
      async () => "ok",
    );
    assert.equal(cleanRun.result, "ok");
    assert.equal(cleanRun.verifiedCount, 1);

    await assert.rejects(
      () =>
        withProtectedFileIntegrity(
          { projectDir, templateRoot: fakeTemplateRoot },
          async () => {
            fs.writeFileSync(syntheticVoAbs, Buffer.from("MUTATED_DURING_OP"));
          },
        ),
      (err) => err.code === "POST_OP_INTEGRITY_FAILED",
    );
  });
});
