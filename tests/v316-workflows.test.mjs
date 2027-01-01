// 3.16 workflows: validated executable graph configuration (draft/publish/rollback), sequential/parallel execution,
// conditions, failure branches, retries, output validation, approvals, orchestrator/project stream and admin HTTP.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0, {});
const dataDir = mkdtempSync(join(tmpdir(), "simrah-v316-workflows-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, closeDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const wf = await import("../src/workflows.js");
const { createProject } = await import("../src/projects.js");
const convs = await import("../src/projectConversations.js");

let server, base;
before(async () => {
  openDatabase();
  server = createServer(handle);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((r) => server.close(r));
  mock.server.close();
  closeDatabase();
  try { rmSync(dataDir, { recursive: true, force: true }); } catch { /* windows temp lock */ }
});

const admin = { id: "u_wf_admin", role: "admin", name: "Admin", email: "admin@example.com", profile: "{}" };
const alice = { id: "u_wf_alice", role: "user", name: "Alice", email: "alice@example.com", profile: "{}" };

const agentNode = (id, extra = {}) => ({ id, name: id, type: "agent", agent: "general", input: "{{input}}", ...extra });

test("workflow validation: graphs, deps, cycles, agents, conditions, templates, validation patterns and dry-run", () => {
  wf.ensureWorkflowsPublished();
  assert.throws(() => wf.normalizeWorkflow({ id: "Bad ID", name: "x", nodes: [agentNode("a")] }), /Workflow id/);
  assert.throws(() => wf.normalizeWorkflow({ id: "wf_empty", name: "x", nodes: [] }), /at least one node/);
  assert.throws(() => wf.normalizeWorkflow({ id: "wf_dup", name: "x", nodes: [agentNode("a"), agentNode("a")] }), /Duplicate node id/);
  assert.throws(() => wf.normalizeWorkflow({ id: "wf_dep", name: "x", nodes: [agentNode("a", { dependsOn: ["missing"] })] }), /doesn't exist/);
  assert.throws(() => wf.normalizeWorkflow({ id: "wf_cycle", name: "x", nodes: [agentNode("a", { dependsOn: ["b"] }), agentNode("b", { dependsOn: ["a"] })] }), /cycle/i);
  assert.throws(() => wf.normalizeWorkflow({ id: "wf_agent", name: "x", nodes: [agentNode("a", { agent: "missing-agent" })] }), /isn't registered/);
  assert.throws(() => wf.normalizeWorkflow({ id: "wf_cond", name: "x", nodes: [{ id: "c", name: "c", type: "condition" }] }), /need a when rule/);
  assert.throws(() => wf.normalizeWorkflow({ id: "wf_re", name: "x", nodes: [agentNode("a", { validate: { matches: "[" } })] }), /regular expression/);
  assert.throws(() => wf.normalizeWorkflow({ id: "wf_tpl", name: "x", nodes: [agentNode("a", { input: "{{nodes.nope.output}}" })] }), /Unknown template/);
  assert.throws(() => wf.normalizeWorkflow({ id: "wf_out", name: "x", nodes: [agentNode("a")], outputFrom: "nope" }), /Output node/);
  assert.throws(() => wf.normalizeWorkflow({ id: "wf_tool", name: "x", nodes: [{ id: "t", name: "t", type: "tool", tool: "not_a_tool" }] }), /isn't a registered built-in tool/);
  const valid = wf.normalizeWorkflow({ id: "wf_valid", name: "Valid", description: "test", maxParallel: 2, nodes: [
    agentNode("a", { agent: "research", input: "Research {{input}}" }),
    { id: "gate", name: "Gate", type: "condition", dependsOn: ["a"], when: { source: "nodes.a.output", op: "contains", value: "evidence" } },
    agentNode("b", { dependsOn: ["gate"], when: { source: "nodes.gate.output", op: "equals", value: "true" }, input: "Write: {{nodes.a.output}}", validate: { minLength: 10, matches: "^OK", artifactRequired: true } }),
    agentNode("c", { dependsOn: ["a"], when: { source: "nodes.a.status", op: "equals", value: "failed" }, onFailure: "stop" }),
  ], outputFrom: "b" });
  assert.equal(valid.nodes.length, 4); assert.equal(valid.maxParallel, 2); assert.equal(valid.nodes[1].when.op, "contains"); assert.equal(valid.nodes[2].validate.artifactRequired, true);
  const report = wf.dryRunWorkflow(valid, "market regulation");
  assert.equal(report.ok, true); assert.deepEqual(report.layers, [["a"], ["gate", "c"], ["b"]]);
  assert.equal(report.nodes.find((n) => n.id === "b").estimate, "depends on earlier node output");
  // template rendering, condition operators and output validation helpers
  const vars = { input: "hello", context: "ctx", nodes: { a: { output: "Evidence found", status: "completed", artifacts: "report.md" } } };
  assert.equal(wf.renderTemplate("{{input}} / {{nodes.a.output}} / {{nodes.a.status}}", vars), "hello / Evidence found / completed");
  assert.equal(wf.evaluateWhen({ source: "input", op: "contains", value: "ell" }, vars), true);
  assert.equal(wf.evaluateWhen({ source: "nodes.a.status", op: "equals", value: "failed" }, vars), false);
  assert.equal(wf.evaluateWhen({ source: "nodes.a.status", op: "exists" }, vars), true);
  assert.deepEqual(wf.validateNodeOutput({ minLength: 10, matches: "^OK", artifactRequired: true }, "OK short", []).length, 2);
  assert.deepEqual(wf.validateNodeOutput({ minLength: 5, matches: "^OK" }, "OK enough", [{ kind: "doc" }]), []);
});

test("workflow configuration: draft, publish, discard and versioned rollback", () => {
  wf.ensureWorkflowsPublished();
  const w = wf.normalizeWorkflow({ id: "cfg_flow", name: "Config flow", nodes: [agentNode("a")] });
  wf.saveWorkflowDraft({ workflows: [w] }, "admin@example.com");
  assert.equal(wf.getWorkflowDraft().dirty, true);
  assert.ok(!wf.listWorkflows().some((x) => x.id === "cfg_flow"));
  const pub = wf.publishWorkflowDraft("admin@example.com", "add cfg_flow");
  assert.ok(wf.getWorkflow("cfg_flow"));
  assert.equal(wf.getWorkflowDraft().dirty, false);
  wf.saveWorkflowDraft({ workflows: [{ ...w, enabled: false }] }, "admin@example.com");
  wf.publishWorkflowDraft("admin@example.com", "disable");
  assert.equal(wf.getWorkflow("cfg_flow").enabled, false);
  const hist = wf.workflowHistory(50);
  const first = hist[hist.length - 1].version;
  const rolled = wf.rollbackWorkflowConfig(first, "admin@example.com");
  assert.ok(rolled.version > pub.version);
  assert.equal(wf.getWorkflow("cfg_flow"), null);
  wf.saveWorkflowDraft({ workflows: [w] }, "admin@example.com");
  wf.discardWorkflowDraft();
  assert.equal(wf.getWorkflowDraft().dirty, false);
  assert.equal(wf.getWorkflow("cfg_flow"), null);
});

test("workflow execution: dependencies, input templates, bounded parallel steps and persisted run/step state", async () => {
  const workflow = wf.normalizeWorkflow({ id: "exec_seq", name: "Sequence", maxParallel: 2, outputFrom: "d", nodes: [
    agentNode("a", { input: "A: {{input}}" }),
    agentNode("b", { dependsOn: ["a"], input: "B: {{nodes.a.output}}" }),
    agentNode("c", { dependsOn: ["a"], input: "C: {{input}}" }),
    agentNode("d", { dependsOn: ["b", "c"], input: "D: {{nodes.b.output}} + {{nodes.c.output}}" }),
  ] });
  const calls = []; let active = 0, maxActive = 0;
  const runAgentStep = async ({ agentId, message }) => {
    active++; maxActive = Math.max(maxActive, active);
    await new Promise((r) => setTimeout(r, 15));
    calls.push({ agentId, message });
    active--;
    return { reply: `out(${message})`, artifacts: [], sources: [], status: "completed" };
  };
  const out = await wf.runWorkflow({ user: alice, workflow, input: "start", deps: { runAgentStep } });
  assert.equal(out.status, "completed"); assert.equal(out.reply, "out(D: out(B: out(A: start)) + out(C: start))");
  assert.deepEqual(calls.map((c) => c.agentId), ["general", "general", "general", "general"]);
  assert.equal(maxActive, 2, "independent nodes ran in parallel within maxParallel");
  assert.ok(calls.findIndex((c) => c.message === "B: out(A: start)") < calls.findIndex((c) => c.message.startsWith("D:")));
  assert.equal(out.steps.every((s) => s.status === "completed"), true);
  const run = wf.getWorkflowRun(alice, out.runId);
  assert.equal(run.status, "completed"); assert.equal(run.output, out.reply); assert.equal(run.steps.length, 4);
  assert.throws(() => wf.getWorkflowRun(admin, out.runId), /not found/);
  assert.ok(wf.listWorkflowRuns({ user: alice }).some((r) => r.id === out.runId));
});

test("workflow execution: conditions, failure branches, retries, validation and stop-on-failure", async () => {
  const branchWf = wf.normalizeWorkflow({ id: "exec_branch", name: "Branch", outputFrom: "yes", nodes: [
    { id: "cond", name: "Cond", type: "condition", when: { source: "input", op: "contains", value: "urgent" } },
    agentNode("yes", { dependsOn: ["cond"], when: { source: "nodes.cond.output", op: "equals", value: "true" }, input: "Y {{input}}" }),
    agentNode("no", { dependsOn: ["cond"], when: { source: "nodes.cond.output", op: "equals", value: "false" }, input: "N {{input}}" }),
  ] });
  const seen = [];
  const stub = async ({ message }) => { seen.push(message); return { reply: `ok:${message}`, artifacts: [], sources: [], status: "completed" }; };
  const urgent = await wf.runWorkflow({ user: alice, workflow: branchWf, input: "urgent case", deps: { runAgentStep: stub } });
  assert.equal(urgent.status, "completed"); assert.equal(urgent.reply, "ok:Y urgent case");
  assert.equal(urgent.steps.find((s) => s.id === "no").status, "skipped");
  assert.deepEqual(seen, ["Y urgent case"]);
  const normal = await wf.runWorkflow({ user: alice, workflow: branchWf, input: "normal case", deps: { runAgentStep: stub } });
  assert.equal(normal.steps.find((s) => s.id === "yes").status, "skipped");
  assert.equal(normal.steps.find((s) => s.id === "no").output, "ok:N normal case");

  const failWf = wf.normalizeWorkflow({ id: "exec_fail", name: "Failure branch", outputFrom: "fallback", nodes: [
    agentNode("a", { retries: 1, onFailure: "continue" }),
    agentNode("fallback", { dependsOn: ["a"], when: { source: "nodes.a.status", op: "equals", value: "failed" }, input: "Recover from {{nodes.a.status}}" }),
  ] });
  let aCalls = 0;
  const failing = async ({ message }) => { if (message === "go") { aCalls++; return { status: "failed", error: "provider failed", reply: "" }; } return { reply: "recovered", artifacts: [], sources: [], status: "completed" }; };
  const recovered = await wf.runWorkflow({ user: alice, workflow: failWf, input: "go", deps: { runAgentStep: failing } });
  assert.equal(recovered.status, "completed"); assert.equal(recovered.reply, "recovered");
  assert.equal(aCalls, 2, "node retried once"); assert.equal(recovered.steps.find((s) => s.id === "a").status, "failed"); assert.equal(recovered.steps.find((s) => s.id === "a").attempts, 2);
  assert.equal(recovered.steps.find((s) => s.id === "fallback").status, "completed");

  const stopWf = wf.normalizeWorkflow({ id: "exec_stop", name: "Stop", nodes: [agentNode("a"), agentNode("b", { dependsOn: ["a"] })] });
  const stopped = await wf.runWorkflow({ user: alice, workflow: stopWf, input: "x", deps: { runAgentStep: async () => ({ status: "failed", error: "bad", reply: "" }) } });
  assert.equal(stopped.status, "failed"); assert.match(stopped.error, /Workflow stopped at "a": bad/); assert.equal(stopped.steps.find((s) => s.id === "b").status, "pending");
  assert.equal(wf.getWorkflowRun(alice, stopped.runId).status, "failed");

  const validWf = wf.normalizeWorkflow({ id: "exec_valid", name: "Validated", nodes: [
    agentNode("a", { retries: 1, validate: { minLength: 8, matches: "^OK", artifactRequired: true } }),
  ] });
  let tries = 0;
  const flaky = async () => { tries++; if (tries === 1) return { status: "failed", error: "temporary", reply: "" }; return { reply: "OK complete answer", artifacts: [{ kind: "doc", title: "Report" }], sources: [], status: "completed" }; };
  const good = await wf.runWorkflow({ user: alice, workflow: validWf, input: "x", deps: { runAgentStep: flaky } });
  assert.equal(good.status, "completed"); assert.equal(tries, 2); assert.equal(good.artifacts.length, 1);
  const bad = await wf.runWorkflow({ user: alice, workflow: validWf, input: "x", deps: { runAgentStep: async () => ({ reply: "short", artifacts: [], sources: [], status: "completed" }) } });
  assert.equal(bad.status, "failed"); assert.match(bad.steps[0].error, /Output validation failed/);
});

test("workflow tool nodes execute existing exact tools with templates and artifact validation", async () => {
  const workflow = wf.normalizeWorkflow({ id: "exec_tools", name: "Tool flow", outputFrom: "report", nodes: [
    { id: "calc", name: "Calculate", type: "tool", tool: "calc", input: "{{input}}", validate: { minLength: 1 } },
    { id: "doc", name: "Build document", type: "tool", tool: "todoc", dependsOn: ["calc"], input: "Put this in a Word document: Total is {{nodes.calc.output}}", validate: { artifactRequired: true } },
    agentNode("report", { dependsOn: ["doc"], input: "Summarise {{nodes.calc.output}} in {{nodes.doc.output}}" }),
  ] });
  const calls = [];
  const stubTool = async ({ toolId, task }) => { calls.push([toolId, task]); if (toolId === "calc") return { status: "completed", reply: "60", artifacts: [], sources: [] }; return { status: "completed", reply: "Made a Word document", artifacts: [{ id: "lib_1", name: "Total.docx", kind: "doc" }], sources: [] }; };
  const out = await wf.runWorkflow({ user: alice, workflow, input: "(12+8)*3", deps: { runToolStep: stubTool, runAgentStep: async ({ message }) => ({ status: "completed", reply: `Final: ${message}`, artifacts: [], sources: [] }) } });
  assert.equal(out.status, "completed");
  assert.deepEqual(calls, [["calc", "(12+8)*3"], ["todoc", "Put this in a Word document: Total is 60"]]);
  assert.match(out.reply, /Final: Summarise 60 in Made a Word document/);
  assert.equal(out.steps.find((s) => s.id === "calc").status, "completed");
  assert.equal(out.steps.find((s) => s.id === "doc").artifacts.length, 1);
  assert.equal(out.artifacts.length, 1);
  const missing = await wf.runWorkflow({ user: alice, workflow: wf.normalizeWorkflow({ id: "exec_tools_fail", name: "Tool artifact fail", nodes: [{ id: "doc", name: "doc", type: "tool", tool: "todoc", input: "x", validate: { artifactRequired: true } }] }), input: "x", deps: { runToolStep: async () => ({ status: "completed", reply: "no file", artifacts: [], sources: [] }) } });
  assert.equal(missing.status, "failed"); assert.match(missing.steps[0].error, /artifact is required/);
});

test("workflow approvals pause and resume, and approval nodes block until approved", async () => {
  const workflow = wf.normalizeWorkflow({ id: "exec_approve", name: "Approval", nodes: [
    agentNode("a", { approval: true, input: "First {{input}}" }),
    { id: "gate", name: "Gate", type: "approval", dependsOn: ["a"] },
    agentNode("b", { dependsOn: ["gate"], input: "Final {{nodes.a.output}}" }),
  ], outputFrom: "b" });
  const calls = [];
  const stub = async ({ message }) => { calls.push(message); return { reply: `done:${message}`, artifacts: [], sources: [], status: "completed" }; };
  const waiting = await wf.runWorkflow({ user: alice, workflow, input: "brief", deps: { runAgentStep: stub } });
  assert.equal(waiting.status, "waiting_approval"); assert.deepEqual(waiting.pending, [{ id: "a", name: "a" }]);
  assert.equal(calls.length, 0);
  assert.equal(wf.getWorkflowRun(alice, waiting.runId).status, "waiting_approval");
  const again = await wf.runWorkflow({ user: alice, workflow, runId: waiting.runId, deps: { runAgentStep: stub } });
  assert.equal(again.status, "waiting_approval"); assert.equal(calls.length, 0, "resuming without approval does not auto-approve");
  const mid = await wf.runWorkflow({ user: alice, workflow, runId: waiting.runId, approveNodes: ["a"], deps: { runAgentStep: stub } });
  assert.equal(mid.status, "waiting_approval"); assert.deepEqual(mid.pending, [{ id: "gate", name: "Gate" }]);
  assert.deepEqual(calls, ["First brief"]);
  assert.equal(mid.steps.find((s) => s.id === "a").approved, true);
  const done = await wf.runWorkflow({ user: alice, workflow, runId: waiting.runId, approveNodes: ["gate"], deps: { runAgentStep: stub } });
  assert.equal(done.status, "completed"); assert.equal(done.reply, "done:Final done:First brief");
  assert.deepEqual(calls, ["First brief", "Final done:First brief"]);
  assert.equal(wf.getWorkflowRun(alice, waiting.runId).status, "completed");
});

/* ---------- HTTP integration ---------- */
async function person({ admin: isAdmin = false } = {}) {
  let cookie = "";
  const raw = async (method, path, { body, rawBody = null, headers = {} } = {}) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(rawBody != null ? headers : body !== undefined ? { "content-type": "application/json", ...headers } : headers) }, body: rawBody != null ? rawBody : body !== undefined ? JSON.stringify(body) : undefined });
    const setc = res.headers.get("set-cookie"); if (setc) cookie = setc.split(";")[0];
    const type = res.headers.get("content-type") || "";
    return { status: res.status, data: type.includes("application/json") ? await res.json() : await res.text() };
  };
  const call = (method, path, body) => raw(method, path, { body });
  db.run("DELETE FROM auth_attempts");
  const email = `wf${Date.now()}${Math.random().toString(16).slice(2, 8)}@example.com`;
  const r = await call("POST", "/api/auth/signup", { email, name: "Workflow Tester", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const id = db.get("SELECT id FROM users WHERE email=?", email).id;
  if (isAdmin) db.run("UPDATE users SET role='admin' WHERE id=?", id);
  return { call, id, email };
}
const lines = (text) => String(text || "").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));

test("HTTP: admin workflow CRUD/publish/dry-run/rollback, project workflow stream + approval resume + ownership + cancel", async () => {
  const owner = await person({ admin: true }), other = await person();
  let r = await other.call("GET", "/api/admin/workflows");
  assert.equal(r.status, 403);
  r = await owner.call("GET", "/api/admin/workflows");
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.ok(Array.isArray(r.data.workflows)); assert.ok(r.data.history.length >= 1);
  const flow = { id: "http_flow", name: "Plan, approve, review", description: "HTTP workflow", enabled: true, maxParallel: 2, outputFrom: "review", nodes: [
    { id: "plan", name: "Plan", type: "agent", agent: "general", input: "Plan {{input}}" },
    { id: "gate", name: "Approve plan", type: "approval", dependsOn: ["plan"] },
    { id: "review", name: "Review", type: "agent", agent: "data", dependsOn: ["gate"], input: "Review: {{nodes.plan.output}}", validate: { minLength: 5 } },
  ] };
  r = await owner.call("POST", "/api/admin/workflows/dry-run", { workflow: flow, input: "test" });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.report.ok, true); assert.deepEqual(r.data.report.layers, [["plan"], ["gate"], ["review"]]);
  r = await owner.call("POST", "/api/admin/workflows/dry-run", { workflow: { id: "bad flow", name: "x", nodes: [] } });
  assert.equal(r.status, 400);
  r = await owner.call("PUT", "/api/admin/workflows", { workflows: [flow] });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.draft.dirty, true);
  r = await owner.call("POST", "/api/admin/workflows/publish", { note: "initial workflow" });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.ok(r.data.published.workflows.some((w) => w.id === "http_flow"));
  r = await owner.call("GET", "/api/workflows");
  assert.equal(r.status, 200); assert.ok(r.data.workflows.some((w) => w.id === "http_flow"));
  // project conversation with workflow selected in the agent selector
  const pid = (await owner.call("POST", "/api/projects", { name: "Workflow project" })).data.project.id;
  r = await owner.call("GET", `/api/agents?projectId=${pid}`);
  assert.ok(r.data.agents.some((a) => a.id === "workflow:http_flow" && a.mode === "workflow"));
  r = await owner.call("POST", `/api/projects/${pid}/conversations`, { title: "Workflow chat", agentId: "workflow:http_flow" });
  assert.equal(r.status, 200, JSON.stringify(r.data)); const cid = r.data.conversation.id;
  assert.equal(r.data.conversation.agentId, "workflow:http_flow");
  r = await owner.call("POST", `/api/projects/${pid}/conversations/${cid}/messages/stream`, { message: "Create a plan" });
  assert.equal(r.status, 200, typeof r.data === "string" ? r.data : JSON.stringify(r.data));
  const ev = lines(r.data), end = ev.find((e) => e.t === "end");
  assert.ok(end, JSON.stringify(ev)); assert.equal(end.mode, "manual"); assert.equal(end.status, "waiting_approval");
  assert.equal(end.workflow.id, "http_flow"); assert.equal(end.workflow.status, "waiting_approval");
  const runId = end.workflow.runId;
  assert.ok(runId && end.assistantMessage?.meta?.workflow?.status === "waiting_approval");
  r = await owner.call("GET", `/api/projects/${pid}/conversations/${cid}/messages`);
  assert.equal(r.data.messages.length, 2); assert.equal(r.data.messages[1].meta.workflow.runId, runId);
  // ownership on workflow runs and approval
  assert.equal((await other.call("GET", `/api/workflows/runs/${runId}`)).status, 404);
  assert.equal((await other.call("POST", `/api/workflows/runs/${runId}/approve`, {})).status, 404);
  r = await owner.call("GET", `/api/workflows/runs/${runId}`);
  assert.equal(r.status, 200); assert.equal(r.data.run.status, "waiting_approval"); assert.equal(r.data.run.steps.find((s) => s.id === "gate").status, "waiting_approval");
  r = await owner.call("POST", `/api/workflows/runs/${runId}/approve`, {});
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.status, "completed"); assert.match(r.data.reply, /Checked the project/);
  assert.equal(r.data.assistantMessage?.role, "assistant");
  assert.equal((await owner.call("POST", `/api/workflows/runs/${runId}/approve`, {})).status, 409);
  r = await owner.call("GET", `/api/projects/${pid}/conversations/${cid}/messages`);
  assert.equal(r.data.messages.length, 3); assert.equal(r.data.messages[2].role, "assistant");
  // automatic model-directed workflow selection
  r = await owner.call("POST", `/api/projects/${pid}/conversations`, { title: "Auto workflow" });
  const autoCid = r.data.conversation.id;
  r = await owner.call("POST", `/api/projects/${pid}/conversations/${autoCid}/messages/stream`, { message: "RUN_WORKFLOW_AUTO please handle this" });
  const autoEnd = lines(r.data).find((e) => e.t === "end");
  assert.ok(autoEnd, JSON.stringify(lines(r.data))); assert.equal(autoEnd.mode, "auto"); assert.equal(autoEnd.workflow.id, "http_flow"); assert.equal(autoEnd.status, "waiting_approval");
  // cancel a waiting workflow run
  r = await owner.call("POST", `/api/workflows/runs/${autoEnd.workflow.runId}/cancel`, {});
  assert.equal(r.status, 200); assert.equal(r.data.run.status, "cancelled");
  assert.equal((await owner.call("POST", `/api/workflows/runs/${autoEnd.workflow.runId}/approve`, {})).status, 409);
  // project tasks/overview show workflow runs via persisted steps? messages/tasks stay accessible
  r = await owner.call("GET", `/api/projects/${pid}/overview`);
  assert.equal(r.status, 200); assert.ok(r.data.conversations.length >= 3);
  // rollback workflow configuration to the baseline (version 1) removes http_flow
  r = await owner.call("GET", "/api/admin/workflows");
  const hist = r.data.history;
  const first = hist[hist.length - 1].version;
  r = await owner.call("POST", "/api/admin/workflows/rollback", { version: first });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.ok(!r.data.published.workflows.some((w) => w.id === "http_flow"));
  r = await owner.call("GET", "/api/workflows");
  assert.ok(!r.data.workflows.some((w) => w.id === "http_flow"));
  // invalid publish with nothing in draft is refused
  r = await owner.call("POST", "/api/admin/workflows/publish", { note: "nothing" });
  assert.equal(r.status, 409);
});

test("UI wiring: workflow designer and project approval controls are wired to real endpoints", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
  const adminView = read("public/js/views/adminArchitecture.js");
  for (const label of ["Workflows", "New workflow", "Validate & dry-run", "Save to draft", "Publish workflows", "Workflow configuration versions", "Recent workflow runs", "Nodes & connections", "Add node", "Requires user approval before running", "Failure branches use source nodes.<id>.status equals failed"]) assert.ok(adminView.includes(label), label);
  assert.ok(adminView.includes("Built-in tool"));
  assert.match(adminView, /api\.post\("\/api\/admin\/workflows\/dry-run"/);
  assert.match(adminView, /api\.put\("\/api\/admin\/workflows"/);
  assert.match(adminView, /api\.post\("\/api\/admin\/workflows\/publish"/);
  assert.match(adminView, /api\.post\("\/api\/admin\/workflows\/rollback"/);
  const projects = read("public/js/views/projects.js");
  assert.match(projects, /Approve and continue/);
  assert.match(projects, /\/api\/workflows\/runs\/\$\{encodeURIComponent\(meta\.workflow\.runId\)\}\/approve/);
  assert.match(projects, /Waiting for approval/);
  assert.match(projects, /Workflow: \$\{wf\.name \|\| wf\.id\}/);
  // a persisted project conversation created with a workflow keeps independent project metadata
  void createProject; void convs;
});

test("analytics observability aggregates workflows, agent runs, project tasks and Library extraction honestly (no prompts)", async () => {
  const { analyticsReport } = await import("../src/analytics.js");
  const rep = analyticsReport();
  assert.ok(rep.observability.workflows.total >= 2);
  assert.ok(rep.observability.workflows.byStatus.completed >= 1 || rep.observability.workflows.byStatus.cancelled >= 1 || rep.observability.workflows.byStatus.waiting_approval >= 1);
  assert.ok(rep.observability.agentRuns.total >= 1);
  assert.ok(Array.isArray(rep.observability.agentRuns.byAgent) && rep.observability.agentRuns.byAgent.length >= 1);
  assert.ok(rep.projects.library && typeof rep.projects.library.files === "number" && typeof rep.projects.library.extractionFailed === "number");
  const json = JSON.stringify(rep);
  assert.ok(!json.includes("Create a plan"), "aggregates must not contain chat prompts");
});

test("HTTP: interrupted workflow runs are marked on startup and can be resumed with progress preserved", async () => {
  const owner = await person({ admin: true }), other = await person();
  const pid = (await owner.call("POST", "/api/projects", { name: "Recovery project" })).data.project.id;
  const cid = (await owner.call("POST", `/api/projects/${pid}/conversations`, { title: "Recovery chat" })).data.conversation.id;
  const workflow = wf.normalizeWorkflow({ id: "recover_flow", name: "Recovery flow", outputFrom: "b", nodes: [
    { id: "a", name: "Plan", type: "agent", agent: "general", input: "Plan {{input}}", validate: { minLength: 3 } },
    { id: "b", name: "Review", type: "agent", agent: "data", dependsOn: ["a"], input: "Review {{nodes.a.output}}", validate: { minLength: 3 } },
  ] });
  const runId = "wfr_recover_test";
  db.run("INSERT INTO workflow_runs (id,user_id,project_id,conversation_id,workflow_id,workflow_version,status,input,output,graph_json,steps_json,error,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    runId, owner.id, pid, cid, workflow.id, 1, "running", "Recover this", "", JSON.stringify(workflow), "{}", "", "2000-01-01T00:00:00.000Z", "2000-01-01T00:00:00.000Z");
  const { recoverStaleRuns } = await import("../src/agents/runtime.js");
  const rec = recoverStaleRuns({ olderThanMs: 1 });
  assert.ok(rec.workflows >= 1);
  let r = await owner.call("GET", `/api/workflows/runs/${runId}`);
  assert.equal(r.status, 200); assert.equal(r.data.run.status, "interrupted"); assert.match(r.data.run.error, /server restart/);
  assert.equal((await other.call("POST", `/api/workflows/runs/${runId}/resume`, {})).status, 404);
  r = await owner.call("POST", `/api/workflows/runs/${runId}/resume`, {});
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.status, "completed"); assert.match(r.data.reply, /Checked the project/);
  assert.equal(r.data.steps.every((s) => s.status === "completed"), true);
  r = await owner.call("GET", `/api/projects/${pid}/conversations/${cid}/messages`);
  assert.equal(r.status, 200); assert.equal(r.data.messages.length, 1); assert.equal(r.data.messages[0].role, "assistant");
  // completed run cannot be resumed again
  assert.equal((await owner.call("POST", `/api/workflows/runs/${runId}/resume`, {})).status, 409);
});


test("HTTP: workflow tool nodes run real built-in tools without AI and persist verified output", async () => {
  const owner = await person({ admin: true });
  const flow = { id: "tool_flow", name: "Exact calculator flow", description: "No AI tool workflow", enabled: true, maxParallel: 1, outputFrom: "calc", nodes: [
    { id: "calc", name: "Calculate", type: "tool", tool: "calc", input: "{{input}}", validate: { minLength: 1 } },
  ] };
  let r = await owner.call("PUT", "/api/admin/workflows", { workflows: [flow] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await owner.call("POST", "/api/admin/workflows/publish", { note: "tool workflow" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const pid = (await owner.call("POST", "/api/projects", { name: "Tool workflow project" })).data.project.id;
  const cid = (await owner.call("POST", `/api/projects/${pid}/conversations`, { title: "Tool chat", agentId: "workflow:tool_flow" })).data.conversation.id;
  r = await owner.call("POST", `/api/projects/${pid}/conversations/${cid}/messages/stream`, { message: "(12+8)*3" });
  assert.equal(r.status, 200, typeof r.data === "string" ? r.data : JSON.stringify(r.data));
  const end = lines(r.data).find((e) => e.t === "end");
  assert.ok(end, JSON.stringify(lines(r.data))); assert.equal(end.status, "completed"); assert.equal(end.workflow.id, "tool_flow");
  assert.match(end.reply, /60/);
  r = await owner.call("GET", `/api/workflows/runs/${end.workflow.runId}`);
  assert.equal(r.status, 200); assert.equal(r.data.run.status, "completed"); assert.equal(r.data.run.steps[0].type, "tool"); assert.match(r.data.run.output, /60/);
});
