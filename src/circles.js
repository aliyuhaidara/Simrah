import { randomUUID } from "node:crypto";
import { db, json, now, parse } from "./db.js";
import { isPostgrad, learnerType, readProfile } from "./engine/profile.js";
import { findInstitution, typeOf } from "./institutions.js";
import { slug } from "./data/institutions.js";
import { notifyUser } from "./inbox.js";
import { alertAdmins } from "./notify/alerts.js";

/*
 * v1.10 Study Circles: learners at the same institution, on the same course, or on the same subject across schools
 * ask questions and share notes. Safety first:
 *   - only tertiary students and working professionals (never secondary school learners), and only after opting in;
 *   - learners appear as their first name and institution only, and there are no private messages;
 *   - phone numbers, emails and links can't be posted, so nobody is pulled into a private chat;
 *   - anyone can report or block; three reports hide a post until an administrator looks; administrators can
 *     remove content and ban someone from circles.
 */
export const ELIGIBLE = ["university", "tertiary", "professional", "both"];
export const REPORT_REASONS = {
  harassment: "Bullying or harassment",
  sexual: "Sexual or inappropriate",
  contact: "Asking for contact details or to meet",
  cheating: "Exam leaks or cheating",
  spam: "Spam or advertising",
  false: "False or harmful information",
  other: "Something else",
};
const AUTO_HIDE = 3;
const LIMITS = { posts: 10, replies: 60, circles: 3 }; // a day

const text = (v, max) => (typeof v === "string" ? v.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max) : "");
export const readCircles = (user) => parse(user?.circles, {}) || {};
const dayAgo = () => new Date(Date.now() - 86400000).toISOString();

/** Why someone can't use circles, or "" when they can. */
export function circlesBlocked(user) {
  if (user.role === "admin") return "";
  const t = learnerType(readProfile(user));
  if (t === "secondary") return "secondary";
  if (!ELIGIBLE.includes(t)) return "profile";
  if (readCircles(user).banned) return "banned";
  return "";
}
export const circlesOn = (user) => !circlesBlocked(user) && (user.role === "admin" || !!readCircles(user).on);

/** "Aisha · UNILAG": first name and institution (or certification / job for professionals). Nothing else is shown. */
export function authorLabel(user) {
  const p = readProfile(user);
  const first = String(user.name || "Learner").trim().split(/\s+/)[0].slice(0, 30);
  if (user.role === "admin") return `${first} · Team`;
  const inst = findInstitution(p.institutionId);
  const where = learnerType(p) === "professional" ? p.certification || p.jobTitle || "Professional" : inst?.short || inst?.name || p.institution || "";
  return where ? `${first} · ${String(where).slice(0, 60)}` : first;
}

const COURSE_WORDS = /\b(b\.?\s?sc|b\.?\s?a|b\.?\s?ed|b\.?\s?eng|b\.?\s?tech|b\.?\s?nsc|b\.?\s?pharm|m\.?\s?sc|m\.?\s?a|m\.?\s?ed|mba|mph|ph\.?\s?d|llb|hnd|ond|nd|nce|pgd|pgde|bachelor(?:'?s)?|master(?:'?s)?|of|in|degree|diploma|programme|program|department|dept|hons?|\(hons\))\b/gi;
/** "BSc (Hons) Accounting" and "Accounting" are one course. */
export const courseKey = (s) => slug(String(s || "").replace(COURSE_WORDS, " ")).slice(0, 60);
const courseName = (s) => String(s || "").replace(COURSE_WORDS, " ").replace(/[()]/g, " ").replace(/\s+/g, " ").trim().replace(/^\w/, (c) => c.toUpperCase()).slice(0, 60);

/** The circles that fit this learner, made from their profile (created the first time someone joins). */
export function suggestedFor(user) {
  const p = readProfile(user);
  const t = learnerType(p);
  const out = [];
  if ((["university", "tertiary", "both"].includes(t) || isPostgrad(p)) && p.institution) {
    const inst = findInstitution(p.institutionId);
    const ik = p.institutionId || `${(typeOf(p) || "o")[0]}-${slug(p.institution)}`;
    const iname = inst?.name || p.institution;
    const ishort = inst?.short || iname;
    out.push({ id: `i:${ik}`, kind: "institution", name: iname, about: `Everyone at ${iname}` });
    const ck = courseKey(p.programme);
    if (ck) {
      out.push({ id: `c:${ik}:${ck}`, kind: "course", name: `${courseName(p.programme)} at ${ishort}`, about: `${courseName(p.programme)} students at ${iname}` });
      out.push({ id: `s:${ck}`, kind: "subject", name: `${courseName(p.programme)} (all schools)`, about: `${courseName(p.programme)} students from every institution` });
    }
  }
  if (["professional", "both"].includes(t)) {
    const cert = text(p.certification, 60);
    if (cert && slug(cert)) out.push({ id: `p:${slug(cert)}`, kind: "certification", name: `${cert} candidates`, about: `Everyone preparing for ${cert}` });
    const ind = text(p.industry, 60);
    if (ind && slug(ind)) out.push({ id: `w:${slug(ind)}`, kind: "work", name: `${ind} professionals`, about: `People working in ${ind}` });
  }
  return out;
}

const circleRow = (id) => db.get("SELECT * FROM circles WHERE id=?", id);
const pubCircle = (c, userId) => {
  const m = userId ? db.get("SELECT joined_at, seen_at FROM circle_members WHERE circle_id=? AND user_id=?", c.id, userId) : null;
  return {
    id: c.id, kind: c.kind, name: c.name, about: c.about || "",
    members: db.get("SELECT COUNT(*) AS n FROM circle_members WHERE circle_id=?", c.id).n,
    posts: db.get("SELECT COUNT(*) AS n FROM circle_posts WHERE circle_id=? AND hidden=0", c.id).n,
    joined: !!m,
    fresh: m ? db.get("SELECT COUNT(*) AS n FROM circle_posts WHERE circle_id=? AND hidden=0 AND last_at>? AND user_id<>?", c.id, m.seen_at || m.joined_at, userId).n : 0,
    lastPostAt: c.last_post_at || null,
  };
};

/** Overview for the Circles screen. */
export function circlesHome(user) {
  const blocked = circlesBlocked(user);
  if (blocked) return { eligible: false, reason: blocked, on: false, mine: [], suggested: [] };
  const on = circlesOn(user);
  const mine = db.all("SELECT c.* FROM circles c JOIN circle_members m ON m.circle_id=c.id WHERE m.user_id=? ORDER BY COALESCE(c.last_post_at, m.joined_at) DESC", user.id).map((c) => pubCircle(c, user.id));
  const joined = new Set(mine.map((c) => c.id));
  const suggested = suggestedFor(user).filter((s) => !joined.has(s.id)).map((s) => {
    const c = circleRow(s.id);
    return c ? pubCircle(c, user.id) : { ...s, members: 0, posts: 0, joined: false, fresh: 0 };
  });
  const popular = db.all(`SELECT c.*, (SELECT COUNT(*) FROM circle_members m WHERE m.circle_id=c.id) AS n FROM circles c WHERE c.kind IN ('subject','certification','work') ORDER BY n DESC LIMIT 12`)
    .filter((c) => !joined.has(c.id) && !suggested.some((s) => s.id === c.id)).slice(0, 6).map((c) => pubCircle(c, user.id));
  return { eligible: true, on, mine, suggested, popular, reasons: REPORT_REASONS };
}

export function setCirclesOn(user, on) {
  const blocked = circlesBlocked(user);
  if (blocked && on) throw Object.assign(new Error(blocked === "banned" ? "You can't use Study Circles. An administrator removed your access." : "Study Circles are for students at tertiary institutions and working professionals."), { status: 400 });
  const c = readCircles(user);
  db.run("UPDATE users SET circles=? WHERE id=?", json({ ...c, on: !!on, ...(on ? { joinedAt: c.joinedAt || now() } : {}) }), user.id);
  if (!on) db.run("DELETE FROM circle_members WHERE user_id=?", user.id);
}

function requireOn(user) {
  const blocked = circlesBlocked(user);
  if (blocked === "secondary") throw Object.assign(new Error("Study Circles are for students at tertiary institutions and working professionals."), { status: 403 });
  if (blocked === "banned") throw Object.assign(new Error("You can't use Study Circles. An administrator removed your access."), { status: 403 });
  if (blocked) throw Object.assign(new Error("Finish your study profile to use Study Circles."), { status: 403 });
  if (!circlesOn(user)) throw Object.assign(new Error("Turn on Study Circles first."), { status: 403 });
}

/** Only circles that fit the learner's profile can be joined, plus any cross-school circle that already exists. */
export function joinCircle(user, id) {
  requireOn(user);
  let c = circleRow(id);
  const fit = suggestedFor(user).find((s) => s.id === id);
  if (!c && !fit) throw Object.assign(new Error("That circle isn't open to you."), { status: 404 });
  if (c && ["institution", "course"].includes(c.kind) && !fit && user.role !== "admin") throw Object.assign(new Error("This circle is for learners at that institution."), { status: 403 });
  if (!c) {
    db.run("INSERT OR IGNORE INTO circles (id, kind, name, about, created_at) VALUES (?,?,?,?,?)", fit.id, fit.kind, fit.name, fit.about, now());
    c = circleRow(id);
  }
  db.run("INSERT OR IGNORE INTO circle_members (circle_id, user_id, joined_at, seen_at) VALUES (?,?,?,?)", id, user.id, now(), now());
  return pubCircle(c, user.id);
}
export function leaveCircle(user, id) {
  db.run("DELETE FROM circle_members WHERE circle_id=? AND user_id=?", id, user.id);
}

/** A learner can start a subject circle that every school can join ("Organic chemistry", "Cost accounting"). */
export function startSubjectCircle(user, name) {
  requireOn(user);
  const n = text(name, 60).replace(/[<>]/g, "");
  const key = courseKey(n);
  if (n.length < 3 || !key) throw new Error("Give the subject a clear name, like “Organic chemistry”.");
  contentCheck(n);
  const id = `s:${key}`;
  if (!circleRow(id)) {
    const made = db.get("SELECT COUNT(*) AS n FROM circles WHERE id IN (SELECT circle_id FROM circle_members WHERE user_id=? AND joined_at>?) AND created_at>?", user.id, dayAgo(), dayAgo()).n;
    if (made >= LIMITS.circles && user.role !== "admin") throw new Error("You've started three circles today. Try again tomorrow.");
    db.run("INSERT INTO circles (id, kind, name, about, created_at) VALUES (?,?,?,?,?)", id, "subject", `${courseName(n)} (all schools)`, `${courseName(n)} learners from every institution`, now());
  }
  return joinCircle(user, id);
}

export function searchCircles(user, q) {
  requireOn(user);
  const words = slug(q).split("-").filter((w) => w.length > 1);
  if (!words.length) return [];
  return db.all("SELECT * FROM circles WHERE kind IN ('subject','certification','work') ORDER BY COALESCE(last_post_at, created_at) DESC LIMIT 300")
    .filter((c) => words.every((w) => slug(c.name).includes(w))).slice(0, 20).map((c) => pubCircle(c, user.id));
}

/** Keeps people in the open: no phone numbers, emails or links. */
export function contentCheck(s) {
  const t = String(s || "");
  const squashed = t.replace(/[\s\-().]/g, "");
  if (/(\+?234|0)[789][01]\d{8}/.test(squashed) || /\d{11,}/.test(squashed))
    throw Object.assign(new Error("To keep everyone safe, phone numbers can't be shared in Study Circles."), { status: 400 });
  if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(t)) throw Object.assign(new Error("To keep everyone safe, emails can't be shared in Study Circles."), { status: 400 });
  if (/https?:\/\/|www\.|wa\.me|t\.me\/|chat\.whatsapp|\b[a-z0-9-]+\.(com|ng|net|org|io|me|co|app|link)\b/i.test(t)) throw Object.assign(new Error("To keep everyone safe, links can't be shared in Study Circles."), { status: 400 });
}

const blockedIds = (userId) => new Set(db.all("SELECT blocked_id FROM circle_blocks WHERE user_id=?", userId).map((r) => r.blocked_id));
const pubPost = (p, me) => ({ id: p.id, kind: p.kind, title: p.title, body: p.body, author: p.author, replies: p.replies, createdAt: p.created_at, lastAt: p.last_at, mine: p.user_id === me.id, hidden: !!p.hidden });

function member(user, circleId) {
  const c = circleRow(circleId);
  if (!c) throw Object.assign(new Error("That circle is gone."), { status: 404 });
  if (user.role !== "admin" && !db.get("SELECT 1 FROM circle_members WHERE circle_id=? AND user_id=?", circleId, user.id)) throw Object.assign(new Error("Join the circle first."), { status: 403 });
  return c;
}

export function circleFeed(user, circleId, { kind = "", before = "" } = {}) {
  requireOn(user);
  const c = member(user, circleId);
  db.run("UPDATE circle_members SET seen_at=? WHERE circle_id=? AND user_id=?", now(), circleId, user.id);
  const hide = blockedIds(user.id);
  const rows = db.all(`SELECT * FROM circle_posts WHERE circle_id=? AND (hidden=0 OR user_id=?) ${kind ? "AND kind=?" : ""} ${before ? "AND last_at<?" : ""} ORDER BY last_at DESC LIMIT 30`,
    ...[circleId, user.id, kind || null, before || null].filter((v) => v !== null));
  return { circle: pubCircle(c, user.id), posts: rows.filter((p) => !hide.has(p.user_id)).map((p) => pubPost(p, user)) };
}

function daily(user, table) {
  const n = db.get(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id=? AND created_at>?`, user.id, dayAgo()).n;
  const max = table === "circle_posts" ? LIMITS.posts : LIMITS.replies;
  if (n >= max && user.role !== "admin") throw Object.assign(new Error(`That's ${max} ${table === "circle_posts" ? "posts" : "replies"} today, the most for one day. Carry on tomorrow.`), { status: 429 });
}

export async function createPost(user, circleId, input = {}) {
  requireOn(user);
  member(user, circleId);
  const kind = input.kind === "note" ? "note" : "question";
  const title = text(input.title, 140).replace(/\n/g, " ");
  const body = text(input.body, 4000);
  if (title.length < 6) throw Object.assign(new Error(kind === "note" ? "Give your note a short title." : "Write your question in a short line first."), { status: 400 });
  contentCheck(`${title}\n${body}`);
  daily(user, "circle_posts");
  const id = "cp_" + randomUUID();
  const at = now();
  db.run("INSERT INTO circle_posts (id, circle_id, user_id, kind, title, body, author, created_at, last_at) VALUES (?,?,?,?,?,?,?,?,?)", id, circleId, user.id, kind, title, body, authorLabel(user), at, at);
  db.run("UPDATE circles SET last_post_at=? WHERE id=?", at, circleId);
  db.run("UPDATE circle_members SET seen_at=? WHERE circle_id=? AND user_id=?", at, circleId, user.id);
  return pubPost(circleRowPost(id), user);
}
const circleRowPost = (id) => db.get("SELECT * FROM circle_posts WHERE id=?", id);

export function postThread(user, postId) {
  requireOn(user);
  const p = circleRowPost(postId);
  if (!p || (p.hidden && p.user_id !== user.id && user.role !== "admin")) throw Object.assign(new Error("That post was removed."), { status: 404 });
  const c = member(user, p.circle_id);
  const hide = blockedIds(user.id);
  if (hide.has(p.user_id)) throw Object.assign(new Error("You blocked the person who posted this."), { status: 404 });
  const mineHelpful = new Set(db.all("SELECT h.reply_id FROM circle_helpful h JOIN circle_replies r ON r.id=h.reply_id WHERE r.post_id=? AND h.user_id=?", postId, user.id).map((r) => r.reply_id));
  const replies = db.all("SELECT * FROM circle_replies WHERE post_id=? AND (hidden=0 OR user_id=?) ORDER BY created_at", postId, user.id)
    .filter((r) => !hide.has(r.user_id))
    .map((r) => ({ id: r.id, body: r.body, author: r.author, helpful: r.helpful, iFound: mineHelpful.has(r.id), createdAt: r.created_at, mine: r.user_id === user.id, hidden: !!r.hidden }));
  return { circle: { id: c.id, name: c.name }, post: pubPost(p, user), replies };
}

export async function createReply(user, postId, input = {}) {
  requireOn(user);
  const p = circleRowPost(postId);
  if (!p || p.hidden) throw Object.assign(new Error("That post was removed."), { status: 404 });
  member(user, p.circle_id);
  if (db.get("SELECT 1 FROM circle_blocks WHERE user_id=? AND blocked_id=?", p.user_id, user.id)) throw Object.assign(new Error("You can't reply to this post."), { status: 403 });
  const body = text(input.body, 3000);
  if (body.length < 2) throw Object.assign(new Error("Write your reply first."), { status: 400 });
  contentCheck(body);
  daily(user, "circle_replies");
  const id = "cr_" + randomUUID();
  const at = now();
  db.run("INSERT INTO circle_replies (id, post_id, user_id, body, author, created_at) VALUES (?,?,?,?,?,?)", id, postId, user.id, body, authorLabel(user), at);
  db.run("UPDATE circle_posts SET replies=replies+1, last_at=? WHERE id=?", at, postId);
  db.run("UPDATE circles SET last_post_at=? WHERE id=?", at, p.circle_id);
  if (p.user_id !== user.id) {
    const first = authorLabel(user).split(" · ")[0];
    notifyUser(p.user_id, { kind: "circle", title: `${first} replied to “${p.title.slice(0, 60)}”`, body: body.slice(0, 140), url: `/circles/post/${postId}` }).catch(() => {});
  }
  return { id };
}

export function toggleHelpful(user, replyId) {
  requireOn(user);
  const r = db.get("SELECT * FROM circle_replies WHERE id=?", replyId);
  if (!r || r.hidden) throw Object.assign(new Error("That reply was removed."), { status: 404 });
  const p = circleRowPost(r.post_id);
  member(user, p.circle_id);
  if (r.user_id === user.id) throw Object.assign(new Error("You can't mark your own reply as helpful."), { status: 400 });
  const had = db.get("SELECT 1 FROM circle_helpful WHERE reply_id=? AND user_id=?", replyId, user.id);
  if (had) db.run("DELETE FROM circle_helpful WHERE reply_id=? AND user_id=?", replyId, user.id);
  else db.run("INSERT INTO circle_helpful (reply_id, user_id) VALUES (?,?)", replyId, user.id);
  db.run("UPDATE circle_replies SET helpful=(SELECT COUNT(*) FROM circle_helpful WHERE reply_id=?) WHERE id=?", replyId, replyId);
  return { helpful: db.get("SELECT helpful FROM circle_replies WHERE id=?", replyId).helpful, iFound: !had };
}

const targetRow = (target, id) => (target === "post" ? circleRowPost(id) : target === "reply" ? db.get("SELECT * FROM circle_replies WHERE id=?", id) : null);

export function deleteOwn(user, target, id) {
  const row = targetRow(target, id);
  if (!row || (row.user_id !== user.id && user.role !== "admin")) throw Object.assign(new Error("Not found."), { status: 404 });
  if (target === "post") {
    db.run("DELETE FROM circle_replies WHERE post_id=?", id);
    db.run("DELETE FROM circle_posts WHERE id=?", id);
  } else {
    db.run("DELETE FROM circle_replies WHERE id=?", id);
    db.run("UPDATE circle_posts SET replies=MAX(0, replies-1) WHERE id=?", row.post_id);
  }
}

export async function report(user, { target, id, reason, note }) {
  requireOn(user);
  const row = targetRow(target, id);
  if (!row) throw Object.assign(new Error("That was already removed."), { status: 404 });
  if (row.user_id === user.id) throw Object.assign(new Error("You can't report your own post."), { status: 400 });
  if (!REPORT_REASONS[reason]) throw Object.assign(new Error("Choose a reason."), { status: 400 });
  db.run("INSERT OR IGNORE INTO circle_reports (id, target, target_id, reporter_id, reason, note, created_at) VALUES (?,?,?,?,?,?,?)", "rp_" + randomUUID(), target, id, user.id, reason, text(note, 300), now());
  const open = db.get("SELECT COUNT(*) AS n FROM circle_reports WHERE target_id=? AND status='open'", id).n;
  const serious = ["sexual", "contact", "harassment"].includes(reason);
  if (open >= AUTO_HIDE) db.run(`UPDATE ${target === "post" ? "circle_posts" : "circle_replies"} SET hidden=1 WHERE id=?`, id);
  alertAdmins("community", { title: serious ? "A Study Circle post was reported as serious" : "A Study Circle post was reported", lines: [`Reason: ${REPORT_REASONS[reason]}`, `“${String(row.title || row.body).slice(0, 200)}” by ${row.author}`, open >= AUTO_HIDE ? "It has been hidden until you look at it." : "It stays visible until you decide."], href: "/admin/community", key: serious ? "" : "circle-report", every: serious ? 0 : 3 * 3600000 }).catch(() => {});
  return { ok: true, hidden: open >= AUTO_HIDE };
}

export function blockAuthor(user, { target, id }) {
  requireOn(user);
  const row = targetRow(target, id);
  if (!row) throw Object.assign(new Error("Not found."), { status: 404 });
  if (row.user_id === user.id) throw Object.assign(new Error("That's you."), { status: 400 });
  db.run("INSERT OR IGNORE INTO circle_blocks (user_id, blocked_id, created_at) VALUES (?,?,?)", user.id, row.user_id, now());
  return { ok: true, author: row.author.split(" · ")[0] };
}
export const blockCount = (user) => db.get("SELECT COUNT(*) AS n FROM circle_blocks WHERE user_id=?", user.id).n;
export const unblockAll = (user) => db.run("DELETE FROM circle_blocks WHERE user_id=?", user.id);

/* ---------- administrators ---------- */

export function moderationQueue() {
  const groups = db.all(`SELECT target, target_id, COUNT(*) AS n, MIN(created_at) AS first_at, GROUP_CONCAT(reason) AS reasons, GROUP_CONCAT(COALESCE(note,''), ' | ') AS notes
    FROM circle_reports WHERE status='open' GROUP BY target, target_id ORDER BY first_at`);
  return groups.map((g) => {
    const row = targetRow(g.target, g.target_id);
    if (!row) return null;
    const post = g.target === "post" ? row : circleRowPost(row.post_id);
    const circle = post ? circleRow(post.circle_id) : null;
    const u = db.get("SELECT name, email, circles FROM users WHERE id=?", row.user_id);
    return {
      target: g.target, id: g.target_id, reports: g.n, firstAt: g.first_at,
      reasons: [...new Set(String(g.reasons).split(","))].map((r) => REPORT_REASONS[r] || r),
      notes: String(g.notes || "").split(" | ").filter(Boolean).slice(0, 5),
      title: g.target === "post" ? row.title : "", body: row.body, author: row.author, hidden: !!row.hidden, createdAt: row.created_at,
      circle: circle?.name || "", postTitle: post?.title || "",
      who: u ? `${u.name} (${u.email})` : "", banned: !!parse(u?.circles, {})?.banned,
    };
  }).filter(Boolean);
}

export function moderate(admin, { target, id, action }) {
  const row = targetRow(target, id);
  if (!row) {
    db.run("UPDATE circle_reports SET status='done', decided_at=?, decided_by=? WHERE target_id=? AND status='open'", now(), admin.id, id);
    return { ok: true };
  }
  const table = target === "post" ? "circle_posts" : "circle_replies";
  if (action === "keep") db.run(`UPDATE ${table} SET hidden=0 WHERE id=?`, id);
  if (action === "remove" || action === "ban") db.run(`UPDATE ${table} SET hidden=1 WHERE id=?`, id);
  if (action === "ban") banUser(admin, row.user_id, true);
  db.run("UPDATE circle_reports SET status=?, decided_at=?, decided_by=? WHERE target_id=? AND status='open'", action === "keep" ? "dismissed" : "removed", now(), admin.id, id);
  return { ok: true };
}

export function banUser(admin, userId, on, reason = "") {
  const u = db.get("SELECT circles FROM users WHERE id=?", userId);
  if (!u) throw new Error("No such learner.");
  const c = parse(u.circles, {}) || {};
  db.run("UPDATE users SET circles=? WHERE id=?", json({ ...c, banned: !!on, bannedAt: on ? now() : null, reason: on ? text(reason, 200) : "" }), userId);
  if (on) {
    db.run("UPDATE circle_posts SET hidden=1 WHERE user_id=?", userId);
    db.run("UPDATE circle_replies SET hidden=1 WHERE user_id=?", userId);
    db.run("DELETE FROM circle_members WHERE user_id=?", userId);
  }
}

export const bannedList = () => db.all("SELECT id, name, email, circles FROM users WHERE circles LIKE '%\"banned\":true%'").map((u) => ({ id: u.id, name: u.name, email: u.email, at: parse(u.circles, {})?.bannedAt || "" }));

export function circleStats() {
  const one = (sql, ...a) => db.get(sql, ...a).n;
  return {
    learners: one("SELECT COUNT(*) AS n FROM users WHERE circles LIKE '%\"on\":true%'"),
    circles: one("SELECT COUNT(*) AS n FROM circles"),
    posts: one("SELECT COUNT(*) AS n FROM circle_posts WHERE created_at>?", new Date(Date.now() - 7 * 86400000).toISOString()),
    replies: one("SELECT COUNT(*) AS n FROM circle_replies WHERE created_at>?", new Date(Date.now() - 7 * 86400000).toISOString()),
    openReports: one("SELECT COUNT(DISTINCT target_id) AS n FROM circle_reports WHERE status='open'"),
  };
}
