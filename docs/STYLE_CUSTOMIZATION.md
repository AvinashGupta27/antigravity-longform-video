# Style Customization Guide (Planned — Phase 2/3)

> **Status:** Planned specification. Theme providers and primitive packages are scheduled for upcoming implementation phases.

Users will customize their channel identity inside `<USER_PROJECT_DIR>/style.override.json` and `<USER_PROJECT_DIR>/project.config.json` without editing any file inside `antigravity-longform-video/`.

---

## 1. Default Preset: `clean-editorial-light`

The default preset models a high-contrast, unobstructed white-canvas editorial documentary style:
- **Canvas Grounds:** `#FFFFFF`, `#F8FAFC`, `#FAF8F5` with an optional faint `80px` technical grid and subtle semantic radial blooms (`cyan`, `peach`, `red`, `emerald`, `slate`).
- **Ink & Accents:** Deep ink `#0B1220` (`>= 7:1` contrast floor), muted slate `#475569`, borders `#CBD5E1`, semantic red `#DC2626`, cyan `#0369A1` / `#06B6D4`, emerald `#059669`, amber `#D97706`.
- **Typography:** Self-hosted `SIL OFL 1.1` `.woff2` fonts (`Inter` + `JetBrains Mono`) with a `>= 32px` minimum readable text floor at `1920×1080` logical coordinates.
- **Motion & Framing:** `scale === 1.0` (no digital camera zoom), directional `clipPath` mask reveals, `>= 112px` bottom safe zone, and unobstructed `16:9` media frames with any required CC BY credits placed below the frame.

---

## 2. Configurable Channel Dimensions

Creators will be able to override:
- **Backgrounds & Colours:** Switch between light editorial, warm paper, or dark telemetry palettes while preserving automated WCAG contrast validation.
- **Typography:** Swap self-hosted `.woff2` font families (accompanied by verified `.LICENSE.txt` files), sizes, and line heights.
- **Animation Intensity & Transitions:** Configure spring damping/stiffness, toggle zero-digital-zoom or zero-opacity rules, and choose `clip-wipe`, `slide`, or `shutter` transitions.
- **Layouts & Density:** Control HUD vs. zero-HUD mode, safe margins, max simultaneous hero cards, and negative-space targets.
- **Audio & Mastering Profiles:** Choose `preserve-natural` (measure only, zero blind DSP), `youtube-loudnorm-14` (2-pass `-14.0 LUFS` / `-1.5 dBTP`), or custom ducking/SFX levels.
- **Resolution & FPS:** Render at `1920×1080` logical stage scaled cleanly to `1280×720` previews and `1920×1080` or `2560×1440` final exports.
