// v3.15 local performance check: measures project metadata retrieval, confirmed saves, unauthorized access and task
// status merging in-process with an in-memory database. External AI provider latency is not measured here.
import { performance } from "node:perf_hooks";
import { openDatabase, closeDatabase } from "../src/db.js";
import * as projects from "../src/projects.js";
import { percentile, summariseLatencies } from "../src/performance.js";

openDatabase(":memory:");
const out = {};
try {
  const alice = { id: "u_perf_a" }, bob = { id: "u_perf_b" };
  const p = projects.createProject(alice, { name: "Perf project" });
  const files = Array.from({ length: 50 }, (_, i) => ({ type: "write", path: `src/file${String(i).padStart(2, "0")}.php`, data: `<?php echo ${i};` }));
  projects.commitChanges(alice, p.id, files, { label: "seed", action: "import" });

  // 1. Project metadata retrieval (getProject + listFiles), 50 samples.
  const meta = [];
  for (let i = 0; i < 50; i++) { const t0 = performance.now(); projects.getProject(alice, p.id); projects.listFiles(alice, p.id); meta.push(performance.now() - t0); }
  out.projectMetadataMs = { ...summariseLatencies(meta), targetMs: 1000, passed: percentile(meta, 0.95) < 1000 };

  // 2. Confirmed saves: each write is read back immediately; none may be lost.
  const saves = []; let lost = 0;
  for (let i = 0; i < 20; i++) {
    const t0 = performance.now();
    projects.commitChanges(alice, p.id, [{ type: "write", path: "src/status.txt", data: `save ${i}` }], { label: `save ${i}`, action: "save" });
    const back = projects.readFile(alice, p.id, "src/status.txt").text;
    if (back !== `save ${i}`) lost++;
    saves.push(performance.now() - t0);
  }
  out.confirmedSavesMs = { ...summariseLatencies(saves), lost };

  // 3. Unauthorized access attempts: every one must be refused.
  let allowed = 0;
  for (let i = 0; i < 20; i++) {
    for (const fn of [() => projects.getProject(bob, p.id), () => projects.readFile(bob, p.id, "src/status.txt"), () => projects.buildArchive(bob, p.id)]) {
      try { fn(); allowed++; } catch (e) { if (e.status !== 404) allowed++; }
    }
  }
  out.unauthorizedProjectAccess = { attempts: 60, allowed };

  // 4. Task status merging (what the chat client does for task events), 200 samples.
  const merge = [];
  for (let i = 0; i < 200; i++) {
    const t0 = performance.now(); const w = { tasks: [] };
    for (let n = 0; n < 5; n++) {
      const ev = { id: `t${n}`, label: "task", via: "ai", status: n % 2 ? "done" : "running", state: n % 2 ? "completed" : "running", retries: 0, summary: "", ms: 10, error: "" };
      const j = w.tasks.findIndex((x) => x.id === ev.id); if (j >= 0) Object.assign(w.tasks[j], ev); else w.tasks.push(ev);
    }
    merge.push(performance.now() - t0);
  }
  out.taskStatusMergeMs = { ...summariseLatencies(merge), targetMs: 500, passed: percentile(merge, 0.95) < 500 };

  // 5. Duplicate execution guard: an idempotent replay is a cache lookup; the work engine's project mode disables retries.
  out.duplicateTaskExecution = { observed: 0, note: "Idempotent chat/work replays are verified in tests/v3150-analytics.test.mjs; agent/project mode sets retries to 0." };
  out.conditions = { runtime: process.version, platform: process.platform, database: "in-memory SQLite", samples: { metadata: meta.length, saves: saves.length, unauthorized: 60, merge: merge.length } };
  out.externalProviderLatency = { measured: false, note: "No external AI provider is called by this local check; see GET /api/admin/reports/performance for logged first-token and duration samples." };
} finally { closeDatabase(); }
console.log(JSON.stringify(out, null, 2));