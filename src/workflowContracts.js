// v3.16.1 Versioned typed contracts for workflow nodes. Each contract defines node type, contract version,
// required configuration, input/output/error schemas, timeout and retry policy, permissions and side-effect
// classification. Loop and wait contracts are defined and reserved for a future release but are not executable yet
// (no durable scheduler is available on shared hosting; see docs/releases/3.16.1.md).
import { validateSchema } from "./agents/schema.js";

export const CONTRACT_VERSION = 1;

const base = (type, extra) => ({
  type, contractVersion: CONTRACT_VERSION, requiredConfig: [], permissions: [], sideEffect: "read-only", retrySafe: true,
  timeout: { defaultMs: 180000, minMs: 5000, maxMs: 600000 }, retryPolicy: { max: 3 },
  inputSchema: { type: "object", properties: {}, additionalProperties: true },
  outputSchema: {
    type: "object",
    properties: { status: { type: "string", enum: ["completed"] }, reply: { type: "string", minLength: 1 }, artifacts: { type: "array" } },
    required: ["status", "reply", "artifacts"],
  },
  errorSchema: { type: "object", properties: { code: { type: "string" }, message: { type: "string" } }, required: ["message"] },
  ...extra,
});

export const NODE_CONTRACTS = {
  agent: base("agent", {
    requiredConfig: ["agent"],
    permissions: ["agent:run"],
    sideEffect: "reversible-mutation",
    retrySafe: false, // an agent may have written files before an interruption
    inputSchema: { type: "object", properties: { message: { type: "string", minLength: 1 } }, required: ["message"], additionalProperties: true },
  }),
  tool: base("tool", {
    requiredConfig: ["tool"],
    permissions: ["tool:run"],
    sideEffect: "read-only",
    retrySafe: true,
    inputSchema: { type: "object", properties: { task: { type: "string" } }, required: ["task"], additionalProperties: true },
    outputSchema: {
      type: "object",
      properties: { status: { type: "string", enum: ["completed"] }, reply: { type: "string" }, artifacts: { type: "array" } },
      required: ["status", "reply", "artifacts"],
    },
  }),
  condition: base("condition", {
    requiredConfig: ["when"],
    inputSchema: { type: "object", properties: { when: { type: "object" } }, required: ["when"], additionalProperties: true },
    outputSchema: { type: "object", properties: { status: { enum: ["completed"] }, output: { enum: ["true", "false"] } }, required: ["status", "output"] },
  }),
  approval: base("approval", {
    permissions: ["approval:gate"],
    sideEffect: "read-only",
    outputSchema: { type: "object", properties: { status: { enum: ["completed"] }, output: { enum: ["approved"] } }, required: ["status", "output"] },
  }),
  // Future contracts: defined so configuration is versioned and validation fails safely; not executable yet.
  loop: base("loop", {
    status: "deferred",
    requiredConfig: ["maxIterations", "exitCondition"],
    inputSchema: { type: "object", properties: { maxIterations: { type: "integer", minimum: 1, maximum: 25 }, exitCondition: { type: "object" } }, required: ["maxIterations", "exitCondition"], additionalProperties: true },
    sideEffect: "reversible-mutation", retrySafe: false,
  }),
  wait: base("wait", {
    status: "deferred",
    requiredConfig: ["delayMs"],
    inputSchema: { type: "object", properties: { delayMs: { type: "integer", minimum: 1000, maximum: 86400000 } }, required: ["delayMs"], additionalProperties: true },
    sideEffect: "read-only",
  }),
};

export const EXECUTABLE_NODE_TYPES = new Set(["agent", "condition", "approval", "tool"]);
export const FUTURE_NODE_TYPES = new Set(["loop", "wait"]);

/**
 * Resolves the contract for a normalized node. Tool nodes inherit side-effect classification and retry safety
 * from the shared tool manifest when available (passed as `manifest` or resolved by caller).
 */
export function contractFor(node, manifest = null) {
  const c = NODE_CONTRACTS[node?.type] || NODE_CONTRACTS.agent;
  if (node?.type === "tool" && manifest) {
    const readOnly = manifest.sideEffect === "read-only";
    return { ...c, sideEffect: manifest.sideEffect || c.sideEffect, retrySafe: readOnly, cachePolicy: manifest.cachePolicy, timeout: { ...c.timeout, defaultMs: manifest.timeoutMs || c.timeout.defaultMs } };
  }
  return c;
}

/** Validates required configuration against the node contract. Returns concise issue strings. */
export function validateNodeContract(node, manifest = null) {
  const c = contractFor(node, manifest);
  const issues = [];
  if (!EXECUTABLE_NODE_TYPES.has(node?.type)) issues.push(`"${node?.type}" is reserved for a future release and cannot be published yet.`);
  for (const key of c.requiredConfig) {
    const v = node?.[key];
    if (v == null || v === "" || (typeof v === "object" && !Object.keys(v).length)) issues.push(`${key} is required for ${node?.type} nodes`);
  }
  const t = Number(node?.timeoutMs);
  if (node?.timeoutMs != null && (!Number.isFinite(t) || t < c.timeout.minMs || t > c.timeout.maxMs)) issues.push(`timeoutMs must be between ${c.timeout.minMs} and ${c.timeout.maxMs}`);
  const r = Number(node?.retries);
  if (Number.isFinite(r) && r > c.retryPolicy.max) issues.push(`retries cannot exceed ${c.retryPolicy.max}`);
  return [...new Set(issues)];
}

/** Input validation before a node executes. */
export function validateNodeInput(node, value, manifest = null) {
  return validateSchema(contractFor(node, manifest).inputSchema, value);
}

/** Output validation after a node executes. Invalid outputs must not be recorded as successful. */
export function validateNodeOutputContract(node, value, manifest = null) {
  return validateSchema(contractFor(node, manifest).outputSchema, value);
}
