#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";

import { registerWorkspaceAsset } from "../../packages/assets/src/index.mjs";
import {
  approveEpisodePreview,
  formatEpisodeCliError,
  renderEpisodeFinal,
  renderEpisodePreview,
} from "./episodePipeline.mjs";

const USAGE = `Usage:
  npm run episode -- register-asset --project-dir <abs> --id <assetId> --path <assets/...> --kind <image|video|audio> --license <text> [--source-url <url>] [--source-id <id>] [--attribution <text>]
  npm run episode -- preview --project-dir <abs> --episode <episodes/...json> --output <previews/...mp4> [--ffprobe <abs>] [--ffmpeg <abs>] [--overwrite-policy <reject|backup>]
  npm run episode -- approve --project-dir <abs> --preview <previews/...mp4> --approved-by <name> [--notes <text>] [--out <previews/...approval.json>]
  npm run episode -- final --project-dir <abs> --episode <episodes/...json> --approval <previews/...approval.json> --output <renders/...mp4|exports/...mp4> --confirm-final-render [--ffprobe <abs>] [--ffmpeg <abs>] [--overwrite-policy <reject|backup>]
`;

function parseFlags(argv, booleanFlags = new Set()) {
  const values = {};
  const flags = new Set();

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--help" || token === "-h") {
      return { help: true, values, flags };
    }
    if (!token.startsWith("--")) {
      throw new Error(`Unexpected positional argument: ${token}`);
    }
    if (booleanFlags.has(token)) {
      flags.add(token);
      continue;
    }
    const next = argv[i + 1];
    if (typeof next !== "string" || next.startsWith("--")) {
      throw new Error(`Missing value for option ${token}`);
    }
    if (Object.hasOwn(values, token)) {
      throw new Error(`Option specified more than once: ${token}`);
    }
    values[token] = next;
    i += 1;
  }

  return { help: false, values, flags };
}

function requireProjectDir(values) {
  const dir = values["--project-dir"];
  if (!dir || !path.isAbsolute(dir)) {
    throw new Error("--project-dir must be a non-empty absolute path.");
  }
  return dir;
}

export async function runEpisodeCli(
  argv = process.argv.slice(2),
  io = { stdout: process.stdout, stderr: process.stderr },
) {
  try {
    const [subcommand, ...rest] = argv;
    if (!subcommand || subcommand === "--help" || subcommand === "-h") {
      io.stdout.write(USAGE);
      return 0;
    }

    if (subcommand === "register-asset") {
      const parsed = parseFlags(rest);
      if (parsed.help) {
        io.stdout.write(USAGE);
        return 0;
      }
      const projectDir = requireProjectDir(parsed.values);
      const result = await registerWorkspaceAsset({
        projectDir,
        assetId: parsed.values["--id"],
        relativePath: parsed.values["--path"],
        kind: parsed.values["--kind"],
        license: parsed.values["--license"],
        sourceUrl: parsed.values["--source-url"],
        sourceId: parsed.values["--source-id"],
        attribution: parsed.values["--attribution"],
      });
      io.stdout.write(JSON.stringify(result, null, 2) + "\n");
      return 0;
    }

    if (subcommand === "preview") {
      const parsed = parseFlags(rest);
      if (parsed.help) {
        io.stdout.write(USAGE);
        return 0;
      }
      const projectDir = requireProjectDir(parsed.values);
      const result = await renderEpisodePreview({
        projectDir,
        episodeRelPath: parsed.values["--episode"],
        outputRelPath: parsed.values["--output"],
        ...(parsed.values["--ffprobe"]
          ? { ffprobeExecutable: parsed.values["--ffprobe"] }
          : {}),
        ...(parsed.values["--ffmpeg"]
          ? { ffmpegExecutable: parsed.values["--ffmpeg"] }
          : {}),
        ...(parsed.values["--overwrite-policy"]
          ? { overwritePolicy: parsed.values["--overwrite-policy"] }
          : {}),
      });
      io.stdout.write(JSON.stringify(result, null, 2) + "\n");
      return 0;
    }

    if (subcommand === "approve") {
      const parsed = parseFlags(rest);
      if (parsed.help) {
        io.stdout.write(USAGE);
        return 0;
      }
      const projectDir = requireProjectDir(parsed.values);
      const result = await approveEpisodePreview({
        projectDir,
        previewRelPath: parsed.values["--preview"],
        approvedBy: parsed.values["--approved-by"],
        notes: parsed.values["--notes"] ?? "",
        ...(parsed.values["--out"] ? { approvalRelPath: parsed.values["--out"] } : {}),
      });
      io.stdout.write(JSON.stringify(result, null, 2) + "\n");
      return 0;
    }

    if (subcommand === "final") {
      const parsed = parseFlags(rest, new Set(["--confirm-final-render"]));
      if (parsed.help) {
        io.stdout.write(USAGE);
        return 0;
      }
      const projectDir = requireProjectDir(parsed.values);
      const result = await renderEpisodeFinal({
        projectDir,
        episodeRelPath: parsed.values["--episode"],
        approvalRelPath: parsed.values["--approval"],
        outputRelPath: parsed.values["--output"],
        confirmFinalRender: parsed.flags.has("--confirm-final-render"),
        ...(parsed.values["--ffprobe"]
          ? { ffprobeExecutable: parsed.values["--ffprobe"] }
          : {}),
        ...(parsed.values["--ffmpeg"]
          ? { ffmpegExecutable: parsed.values["--ffmpeg"] }
          : {}),
        ...(parsed.values["--overwrite-policy"]
          ? { overwritePolicy: parsed.values["--overwrite-policy"] }
          : {}),
      });
      io.stdout.write(JSON.stringify(result, null, 2) + "\n");
      return 0;
    }

    throw new Error(`Unknown subcommand "${subcommand}". Run with --help for usage.`);
  } catch (error) {
    io.stderr.write(formatEpisodeCliError(error) + "\n");
    return 1;
  }
}

const currentFile = fileURLToPath(import.meta.url);
const invokedFile = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (invokedFile === currentFile) {
  process.exitCode = await runEpisodeCli();
}
