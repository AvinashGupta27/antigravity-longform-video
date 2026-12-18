import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  assertExternalWorkspaceOnly,
  assertNotInTemplateRepo,
  assertNoUntrustedScriptExecution,
  assertSafeRelativePath,
  createSafeLogger,
  redactSensitiveText,
  resolveSafeWorkspacePath,
  stagedWriteWorkspaceFile,
} from "../../cli/lib/pathSandbox.mjs";

describe("pathSandbox security boundaries", () => {
  let tmpBase;
  let fakeTemplateRoot;
  let externalProjectDir;
  let outsideDir;

  beforeEach(() => {
    tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), "aglf-sandbox-"));
    fakeTemplateRoot = path.join(tmpBase, "template-repo");
    externalProjectDir = path.join(tmpBase, "user-project");
    outsideDir = path.join(tmpBase, "outside-secret");

    fs.mkdirSync(fakeTemplateRoot, { recursive: true });
    fs.mkdirSync(externalProjectDir, { recursive: true });
    fs.mkdirSync(outsideDir, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  });

  it("allows valid relative paths inside external workspace (existing & non-existing)", () => {
    const existingSub = path.join(externalProjectDir, "assets", "media");
    fs.mkdirSync(existingSub, { recursive: true });

    const res1 = resolveSafeWorkspacePath({
      projectDir: externalProjectDir,
      targetPath: "assets/media/synthetic-clip.mp4",
      templateRoot: fakeTemplateRoot,
    });
    assert.equal(res1.relativePath, "assets/media/synthetic-clip.mp4");

    const res2 = resolveSafeWorkspacePath({
      projectDir: externalProjectDir,
      targetPath: "renders/new-folder/output.mp4",
      templateRoot: fakeTemplateRoot,
    });
    assert.equal(res2.relativePath, "renders/new-folder/output.mp4");
  });

  it("normalizes mixed separators and handles allowWorkspaceRoot for . and ./", () => {
    const mixed = resolveSafeWorkspacePath({
      projectDir: externalProjectDir,
      targetPath: "./assets\\media/./nested\\clip.mp4",
      templateRoot: fakeTemplateRoot,
    });
    assert.equal(mixed.relativePath, "assets/media/nested/clip.mp4");

    for (const rootAlias of [".", "./", ".\\", ""]) {
      const rootRes = resolveSafeWorkspacePath({
        projectDir: externalProjectDir,
        targetPath: rootAlias,
        templateRoot: fakeTemplateRoot,
        allowWorkspaceRoot: true,
      });
      assert.equal(rootRes.relativePath, ".");
    }
  });

  it("rejects NUL bytes, whitespace-only paths, and Windows reserved device names", () => {
    assert.throws(
      () =>
        resolveSafeWorkspacePath({
          projectDir: externalProjectDir,
          targetPath: "assets/bad\0name.txt",
          templateRoot: fakeTemplateRoot,
        }),
      (err) => err.code === "INVALID_NULL_BYTE",
    );

    for (const blank of ["", "   ", "\t\n", ".", "./"]) {
      assert.throws(
        () => assertSafeRelativePath(blank),
        (err) => err.code === "EMPTY_PATH",
      );
    }

    for (const reserved of [
      "CON",
      "nul",
      "PRN.txt",
      "assets/AUX.json",
      "COM1",
      "LPT9.log",
      "assets/com3.mp4",
    ]) {
      assert.throws(
        () =>
          resolveSafeWorkspacePath({
            projectDir: externalProjectDir,
            targetPath: reserved,
            templateRoot: fakeTemplateRoot,
          }),
        (err) => err.code === "RESERVED_DEVICE_NAME",
      );
    }
  });

  it("rejects parent-directory traversal attempts", () => {
    for (const badPath of [
      "../outside-secret/pwn.txt",
      "assets/../../outside-secret/pwn.txt",
      "..\\outside-secret\\pwn.txt",
      "sub/../../../etc/passwd",
    ]) {
      assert.throws(
        () =>
          resolveSafeWorkspacePath({
            projectDir: externalProjectDir,
            targetPath: badPath,
            templateRoot: fakeTemplateRoot,
          }),
        (err) => err.code === "PATH_TRAVERSAL",
      );
    }
  });

  it("rejects absolute-path injections across Windows and POSIX styles", () => {
    const absCandidates = [
      path.join(outsideDir, "file.txt"),
      "C:\\Windows\\System32\\drivers\\etc\\hosts",
      "D:/other/file.txt",
      "/etc/passwd",
      "\\\\server\\share\\file.txt",
    ];

    for (const badPath of absCandidates) {
      assert.throws(
        () => assertSafeRelativePath(badPath),
        (err) => err.code === "ABSOLUTE_PATH_INJECTION",
      );
      assert.throws(
        () =>
          resolveSafeWorkspacePath({
            projectDir: externalProjectDir,
            targetPath: badPath,
            templateRoot: fakeTemplateRoot,
          }),
        (err) => err.code === "ABSOLUTE_PATH_INJECTION",
      );
    }
  });

  it("rejects directory symlink / junction escapes outside external workspace", () => {
    const escapeLink = path.join(externalProjectDir, "escaped-link");
    const linkType = process.platform === "win32" ? "junction" : "dir";
    fs.symlinkSync(outsideDir, escapeLink, linkType);

    assert.throws(
      () =>
        resolveSafeWorkspacePath({
          projectDir: externalProjectDir,
          targetPath: "escaped-link/evil.txt",
          templateRoot: fakeTemplateRoot,
        }),
      (err) => err.code === "SYMLINK_ESCAPE",
    );

    assert.throws(
      () =>
        resolveSafeWorkspacePath({
          projectDir: externalProjectDir,
          targetPath: "escaped-link/nested-missing/evil.txt",
          templateRoot: fakeTemplateRoot,
        }),
      (err) => err.code === "SYMLINK_ESCAPE",
    );
  });

  it("rejects symlink pointing inside the template repository", () => {
    const linkToTemplate = path.join(externalProjectDir, "link-template");
    const linkType = process.platform === "win32" ? "junction" : "dir";
    fs.symlinkSync(fakeTemplateRoot, linkToTemplate, linkType);

    assert.throws(
      () =>
        resolveSafeWorkspacePath({
          projectDir: externalProjectDir,
          targetPath: "link-template/README.md",
          templateRoot: fakeTemplateRoot,
        }),
      (err) => err.code === "TEMPLATE_WRITE_FORBIDDEN",
    );
  });

  it("rejects file symlinks escaping workspace when OS permits creating file symlinks", (t) => {
    const outsideFile = path.join(outsideDir, "target.txt");
    fs.writeFileSync(outsideFile, "secret", "utf8");
    const fileLink = path.join(externalProjectDir, "escape-file.txt");

    try {
      fs.symlinkSync(outsideFile, fileLink, "file");
    } catch (err) {
      if (err && (err.code === "EPERM" || err.code === "EACCES")) {
        t.skip("Host OS policy requires elevation for file symlinks; directory junction escape test remains active.");
        return;
      }
      throw err;
    }

    assert.throws(
      () =>
        resolveSafeWorkspacePath({
          projectDir: externalProjectDir,
          targetPath: "escape-file.txt",
          templateRoot: fakeTemplateRoot,
        }),
      (err) => err.code === "SYMLINK_ESCAPE",
    );
  });

  it("blocks attempts to set workspace inside or overlapping the public template repository", () => {
    const nestedInTemplate = path.join(fakeTemplateRoot, "user-data");
    fs.mkdirSync(nestedInTemplate, { recursive: true });

    assert.throws(
      () =>
        assertExternalWorkspaceOnly({
          projectDir: fakeTemplateRoot,
          templateRoot: fakeTemplateRoot,
        }),
      (err) => err.code === "TEMPLATE_WRITE_FORBIDDEN",
    );

    assert.throws(
      () =>
        assertExternalWorkspaceOnly({
          projectDir: nestedInTemplate,
          templateRoot: fakeTemplateRoot,
        }),
      (err) => err.code === "TEMPLATE_WRITE_FORBIDDEN",
    );

    assert.throws(
      () =>
        assertExternalWorkspaceOnly({
          projectDir: tmpBase,
          templateRoot: fakeTemplateRoot,
        }),
      (err) => err.code === "TEMPLATE_OVERLAP_FORBIDDEN",
    );

    assert.throws(
      () => assertNotInTemplateRepo(path.join(fakeTemplateRoot, "package.json"), fakeTemplateRoot),
      (err) => err.code === "TEMPLATE_WRITE_FORBIDDEN",
    );
  });

  it("stages writes atomically, rejects directories, and cleans up temp files on failure", () => {
    const written = stagedWriteWorkspaceFile({
      projectDir: externalProjectDir,
      targetPath: "episodes/ep01/config.json",
      data: '{"ok":true}\n',
      templateRoot: fakeTemplateRoot,
    });
    assert.equal(written.relativePath, "episodes/ep01/config.json");
    assert.equal(
      fs.readFileSync(path.join(externalProjectDir, "episodes", "ep01", "config.json"), "utf8"),
      '{"ok":true}\n',
    );

    // Reject writing onto a directory target
    fs.mkdirSync(path.join(externalProjectDir, "episodes", "dir-target"), { recursive: true });
    assert.throws(
      () =>
        stagedWriteWorkspaceFile({
          projectDir: externalProjectDir,
          targetPath: "episodes/dir-target",
          data: "nope",
          templateRoot: fakeTemplateRoot,
        }),
      (err) => err.code === "TARGET_IS_DIRECTORY",
    );

    // Inject rename failure and verify existing file intact & zero orphaned .tmp.* files
    const faultyFs = {
      ...fs,
      renameSync: () => {
        const e = new Error("Simulated rename failure");
        e.code = "EIO";
        throw e;
      },
    };
    assert.throws(
      () =>
        stagedWriteWorkspaceFile({
          projectDir: externalProjectDir,
          targetPath: "episodes/ep01/config.json",
          data: '{"ok":false}\n',
          templateRoot: fakeTemplateRoot,
          _fs: faultyFs,
        }),
      (err) => err.code === "STAGED_WRITE_FAILED",
    );

    assert.equal(
      fs.readFileSync(path.join(externalProjectDir, "episodes", "ep01", "config.json"), "utf8"),
      '{"ok":true}\n',
    );
    const leftoverTemps = fs
      .readdirSync(path.join(externalProjectDir, "episodes", "ep01"))
      .filter((n) => n.includes(".tmp."));
    assert.equal(leftoverTemps.length, 0);
  });

  it("blocks executing downloaded or untrusted scripts", () => {
    for (const scriptPath of [
      "assets/downloads/setup.sh",
      "assets/downloads/payload.ps1",
      "assets/downloads/helper.mjs",
      "assets/downloads/run.py",
      "assets/downloads/tool.exe",
      "assets/downloads/mod.wasm",
      "assets/downloads/native.node",
    ]) {
      assert.throws(
        () =>
          assertNoUntrustedScriptExecution({
            filePath: scriptPath,
            projectDir: externalProjectDir,
            templateRoot: fakeTemplateRoot,
          }),
        (err) => err.code === "UNTRUSTED_SCRIPT_EXECUTION_BLOCKED",
      );
    }

    assert.equal(
      assertNoUntrustedScriptExecution({
        filePath: "assets/media/sample.mp4",
        projectDir: externalProjectDir,
        templateRoot: fakeTemplateRoot,
      }),
      true,
    );
  });

  it("redacts API keys, bearer tokens, and secrets from logs", () => {
    const logs = [];
    const safeLogger = createSafeLogger({
      log: (msg) => logs.push(msg),
      warn: (msg) => logs.push(msg),
      error: (msg) => logs.push(msg),
    });

    const sample =
      "ELEVENLABS_API_KEY=xi-1234567890abcdef Authorization: Bearer abcdef1234567890 token=ghp_1234567890abcdefghij";
    const redacted = redactSensitiveText(sample);
    assert.equal(redacted.includes("xi-1234567890abcdef"), false);
    assert.equal(redacted.includes("abcdef1234567890"), false);
    assert.equal(redacted.includes("ghp_1234567890abcdefghij"), false);

    safeLogger.error(new Error("Failed with api_key=sk-proj1234567890abcdef"));
    assert.equal(logs[0].includes("sk-proj1234567890abcdef"), false);
    assert.match(logs[0], /\[REDACTED/);
  });
});
