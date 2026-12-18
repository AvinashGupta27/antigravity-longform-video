#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";

import { redactSensitiveText } from "../lib/pathSandbox.mjs";
import { prepareRenderPreflight } from "./prepareRender.mjs";

const USAGE = `Usage:
  npm run render:preflight -- --project-dir <absolute-path> --profile <preview|final> --output <workspace-relative-mp4> [--config <workspace-relative-json>]

Examples:
  npm run render:preflight -- --project-dir "D:\\VideoProjects\\ChannelA" --profile preview --output previews\\episode-01.mp4
  npm run render:preflight -- --project-dir "D:\\VideoProjects\\ChannelA" --profile final --output renders\\episode-01-final.mp4

This command validates a render request only. It does not create directories,
write files, or invoke Remotion.
`;

export function parseRenderPreflightArgs(argv) {
  const values = {};
  const allowed = new Set(["--project-dir", "--profile", "--output", "--config"]);

  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if (flag === "--help" || flag === "-h") {
      return { help: true };
    }
    if (!allowed.has(flag)) {
      throw new Error(`Unknown option: ${flag}`);
    }
    if (Object.hasOwn(values, flag)) {
      throw new Error(`Option was supplied more than once: ${flag}`);
    }
    const value = argv[index + 1];
    if (typeof value !== "string" || value.startsWith("--")) {
      throw new Error(`Missing value for ${flag}`);
    }
    values[flag] = value;
    index += 1;
  }

  const projectDir = values["--project-dir"];
  const profile = values["--profile"];
  const outputRelPath = values["--output"];
  const configRelPath = values["--config"];

  if (!projectDir || !profile || !outputRelPath) {
    throw new Error("Required options: --project-dir, --profile, and --output.");
  }
  if (!path.isAbsolute(projectDir)) {
    throw new Error("--project-dir must be an absolute path.");
  }

  return {
    help: false,
    projectDir,
    profile,
    outputRelPath,
    ...(configRelPath ? { configRelPath } : {}),
  };
}

export async function runRenderPreflightCli(
  argv = process.argv.slice(2),
  io = { stdout: process.stdout, stderr: process.stderr },
) {
  try {
    const parsed = parseRenderPreflightArgs(argv);
    if (parsed.help) {
      io.stdout.write(USAGE);
      return 0;
    }

    const result = await prepareRenderPreflight(parsed);
    io.stdout.write(JSON.stringify(result, null, 2) + String.fromCharCode(10));
    return 0;
  } catch (error) {
    const code = typeof error?.code === "string" ? error.code : "RENDER_PREFLIGHT_FAILED";
    const message = redactSensitiveText(error?.message ?? "Render preflight failed.");
    io.stderr.write(code + ": " + message + String.fromCharCode(10));
    return 1;
  }
}

const currentFile = fileURLToPath(import.meta.url);
const invokedFile = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedFile === currentFile) {
  process.exitCode = await runRenderPreflightCli();
}
