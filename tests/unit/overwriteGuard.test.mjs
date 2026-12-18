import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  enforceOverwriteGuard,
  rollbackFromBackup,
} from "../../cli/lib/overwriteGuard.mjs";
import { protectOriginalFile } from "../../cli/lib/protectedManifest.mjs";

describe("overwriteGuard non-destructive backup & rollback", () => {
  let tmpBase;
  let fakeTemplateRoot;
  let projectDir;

  beforeEach(() => {
    tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), "aglf-guard-"));
    fakeTemplateRoot = path.join(tmpBase, "template-repo");
    projectDir = path.join(tmpBase, "user-project");
    fs.mkdirSync(fakeTemplateRoot, { recursive: true });
    fs.mkdirSync(path.join(projectDir, "episodes"), { recursive: true });
    fs.mkdirSync(path.join(projectDir, "voiceover", "raw"), { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  });

  it("allows writing a new non-existent target inside workspace", () => {
    const res = enforceOverwriteGuard({
      projectDir,
      templateRoot: fakeTemplateRoot,
      targetRelPath: "episodes/ep01-config.json",
    });

    assert.equal(res.action, "proceed");
    assert.equal(res.exists, false);
    assert.equal(res.backupAbs, null);
  });

  it("rejects silent overwrites by default and validates skip-if-fresh / invalid policies", () => {
    const targetAbs = path.join(projectDir, "episodes", "ep01-config.json");
    fs.writeFileSync(targetAbs, '{"v":1}', "utf8");

    assert.throws(
      () =>
        enforceOverwriteGuard({
          projectDir,
          templateRoot: fakeTemplateRoot,
          targetRelPath: "episodes/ep01-config.json",
        }),
      (err) => err.code === "OVERWRITE_REJECTED",
    );

    const skipped = enforceOverwriteGuard({
      projectDir,
      templateRoot: fakeTemplateRoot,
      targetRelPath: "episodes/ep01-config.json",
      policy: "skip-if-fresh",
      isFreshAndValid: true,
    });
    assert.equal(skipped.action, "skip");

    assert.throws(
      () =>
        enforceOverwriteGuard({
          projectDir,
          templateRoot: fakeTemplateRoot,
          targetRelPath: "episodes/ep01-config.json",
          policy: "skip-if-fresh",
          isFreshAndValid: false,
        }),
      (err) => err.code === "OVERWRITE_STALE_REJECTED",
    );

    assert.throws(
      () =>
        enforceOverwriteGuard({
          projectDir,
          templateRoot: fakeTemplateRoot,
          targetRelPath: "episodes/ep01-config.json",
          policy: "force-unsafe",
        }),
      (err) => err.code === "INVALID_OVERWRITE_POLICY",
    );
  });

  it("creates collision-resistant SHA-256-verified backups and supports staged rollback", () => {
    const targetRel = "episodes/ep01-config.json";
    const targetAbs = path.join(projectDir, "episodes", "ep01-config.json");
    fs.writeFileSync(targetAbs, '{"version":1}', "utf8");

    const guardRes1 = enforceOverwriteGuard({
      projectDir,
      templateRoot: fakeTemplateRoot,
      targetRelPath: targetRel,
      policy: "backup",
    });
    const guardRes2 = enforceOverwriteGuard({
      projectDir,
      templateRoot: fakeTemplateRoot,
      targetRelPath: targetRel,
      policy: "backup",
    });

    assert.equal(guardRes1.action, "proceed");
    assert.equal(guardRes1.exists, true);
    assert.ok(guardRes1.backupRelPath.startsWith("backups/"));
    assert.equal(guardRes1.backupSha256.length, 64);
    assert.notEqual(guardRes1.backupRelPath, guardRes2.backupRelPath);
    assert.equal(fs.readFileSync(guardRes1.backupAbs, "utf8"), '{"version":1}');

    // Apply v2 update
    fs.writeFileSync(targetAbs, '{"version":2}', "utf8");
    assert.equal(fs.readFileSync(targetAbs, "utf8"), '{"version":2}');

    // Rollback to v1
    const rollbackRes = rollbackFromBackup({
      projectDir,
      templateRoot: fakeTemplateRoot,
      backupRelPath: guardRes1.backupRelPath,
      targetRelPath: targetRel,
      expectedBackupSha256: guardRes1.backupSha256,
    });

    assert.equal(rollbackRes.restored, true);
    assert.equal(rollbackRes.restoredSha256, guardRes1.backupSha256);
    assert.equal(fs.readFileSync(targetAbs, "utf8"), '{"version":1}');
    assert.ok(rollbackRes.preRollbackBackupRelPath.startsWith("backups/"));
    assert.equal(
      fs.readFileSync(
        path.join(projectDir, rollbackRes.preRollbackBackupRelPath),
        "utf8",
      ),
      '{"version":2}',
    );
  });

  it("blocks overwrite and rollback operations against the protected manifest and protected originals", async () => {
    const voRel = "voiceover/raw/vo-original.wav";
    const voAbs = path.join(projectDir, "voiceover", "raw", "vo-original.wav");
    fs.writeFileSync(voAbs, Buffer.from("IMMUTABLE_VO"));

    await protectOriginalFile({
      projectDir,
      templateRoot: fakeTemplateRoot,
      fileRelPath: voRel,
    });

    // Create a valid backup file to attempt rollback onto protected targets
    const fakeBackupRel = "backups/manual-backup.wav";
    fs.mkdirSync(path.join(projectDir, "backups"), { recursive: true });
    fs.writeFileSync(path.join(projectDir, "backups", "manual-backup.wav"), Buffer.from("FAKE"));

    for (const policy of ["reject", "backup", "overwrite"]) {
      assert.throws(
        () =>
          enforceOverwriteGuard({
            projectDir,
            templateRoot: fakeTemplateRoot,
            targetRelPath: voRel,
            policy,
          }),
        (err) => err.code === "PROTECTED_FILE_WRITE_BLOCKED",
      );

      assert.throws(
        () =>
          enforceOverwriteGuard({
            projectDir,
            templateRoot: fakeTemplateRoot,
            targetRelPath: ".protected-manifest.json",
            policy,
          }),
        (err) => err.code === "PROTECTED_MANIFEST_WRITE_BLOCKED",
      );
    }

    assert.throws(
      () =>
        rollbackFromBackup({
          projectDir,
          templateRoot: fakeTemplateRoot,
          backupRelPath: fakeBackupRel,
          targetRelPath: voRel,
        }),
      (err) => err.code === "PROTECTED_FILE_WRITE_BLOCKED",
    );

    assert.throws(
      () =>
        rollbackFromBackup({
          projectDir,
          templateRoot: fakeTemplateRoot,
          backupRelPath: fakeBackupRel,
          targetRelPath: "./.protected-manifest.json",
        }),
      (err) => err.code === "PROTECTED_MANIFEST_WRITE_BLOCKED",
    );
  });

  it("refuses to proceed if backup verification fails and cleans up failed rollback staging files", () => {
    const targetRel = "episodes/ep01-config.json";
    const targetAbs = path.join(projectDir, "episodes", "ep01-config.json");
    fs.writeFileSync(targetAbs, '{"version":1}', "utf8");

    // Simulate source changing mid-backup by injecting readSync that returns altered bytes on 2nd read
    let readCall = 0;
    const mutatingFs = {
      ...fs,
      readSync: (fd, buf, offset, length, position) => {
        readCall += 1;
        const n = fs.readSync(fd, buf, offset, length, position);
        if (n > 0 && readCall === 3) {
          buf[0] = buf[0] ^ 0xff;
        }
        return n;
      },
    };

    assert.throws(
      () =>
        enforceOverwriteGuard({
          projectDir,
          templateRoot: fakeTemplateRoot,
          targetRelPath: targetRel,
          policy: "backup",
          _fs: mutatingFs,
        }),
      (err) => err.code === "BACKUP_VERIFICATION_FAILED",
    );

    // Create real backup then test rollback staging cleanup on rename failure
    const okBackup = enforceOverwriteGuard({
      projectDir,
      templateRoot: fakeTemplateRoot,
      targetRelPath: targetRel,
      policy: "backup",
    });
    fs.writeFileSync(targetAbs, '{"version":2}', "utf8");

    const renameFailFs = {
      ...fs,
      renameSync: (src, dst) => {
        if (String(dst).endsWith("ep01-config.json")) {
          const e = new Error("Simulated rollback rename fail");
          e.code = "EIO";
          throw e;
        }
        return fs.renameSync(src, dst);
      },
    };

    assert.throws(
      () =>
        rollbackFromBackup({
          projectDir,
          templateRoot: fakeTemplateRoot,
          backupRelPath: okBackup.backupRelPath,
          targetRelPath: targetRel,
          createPreRollbackSnapshot: false,
          _fs: renameFailFs,
        }),
      (err) => err.code === "STAGED_WRITE_FAILED",
    );

    assert.equal(fs.readFileSync(targetAbs, "utf8"), '{"version":2}');
    const leftoverTemps = fs
      .readdirSync(path.join(projectDir, "episodes"))
      .filter((n) => n.includes(".tmp."));
    assert.equal(leftoverTemps.length, 0);
  });

  it("explicitly rejects directory targets for backup/overwrite and rollback", () => {
    fs.mkdirSync(path.join(projectDir, "episodes", "folder-target"), { recursive: true });
    fs.mkdirSync(path.join(projectDir, "backups", "folder-backup"), { recursive: true });

    assert.throws(
      () =>
        enforceOverwriteGuard({
          projectDir,
          templateRoot: fakeTemplateRoot,
          targetRelPath: "episodes/folder-target",
          policy: "backup",
        }),
      (err) => err.code === "DIRECTORY_TARGET_UNSUPPORTED",
    );

    assert.throws(
      () =>
        rollbackFromBackup({
          projectDir,
          templateRoot: fakeTemplateRoot,
          backupRelPath: "backups/folder-backup",
          targetRelPath: "episodes/new-target.json",
        }),
      (err) => err.code === "DIRECTORY_TARGET_UNSUPPORTED",
    );
  });
});
