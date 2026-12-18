# External Project Configuration (Phase 2.1)

> **Status:** Schema definitions and Ajv validation (`validateProjectConfig`, `validateStyleOverride`) are implemented in [`packages/core/src/config/`](../packages/core/src/config/). Runtime theme resolution, font loading, and video rendering remain **planned** for subsequent phases.

Every user channel lives in an external workspace directory (`<USER_PROJECT_DIR>/`) configured by two JSON files (see synthetic examples in [`templates/starter-project/`](../templates/starter-project/)).

---

## 1. `project.config.json`

Required fields (`schemaVersion: 1`, strict — unknown properties are rejected):

- `schemaVersion`: Must be `1`.
- `project`:
  - `name` *(required)*: String (`1–120` chars, non-whitespace).
  - `description` *(optional)*: String (`0–500` chars).
- `video`:
  - `width` *(required)*: Integer (`320–7680`).
  - `height` *(required)*: Integer (`180–4320`).
  - `fps` *(required)*: Number (`1–120`).
- `style`:
  - `preset` *(required)*: Currently `"clean-editorial-light"` only.
  - `overrideFile` *(optional)*: Single safe filename only (e.g. `"style.override.json"`); directories, path traversal, leading/trailing spaces, and Windows reserved device names are rejected.

---

## 2. `style.override.json`

Optional partial override file (`schemaVersion: 1`, strict — unknown properties are rejected):

- `schemaVersion` *(required)*: Must be `1`.
- `colors` *(optional)*: Hexadecimal color strings (`#RGB`, `#RGBA`, `#RRGGBB`, `#RRGGBBAA`) for `background`, `surface`, `text`, `mutedText`, `border`, `primary`, `secondary`, `success`, `warning`, `danger`.
- `typography` *(optional)*: `bodyFont`, `monoFont`, `minimumTextPx` (`8–256`), `lineHeight` (`0.8–3`).
- `motion` *(optional)*: `intensity` (`"subtle" | "balanced" | "energetic" | "aggressive"`), `transition` (`"clip-wipe" | "slide" | "shutter"`), `digitalZoomEnabled` *(boolean)*.
- `layout` *(optional)*: `bottomSafeMarginPx` (`0–1000`), `hudMode` (`"off" | "minimal" | "full"`).

---

## 3. Validation API (`packages/core/src/config/index.mjs`)

- `validateProjectConfig(value)` and `validateStyleOverride(value)` run Ajv `8.20.0` in strict mode (`allErrors: true`, `coerceTypes: false`, `useDefaults: false`) against static repository schemas only, returning `{ valid, errors }` with structured field paths without mutating inputs or exposing host filesystem paths.
