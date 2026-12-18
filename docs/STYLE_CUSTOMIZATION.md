# Style Customization Guide

Theme presets and configuration merging are implemented in Phase 2.2. Font loading and motion/rendering integration remain planned.

## 1. Built-in presets

- clean-editorial-light: white and cool-neutral surfaces, deep ink, restrained blue/cyan accents.
- warm-paper: warm off-white surfaces, earthy primary color, calm blue secondary.
- dark-telemetry: deep navy surfaces, bright cyan and cool semantic accents.

The preset definitions are immutable. Use listThemePresets() to discover names and getThemePreset(name) to retrieve one.

## 2. External customization

Keep channel-specific settings in the external user workspace:
- project.config.json selects the preset.
- style.override.json contains only the values to override.

Use resolveTheme(presetName, partialOverride) to validate and merge a partial override. It rejects invalid override data and returns a deeply frozen object. It does not write files or access the user workspace.

Supported sections are colors, typography, motion, and layout. Inter and JetBrains Mono are bundled as local variable WOFF2 fonts for Latin and Latin Extended text. Other writing systems use host-installed fallback fonts.

## 3. Contrast validation

Use relativeLuminance(hex) and getContrastRatio(foreground, background) for individual colors. checkThemeContrast(theme) evaluates text against the background and surface at 4.5:1, and UI boundaries/semantic accents at 3:1.

Translucent foregrounds are composited over an opaque background before contrast is calculated. A translucent background is not treated as opaque: contrast checks report it as invalid until a known opaque backdrop is provided.

Contrast validation does not automatically rewrite colors. It reports ratios and pass/fail results so users retain control over their visual identity.

## 4. Self-hosted fonts

The repository bundles Inter (weights 100–900) and JetBrains Mono (weights 100–800). Their local stylesheet is `assets-bundled/fonts/fonts.css`; use `getBundledFontStylesheet()` from `packages/core/src/theme/fontLoader.mjs` to obtain it. `verifyBundledFonts()` checks every file against the pinned SHA-256 manifest. Font files are never downloaded at runtime. See [FONT_SOURCES.md](../assets-bundled/fonts/FONT_SOURCES.md) for licensing, versions, source commits, and script coverage.

## 5. Still planned

- Theme-aware React/Remotion font registration and rendered-script fallback integration.
- Theme-aware React/Remotion rendering integration.
- Contrast checks against actual rendered states, images, and composited media.
