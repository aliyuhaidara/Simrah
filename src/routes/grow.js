import { randomBytes, randomUUID, createHash } from "node:crypto";
import { unlimited } from "../access.js";
import { aiEnabled, config } from "../config.js";
import { db, json, now, parse } from "../db.js";
import { HttpError, clientIp, readJson } from "../http.js";
import { featureOn, companyName } from "../control.js";
import { notifyUser } from "../inbox.js";
import { assertCanAsk } from "../plans.js";
import * as quota from "../quota.js";
import { complete } from "../engine/ai.js";
import { FULL, builtinStoryboard, mendBoard, writeStoryboard } from "../engine/storyboard.js";
import { curriculumTopic, lessonKey } from "../school.js";

/*
 * v1.7 route group: things that help learners revise fast and bring their friends.
 *   /api/topics/:id/storyboard   animated lessons ("Watch")
 *   /api/packs/:id/summary       the whole course on one page, plus an AI cram sheet (one call, kept)
 *   /api/referral                "Invite friends": a link per learner; both sides get an extra upload
 *   /api/challenge…              5-question challenges friends can play without an account
 */
const NEW_STORYBOARDS_PER_DAY = 15; // AI-written ones a learner can be first to open in a day (shared ones are free)
const REWARDS_PER_MONTH = 10; // invitations that earn the inviter a reward each month
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const code = (n) => Array.from(randomBytes(n), (b) => ALPHABET[b % ALPHABET.length]).join("");
const plain = (t) => String(t || "").replace(/\*\*|__|`/g, "").replace(/\s+/g, " ").trim(); // the challenge page shows plain text
const firstName = (name) => String(name || "").trim().split(/\s+/)[0] || "A friend";

const lessonOf = (t) => ({
  title: t.title, summary: t.summary, explanation: t.explanation, keyPoints: parse(t.key_points, []), terms: parse(t.terms, []),
  analogy: t.analogy, example: t.example, deep: parse(t.deep, null), bites: parse(t.bites, []),
});

/** The first tap-to-answer question of a lesson (for the check at the end of a storyboard, and challenges). */
function mcqs(where, ...args) {
  return db.all(`SELECT * FROM questions WHERE ${where} AND type='mcq' ORDER BY difficulty, created_at`, ...args)
    .map((q) => ({ ...q, options: parse(q.options, []) })).filter((q) => Array.isArray(q.options) && q.options.length >= 2 && Number.isInteger(Number(q.answer)));
}

// Storyboards being written right now, so two learners opening the same topic share one AI call.
const writing = new Map();

export function registerGrow(router, { requireUser, requireAdmin, ownTopic, ownPack, assertBudget, adminLog }) {
  const on = (key, user) => { if (!featureOn(key, user)) throw new HttpError(404, "That part of the app is switched off."); };

  /* ---------- animated lessons ---------- */

  /** The storyboard for a lesson: shared (school), written now by the AI (school, first time), or built from the lesson. */
  router.get("/api/topics/:id/storyboard", async (ctx) => {
    const user = requireUser(ctx);
    on("watch", user);
    const t = ownTopic(user, ctx.params.id);
    const pack = db.get("SELECT * FROM packs WHERE id=?", t.pack_id);
    const cur = curriculumTopic(pack, t);
    const question = mcqs("topic_id=?", t.id)[0] || null;
    if (!cur) {
      const board = builtinStoryboard(lessonOf(t), question);
      if (!board) throw new HttpError(409, "This lesson is too short to animate.");
      return { board, source: "lesson" };
    }
    const key = lessonKey(cur.subject.id, cur.t);
    let row = db.get("SELECT * FROM storyboards WHERE key=?", key);
    if (row?.hidden && user.role !== "admin") row = null;
    const stored = row ? mendBoard(parse(row.board, null)) : null;
    const shared = () => {
      db.run("UPDATE storyboards SET views=views+1 WHERE key=?", key);
      return { board: stored, source: "shared", hidden: !!row.hidden, admin: user.role === "admin" };
    };
    // v1.25.2 A shared board from before Watch covered the whole lesson is written again once (it stays in use until then).
    if (row && (stored?.full >= FULL || row.hidden)) return shared();
    // Hidden by an administrator: the free version from the lesson instead.
    const hidden = db.get("SELECT 1 FROM storyboards WHERE key=? AND hidden=1", key);
    // (An old short board is not used meanwhile: the free one made from the lesson covers all of it.)
    const fallback = () => ({ board: builtinStoryboard(lessonOf(t), question), source: "lesson", admin: user.role === "admin" });
    if (hidden || !aiEnabled() || t.engine !== "ai") return fallback();
    if (!unlimited(user)) {
      const today = db.get("SELECT COUNT(*) AS n FROM ai_usage WHERE user_id=? AND purpose='storyboard' AND created_at>=?", user.id, new Date(Date.now() - 86_400_000).toISOString()).n;
      if (today >= NEW_STORYBOARDS_PER_DAY) return fallback();
    }
    try { assertBudget(); } catch { return fallback(); }
    try {
      if (!writing.has(key)) writing.set(key, writeStoryboard(lessonOf(t), { subjectName: cur.subject.name, cls: cur.t.cls, userId: user.id }).finally(() => writing.delete(key)));
      const board = await writing.get(key);
      db.run("INSERT INTO storyboards (key, subject, title, board, created_at) VALUES (?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET board=excluded.board, title=excluded.title, created_at=excluded.created_at WHERE storyboards.hidden=0", key, cur.subject.id, board.title, json(board), now());
      return { board, source: "new", admin: user.role === "admin" };
    } catch {
      return fallback();
    }
  });

  /** Administrators: write a school storyboard again, hide it (learners get the free version), or show it again. */
  router.post("/api/admin/storyboards/:topicId", async (ctx) => {
    const admin = requireAdmin(ctx);
    const b = await readJson(ctx.req);
    const t = db.get("SELECT * FROM topics WHERE id=?", ctx.params.topicId);
    if (!t) throw new HttpError(404, "Lesson not found.");
    const cur = curriculumTopic(db.get("SELECT * FROM packs WHERE id=?", t.pack_id), t);
    if (!cur) throw new HttpError(400, "Only school lessons have shared storyboards.");
    const key = lessonKey(cur.subject.id, cur.t);
    if (b.action === "hide" || b.action === "show") {
      db.run("UPDATE storyboards SET hidden=? WHERE key=?", b.action === "hide" ? 1 : 0, key);
    } else if (b.action === "rewrite") {
      if (!aiEnabled()) throw new HttpError(400, "Switch the AI tutor on first.");
      assertBudget();
      const board = await writeStoryboard(lessonOf(t), { subjectName: cur.subject.name, cls: cur.t.cls, userId: admin.id }).catch((e) => { throw new HttpError(502, `The AI couldn't write it: ${e.message}`); });
      db.run("INSERT INTO storyboards (key, subject, title, board, created_at) VALUES (?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET board=excluded.board, title=excluded.title, hidden=0, created_at=excluded.created_at", key, cur.subject.id, board.title, json(board), now());
    } else throw new HttpError(400, "Choose rewrite, hide or show.");
    adminLog(admin, "storyboard-" + b.action, cur.subject.id, cur.t.t);
    return { ok: true };
  });

  /* ---------- course summary ---------- */

  const summaryKey = (pack) => (pack.catalogue_id ? `cat:${pack.catalogue_id}` : `pack:${pack.id}`);

  /** The whole course on one page, from the lessons themselves (instant, no AI), plus the cram sheet if one was made. */
  router.get("/api/packs/:id/summary", (ctx) => {
    const user = requireUser(ctx);
    on("summary", user);
    const pack = ownPack(user, ctx.params.id);
    const topics = db.all("SELECT id, title, summary, key_points, terms FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", pack.id);
    const cram = db.get("SELECT markdown, lessons, created_at FROM course_summaries WHERE key=?", summaryKey(pack));
    return {
      id: pack.id, title: pack.title, examDate: pack.exam_date || null, lessons: topics.length,
      minutes: Math.max(5, Math.round(topics.length * 1.5)),
      topics: topics.map((t) => ({ id: t.id, title: t.title, summary: t.summary || "", keyPoints: parse(t.key_points, []).slice(0, 4), terms: parse(t.terms, []).slice(0, 3) })),
      cram: cram ? { markdown: cram.markdown, at: cram.created_at, stale: cram.lessons !== topics.length } : null,
      canCram: aiEnabled() && topics.length > 0,
    };
  });

  /** One AI call: a one-page cram sheet of the whole course. Kept, and shared by everyone with the same catalogue course. */
  router.post("/api/packs/:id/summary/cram", async (ctx) => {
    const user = requireUser(ctx);
    on("summary", user);
    const pack = ownPack(user, ctx.params.id);
    const topics = db.all("SELECT title, summary, key_points, terms FROM topics WHERE pack_id=? AND skipped=0 ORDER BY ord", pack.id);
    if (!topics.length) throw new HttpError(409, "This course has no lessons yet.");
    const key = summaryKey(pack);
    const have = db.get("SELECT markdown, lessons, created_at FROM course_summaries WHERE key=?", key);
    if (have && have.lessons === topics.length) return { markdown: have.markdown, at: have.created_at };
    if (!aiEnabled()) throw new HttpError(400, "The cram sheet is written by the AI tutor, which isn't switched on.");
    assertCanAsk(user); // counts as one question to Simrah
    assertBudget();
    // The course as the lessons already have it, kept small: titles, one-line summaries, key points and key terms.
    let outline = "";
    for (const [i, t] of topics.entries()) {
      const terms = parse(t.terms, []).slice(0, 3).map((x) => `${x.term}: ${x.definition}`).join("; ");
      const block = `${i + 1}. ${t.title}\n${t.summary || ""}\n${parse(t.key_points, []).slice(0, 4).map((k) => `- ${k}`).join("\n")}${terms ? `\nTerms: ${terms}` : ""}\n`;
      if (outline.length + block.length > 24000) break;
      outline += block + "\n";
    }
    let markdown;
    try {
      markdown = await complete({
        system: "You are Simrah, a calm, sharp exam coach. A student has an exam very soon and needs the whole course on one page. Be accurate and faithful to the course outline; do not invent facts. Write in Markdown with short headings and bullets. No preamble.",
        messages: [{ role: "user", content: `Course: ${pack.title}\n\nCourse outline (lesson by lesson):\n${outline}\nWrite a one-page cram sheet with these sections:\n## The course in 5 sentences\n## Must-know ideas (the 10–15 most examinable points, one line each)\n## Key terms (term: one-line meaning)\n## Formulas, rules or lists to memorise (only if the course has them)\n## Likely exam questions (5, each with a one-line answer outline)\n## Last-minute plan (what to revise first if there is only one evening)\nAt most 900 words.` }],
        maxTokens: 3000, purpose: "summary", userId: user.id,
      });
    } catch (error) {
      throw new HttpError(502, "Simrah couldn't write the cram sheet just now. Please try again in a minute.", { detail: error.message });
    }
    quota.noteAsk(user.id);
    markdown = String(markdown).trim().slice(0, 12000);
    db.run("INSERT INTO course_summaries (key, markdown, lessons, created_at) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET markdown=excluded.markdown, lessons=excluded.lessons, created_at=excluded.created_at", key, markdown, topics.length, now());
    return { markdown, at: now() };
  });

  /* ---------- invite friends ---------- */

  function refCode(user) {
    const have = db.get("SELECT ref_code FROM users WHERE id=?", user.id)?.ref_code;
    if (have) return have;
    for (let i = 0; i < 5; i++) {
      const c = code(6);
      try { db.run("UPDATE users SET ref_code=? WHERE id=? AND ref_code IS NULL", c, user.id); } catch { continue; } // taken: try another
      return db.get("SELECT ref_code FROM users WHERE id=?", user.id).ref_code;
    }
    throw new HttpError(500, "Couldn't make an invitation code. Please try again.");
  }
  const origin = (ctx) => config.origin || `https://${ctx.req.headers.host || "localhost"}`;

  router.get("/api/referral", (ctx) => {
    const user = requireUser(ctx);
    on("invites", user);
    const c = refCode(user);
    const joined = db.get("SELECT COUNT(*) AS n FROM users WHERE referred_by=?", user.id).n;
    const studying = db.get("SELECT COUNT(*) AS n FROM users WHERE referred_by=? AND ref_rewarded=1", user.id).n;
    const link = `${origin(ctx)}/join?ref=${c}`;
    return {
      code: c, link, joined, studying, rewards: studying,
      message: `I'm studying with ${config.appName}: it turns your notes into simple lessons, quizzes and exam prep, and explains anything you're stuck on. Join with my link and we both get an extra course upload: ${link}`,
    };
  });

  /* ---------- quiz challenges ---------- */

  router.post("/api/topics/:id/challenge", (ctx) => {
    const user = requireUser(ctx);
    on("challenges", user);
    const t = ownTopic(user, ctx.params.id);
    let qs = mcqs("topic_id=?", t.id);
    if (qs.length < 5) qs = [...qs, ...mcqs("pack_id=? AND topic_id<>?", t.pack_id, t.id).sort(() => Math.random() - 0.5)];
    const seen = new Set();
    qs = qs.filter((q) => !seen.has(q.prompt) && seen.add(q.prompt)).slice(0, 5);
    if (qs.length < 3) throw new HttpError(409, "This lesson doesn't have enough quiz questions for a challenge yet.");
    // The same lesson challenged again this week: the same link, so friends compare like with like.
    const recent = db.get("SELECT id FROM challenges WHERE user_id=? AND topic_id=? AND created_at>=? ORDER BY created_at DESC", user.id, t.id, new Date(Date.now() - 7 * 86_400_000).toISOString());
    if (recent) return { id: recent.id, url: `${origin(ctx)}/c/${recent.id}` };
    const id = code(8);
    db.run("INSERT INTO challenges (id, user_id, topic_id, pack_id, title, questions, created_at) VALUES (?,?,?,?,?,?,?)", id, user.id, t.id, t.pack_id, t.title.slice(0, 120),
      json(qs.map((q) => ({ prompt: plain(q.prompt), options: q.options.map(plain), answer: Number(q.answer), why: plain(q.explanation) }))), now());
    return { id, url: `${origin(ctx)}/c/${id}` };
  });

  const challengeOf = (id) => {
    const c = db.get("SELECT c.*, u.name AS owner FROM challenges c LEFT JOIN users u ON u.id=c.user_id WHERE c.id=?", String(id).toUpperCase());
    if (!c) throw new HttpError(404, "This challenge link isn't valid any more.");
    return c;
  };

  /** Anyone can open a challenge (no account): the questions, without the answers. */
  router.get("/api/challenge/:id", (ctx) => {
    const c = challengeOf(ctx.params.id);
    const qs = parse(c.questions, []);
    const best = db.all("SELECT name, score FROM challenge_plays WHERE challenge_id=? ORDER BY score DESC, created_at LIMIT 5", c.id);
    return {
      id: c.id, title: c.title, from: firstName(c.owner), ownerScore: c.owner_score, total: qs.length, plays: c.plays,
      mine: !!ctx.user && ctx.user.id === c.user_id, signedIn: !!ctx.user,
      questions: qs.map((q) => ({ prompt: q.prompt, options: q.options })),
      best: best.map((b) => ({ name: firstName(b.name), score: b.score })),
      app: config.appName, company: companyName(), ref: featureOn("invites") ? refCode({ id: c.user_id }) : null,
      link: `${origin(ctx)}/c/${c.id}`,
    };
  });

  const plays = new Map(); // ip → recent play times (a light brake on scripted plays)
  router.post("/api/challenge/:id/play", async (ctx) => {
    const c = challengeOf(ctx.params.id);
    const b = await readJson(ctx.req);
    const ip = createHash("sha256").update(clientIp(ctx.req) || "-").digest("hex").slice(0, 16);
    const recent = (plays.get(ip) || []).filter((at) => at > Date.now() - 3_600_000);
    if (recent.length >= 30) throw new HttpError(429, "That's a lot of challenges for one hour. Try again a little later.");
    plays.set(ip, [...recent, Date.now()]);
    if (plays.size > 5000) plays.clear();
    const qs = parse(c.questions, []);
    const answers = Array.isArray(b.answers) ? b.answers : [];
    const results = qs.map((q, i) => ({ correct: Number(answers[i]) === q.answer, answer: q.answer, why: q.why }));
    const score = results.filter((r) => r.correct).length;
    const mine = ctx.user?.id === c.user_id;
    if (mine) {
      if (c.owner_score == null) db.run("UPDATE challenges SET owner_score=? WHERE id=?", score, c.id);
    } else {
      const name = (typeof b.name === "string" ? b.name.trim().replace(/\s+/g, " ").slice(0, 40) : "") || ctx.user?.name || "A friend";
      db.run("INSERT INTO challenge_plays (id, challenge_id, user_id, name, score, total, created_at) VALUES (?,?,?,?,?,?,?)", "cp_" + randomUUID(), c.id, ctx.user?.id || null, name, score, qs.length, now());
      db.run("UPDATE challenges SET plays=plays+1 WHERE id=?", c.id);
      // The challenger hears how their friend did (a few a day at most, so a popular link doesn't flood the bell).
      const told = db.get("SELECT COUNT(*) AS n FROM notifications WHERE user_id=? AND kind='challenge' AND created_at>=?", c.user_id, new Date(Date.now() - 86_400_000).toISOString()).n;
      if (told < 5) notifyUser(c.user_id, { kind: "challenge", title: `${firstName(name)} took your challenge`, body: `${firstName(name)} scored ${score}/${qs.length} on "${c.title}".${c.owner_score != null ? ` You scored ${c.owner_score}/${qs.length}.` : ""}`, url: `/c/${c.id}` }).catch(() => {});
    }
    return { score, total: qs.length, ownerScore: mine ? (c.owner_score ?? score) : c.owner_score, from: firstName(c.owner), results };
  });
}

/**
 * "Invite friends" reward: when someone who joined with a friend's link finishes their first lesson, both get one
 * extra course upload. Called after a lesson is finished.
 */
export function rewardReferral(userId) {
  const u = db.get("SELECT id, name, referred_by, ref_rewarded FROM users WHERE id=?", userId);
  if (!u?.referred_by || u.ref_rewarded || !featureOn("invites")) return false;
  db.run("UPDATE users SET ref_rewarded=1 WHERE id=?", u.id);
  const inviter = db.get("SELECT id FROM users WHERE id=?", u.referred_by);
  if (!inviter) return false;
  quota.grant(u.id, "courses", 1);
  const month = new Date(); month.setUTCDate(1); month.setUTCHours(0, 0, 0, 0);
  const earned = db.get("SELECT COUNT(*) AS n FROM notifications WHERE user_id=? AND kind='referral' AND created_at>=?", inviter.id, month.toISOString()).n;
  if (earned < REWARDS_PER_MONTH) {
    quota.grant(inviter.id, "courses", 1);
    notifyUser(inviter.id, { kind: "referral", title: `${firstName(u.name)} joined with your link`, body: "They finished their first lesson, so you both got an extra course upload. Thank you for sharing!", url: "/me" }).catch(() => {});
  }
  return true;
}
