import test from "node:test";
import assert from "node:assert/strict";
import { extractToolCalls } from "../src/engine/agentCalls.js";

test("a tool call written without args keeps its fields", () => {
  const { calls } = extractToolCalls('{"tool":"simcode","action":"read","file":"a.js"}', new Set(["simcode"]));

  assert.deepEqual(calls, [{ tool: "simcode", args: { action: "read", file: "a.js" } }]);
});
