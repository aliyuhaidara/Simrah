// 3.15 Phase 6: Work task orchestration — explicit states, dependencies, bounded retries, cancellation and artifact validation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runWork } from "../src/work/engine.js";
import { TASK_STATE_LIST, TASK_STATES, setTaskState, taskStateOf, retryableWorkError } from "../src/work/lifecycle.js";
import { validateArtifact } from "../src/work/files.js";
import { readFileSync } from "node:fs";

/* ---------- state machine ---------- */
test("task states follow the explicit lifecycle and reject impossible transitions", () => {
  assert.deepEqual(TASK_STATE_LIST, ["pending", "planning", "running", "waiting", "validating", "completed", "failed", "cancelled"]);
  const t = { status: "waiting" }; setTaskState(t, "pending");
  assert.equal(t.state, "pending"); assert.equal(t.status, "waiting");
  setTaskState(t, "planning"); setTaskState(t, "waiting"); setTaskState(t, "running");
  assert.equal(t.status, "running");
  setTaskState(t, "validating"); assert.equal(t.status, "running");
  setTaskState(t, "completed"); assert.equal(t.status, "done"); assert.equal(taskStateOf(t), "completed");
  assert.throws(() => setTaskState(t, "running"), /cannot move from completed/);
  const c = { state: "waiting" }; setTaskState(c, "cancelled");
  assert.equal(c.status, "error"); assert.equal(taskStateOf(c), "cancelled");
  assert.throws(() => setTaskState(c, "completed"), /cannot move from cancelled/);
  assert.equal(TASK_STATES.CANCELLED, "cancelled");
});

test("retry policy: transient provider/network errors retry once; allowance, cancellation and input errors never do", () => {
  assert.equal(retryableWorkError(Object.assign(new Error("busy"), { status: 503 })), true);
  assert.equal(retryableWorkError(new Error("The connection timed out")), true);
  assert.equal(retryableWorkError(new Error("temporary upstream failure")), true);
  assert.equal(retryableWorkError(Object.assign(new Error("daily limit"), { status: 429, allowance: true })), false);
  assert.equal(retryableWorkError(Object.assign(new Error("Stopped."), { status: 499 })), false);
  assert.equal(retryableWorkError(Object.assign(new Error("bad request"), { status: 400 })), false);
  assert.equal(retryableWorkError(new Error("I couldn't build that file from what you wrote.")), false);
});

/* ---------- artifact validation ---------- */
test("validateArtifact accepts complete files and rejects empty, short or malformed ones before completion", () => {
  assert.deepEqual(validateArtifact({ kind: "doc", title: "Report", markdown: "A complete document with enough text." }), []);
  assert.deepEqual(validateArtifact({ kind: "deck", title: "Talk", slides: [{ title: "Intro", points: ["Hello"] }, { title: "End", points: ["Bye"] }] }), []);
  assert.deepEqual(validateArtifact({ kind: "sheet", title: "Budget", sheets: [{ name: "Sheet1", cells: { A1: "Item", B1: 10 } }] }), []);
  assert.ok(validateArtifact(null).length);
  assert.ok(validateArtifact({ kind: "doc", title: "", markdown: "A complete document with enough text." }).length);
  assert.match(validateArtifact({ kind: "doc", title: "X", markdown: "short" }).join(" "), /too short/);
  assert.match(validateArtifact({ kind: "deck", title: "One", slides: [{ title: "only" }] }).join(" "), /two slides/);
  assert.match(validateArtifact({ kind: "deck", title: "Bad", slides: [{ title: "A", points: [1, 2] }, { title: "B", points: ["ok"] }] }).join(" "), /points must be text/);
  assert.match(validateArtifact({ kind: "sheet", title: "Empty", sheets: [] }).join(" "), /no sheets/);
  assert.match(validateArtifact({ kind: "sheet", title: "Empty", sheets: [{ name: "A", cells: {} }] }).join(" "), /empty/);
  assert.match(validateArtifact({ kind: "sheet", title: "Bad", sheets: [{ name: "A", cells: { A1: { x: 1 } } }] }).join(" "), /invalid cell value/);
  assert.match(validateArtifact({ kind: "exe", title: "X" }).join(" "), /isn't supported/);
});

/* ---------- engine orchestration ---------- */
const taskEvents = (events) => events.filter((e) => e.t === "task").map((e) => e.task);

test("runs independent builtin tasks with explicit states and reports progress events", async () => {
  const events = [];
  const out = await runWork({ message: "1. calculate 2+2\n2. convert 5 km to miles", deps: { retryPauseMs: 0 }, emit: (e) => events.push(e) });
  assert.deepEqual(out.tasks.map((t) => t.state), ["completed", "completed"]);
  assert.deepEqual(out.tasks.map((t) => t.status), ["done", "done"]);
  const plan = events.find((e) => e.t === "plan");
  assert.equal(plan.tasks[0].state, "waiting");
  for (const id of ["t1", "t2"]) {
    const states = taskEvents(events).filter((t) => t.id === id).map((t) => t.state);
    assert.ok(states.includes("running"), `${id} emitted running: ${states}`);
    assert.ok(states.includes("completed"), `${id} emitted completed: ${states}`);
  }
  assert.equal(out.stats.retries, 0); assert.equal(out.stats.cancelled, 0); assert.equal(out.stats.failed, 0);
});

test("artifact tasks pass through validating before completed, and dependencies run in order", async () => {
  const events = [];
  const out = await runWork({ message: "create a budget spreadsheet", deps: { retryPauseMs: 0 }, emit: (e) => events.push(e) });
  assert.equal(out.tasks[0].state, "completed"); assert.equal(out.files[0].kind, "sheet");
  const states = taskEvents(events).filter((t) => t.id === "t1").map((t) => t.state);
  assert.ok(states.indexOf("validating") >= 0 && states.indexOf("validating") < states.lastIndexOf("completed"), `validating before completed: ${states}`);
  // dependent task chain: AI answer then a follow-up builtin using its result
  const chain = await runWork({ message: "Explain inflation. Then make it uppercase", deps: { ai: { async text() { return { text: "inflation is a rise in prices" }; } }, retryPauseMs: 0 } });
  assert.equal(chain.tasks.length, 2);
  assert.equal(chain.tasks[1].after, "t1");
  assert.deepEqual(chain.tasks.map((t) => t.state), ["completed", "completed"]);
  assert.match(chain.reply, /INFLATION IS A RISE IN PRICES/);
});

test("a transient AI failure is retried within the bound; recovered tasks complete and count the retry", async () => {
  let calls = 0; const spent = [];
  const ai = { async text() { calls++; if (calls === 1) throw Object.assign(new Error("temporary upstream busy"), { status: 503 }); return { text: "A calm river poem." }; }, async json() { throw new Error("no json"); } };
  const events = [];
  const out = await runWork({ message: "Write a poem about the river", deps: { ai, aiLeft: () => 10, spend: (n) => spent.push(n), retryPauseMs: 0 }, policy: { taskRetries: 1, freeFirst: false }, emit: (e) => events.push(e) });
  assert.equal(calls, 2); assert.equal(spent.length, 2);
  assert.equal(out.tasks[0].state, "completed"); assert.equal(out.tasks[0].status, "done");
  assert.equal(out.tasks[0].retries, 1); assert.equal(out.stats.retries, 1);
  assert.ok(events.some((e) => e.t === "step" && /Trying that task again \(1\/1\)/.test(e.text)));
  assert.match(out.reply, /calm river poem/i);
});

test("retries stay bounded and fail with a failed state; allowance errors are not retried", async () => {
  let calls = 0;
  const alwaysDown = { async text() { calls++; throw Object.assign(new Error("temporary upstream busy"), { status: 503 }); }, async json() { throw new Error("no"); } };
  await assert.rejects(() => runWork({ message: "Write a poem about the smoke", deps: { ai: alwaysDown, aiLeft: () => 10, spend: () => {}, retryPauseMs: 0 }, policy: { taskRetries: 2, freeFirst: false } }), (e) => {
    assert.equal(e.status, 502); assert.equal(e.tasks[0].state, "failed"); assert.equal(e.tasks[0].status, "error");
    assert.equal(e.tasks[0].retries, 2); assert.equal(e.status, 502); return true;
  });
  assert.equal(calls, 3, "one attempt plus two bounded retries");
  let allowanceCalls = 0;
  const limited = { async text() { allowanceCalls++; throw Object.assign(new Error("You have used today's AI messages."), { status: 429, allowance: true }); }, async json() { throw new Error("no"); } };
  await assert.rejects(() => runWork({ message: "Write a poem about the market", deps: { ai: limited, aiLeft: () => 10, spend: () => {}, retryPauseMs: 0 }, policy: { taskRetries: 3, freeFirst: false } }), (e) => {
    assert.equal(e.status, 429); assert.equal(e.tasks[0].state, "failed"); assert.equal(e.tasks[0].retries, 0); return true;
  });
  assert.equal(allowanceCalls, 1);
});

test("cancellation marks tasks cancelled (never completed) when aborted before or during a run", async () => {
  const ai = { async text() { return { text: "should not complete" }; }, async json() { throw new Error("no"); } };
  const ac = new AbortController(); ac.abort();
  await assert.rejects(() => runWork({ message: "Write a poem about the rain", deps: { ai, aiLeft: () => 10, spend: () => {}, retryPauseMs: 0 }, policy: { freeFirst: false }, signal: ac.signal }), (e) => {
    assert.equal(e.status, 499); assert.equal(e.tasks[0].state, "cancelled"); assert.equal(e.tasks[0].cancelled, true); assert.equal(e.tasks[0].status, "error"); return true;
  });
  // abort while the AI call is in flight
  const ac2 = new AbortController();
  const mid = { async text() { ac2.abort(); return { text: "late answer" }; }, async json() { throw new Error("no"); } };
  await assert.rejects(() => runWork({ message: "Write a poem about the sun", deps: { ai: mid, aiLeft: () => 10, spend: () => {}, retryPauseMs: 0 }, policy: { freeFirst: false }, signal: ac2.signal }), (e) => {
    assert.equal(e.status, 499); assert.equal(e.tasks[0].state, "cancelled"); assert.ok(!/late answer/.test(e.tasks[0].output || "")); return true;
  });
});

test("client Work cards understand explicit states and chat wiring carries state through", () => {
  const cards = readFileSync(new URL("../public/js/work/cards.js", import.meta.url), "utf8");
  for (const s of ["pending", "planning", "running", "waiting", "validating", "completed", "failed", "cancelled"]) assert.ok(cards.includes(`${s}:`), `state label: ${s}`);
  const chat = readFileSync(new URL("../public/js/views/chat.js", import.meta.url), "utf8");
  assert.match(chat, /state: t\.state \|\| "waiting"/);
  assert.match(chat, /state: "cancelled"/);
});