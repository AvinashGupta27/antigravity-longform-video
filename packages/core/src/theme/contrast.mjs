const HEX_COLOR_PATTERN = /^#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{4}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/;

function parseHexColor(value) {
  if (typeof value !== "string" || !HEX_COLOR_PATTERN.test(value)) {
    throw new TypeError("Color must be a valid #RGB, #RGBA, #RRGGBB, or #RRGGBBAA value.");
  }

  let digits = value.slice(1);
  if (digits.length === 3 || digits.length === 4) {
    digits = [...digits].map((part) => part + part).join("");
  }

  const hasAlpha = digits.length === 8;
  return {
    red: Number.parseInt(digits.slice(0, 2), 16),
    green: Number.parseInt(digits.slice(2, 4), 16),
    blue: Number.parseInt(digits.slice(4, 6), 16),
    alpha: hasAlpha ? Number.parseInt(digits.slice(6, 8), 16) / 255 : 1,
  };
}

function channelToLinear(channel) {
  const srgb = channel / 255;
  return srgb <= 0.04045
    ? srgb / 12.92
    : ((srgb + 0.055) / 1.055) ** 2.4;
}

function luminanceOfOpaqueColor(color) {
  return (
    0.2126 * channelToLinear(color.red) +
    0.7152 * channelToLinear(color.green) +
    0.0722 * channelToLinear(color.blue)
  );
}

function compositeForeground(foreground, background) {
  if (background.alpha !== 1) {
    throw new RangeError(
      "A translucent background needs an explicit opaque backdrop before contrast can be calculated.",
    );
  }

  if (foreground.alpha === 1) {
    return foreground;
  }

  const alpha = foreground.alpha;
  return {
    red: foreground.red * alpha + background.red * (1 - alpha),
    green: foreground.green * alpha + background.green * (1 - alpha),
    blue: foreground.blue * alpha + background.blue * (1 - alpha),
    alpha: 1,
  };
}

/**
 * Calculates WCAG relative luminance for an opaque sRGB hex color.
 * Translucent values require a backdrop and are rejected here.
 */
export function relativeLuminance(hex) {
  const color = parseHexColor(hex);
  if (color.alpha !== 1) {
    throw new RangeError(
      "Relative luminance is undefined for a translucent color without an opaque backdrop.",
    );
  }
  return luminanceOfOpaqueColor(color);
}

/**
 * Calculates contrast after compositing a translucent foreground over
 * an opaque background. A translucent background is rejected because
 * its final appearance depends on an unknown backdrop.
 */
export function getContrastRatio(foregroundHex, backgroundHex) {
  const foreground = parseHexColor(foregroundHex);
  const background = parseHexColor(backgroundHex);
  const displayedForeground = compositeForeground(foreground, background);
  const foregroundLuminance = luminanceOfOpaqueColor(displayedForeground);
  const backgroundLuminance = luminanceOfOpaqueColor(background);
  const lighter = Math.max(foregroundLuminance, backgroundLuminance);
  const darker = Math.min(foregroundLuminance, backgroundLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

const TEXT_TOKENS = Object.freeze(["text", "mutedText"]);
const UI_TOKENS = Object.freeze([
  "border",
  "primary",
  "secondary",
  "success",
  "warning",
  "danger",
]);

/**
 * Checks text and UI-token contrast against both declared theme surfaces.
 * Translucent foreground tokens are composited over each opaque surface.
 */
export function checkThemeContrast(theme) {
  const colors = theme?.colors;
  if (!colors || typeof colors !== "object") {
    throw new TypeError("Theme must contain a colors object.");
  }

  const checks = [];
  const backgrounds = ["background", "surface"];

  for (const backgroundName of backgrounds) {
    for (const foregroundName of TEXT_TOKENS) {
      checks.push(
        makeContrastCheck(
          colors,
          foregroundName,
          backgroundName,
          4.5,
          "normal-text",
        ),
      );
    }

    for (const foregroundName of UI_TOKENS) {
      checks.push(
        makeContrastCheck(
          colors,
          foregroundName,
          backgroundName,
          3,
          foregroundName === "border" ? "ui-boundary" : "semantic-accent",
        ),
      );
    }
  }

  return {
    pass: checks.every((check) => check.pass),
    checks,
  };
}

function makeContrastCheck(colors, foregroundName, backgroundName, minimum, role) {
  try {
    const ratio = getContrastRatio(
      colors[foregroundName],
      colors[backgroundName],
    );
    return {
      foreground: foregroundName,
      background: backgroundName,
      role,
      ratio,
      minimum,
      pass: ratio >= minimum,
    };
  } catch (error) {
    return {
      foreground: foregroundName,
      background: backgroundName,
      role,
      ratio: null,
      minimum,
      pass: false,
      error: error instanceof Error ? error.message : "Invalid color.",
    };
  }
}
