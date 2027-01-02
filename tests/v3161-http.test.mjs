// 3.16.1 HTTP integration: global controls/emergency stop, skill governance review/approval, execution trace and
// admin observability endpoints, and workflow approval decisions over HTTP.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startMockAi } from "./mock-ai.mjs";

const mock = await startMockAi(0, {});
const dataDir = mkdtempSync(join(tmpdir(), "simrah-v3161-http-"));
Object.assign(process.env, { DATA_DIR: dataDir, AI_PROVIDER: "gemini", AI_MODEL: "test-model", AI_API_KEY: "k", AI_BASE_URL: mock.url, AI_RETRY_PAUSE_MS: "0", PORT: "0", HOST: "127.0.0.1" });

const { createServer } = await import("node:http");
const { handle } = await import("../src/app.js");
const { openDatabase, closeDatabase, db } = await import("../src/db.js");
const { createInvite } = await import("../src/auth.js");
const workflows = await import("../src/workflows.js");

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

async function person({ admin = false } = {}) {
  let cookie = "";
  const call = async (method, path, body) => {
    const res = await fetch(base + path, { method, headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
    const setc = res.headers.get("set-cookie"); if (setc) cookie = setc.split(";")[0];
    const type = res.headers.get("content-type") || "";
    return { status: res.status, data: type.includes("application/json") ? await res.json() : await res.text() };
  };
  db.run("DELETE FROM auth_attempts");
  const email = `v3161${Date.now()}${Math.random().toString(16).slice(2, 8)}@example.com`;
  const r = await call("POST", "/api/auth/signup", { email, name: "Reliability Tester", password: "studyhard123", confirm: "studyhard123", invite: createInvite({}) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const id = db.get("SELECT id FROM users WHERE email=?", email).id;
  if (admin) db.run("UPDATE users SET role='admin' WHERE id=?", id);
  return { call, id, email };
}
const lines = (text) => String(text || "").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));

test("HTTP: admin controls, emergency stop, observability and trace endpoints enforce access and work for real", async () => {
  const admin = await person({ admin: true }), other = await person();
  assert.equal((await other.call("GET", "/api/admin/architecture/controls")).status, 403);
  assert.equal((await other.call("GET", "/api/admin/architecture/observability")).status, 403);
  assert.equal((await other.call("PUT", "/api/admin/architecture/controls", { emergencyStop: true })).status, 403);
  let r = await admin.call("GET", "/api/admin/architecture/controls");
  assert.equal(r.status, 200); assert.equal(r.data.controls.emergencyStop, false); assert.ok(r.data.controls.maxConcurrency >= 1);
  // emergency stop blocks new agent work before any model call
  r = await admin.call("PUT", "/api/admin/architecture/controls", { emergencyStop: true, maxConcurrency: 3, budget: { maxModelCalls: 8, maxToolCalls: 12 } });
  assert.equal(r.status, 200); assert.equal(r.data.controls.emergencyStop, true); assert.equal(r.data.controls.maxConcurrency, 3); assert.equal(r.data.controls.budget.maxModelCalls, 8);
  const pid = (await admin.call("POST", "/api/projects", { name: "Stopped project" })).data.project.id;
  const cid = (await admin.call("POST", `/api/projects/${pid}/conversations`, { title: "Stopped chat" })).data.conversation.id;
  r = await admin.call("POST", `/api/projects/${pid}/conversations/${cid}/messages/stream`, { message: "Do some work" });
  assert.equal(r.status, 200);
  const stopped = lines(r.data).find((e) => e.t === "err");
  assert.ok(stopped && /emergency stop/i.test(stopped.error), JSON.stringify(lines(r.data)));
  r = await admin.call("PUT", "/api/admin/architecture/controls", { emergencyStop: false });
  assert.equal(r.data.controls.emergencyStop, false);
  // run a tool workflow and inspect observability + trace spans
  const flow = { id: "obs_flow", name: "Obs flow", description: "Trace me", enabled: true, nodes: [{ id: "calc", name: "Calculate", type: "tool", tool: "calc", input: "{{input}}", validate: { minLength: 1 } }] };
  assert.equal((await admin.call("PUT", "/api/admin/workflows", { workflows: [flow] })).status, 200);
  assert.equal((await admin.call("POST", "/api/admin/workflows/publish", { note: "obs" })).status, 200);
  const cid2 = (await admin.call("POST", `/api/projects/${pid}/conversations`, { title: "Obs chat", agentId: "workflow:obs_flow" })).data.conversation.id;
  r = await admin.call("POST", `/api/projects/${pid}/conversations/${cid2}/messages/stream`, { message: "(12+8)*3" });
  const end = lines(r.data).find((e) => e.t === "end");
  assert.ok(end && end.status === "completed", JSON.stringify(lines(r.data)));
  assert.match(end.reply, /60/);
  r = await admin.call("GET", "/api/admin/architecture/observability");
  assert.equal(r.status, 200);
  assert.ok(r.data.spans.total >= 1); assert.ok(r.data.recentSpans.length >= 1); assert.ok(r.data.toolCache && typeof r.data.toolCache.entries === "number");
  assert.ok(r.data.observability && r.data.observability.agentRuns && r.data.observability.workflows);
  assert.ok(!JSON.stringify(r.data).includes("(12+8)*3"), "aggregates and traces must not contain user prompts");
  const runId = db.get("SELECT id FROM workflow_runs WHERE workflow_id='obs_flow' ORDER BY created_at DESC LIMIT 1")?.id;
  assert.ok(runId);
  r = await admin.call("GET", `/api/admin/architecture/runs/${encodeURIComponent(runId)}/trace`);
  assert.equal(r.status, 200); assert.ok(r.data.spans.some((s) => s.kind === "workflow-node" && s.nodeId === "calc"));
  assert.ok(r.data.spans.every((s) => !JSON.stringify(s.summary).includes("(12+8)*3")));
  // architecture payload exposes tool manifest metadata for admin display
  r = await admin.call("GET", "/api/admin/architecture");
  const calc = r.data.tools.find((t) => t.id === "calc");
  assert.equal(calc.sideEffect, "read-only"); assert.equal(calc.cache, "reusable"); assert.ok(r.data.controls);
});

test("HTTP: skill governance requires explicit administrative review and installation", async () => {
  const admin = await person({ admin: true }), other = await person();
  assert.equal((await other.call("GET", "/api/admin/architecture/skills")).status, 403);
  let r = await admin.call("GET", "/api/admin/architecture/skills");
  assert.equal(r.status, 200); assert.ok(Array.isArray(r.data.skills));
  r = await admin.call("POST", "/api/admin/architecture/skills", { skillId: "ext:review-me", version: 1, description: "External helper", capabilities: ["summarise"], requiredTools: ["calc"], permissionRequirements: ["builtin"], source: "external" });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.skill.approvalStatus, "pending"); assert.equal(r.data.skill.trustLevel, "untrusted-external");
  assert.equal((await admin.call("POST", "/api/admin/architecture/skills/ext%3Areview-me/install", { installed: true })).status, 409, "unapproved skill cannot be installed");
  r = await admin.call("POST", "/api/admin/architecture/skills/ext%3Areview-me/review", { decision: "approved", note: "checked" });
  assert.equal(r.status, 200); assert.equal(r.data.skill.approvalStatus, "approved"); assert.equal(r.data.skill.reviewedBy, admin.email);
  r = await admin.call("POST", "/api/admin/architecture/skills/ext%3Areview-me/install", { installed: true });
  assert.equal(r.status, 200); assert.equal(r.data.skill.installationStatus, "installed");
  const { isSkillExecutable } = await import("../src/skills/governance.js");
  assert.equal(isSkillExecutable(r.data.skill), true);
  r = await admin.call("POST", "/api/admin/architecture/skills/ext%3Areview-me/install", { installed: false });
  assert.equal(r.data.skill.installationStatus, "disabled");
  r = await admin.call("POST", "/api/admin/architecture/skills/ext%3Areview-me/rollback", { version: 1 });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.ok(r.data.skill.version >= 2);
});

test("HTTP: workflow approval decisions accept partial decisions, rejection and comments", async () => {
  const owner = await person({ admin: true });
  const wf = workflows.normalizeWorkflow({ id: "http_decide3161", name: "Decide", nodes: [
    { id: "a", name: "A", type: "approval" },
    { id: "b", name: "B", type: "approval" },
    { id: "c", name: "C", type: "tool", tool: "calc", dependsOn: ["a"], input: "1+1" },
  ] });
  workflows.saveWorkflowDraft({ workflows: [wf] }, owner.email);
  workflows.publishWorkflowDraft(owner.email, "decide");
  const pid = (await owner.call("POST", "/api/projects", { name: "Decision project" })).data.project.id;
  const cid = (await owner.call("POST", `/api/projects/${pid}/conversations`, { title: "Decide chat", agentId: "workflow:http_decide3161" })).data.conversation.id;
  let r = await owner.call("POST", `/api/projects/${pid}/conversations/${cid}/messages/stream`, { message: "go" });
  const end = lines(r.data).find((e) => e.t === "end");
  assert.equal(end.status, "waiting_approval"); assert.equal(end.workflow.pending.length, 2);
  const runId = end.workflow.runId;
  // approve only gate a with a comment; b remains waiting and is not executed
  r = await owner.call("POST", `/api/workflows/runs/${runId}/approve`, { approveNodes: ["a"], comment: "gate a ok" });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.status, "waiting_approval"); assert.deepEqual(r.data.pending.map((p) => p.id), ["b"]);
  r = await owner.call("GET", `/api/workflows/runs/${runId}`);
  assert.equal(r.data.run.approvals.length, 1); assert.equal(r.data.run.approvals[0].comment, "gate a ok"); assert.equal(r.data.run.steps.find((s) => s.id === "c").status, "completed");
  // reject gate b: run fails without executing b
  r = await owner.call("POST", `/api/workflows/runs/${runId}/approve`, { decisions: [{ nodeId: "b", decision: "rejected", comment: "stop" }] });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.status, "failed");
  r = await owner.call("GET", `/api/workflows/runs/${runId}`);
  assert.equal(r.data.run.status, "failed"); assert.equal(r.data.run.approvals.some((a) => a.nodeId === "b" && a.decision === "rejected"), true);
});

test("HTTP: read-only tool cache spans workflow runs without repeating side effects", async () => {
  const owner = await person({ admin: true });
  const pid = (await owner.call("POST", "/api/projects", { name: "Cache project" })).data.project.id;
  const cid = (await owner.call("POST", `/api/projects/${pid}/conversations`, { title: "Cache chat", agentId: "workflow:obs_flow" })).data.conversation.id;
  let r = await owner.call("POST", `/api/projects/${pid}/conversations/${cid}/messages/stream`, { message: "777*2" });
  const first = lines(r.data).find((e) => e.t === "end");
  assert.equal(first.status, "completed");
  r = await owner.call("POST", `/api/projects/${pid}/conversations/${cid}/messages/stream`, { message: "777*2" });
  const second = lines(r.data).find((e) => e.t === "end");
  assert.equal(second.status, "completed"); assert.match(second.reply, /1,?554/);
  const hits = db.get("SELECT SUM(hits) AS h FROM tool_cache WHERE tool_id='calc'")?.h || 0;
  assert.ok(hits >= 1, "second identical calculation reused the durable cached result");
});
