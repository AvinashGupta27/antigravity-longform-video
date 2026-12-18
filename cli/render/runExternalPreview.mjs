import path from "node:path";
import { fileURLToPath } from "node:url";

import { runExternalPreviewCli } from "./renderExternalPreview.mjs";

const currentFile = fileURLToPath(import.meta.url);
const invokedFile = process.argv[1] ? path.resolve(process.argv[1]) : "";

if (invokedFile === currentFile) {
  process.exitCode = await runExternalPreviewCli();
}
