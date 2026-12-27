import { db, memberId, parse } from "./db.js";
import { learnerType } from "./engine/profile.js";
import { DEEN_HISTORY } from "./deen.js";
import { LAW_HISTORY } from "./law.js";
import { serviceById } from "./data/promotion.js";

/**
 * v1.33 who is behind each number. Every count an administrator sees on a module (My Deen, Deen Academy, the
 * school hub, promotion prep, Simrah Law…) can be opened to the learners behind it: their name, email, phone, when
 * they joined the app, when they started on that part, when they were last seen, and a short line about what they did.
 *
 * Each list is SQL returning rows of { user_id, at, detail }, one row per learner. The counts on the "Who uses what"
 * page are the lengths of these same lists, so the number and the names always agree.
 * Moods from the daily check-in are private and are never listed here.
 */
const DAY = 86_400_000;
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * DAY).toISOString().slice(0, 10);
const isoAgo = (ms) => new Date(Date.now() - ms).toISOString();
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
// The learner's own JSON columns, read safely: an old or broken value gives null instead of an error.
const jx = (col, path) => `(CASE WHEN json_valid(u.${col}) THEN json_extract(u.${col}, '${path}') END)`;
const talks = (pack) => ({ sql: "SELECT user_id, MAX(created_at) AS at, COUNT(*) AS n FROM tutor_messages WHERE pack_id=? AND role='user' GROUP BY user_id", args: () => [pack], detail: (r) => plural(r.n, "question") });

export const GROUPS = [
  ["everyone", "Everyone"],
  ["deen", "My Deen"],
  ["study", "Study"],
  ["exams", "Exams"],
  ["work", "Work and life"],
  ["together", "Together"],
];

export const WHO = {
  /* ---------- everyone ---------- */
  learners: { group: "everyone", title: "Everyone who signed up", note: "Every account, newest first.", atLabel: "Joined",
    sql: "SELECT id AS user_id, created_at AS at FROM users" },
  online: { group: "everyone", title: "Online now", note: "Active in the last 5 minutes.", atLabel: "Seen",
    sql: "SELECT id AS user_id, last_seen AS at FROM users WHERE last_seen>=?", args: () => [isoAgo(5 * 60_000)] },
  studiedToday: { group: "everyone", title: "Studied today", note: "Did something that counts as study today.", atLabel: "Last",
    sql: "SELECT user_id, MAX(created_at) AS at, COUNT(*) AS n FROM xp_events WHERE day=? GROUP BY user_id", args: () => [today()], detail: (r) => plural(r.n, "thing") + " done" },
  studiedWeek: { group: "everyone", title: "Studied this week", note: "Did something that counts as study in the last 7 days.", atLabel: "Last",
    sql: "SELECT user_id, MAX(created_at) AS at, COUNT(DISTINCT day) AS n FROM xp_events WHERE day>=? GROUP BY user_id", args: () => [daysAgo(6)], detail: (r) => `on ${plural(r.n, "day")}` },
  newWeek: { group: "everyone", title: "New this week", note: "Signed up in the last 7 days.", atLabel: "Joined",
    sql: "SELECT id AS user_id, created_at AS at FROM users WHERE created_at>=?", args: () => [isoAgo(7 * DAY)] },
  paid: { group: "everyone", title: "On a paid plan", note: "Their plan is still running.", atLabel: "Until",
    sql: "SELECT id AS user_id, plan_until AS at, plan FROM users WHERE plan IS NOT NULL AND plan<>'free' AND plan_until>?", args: () => [new Date().toISOString()], detail: (r) => `Plan: ${r.plan}` },
  push: { group: "everyone", title: "Notifications on a phone", note: "Allowed notifications on at least one phone or computer.", atLabel: "Since",
    sql: "SELECT user_id, MIN(created_at) AS at, COUNT(*) AS n FROM push_subs GROUP BY user_id", detail: (r) => plural(r.n, "device") },

  /* ---------- My Deen ---------- */
  deenSetUp: { group: "deen", title: "Set up My Deen", note: "Chose their town and settings for prayer times.", atLabel: "Set up",
    sql: `SELECT u.id AS user_id, ${jx("deen", "$.setupAt")} AS at FROM users u WHERE u.deen LIKE '%"setupAt"%'` },
  deenActive: { group: "deen", title: "Active in My Deen this week", note: "Ticked a prayer, azkar or something else in the last 7 days.", atLabel: "Last",
    sql: "SELECT user_id, MAX(updated_at) AS at, COUNT(*) AS n FROM deen_days WHERE day>=? GROUP BY user_id", args: () => [daysAgo(7)], detail: (r) => `on ${plural(r.n, "day")}` },
  deenAzkar: { group: "deen", title: "Azkar today", note: "Ticked azkar today.", atLabel: "Last",
    sql: "SELECT user_id, updated_at AS at FROM deen_days WHERE day=? AND data LIKE '%\"azkar\"%'", args: () => [today()] },
  deenSent: { group: "deen", title: "Reminders sent today", note: "Learners who were sent a My Deen reminder today (the number on the tile counts each reminder).", atLabel: "Last",
    sql: "SELECT user_id, MAX(sent_at) AS at, COUNT(*) AS n, GROUP_CONCAT(kind, ', ') AS kinds FROM deen_sent WHERE day=? GROUP BY user_id", args: () => [today()], detail: (r) => `${plural(r.n, "reminder")}: ${r.kinds}` },
  deenReminders: { group: "deen", title: "On My Deen reminders", note: "Use My Deen with notifications on a phone.", atLabel: "Since",
    sql: "SELECT u.id AS user_id, MIN(s.created_at) AS at, COUNT(*) AS n FROM users u JOIN push_subs s ON s.user_id=u.id WHERE u.deen IS NOT NULL GROUP BY u.id", detail: (r) => plural(r.n, "device") },
  deenQuestions: { group: "deen", title: "Asked about Islam", note: "Asked Simrah questions in My Deen (the tile counts the questions).", atLabel: "Last", ...talks(DEEN_HISTORY) },
  deenNotes: { group: "deen", title: "Hadith notes today", note: "Simrah wrote them a hadith note in the last 24 hours.", atLabel: "Written",
    sql: "SELECT user_id, created_at AS at FROM deen_notes WHERE created_at>=?", args: () => [isoAgo(DAY)] },
  deenKahf: { group: "deen", title: "Al-Kahf this week", note: "Confirmed reading al-Kahf in the last 7 days.", atLabel: "Last",
    sql: "SELECT user_id, MAX(updated_at) AS at FROM deen_days WHERE day>=? AND data LIKE '%\"kahf\"%' GROUP BY user_id", args: () => [daysAgo(7)] },
  deenSchool: { group: "deen", title: "Learning in Deen Academy", note: "Have finished at least one lesson of Deen Academy's courses.", atLabel: "Joined app",
    sql: `SELECT u.id AS user_id, u.created_at AS at, (SELECT COUNT(*) FROM json_each(${jx("deen", "$.learned")})) AS n FROM users u WHERE u.deen LIKE '%"learned"%'`, detail: (r) => `${plural(r.n || 0, "lesson")} done` },
  deenEnrolled: { group: "deen", title: "Enrolled Deen Academy students", note: "Enrolled in Deen Academy.", atLabel: "Enrolled",
    sql: `SELECT u.id AS user_id, ${jx("deen", "$.enrol.at")} AS at, ${jx("deen", "$.enrol.no")} AS no, ${jx("deen", "$.enrol.paths")} AS paths FROM users u WHERE u.deen LIKE '%"enrol":{"at"%'`,
    detail: (r) => [r.no, (parse(r.paths, []) || []).join(", ")].filter(Boolean).join(" · ") },
  deenCircles: { group: "deen", title: "In a Nikah or Usrah circle", note: "Members of a Nikah (couples) or Usrah (family) circle. The tile counts the circles.", atLabel: "Joined",
    sql: "SELECT m.user_id, MIN(m.joined_at) AS at, GROUP_CONCAT((CASE g.kind WHEN 'couple' THEN 'Nikah' ELSE 'Usrah' END) || ': ' || g.name || ' (' || m.role || ')', '; ') AS circles FROM usrah_members m JOIN usrah_groups g ON g.id=m.group_id GROUP BY m.user_id",
    detail: (r) => r.circles },
  deenLibrary: { group: "deen", title: "Read in the Knowledge Library", note: "Finished at least one Knowledge Library lesson.", atLabel: "Last",
    sql: "SELECT user_id, MAX(at) AS at, COUNT(*) AS n FROM deen_knowledge_done GROUP BY user_id", detail: (r) => `${plural(r.n, "lesson")} read` },
  islamicBooks: { group: "deen", title: "Reading Islamic books", note: "Added an Islamic book from the Library.", atLabel: "Added",
    sql: "SELECT a.user_id, MAX(a.created_at) AS at, GROUP_CONCAT(c.title, '; ') AS titles FROM catalogue_adds a JOIN catalogue c ON c.id=a.catalogue_id WHERE c.kind='islamic' GROUP BY a.user_id", detail: (r) => r.titles },

  /* ---------- study ---------- */
  courses: { group: "study", title: "Made or added a course", note: "Have at least one course of their own.", atLabel: "Latest",
    sql: "SELECT user_id, MAX(created_at) AS at, COUNT(*) AS n FROM packs WHERE user_id<>'system' GROUP BY user_id", detail: (r) => plural(r.n, "course") },
  school: { group: "study", title: "Secondary school hub", note: "Added a school subject (class, BECE, WAEC, NECO or JAMB).", atLabel: "Latest",
    sql: "SELECT user_id, MAX(created_at) AS at, COUNT(*) AS n, GROUP_CONCAT(title, '; ') AS titles FROM packs WHERE syllabus IS NOT NULL AND syllabus NOT LIKE '%\"track\":\"promo\"%' AND user_id<>'system' GROUP BY user_id", detail: (r) => r.titles },
  quickSolve: { group: "study", title: "Quick Solve", note: "Solved at least one question.", atLabel: "Last",
    sql: "SELECT user_id, MAX(created_at) AS at, COUNT(*) AS n FROM solves GROUP BY user_id", detail: (r) => plural(r.n, "question") },
  tutor: { group: "study", title: "Course tutor", note: "Asked the tutor about one of their courses.", atLabel: "Last",
    sql: "SELECT user_id, MAX(created_at) AS at, COUNT(*) AS n FROM tutor_messages WHERE role='user' AND pack_id NOT LIKE '\\_%' ESCAPE '\\' GROUP BY user_id", detail: (r) => plural(r.n, "question") },
  chat: { group: "study", title: "Chats with Simrah", note: "Talked to Simrah in her chat.", atLabel: "Last", ...talks("_assistant") },
  askNotes: { group: "study", title: "Ask my notes", note: "Asked a question of their own notes.", atLabel: "Last", ...talks("_notes") },
  focus: { group: "study", title: "Focus sessions", note: "Finished at least one focus session.", atLabel: "Last",
    sql: "SELECT user_id, MAX(created_at) AS at, COUNT(*) AS n, SUM(minutes) AS m FROM focus_sessions GROUP BY user_id", detail: (r) => `${plural(r.n, "session")}, ${r.m} minutes` },
  mistakes: { group: "study", title: "Why did I get it wrong?", note: "Had Simrah explain a mistake.", atLabel: "Last",
    sql: "SELECT user_id, MAX(created_at) AS at, COUNT(*) AS n FROM mistake_notes GROUP BY user_id", detail: (r) => plural(r.n, "explanation") },
  knowMe: { group: "study", title: "Get to know me", note: "Answered Simrah's Get to know me questions.", atLabel: "Updated",
    sql: `SELECT u.id AS user_id, ${jx("knowme", "$.updatedAt")} AS at FROM users u WHERE u.knowme IS NOT NULL AND u.knowme<>''` },

  /* ---------- exams ---------- */
  examKit: { group: "exams", title: "Exam Day Kit", note: "Have an exam date ahead (the kit counts down to it), or told Simrah how an exam went.", atLabel: "Exam",
    sql: `SELECT u.id AS user_id, MIN(COALESCE(NULLIF(x.d, ''), '9999')) AS at, MAX(s.key IS NOT NULL) AS told FROM users u
      LEFT JOIN (SELECT id AS uid, exam_date AS d FROM users WHERE exam_date>=? UNION ALL SELECT user_id, exam_date FROM packs WHERE exam_date>=? AND user_id<>'system') x ON x.uid=u.id
      LEFT JOIN settings s ON s.key='examReflect:' || u.id
      WHERE x.uid IS NOT NULL OR s.key IS NOT NULL GROUP BY u.id`,
    args: () => [today(), today()], fix: (r) => ({ ...r, at: r.at === "9999" ? null : r.at }), detail: (r) => (r.told ? "Told Simrah how it went" : "") },
  marking: { group: "exams", title: "Examiner marking", note: "Had a written answer marked.", atLabel: "Last",
    sql: "SELECT user_id, MAX(created_at) AS at, COUNT(*) AS n FROM markings GROUP BY user_id", detail: (r) => plural(r.n, "answer") + " marked" },
  viva: { group: "exams", title: "Oral exams", note: "Started at least one oral exam.", atLabel: "Last",
    sql: "SELECT user_id, MAX(created_at) AS at, COUNT(*) AS n FROM viva_sessions GROUP BY user_id", detail: (r) => plural(r.n, "oral exam") },
  mocks: { group: "exams", title: "Mock exams", note: "Sat a timed mock exam on a course.", atLabel: "Last",
    sql: "SELECT user_id, MAX(started_at) AS at, COUNT(*) AS n FROM quiz_sessions WHERE mode='exam' GROUP BY user_id", detail: (r) => plural(r.n, "mock") },
  promotion: { group: "exams", title: "Promotion exam prep", note: "Set up promotion exam prep or added a promotion paper.", atLabel: "Latest",
    sql: `SELECT u.id AS user_id, (SELECT MAX(created_at) FROM packs p WHERE p.user_id=u.id AND p.syllabus LIKE '%"track":"promo"%') AS at,
      (SELECT COUNT(*) FROM packs p WHERE p.user_id=u.id AND p.syllabus LIKE '%"track":"promo"%') AS n,
      (SELECT COUNT(*) FROM promo_mocks m WHERE m.user_id=u.id) AS mocks, ${jx("profile", "$.promotion.service")} AS service
      FROM users u WHERE u.profile LIKE '%"promotion":{%' OR EXISTS (SELECT 1 FROM packs p WHERE p.user_id=u.id AND p.syllabus LIKE '%"track":"promo"%')`,
    detail: (r) => [serviceById(r.service)?.name || "", plural(r.n, "paper"), r.mocks ? plural(r.mocks, "CBT mock") : ""].filter(Boolean).join(" · ") },
  certificates: { group: "exams", title: "Earned a certificate", note: "Hold a certificate that has not been withdrawn.", atLabel: "Latest",
    sql: "SELECT user_id, MAX(issued_at) AS at, GROUP_CONCAT(title, '; ') AS titles FROM certificates WHERE revoked=0 GROUP BY user_id", detail: (r) => r.titles },

  /* ---------- work and life ---------- */
  law: { group: "work", title: "Simrah Law", note: "Asked Simrah Law a question.", atLabel: "Last", ...talks(LAW_HISTORY) },
  helpers: { group: "work", title: "Simrah Helpers", note: "Used one of Simrah's helpers.", atLabel: "Last",
    sql: "SELECT user_id, MAX(created_at) AS at, COUNT(*) AS n FROM ai_usage WHERE purpose='helper' AND user_id IS NOT NULL GROUP BY user_id", detail: (r) => plural(r.n, "use") },
  career: { group: "work", title: "CV and career kit", note: "Started a CV or career kit.", atLabel: "Joined app",
    sql: "SELECT u.id AS user_id, u.created_at AS at FROM users u WHERE u.career IS NOT NULL AND u.career NOT IN ('', '{}')" },
  future: { group: "work", title: "Future-ready", note: "Opened “Is my job AI-proof?” or the future skills.", atLabel: "Plan from",
    sql: `SELECT u.id AS user_id, ${jx("future", "$.planStarted")} AS at, (SELECT COUNT(*) FROM future_progress f WHERE f.user_id=u.id) AS n FROM users u WHERE u.future IS NOT NULL AND u.future NOT IN ('', '{}')`,
    detail: (r) => (r.n ? `${plural(r.n, "step")} done` : "") },
  whatsapp: { group: "work", title: "Simrah on WhatsApp", note: "Connected a WhatsApp number.", atLabel: "Joined app",
    sql: "SELECT u.id AS user_id, u.created_at AS at, u.wa_phone AS wa FROM users u WHERE u.wa_phone IS NOT NULL AND u.wa_phone<>''", detail: (r) => `WhatsApp ${r.wa}` },
  parents: { group: "work", title: "Weekly parent report", note: "Added a parent or guardian.", atLabel: "Joined app",
    sql: `SELECT u.id AS user_id, u.created_at AS at, ${jx("parent", "$.name")} AS pn, ${jx("parent", "$.on")} AS pon FROM users u WHERE u.parent IS NOT NULL AND u.parent<>''`,
    detail: (r) => `Parent: ${r.pn || "—"}${r.pon === 0 ? " (reports off)" : ""}` },

  /* ---------- together ---------- */
  circles: { group: "together", title: "Study Circles", note: "Joined Study Circles.", atLabel: "Joined",
    sql: `SELECT u.id AS user_id, ${jx("circles", "$.joinedAt")} AS at FROM users u WHERE u.circles LIKE '%"on":true%'` },
  challenges: { group: "together", title: "Quiz challenges", note: "Sent a quiz challenge to friends.", atLabel: "Last",
    sql: "SELECT user_id, MAX(created_at) AS at, COUNT(*) AS n, SUM(plays) AS p FROM challenges GROUP BY user_id", detail: (r) => `${plural(r.n, "challenge")}, played ${plural(r.p || 0, "time")}` },
  invited: { group: "together", title: "Joined from a friend's invitation", note: "Signed up with another learner's invitation link.", atLabel: "Joined",
    sql: "SELECT u.id AS user_id, u.created_at AS at, r.name AS by FROM users u LEFT JOIN users r ON r.id=u.referred_by WHERE u.referred_by IS NOT NULL AND u.referred_by<>''", detail: (r) => (r.by ? `Invited by ${r.by}` : "") },
};

function rowsFor(key) {
  const w = WHO[key];
  try {
    return db.all(w.sql, ...(w.args ? w.args() : [])).map((r) => (w.fix ? w.fix(r) : r));
  } catch (e) {
    console.error(`who ${key}:`, e.message);
    return [];
  }
}

const TYPE = { secondary: "Secondary", university: "University", tertiary: "Poly / college", professional: "Professional", both: "Work + study" };

/** The learners behind one number, newest first, with what an administrator needs to reach them. */
export function whoList(key) {
  const w = WHO[key];
  if (!w) return null;
  const rows = rowsFor(key);
  const ids = [...new Set(rows.map((r) => r.user_id).filter(Boolean))];
  const users = new Map();
  for (let i = 0; i < ids.length; i += 500) {
    const part = ids.slice(i, i + 500);
    for (const u of db.all(`SELECT id, name, email, role, suspended, created_at, last_seen, profile, wa_phone, member_no FROM users WHERE id IN (${part.map(() => "?").join(",")})`, ...part)) users.set(u.id, u);
  }
  const seen = new Set();
  const learners = [];
  for (const r of rows) {
    const u = users.get(r.user_id);
    if (!u || seen.has(u.id)) continue;
    seen.add(u.id);
    const p = parse(u.profile, {}) || {};
    learners.push({
      id: u.id, userId: memberId(u.member_no), name: u.name, email: u.email, phone: p.phone || u.wa_phone || "", admin: u.role === "admin", paused: !!u.suspended,
      type: TYPE[learnerType(p)] || "", joined: u.created_at, lastSeen: u.last_seen || null,
      at: r.at || null, detail: (w.detail && w.detail(r)) || "",
    });
  }
  learners.sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")) || a.name.localeCompare(b.name));
  return { key, title: w.title, note: w.note, atLabel: w.atLabel || "When", count: learners.length, learners };
}

/** Every list with its number, grouped, for the "Who uses what" page (or only the lists named, for a module's page). */
export function whoOverview(only = null) {
  return {
    groups: GROUPS.map(([id, name]) => ({
      id, name,
      lists: Object.entries(WHO).filter(([key, w]) => w.group === id && (!only || only.includes(key))).map(([key, w]) => ({ key, title: w.title, note: w.note, count: new Set(rowsFor(key).map((r) => r.user_id)).size })),
    })),
  };
}

/** Everything one learner is registered on, for their own admin page. */
export function whoForLearner(userId) {
  const out = [];
  for (const [key, w] of Object.entries(WHO)) {
    if (["learners", "online", "newWeek", "studiedToday", "studiedWeek"].includes(key)) continue;
    const r = rowsFor(key).find((x) => x.user_id === userId);
    if (r) out.push({ key, title: w.title, at: r.at || null, detail: (w.detail && w.detail(r)) || "" });
  }
  return out;
}
