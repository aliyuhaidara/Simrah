// v2.18 Lesson upgrade check: evidence, in numbers an administrator can read, that each exam's lessons are written once.
import { db, parse } from "../db.js";
import { shadowPacks } from "../pipeline.js";

const today = () => new Date().toISOString().slice(0, 10);

export function lessonUpgradeReport() {
  const shadows = shadowPacks(), shadowIds = new Set(shadows.map((s) => s.id));
  const sys = db.all("SELECT id, title, syllabus FROM packs WHERE user_id='system'");
  const meta = new Map(sys.map((p) => [p.id, { title: p.title, sy: parse(p.syllabus, null) || {} }]));
  const count = (sql, ...a) => Number(db.get(sql, ...a)?.n || 0);
  const lessons = {
    total: count("SELECT COUNT(*) n FROM topics t JOIN packs p ON p.id=t.pack_id WHERE p.user_id='system' AND t.skipped=0"),
    written: count("SELECT COUNT(*) n FROM topics t JOIN packs p ON p.id=t.pack_id WHERE p.user_id='system' AND t.skipped=0 AND t.engine='ai' AND t.ai_pending=0"),
    waiting: count("SELECT COUNT(*) n FROM topics t JOIN packs p ON p.id=t.pack_id WHERE p.user_id='system' AND t.skipped=0 AND t.ai_pending=1"),
  };
  let sharedLessons = 0, shadowWaiting = 0;
  if (shadowIds.size) {
    const q = [...shadowIds].map(() => "?").join(",");
    sharedLessons = count(`SELECT COUNT(*) n FROM topics WHERE pack_id IN (${q}) AND skipped=0 AND engine='ai' AND ai_pending=0`, ...shadowIds);
    shadowWaiting = count(`SELECT COUNT(*) n FROM topics WHERE pack_id IN (${q}) AND skipped=0 AND ai_pending=1`, ...shadowIds);
  }
  const jobs = {
    active: count("SELECT COUNT(*) n FROM jobs WHERE kind='upgrade' AND status IN ('queued','running')"),
    doneToday: count("SELECT COUNT(*) n FROM jobs WHERE kind='upgrade' AND status='done' AND updated_at>=?", today()),
    heldAsShared: count("SELECT COUNT(*) n FROM jobs WHERE kind='upgrade' AND status='cancelled' AND message LIKE 'Not needed:%'"),
  };
  const calls = db.all("SELECT purpose, COUNT(*) n FROM ai_usage WHERE created_at>=? GROUP BY purpose ORDER BY n DESC LIMIT 6", today()).map((r) => ({ purpose: r.purpose, calls: Number(r.n) }));
  // Proof by example: the same topic in the master course and in each repeat, compared word for word.
  const samples = [];
  const byMaster = new Map();
  for (const s of shadows) (byMaster.get(s.master) || byMaster.set(s.master, []).get(s.master)).push(s.id);
  for (const [master, repeats] of byMaster) {
    if (samples.length >= 8) break;
    const m = meta.get(master); if (!m) continue;
    const topic = db.get("SELECT id, title, explanation FROM topics WHERE pack_id=? AND skipped=0 AND engine='ai' AND ai_pending=0 ORDER BY ord LIMIT 1", master);
    if (!topic) continue;
    const rows = repeats.map((id) => {
      const r = db.get("SELECT explanation, engine, ai_pending FROM topics WHERE pack_id=? AND lower(title)=lower(?) AND skipped=0", id, topic.title);
      const info = meta.get(id)?.sy || {};
      return { course: meta.get(id)?.title || id, track: info.track, cls: info.cls || "", state: !r ? "no matching topic" : r.explanation === topic.explanation ? "identical lesson" : r.ai_pending ? "waiting for copy" : "different text" };
    });
    samples.push({ subject: m.sy.subject || m.title, topic: topic.title, master: m.title, repeats: rows });
  }
  // Any subject and topic still written separately in two or more courses that are not repeats of one another.
  const dup = db.all(`SELECT lower(t.title) title, p.syllabus FROM topics t JOIN packs p ON p.id=t.pack_id WHERE p.user_id='system' AND t.skipped=0 AND t.engine='ai' AND t.ai_pending=0`)
    .filter((r) => true).reduce((m, r) => { const sy = parse(r.syllabus, null) || {}; if (!sy.subject) return m; const k = `${sy.subject}|${r.title}`; (m[k] ||= new Set()).add(sy.track || "x"); return m; }, {});
  const separately = Object.entries(dup).filter(([, v]) => v.size > 1 && [...v].filter((t) => !["neco", "class"].includes(t)).length > 1).length;
  return { shadowCourses: shadows.length, lessons, sharedLessons, shadowWaiting, jobs, aiCallsToday: calls, samples, separatelyWritten: separately };
}

export function registerLessonReport(router, { requireAdmin }) {
  router.get("/api/admin/lesson-upgrade-check", (ctx) => { requireAdmin(ctx); return lessonUpgradeReport(); });
}
