# External Project Configuration

> **Status:** Strict JSON Schema 2020-12 validation and the three built-in theme resolvers are implemented. Font loading, motion rendering, and export integration remain planned.

User projects remain outside the template repository. Their project.config.json selects a built-in preset; style.override.json optionally replaces only explicitly supplied values.

## 1. project.config.json

Required fields:
- schemaVersion: 1.
- project.name: 1–120 characters, non-whitespace.
- video.width: integer from 320 to 7680.
- video.height: integer from 180 to 4320.
- video.fps: number from 1 to 120.
- style.preset: clean-editorial-light, warm-paper, or dark-telemetry.

Optional:
- project.description: maximum 500 characters.
- style.overrideFile: one safe filename, with no directory or traversal.

Unknown properties are rejected.

## 2. style.override.json

schemaVersion: 1 is required. The colors, typography, motion, and layout sections are optional partial overrides. Unknown properties and invalid values are rejected by the Ajv validator.

Hex colors may be #RGB, #RGBA, #RRGGBB, or #RRGGBBAA. Alpha is preserved during theme resolution. Contrast checks composite translucent foreground colors over an opaque background; a translucent background is rejected until an explicit opaque backdrop is supplied.

## 3. Runtime API

- packages/core/src/config/index.mjs: validateProjectConfig(value), validateStyleOverride(value).
- packages/core/src/theme/index.mjs: listThemePresets(), getThemePreset(name), resolveTheme(name, partialOverride).
- Contrast utilities: relativeLuminance(hex), getContrastRatio(foreground, background), checkThemeContrast(theme).

Theme resolution deep-merges only the supported sections and returns a deeply frozen result. It does not silently change low-contrast user choices; call checkThemeContrast(theme) to inspect them.

WCAG thresholds enforced by the report:
- Normal text: at least 4.5:1.
- UI boundaries and semantic accents: at least 3:1.

Theme contrast reports are diagnostic. They do not guarantee accessibility for every font weight, size, state, image, or rendered composition.
