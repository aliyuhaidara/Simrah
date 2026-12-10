import { config } from "./config.js";
import { db, parse } from "./db.js";
import { priceOf } from "./cost.js";
import { getUsdNgn } from "./settings.js";
import { cancelAllLessonJobs, cancelJob, pauseJob, prioritiseJob, resumeJob } from "./pipeline.js";
export { cancelAllLessonJobs };

/*
 * v1.21 What the AI is building: every background job (course builds, school courses, lesson upgrades and rebuilds,
 * past questions) with who it is for, how far it has got, the lessons it has written and what it has cost so far.
 * An administrator can select jobs and pause, resume, cancel or move them to the front of the queue.
 */

export const KIND_LABEL = {
  build: "Course build", include: "Set-aside section", rebuild: "Lesson rebuild", upgrade: "Lesson upgrade", past: "Past questions", syllabus: "School course",
};
const ACTIVE = ["running", "queued", "paused"];

const costOf = (rows) => {
  let usd = 0;
  for (const r of rows) { const p = priceOf(r.model) || priceOf(config.ai.model); if (p) usd += (r.input * p[0] + r.output * p[1]) / 1e6; }
  return Math.round(usd * getUsdNgn());
};

function describe(j) {
  const stats = parse(j.stats, null);
  // AI calls for this learner since the job started (a learner rarely has two jobs at once, so this is a fair guide).
  const until = ACTIVE.includes(j.status) ? new Date().toISOString() : j.updated_at;
  const usage = db.all("SELECT model, COUNT(*) AS calls, COALESCE(SUM(input_tokens),0) AS input, COALESCE(SUM(output_tokens),0) AS output, SUM(CASE WHEN ok=0 THEN 1 ELSE 0 END) AS failed FROM ai_usage WHERE user_id=? AND created_at>=? AND created_at<=? GROUP BY model", j.user_id, j.created_at, until);
  const lessons = j.pack_id ? db.all("SELECT title, engine FROM topics WHERE pack_id=? AND skipped=0 AND created_at>=? ORDER BY created_at DESC LIMIT 4", j.pack_id, j.created_at) : [];
  return {
    id: j.id, kind: j.kind, label: KIND_LABEL[j.kind] || j.kind, status: j.status, progress: j.progress, message: j.message || "",
    done: stats?.done ?? null, total: stats?.total ?? null, attempts: j.attempts, priority: j.priority || 0, pausedByAdmin: !!j.paused_by,
    startedAt: j.created_at, updatedAt: j.updated_at,
    course: j.title ? { id: j.pack_id, title: j.title, kind: j.pack_kind || "" } : null,
    learner: j.user_id ? { id: j.user_id, name: j.name || "", email: j.email || "" } : null,
    ai: { calls: usage.reduce((n, r) => n + r.calls, 0), failed: usage.reduce((n, r) => n + (r.failed || 0), 0), tokens: usage.reduce((n, r) => n + r.input + r.output, 0), ngn: costOf(usage) },
    latest: lessons.map((t) => ({ title: t.title, ai: t.engine === "ai" })),
  };
}

const SELECT = "SELECT j.*, p.title, p.kind AS pack_kind, u.name, u.email FROM jobs j LEFT JOIN packs p ON p.id=j.pack_id LEFT JOIN users u ON u.id=j.user_id";

export function listBuilds() {
  const active = db.all(`${SELECT} WHERE j.status IN ('running','queued','paused') ORDER BY CASE j.status WHEN 'running' THEN 0 WHEN 'queued' THEN 1 ELSE 2 END, COALESCE(j.priority,0) DESC, j.created_at LIMIT 200`).map(describe);
  const recent = db.all(`${SELECT} WHERE j.status NOT IN ('running','queued','paused') AND j.updated_at>=? ORDER BY j.updated_at DESC LIMIT 40`, new Date(Date.now() - 3 * 86_400_000).toISOString()).map(describe);
  // The latest AI requests of any kind, so the administrator sees what the AI is doing right now, not only builds.
  const calls = db.all("SELECT a.purpose, a.model, a.input_tokens AS input, a.output_tokens AS output, a.ok, a.error, a.created_at, u.name FROM ai_usage a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 25")
    .map((c) => ({ purpose: c.purpose, model: c.model, tokens: c.input + c.output, ok: !!c.ok, error: c.error ? String(c.error).slice(0, 160) : "", at: c.created_at, who: c.name || "" }));
  const count = (s) => active.filter((j) => j.status === s).length;
  return { active, recent, calls, counts: { running: count("running"), queued: count("queued"), paused: count("paused") }, paused: !!queuePaused() };
}

export const getBuild = (id) => { const j = db.get(`${SELECT} WHERE j.id=?`, id); return j ? describe(j) : null; };

/** Applies one action to the chosen jobs. Returns how many it changed. */
export function actOnBuilds(ids, action, admin) {
  const list = [...new Set((Array.isArray(ids) ? ids : [ids]).map(String))].slice(0, 200);
  const fn = { pause: (id) => pauseJob(id, admin?.id || "admin"), resume: resumeJob, cancel: cancelJob, first: prioritiseJob }[action];
  if (!fn) throw Object.assign(new Error("Choose pause, resume, cancel or run first."), { status: 400 });
  let changed = 0;
  for (const id of list) if (fn(id)) changed++;
  return changed;
}

/** Pause everything: every waiting and running job, for example while the AI provider is having trouble. */
export function pauseAll(admin) {
  const ids = db.all("SELECT id FROM jobs WHERE status IN ('queued','running')").map((r) => r.id);
  return actOnBuilds(ids, "pause", admin);
}
export function resumeAll() {
  const ids = db.all("SELECT id FROM jobs WHERE status='paused' ORDER BY created_at").map((r) => r.id);
  return actOnBuilds(ids, "resume");
}
const queuePaused = () => db.get("SELECT 1 FROM jobs WHERE status='paused' LIMIT 1");
