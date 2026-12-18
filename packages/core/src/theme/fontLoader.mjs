import { createHash } from "node:crypto";
import { createReadStream, readFileSync } from "node:fs";
import { lstat, realpath } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FONT_ROOT = fileURLToPath(new URL("../../../../assets-bundled/fonts/", import.meta.url));
const MANIFEST_PATH = path.join(FONT_ROOT, "font-manifest.json");
const STYLESHEET_PATH = path.join(FONT_ROOT, "fonts.css");

function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

export const FONT_MANIFEST = deepFreeze(JSON.parse(readFileSync(MANIFEST_PATH, "utf8")));

export function listBundledFonts() {
  return Object.freeze(FONT_MANIFEST.families.map((entry) => entry.family));
}

export function getBundledFont(family) {
  if (typeof family !== "string") throw new TypeError("Font family must be a string.");
  const found = FONT_MANIFEST.families.find((entry) => entry.family === family);
  if (!found) throw new RangeError("Font family is not bundled.");
  return found;
}

export function getBundledFontStylesheetPath() {
  return STYLESHEET_PATH;
}

export function getBundledFontStylesheet() {
  return readFileSync(STYLESHEET_PATH, "utf8");
}

async function hashFile(filePath) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(filePath)) hash.update(chunk);
  return hash.digest("hex");
}

function validateRelativeAssetPath(relativePath) {
  if (typeof relativePath !== "string" || relativePath.length === 0) return false;
  if (relativePath.includes("\\") || relativePath.includes(String.fromCharCode(0)) || path.isAbsolute(relativePath)) return false;
  const segments = relativePath.split("/");
  return segments.every((segment) => segment.length > 0 && segment !== "." && segment !== "..");
}

async function resolveRegularAsset(root, relativePath) {
  if (!validateRelativeAssetPath(relativePath)) throw new Error("Unsafe bundled font path.");
  let current = root;
  const segments = relativePath.split("/");
  for (let index = 0; index < segments.length; index += 1) {
    current = path.join(current, segments[index]);
    const info = await lstat(current);
    if (info.isSymbolicLink()) throw new Error("Bundled font path contains a symbolic link.");
    if (index < segments.length - 1 && !info.isDirectory()) throw new Error("Bundled font parent is not a directory.");
    if (index === segments.length - 1 && !info.isFile()) throw new Error("Bundled font is not a regular file.");
  }
  return current;
}

/** Verify bundled files locally; this function never downloads or modifies assets. */
export async function verifyBundledFonts({ fontRoot = FONT_ROOT } = {}) {
  const root = await realpath(fontRoot);
  const files = [];
  for (const family of FONT_MANIFEST.families) {
    for (const asset of family.files) {
      try {
        const absolutePath = await resolveRegularAsset(root, asset.path);
        const info = await lstat(absolutePath);
        const actualSha256 = await hashFile(absolutePath);
        const valid = info.size === asset.sizeBytes && actualSha256 === asset.sha256;
        files.push({
          family: family.family,
          path: asset.path,
          expectedSizeBytes: asset.sizeBytes,
          actualSizeBytes: info.size,
          expectedSha256: asset.sha256,
          actualSha256,
          valid,
          reason: valid ? null : "integrity-mismatch"
        });
      } catch (error) {
        files.push({
          family: family.family,
          path: asset.path,
          expectedSizeBytes: asset.sizeBytes,
          actualSizeBytes: null,
          expectedSha256: asset.sha256,
          actualSha256: null,
          valid: false,
          reason: error?.code === "ENOENT" ? "missing" : "unsafe-or-unreadable"
        });
      }
    }
  }
  return { valid: files.length > 0 && files.every((entry) => entry.valid), files };
}
