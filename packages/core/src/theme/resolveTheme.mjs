import { validateStyleOverride } from "../config/validateConfig.mjs";
import { getThemePreset } from "./presets.mjs";

const MERGEABLE_SECTIONS = Object.freeze([
  "colors",
  "typography",
  "motion",
  "layout",
]);

function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) {
      deepFreeze(child);
    }
  }
  return value;
}

export function resolveTheme(name, partialOverride = { schemaVersion: 1 }) {
  const preset = getThemePreset(name);
  const validation = validateStyleOverride(partialOverride);

  if (!validation.valid) {
    const error = new TypeError("Style override failed schema validation.");
    error.code = "INVALID_STYLE_OVERRIDE";
    error.details = validation.errors;
    throw error;
  }

  const resolved = {
    name: preset.name,
    description: preset.description,
  };

  for (const section of MERGEABLE_SECTIONS) {
    resolved[section] = {
      ...preset[section],
      ...(partialOverride[section] ?? {}),
    };
  }

  return deepFreeze(resolved);
}
