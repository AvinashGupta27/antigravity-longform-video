import fs from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";

const PROJECT_CONFIG_SCHEMA_URL = new URL(
  "./schemas/project-config.schema.json",
  import.meta.url,
);
const STYLE_OVERRIDE_SCHEMA_URL = new URL(
  "./schemas/style-override.schema.json",
  import.meta.url,
);

function loadStaticSchema(schemaUrl) {
  const raw = fs.readFileSync(schemaUrl, "utf8");
  return JSON.parse(raw);
}

const projectConfigSchema = loadStaticSchema(PROJECT_CONFIG_SCHEMA_URL);
const styleOverrideSchema = loadStaticSchema(STYLE_OVERRIDE_SCHEMA_URL);

const ajv = new Ajv2020({
  strict: true,
  allErrors: true,
  coerceTypes: false,
  useDefaults: false,
  removeAdditional: false,
  allowUnionTypes: false,
  validateSchema: true,
});

const validateProjectConfigSchema = ajv.compile(projectConfigSchema);
const validateStyleOverrideSchema = ajv.compile(styleOverrideSchema);

function escapeJsonPointerSegment(segment) {
  return String(segment).replaceAll("~", "~0").replaceAll("/", "~1");
}

function resolveErrorFieldPath(err) {
  const base = typeof err?.instancePath === "string" ? err.instancePath : "";
  if (
    err?.keyword === "required" &&
    typeof err.params?.missingProperty === "string"
  ) {
    return `${base}/${escapeJsonPointerSegment(err.params.missingProperty)}`;
  }
  if (
    err?.keyword === "additionalProperties" &&
    typeof err.params?.additionalProperty === "string"
  ) {
    return `${base}/${escapeJsonPointerSegment(err.params.additionalProperty)}`;
  }
  return base === "" ? "/" : base;
}

function sanitizeParams(params) {
  if (!params || typeof params !== "object") {
    return {};
  }
  const clean = {};
  for (const [key, val] of Object.entries(params)) {
    if (
      val === null ||
      typeof val === "string" ||
      typeof val === "number" ||
      typeof val === "boolean"
    ) {
      clean[key] = val;
    } else if (Array.isArray(val)) {
      clean[key] = val.filter(
        (item) =>
          item === null ||
          typeof item === "string" ||
          typeof item === "number" ||
          typeof item === "boolean",
      );
    }
  }
  return clean;
}

function formatAjvErrors(ajvErrors) {
  if (!Array.isArray(ajvErrors)) {
    return [];
  }
  return ajvErrors.map((err) => ({
    path: resolveErrorFieldPath(err),
    keyword: String(err.keyword ?? "validation"),
    message: String(err.message ?? "Validation failed"),
    params: sanitizeParams(err.params),
  }));
}

function findNonJsonValueErrors(value, currentPath = "", seen = new WeakSet()) {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      return [
        {
          path: currentPath === "" ? "/" : currentPath,
          keyword: "type",
          message: "must be a finite number",
          params: { type: "finite-number" },
        },
      ];
    }
    return [];
  }
  if (typeof value === "bigint" || typeof value === "symbol" || typeof value === "function" || value === undefined) {
    return [
      {
        path: currentPath === "" ? "/" : currentPath,
        keyword: "type",
        message: "must be a valid JSON value",
        params: {},
      },
    ];
  }
  if (value === null || typeof value !== "object") {
    return [];
  }
  if (seen.has(value)) {
    return [
      {
        path: currentPath === "" ? "/" : currentPath,
        keyword: "type",
        message: "must not contain circular references",
        params: {},
      },
    ];
  }
  seen.add(value);

  const errors = [];
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      errors.push(...findNonJsonValueErrors(value[i], `${currentPath}/${i}`, seen));
    }
    return errors;
  }

  for (const [key, entry] of Object.entries(value)) {
    const childPath = `${currentPath}/${escapeJsonPointerSegment(key)}`;
    errors.push(...findNonJsonValueErrors(entry, childPath, seen));
  }
  return errors;
}

function runValidator(validator, value) {
  const preCheckErrors = findNonJsonValueErrors(value);
  if (preCheckErrors.length > 0) {
    return {
      valid: false,
      errors: preCheckErrors,
    };
  }

  const valid = validator(value);
  if (valid) {
    return {
      valid: true,
      errors: [],
    };
  }

  return {
    valid: false,
    errors: formatAjvErrors(validator.errors),
  };
}

/**
 * Validates an external user `project.config.json` payload against the static
 * JSON Schema 2020-12 contract without mutating or coercing the input.
 *
 * @param {unknown} value
 * @returns {{ valid: boolean, errors: Array<{ path: string, keyword: string, message: string, params: object }> }}
 */
export function validateProjectConfig(value) {
  return runValidator(validateProjectConfigSchema, value);
}

/**
 * Validates an external user `style.override.json` payload against the static
 * JSON Schema 2020-12 contract without mutating or coercing the input.
 *
 * @param {unknown} value
 * @returns {{ valid: boolean, errors: Array<{ path: string, keyword: string, message: string, params: object }> }}
 */
export function validateStyleOverride(value) {
  return runValidator(validateStyleOverrideSchema, value);
}
