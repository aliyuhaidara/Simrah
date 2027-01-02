// v3.16.1 Coding execution honesty and safety. The default on shared hosting is static-only analysis: no shell,
// no unrestricted filesystem, no code execution. An optional sandbox-provider interface is defined for future
// local/Docker/VPS/remote runners but is never activated implicitly on shared hosting.

const PROVIDERS = new Map();

/** Registers an external runner adapter (future local/Docker/VPS/remote). Must be wired explicitly by an operator. */
export function registerSandboxProvider(id, adapter) {
  if (!id || !adapter || typeof adapter.run !== "function") throw new Error("A sandbox provider needs an id and a run() function.");
  PROVIDERS.set(String(id), { id: String(id), kind: String(adapter.kind || "custom"), isolated: adapter.isolated === true, run: adapter.run });
}

export function describeSandbox() {
  return {
    mode: "static-only",
    executionAllowed: false,
    availableProviders: [...PROVIDERS.keys()],
    registeredIsolatedProviders: [...PROVIDERS.values()].filter((p) => p.isolated).map((p) => p.id),
    note: "Shared hosting default: files are inspected and statically validated only. Tests and commands are not executed here.",
  };
}

/** Requests execution through an explicitly registered, isolated sandbox provider. Throws honestly otherwise. */
export async function runInSandbox(providerId, request = {}) {
  const p = PROVIDERS.get(String(providerId || ""));
  if (!p) throw Object.assign(new Error("No sandbox provider is configured in this deployment. Static analysis only; tests were not executed."), { code: "sandbox-unavailable" });
  if (!p.isolated) throw Object.assign(new Error("That sandbox provider is not isolated; execution is refused."), { code: "sandbox-not-isolated" });
  return p.run(request);
}

/** Truthful coding task report: what was actually inspected/changed and which tests really ran. */
export function codingTaskReport({ filesInspected = [], filesChanged = [], filesCreated = [], testsExecuted = [], testsNotExecutable = [], results = [], limitations = [] } = {}) {
  const list = (v, n = 200) => (Array.isArray(v) ? v : []).slice(0, n).map((x) => String(x).slice(0, 200));
  const report = {
    filesInspected: list(filesInspected), filesChanged: list(filesChanged), filesCreated: list(filesCreated),
    testsExecuted: testsExecuted.map((t) => ({ name: String(t?.name || t || "test").slice(0, 160), passed: t?.passed === true, detail: String(t?.detail || t?.output || "").slice(0, 400) })),
    testsNotExecutable: list(testsNotExecutable), results: list(results, 50), limitations: list(limitations || ["Static analysis only on shared hosting; code was not executed."], 20),
  };
  const md = [
    `Files inspected: ${report.filesInspected.length}${report.filesInspected.length ? ` (${report.filesInspected.slice(0, 12).join(", ")})` : ""}`,
    `Files changed: ${report.filesChanged.length}${report.filesChanged.length ? ` (${report.filesChanged.slice(0, 12).join(", ")})` : ""}`,
    `Files created: ${report.filesCreated.length}${report.filesCreated.length ? ` (${report.filesCreated.slice(0, 12).join(", ")})` : ""}`,
    report.testsExecuted.length ? `Tests executed: ${report.testsExecuted.length} (${report.testsExecuted.filter((t) => t.passed).length} passed)` : "Tests executed: none",
    report.testsNotExecutable.length ? `Tests not executable: ${report.testsNotExecutable.slice(0, 12).join(", ")}` : "",
    report.limitations.length ? `Limitations: ${report.limitations.join("; ")}` : "",
  ].filter(Boolean).join("\n");
  return { report, markdown: md };
}
