// v3.16.1 Small zero-dependency JSON-Schema-subset validator and canonical hashing used for tool arguments,
// workflow node contracts, guardrails and approval binding. No new dependencies.
import { createHash } from "node:crypto";

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const typeOk = (type, v) => {
  switch (type) {
    case "string": return typeof v === "string";
    case "number": return typeof v === "number" && Number.isFinite(v);
    case "integer": return typeof v === "number" && Number.isInteger(v);
    case "boolean": return typeof v === "boolean";
    case "array": return Array.isArray(v);
    case "object": return isObj(v);
    case "null": return v === null;
    default: return true;
  }
};

/**
 * Validates value against a JSON-Schema-compatible subset. Returns concise error strings ([] = valid).
 * opts.strict: reject unknown properties unless the schema explicitly allows them (default false; schema
 * additionalProperties:false always rejects).
 */
export function validateSchema(schema, value, { strict = false, path = "", maxErrors = 12 } = {}) {
  const errors = [];
  const walk = (s, v, p) => {
    if (errors.length >= maxErrors || !s || typeof s !== "object") return;
    const here = p || "arguments";
    if (s.type) {
      const types = Array.isArray(s.type) ? s.type : [s.type];
      if (!types.some((t) => typeOk(t, v))) { errors.push(`${here} must be ${types.join(" or ")}`); return; }
    }
    if (Array.isArray(s.enum) && !s.enum.some((e) => e === v)) { errors.push(`${here} must be one of: ${s.enum.join(", ")}`); return; }
    if (typeof v === "string") {
      if (s.minLength != null && v.length < s.minLength) errors.push(`${here} must be at least ${s.minLength} characters`);
      if (s.maxLength != null && v.length > s.maxLength) errors.push(`${here} must be at most ${s.maxLength} characters`);
      if (s.pattern) { try { if (!new RegExp(s.pattern).test(v)) errors.push(`${here} has an invalid format`); } catch { /* ignore malformed pattern */ } }
    }
    if (typeof v === "number") {
      if (s.minimum != null && v < s.minimum) errors.push(`${here} must be at least ${s.minimum}`);
      if (s.maximum != null && v > s.maximum) errors.push(`${here} must be at most ${s.maximum}`);
    }
    if (Array.isArray(v)) {
      if (s.minItems != null && v.length < s.minItems) errors.push(`${here} needs at least ${s.minItems} items`);
      if (s.maxItems != null && v.length > s.maxItems) errors.push(`${here} allows at most ${s.maxItems} items`);
      if (s.items) v.forEach((item, i) => walk(s.items, item, `${here}[${i}]`));
    }
    if (isObj(v)) {
      const props = isObj(s.properties) ? s.properties : {};
      for (const req of Array.isArray(s.required) ? s.required : []) {
        if (!(req in v) || v[req] === undefined) errors.push(`${here}.${req} is required`);
      }
      const rejectUnknown = s.additionalProperties === false || (strict && s.additionalProperties !== true);
      for (const k of Object.keys(v)) {
        if (props[k]) walk(props[k], v[k], `${here}.${k}`);
        else if (rejectUnknown) errors.push(`${here}.${k} is not allowed`);
      }
    }
  };
  walk(schema, value, path);
  return errors.slice(0, maxErrors);
}

/** Deterministic JSON (sorted keys) for hashing and cache keys. */
export function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
}

export function sha256(text) {
  return createHash("sha256").update(String(text)).digest("hex");
}

/** Stable hash of validated tool arguments (approval binding and cache keys). */
export function argsHash(args) {
  return sha256(canonicalJson(args ?? {}));
}
