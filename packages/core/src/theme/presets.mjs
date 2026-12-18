function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) {
      deepFreeze(child);
    }
  }
  return value;
}

const PRESETS = deepFreeze({
  "clean-editorial-light": {
    name: "clean-editorial-light",
    description: "A bright editorial canvas with deep ink and restrained cool accents.",
    colors: {
      background: "#FFFFFF",
      surface: "#F8FAFC",
      text: "#0B1220",
      mutedText: "#475569",
      border: "#767F8C",
      primary: "#0369A1",
      secondary: "#0E7490",
      success: "#15803D",
      warning: "#A16207",
      danger: "#B91C1C",
    },
    typography: {
      bodyFont: "Inter",
      monoFont: "JetBrains Mono",
      minimumTextPx: 32,
      lineHeight: 1.45,
    },
    motion: {
      intensity: "balanced",
      transition: "clip-wipe",
      digitalZoomEnabled: false,
    },
    layout: {
      bottomSafeMarginPx: 112,
      hudMode: "minimal",
    },
  },
  "warm-paper": {
    name: "warm-paper",
    description: "Warm paper surfaces with earthy primary colors and calm blue contrast.",
    colors: {
      background: "#FAF8F5",
      surface: "#F5F0E8",
      text: "#292524",
      mutedText: "#57534E",
      border: "#78716C",
      primary: "#7C2D12",
      secondary: "#1D4ED8",
      success: "#166534",
      warning: "#92400E",
      danger: "#B91C1C",
    },
    typography: {
      bodyFont: "Inter",
      monoFont: "JetBrains Mono",
      minimumTextPx: 32,
      lineHeight: 1.5,
    },
    motion: {
      intensity: "subtle",
      transition: "slide",
      digitalZoomEnabled: false,
    },
    layout: {
      bottomSafeMarginPx: 112,
      hudMode: "minimal",
    },
  },
  "dark-telemetry": {
    name: "dark-telemetry",
    description: "A dark navy interface with bright telemetry accents.",
    colors: {
      background: "#0B1220",
      surface: "#111827",
      text: "#F8FAFC",
      mutedText: "#CBD5E1",
      border: "#64748B",
      primary: "#38BDF8",
      secondary: "#A78BFA",
      success: "#4ADE80",
      warning: "#FBBF24",
      danger: "#F87171",
    },
    typography: {
      bodyFont: "Inter",
      monoFont: "JetBrains Mono",
      minimumTextPx: 32,
      lineHeight: 1.45,
    },
    motion: {
      intensity: "energetic",
      transition: "shutter",
      digitalZoomEnabled: false,
    },
    layout: {
      bottomSafeMarginPx: 112,
      hudMode: "minimal",
    },
  },
});

export function listThemePresets() {
  return Object.freeze(
    Object.values(PRESETS).map(({ name, description }) =>
      Object.freeze({ name, description }),
    ),
  );
}

export function getThemePreset(name) {
  if (typeof name !== "string" || !Object.hasOwn(PRESETS, name)) {
    throw new RangeError("Unsupported theme preset.");
  }
  return PRESETS[name];
}
