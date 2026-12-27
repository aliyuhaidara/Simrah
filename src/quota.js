import { randomUUID } from "node:crypto";
import { config } from "./config.js";
import { db, json, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { getAllowances } from "./settings.js";
import { billingOn, companyName } from "./control.js";
import { planOf } from "./plans.js";
import { organizationForUser } from "./organizationAccess.js";
import { addDays, localDay, localMonthStart } from "./study.js";
import { mailEnabled, sendMail } from "./notify/mailer.js";
import { sendPush } from "./notify/webpush.js";
import { letter as emailLetter } from "./notify/letter.js";

/*
 * Allowances. The AI engine costs money per lesson and per answer, so each learner gets a number of course uploads
 * and Quick Solve questions per period: a week in the free pilot, a month on the paid plans (the plan sets the
 * figures; see plans.js). The record and the rules are the same either way:
 *
 *   weekly   – what everyone gets (Administration → Allowances), or a figure set for one learner
 *   extra    – one-off extras an administrator granted; used only after the week's allowance, and they never expire
 *
 * A learner who needs more asks (quota_requests); an administrator approves it with a number of their choosing —
 * as a one-off or added to that learner's weekly allowance — or declines with a note.
 *
 * Two smaller meters use the same record (quota_events) but have no extras and no requests: past-paper sets a week
 * (kind "past") and questions to the companion a day (kind "ask"). They are counted here rather than from the
 * learner's own history so that deleting a chat or a set does not hand the allowance back.
 *
 * What counts: a course upload is one build of lessons from files (several files added together are one upload).
 * Adding a course from the catalogue is free: nothing is built. Administrators are never limited.
 * (Storage still says "weekly" for a learner's own figure; it means "per period".)
 */
export const KINDS = {
  courses: { one: "course upload", many: "course uploads", max: 20 },
  solves: { one: "Quick Solve question", many: "Quick Solve questions", max: 50 },
};
const isKind = (k) => Object.hasOwn(KINDS, k);
const plural = (n, kind) => `${n} ${n === 1 ? KINDS[kind].one : KINDS[kind].many}`;

/** Monday 00:00 in the app's timezone, as an instant. */
export function weekStart(at = new Date()) {
  const day = localDay(at);
  const dow = new Date(day + "T12:00:00Z").getUTCDay(); // 0 = Sunday
  const monday = addDays(day, -((dow + 6) % 7));
  const guess = Date.parse(monday + "T00:00:00Z");
  // What the clock on the wall says at `guess`, to find how far the timezone is from UTC on that day.
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: config.timezone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(guess)).map((p) => [p.type, p.value]));
  const wall = Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}Z`);
  return new Date(guess - (wall - guess));
}
/** The following Monday 00:00 (found from a point safely inside next week, so a clock change in between cannot shift it). */
export const nextReset = (at = new Date()) => weekStart(new Date(weekStart(at).getTime() + 7.5 * 86_400_000));

export const monthStart = (at = new Date()) => localMonthStart(at);
/** The period allowances are counted over: a week in the pilot, a month when learners pay for plans. */
export const periodOf = () => (billingOn() ? "month" : "week");
export const periodStart = (period = periodOf(), at = new Date()) => (period === "month" ? monthStart(at) : weekStart(at));
export const periodReset = (period = periodOf(), at = new Date()) => (period === "month" ? monthStart(new Date(monthStart(at).getTime() + 35 * 86_400_000)) : nextReset(at));

/** Do allowances apply to this person? (Everyone but administrators.) */
export const limited = (user) => !!user && user.role !== "admin" && !planOf(user).pass && (!!organizationForUser(user) || !planOf(user).organizationWallet);
/** What everyone on this person's plan gets per period. */
const defaultsFor = (user) => organizationForUser(user) ? { courses: 0, solves: 0 } : planOf(user).allow;

const clean = (n) => (Number.isInteger(n) && n >= 0 ? n : 0);
/**
 * One learner's own figures, kept separately for the pilot's weeks and the plans' months (a figure set during the
 * pilot must not replace what someone pays for, nor give a free learner a pilot-sized allowance every month):
 *   weekly – their allowance for the period, set outright (absent = whatever everyone on their plan gets)
 *   bonus  – extra every period on top of that, from an approved "every week/month" request
 *   extra  – one-off extras (the same whichever way the app is running)
 * Stored as { weekly, bonus } for the pilot, { monthly, mbonus } for plans, and { extra }.
 */
const SLOT = { week: ["weekly", "bonus"], month: ["monthly", "mbonus"] };
function stored(userId) {
  const raw = parse(db.get("SELECT quota FROM users WHERE id=?", userId)?.quota, {}) || {};
  const [figKey, bonusKey] = SLOT[periodOf()];
  const weekly = {};
  for (const k of Object.keys(KINDS)) if (Number.isInteger(raw[figKey]?.[k]) && raw[figKey][k] >= 0) weekly[k] = raw[figKey][k];
  return { raw, weekly, bonus: { courses: clean(raw[bonusKey]?.courses), solves: clean(raw[bonusKey]?.solves) }, extra: { courses: clean(raw.extra?.courses), solves: clean(raw.extra?.solves) } };
}
const save = (userId, q) => {
  const [figKey, bonusKey] = SLOT[periodOf()];
  db.run("UPDATE users SET quota=? WHERE id=?", json({ ...q.raw, [figKey]: q.weekly, [bonusKey]: q.bonus, extra: q.extra }), userId);
};

/** Where a learner stands for each kind: this week's allowance, how much is used, extras, and what is left. */
export function allowance(user) {
  const period = periodOf();
  const resetsAt = periodReset(period).toISOString();
  if (!limited(user)) return { limited: false, period, resetsAt, courses: { unlimited: true }, solves: { unlimited: true } };
  const defaults = defaultsFor(user);
  const q = stored(user.id);
  const since = periodStart(period).toISOString();
  const out = { limited: true, period, resetsAt };
  for (const kind of Object.keys(KINDS)) {
    const weekly = (q.weekly[kind] ?? defaults[kind]) + q.bonus[kind];
    const used = db.get("SELECT COUNT(*) AS n FROM quota_events WHERE user_id=? AND kind=? AND source='weekly' AND created_at>=?", user.id, kind, since).n;
    const extra = q.extra[kind];
    out[kind] = { weekly, used: Math.min(used, weekly), extra, left: Math.max(0, weekly - used) + extra, custom: q.weekly[kind] !== undefined || q.bonus[kind] > 0 };
  }
  return out;
}

/** "Monday" (the pilot's week) or "1 November" (a plan's month). */
const resetDay = () => {
  const period = periodOf();
  return new Intl.DateTimeFormat("en-GB", { timeZone: config.timezone, ...(period === "month" ? { day: "numeric", month: "long" } : { weekday: "long" }) }).format(periodReset(period));
};
function outOf(user, kind) {
  const a = allowance(user)[kind];
  const more = billingOn() ? "Need more? Upgrade your plan, or ask for extra and an administrator will decide." : "Need more? Ask for extra and an administrator will decide.";
  return new HttpError(402, `You've used this ${periodOf()}'s ${plural(a.weekly, kind)}. ${a.weekly ? `They reset on ${resetDay()}.` : ""} ${more}`.replace("  ", " "), { quota: kind, upgrade: billingOn() });
}

/** Throws if nothing is left (does not use anything up). `need` = how many are about to be used. */
export function assertAvailable(user, kind, need = 1) {
  if (!limited(user)) return;
  const left = allowance(user)[kind].left;
  if (left >= need) return;
  // Some left, but not enough for what was asked (three files as three separate courses, with two uploads left).
  if (left > 0) throw new HttpError(402, `That needs ${plural(need, kind)} and you have ${left} left this ${periodOf()}. ${kind === "courses" ? "Build them as one course, or remove a file." : ""}`.trim(), { quota: kind });
  throw outOf(user, kind);
}

/**
 * Uses one up. Returns the id of the record (pass it to giveBack if the work then fails), or null for people who
 * are not limited. The week's allowance goes first; one-off extras only after it.
 */
export function take(user, kind, ref = null) {
  if (!limited(user)) return null;
  return db.tx(() => {
    const a = allowance(user)[kind];
    const id = "q_" + randomUUID();
    if (a.weekly - a.used > 0) {
      db.run("INSERT INTO quota_events (id, user_id, kind, source, ref, created_at) VALUES (?,?,?,'weekly',?,?)", id, user.id, kind, ref, now());
    } else if (a.extra > 0) {
      const q = stored(user.id);
      q.extra[kind]--;
      save(user.id, q);
      db.run("INSERT INTO quota_events (id, user_id, kind, source, ref, created_at) VALUES (?,?,?,'extra',?,?)", id, user.id, kind, ref, now());
    } else throw outOf(user, kind);
    return id;
  });
}

/** Undoes a take() whose work came to nothing (the build failed before writing a lesson, the AI gave no answer). */
export function giveBack(eventId) {
  if (!eventId) return false;
  return db.tx(() => {
    const e = db.get("SELECT * FROM quota_events WHERE id=?", eventId);
    if (!e) return false;
    db.run("DELETE FROM quota_events WHERE id=?", e.id);
    if (e.source === "extra") {
      const q = stored(e.user_id);
      q.extra[e.kind]++;
      save(e.user_id, q);
    }
    return true;
  });
}

const MAX_FAILED_REFUNDS = 3;
/**
 * Hands back an upload whose build failed with nothing to show for it — at most a few times a week, because a
 * failed build may already have cost AI calls (reading a photo, say) and must not be a way to get them for free.
 */
export function giveBackFailed(eventId) {
  const e = eventId && db.get("SELECT user_id FROM quota_events WHERE id=?", eventId);
  if (!e) return false;
  const since = periodStart().toISOString();
  if (db.get("SELECT COUNT(*) AS n FROM quota_events WHERE user_id=? AND kind='refund' AND created_at>=?", e.user_id, since).n >= MAX_FAILED_REFUNDS) return false;
  if (!giveBack(eventId)) return false;
  db.run("INSERT INTO quota_events (id, user_id, kind, source, ref, created_at) VALUES (?,?,'refund','failed',?,?)", "q_" + randomUUID(), e.user_id, eventId, now());
  return true;
}

/* ---------- the two small meters: past-paper sets a week, questions to the companion a day ---------- */

/** Uses one past-paper set from the period's allowance. `ref` is the set, so a failed one can be handed back. */
export function takePast(user, ref) {
  if (!limited(user)) return;
  const limit = defaultsFor(user).past;
  const used = db.get("SELECT COUNT(*) AS n FROM quota_events WHERE user_id=? AND kind='past' AND created_at>=?", user.id, periodStart().toISOString()).n;
  if (used >= limit) throw new HttpError(402, limit ? `You've added this ${periodOf()}'s ${limit} set${limit === 1 ? "" : "s"} of past questions. More from ${resetDay()}; the ones you have are yours to practise as often as you like.` : `Past questions are not part of your plan.${billingOn() ? " See Plans for more." : ""}`, { upgrade: billingOn() });
  db.run("INSERT INTO quota_events (id, user_id, kind, source, ref, created_at) VALUES (?,?,'past','weekly',?,?)", "q_" + randomUUID(), user.id, ref, now());
}
/** A set that could not be prepared does not count. */
export const giveBackPast = (ref) => db.run("DELETE FROM quota_events WHERE kind='past' AND ref=?", ref);

/** Records one question to the companion or a tutor (and anything else that counts as asking the AI). */
export const noteAsk = (userId) => db.run("INSERT INTO quota_events (id, user_id, kind, source, created_at) VALUES (?,?,'ask','day',?)", "q_" + randomUUID(), userId, now());
export const asksSince = (userId, iso) => db.get("SELECT COUNT(*) AS n FROM quota_events WHERE user_id=? AND kind='ask' AND created_at>=?", userId, iso).n;

/* ---------- requests for more ---------- */

const publicRequest = (r) => ({ id: r.id, kind: r.kind, amount: r.amount, reason: r.reason || "", status: r.status, granted: r.granted, mode: r.mode, note: r.note || "", createdAt: r.created_at, decidedAt: r.decided_at });

/** Everything the learner's own screens need: the allowance, their open request per kind and recent decisions. */
export function quotaPayload(user) {
  const rows = db.all("SELECT * FROM quota_requests WHERE user_id=? ORDER BY created_at DESC LIMIT 12", user.id);
  return {
    ...allowance(user),
    kinds: Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, { one: v.one, many: v.many, max: v.max }])),
    requests: rows.map(publicRequest),
    // Decisions the learner has not been shown yet (the app shows them once, then marks them seen).
    news: rows.filter((r) => r.status !== "pending" && !r.seen).map(publicRequest),
  };
}
export const markSeen = (user) => db.run("UPDATE quota_requests SET seen=1 WHERE user_id=? AND status<>'pending' AND seen=0", user.id);

export function createRequest(user, { kind, amount, reason }) {
  if (!limited(user)) throw new HttpError(400, "Your account has no limit.");
  if (typeof kind !== "string" || !isKind(kind)) throw new HttpError(400, "Choose what you need more of.");
  const n = typeof amount === "number" ? amount : NaN;
  if (!Number.isInteger(n) || n < 1 || n > KINDS[kind].max) throw new HttpError(400, `Ask for between 1 and ${KINDS[kind].max}.`);
  if (db.get("SELECT 1 FROM quota_requests WHERE user_id=? AND kind=? AND status='pending'", user.id, kind)) throw new HttpError(409, "You already have a request waiting for an answer.");
  // Three requests of a kind a week is plenty; it also keeps an inbox from being flooded.
  if (db.get("SELECT COUNT(*) AS n FROM quota_requests WHERE user_id=? AND kind=? AND created_at>=?", user.id, kind, weekStart().toISOString()).n >= 3) throw new HttpError(429, "You've already asked three times this week. Please wait for the new week.");
  const id = "qr_" + randomUUID();
  db.run("INSERT INTO quota_requests (id, user_id, kind, amount, reason, status, created_at) VALUES (?,?,?,?,?,'pending',?)", id, user.id, kind, n, String(reason || "").trim().slice(0, 300) || null, now());
  const row = db.get("SELECT * FROM quota_requests WHERE id=?", id);
  tellAdmins(user, row).catch(() => {});
  return publicRequest(row);
}

/**
 * An administrator's answer. approve: `amount` extras (any number the admin chooses, not necessarily what was asked),
 * either once ("once") or added to the learner's weekly allowance from now on ("weekly"). decline: optional note.
 */
export function decideRequest(admin, id, { action, amount, mode, note }) {
  const r = db.get("SELECT * FROM quota_requests WHERE id=?", id);
  if (!r) throw new HttpError(404, "Request not found.");
  if (r.status !== "pending") throw new HttpError(409, "This request has already been answered.");
  const text = String(note || "").trim().slice(0, 300) || null;
  if (action === "decline") {
    db.run("UPDATE quota_requests SET status='declined', note=?, decided_by=?, decided_at=?, seen=0 WHERE id=?", text, admin.id, now(), r.id);
  } else if (action === "approve") {
    const n = amount === undefined || amount === null ? r.amount : typeof amount === "number" ? amount : NaN;
    if (!Number.isInteger(n) || n < 1 || n > 500) throw new HttpError(400, "Enter how many to give (1 to 500).");
    const how = mode === "weekly" ? "weekly" : "once";
    db.tx(() => {
      grant(r.user_id, r.kind, n, how);
      db.run("UPDATE quota_requests SET status='approved', granted=?, mode=?, note=?, decided_by=?, decided_at=?, seen=0 WHERE id=?", n, how, text, admin.id, now(), r.id);
    });
  } else throw new HttpError(400, "Approve or decline the request.");
  const done = db.get("SELECT * FROM quota_requests WHERE id=?", r.id);
  tellLearner(done).catch(() => {});
  return done;
}

/** Adds to a learner's allowance: n one-off extras, or n more every week. */
export function grant(userId, kind, n, how = "once") {
  if (!isKind(kind)) throw new HttpError(400, "Unknown allowance.");
  const q = stored(userId);
  if (how === "weekly") q.bonus[kind] = Math.min(1000, q.bonus[kind] + n);
  else q.extra[kind] = Math.min(10000, q.extra[kind] + n);
  save(userId, q);
}

/**
 * Sets a learner's allowance outright (Administration → Allowances). weekly: a number becomes their whole weekly
 * allowance (replacing any "every week" bonus); null puts them back on what everyone gets. extra: their one-off extras.
 */
export function setUserQuota(userId, { weekly = {}, extra = {} } = {}) {
  if (!db.get("SELECT 1 FROM users WHERE id=?", userId)) throw new HttpError(404, "Learner not found.");
  const q = stored(userId);
  for (const k of Object.keys(KINDS)) {
    if (weekly[k] === null || weekly[k] === "") { delete q.weekly[k]; q.bonus[k] = 0; }
    else if (weekly[k] !== undefined) {
      const n = typeof weekly[k] === "number" ? weekly[k] : NaN;
      if (!Number.isInteger(n) || n < 0 || n > 1000) throw new HttpError(400, "Weekly allowance: enter a whole number from 0 to 1000.");
      q.weekly[k] = n;
      q.bonus[k] = 0;
    }
    if (extra[k] !== undefined && extra[k] !== null) {
      const n = typeof extra[k] === "number" ? extra[k] : NaN;
      if (!Number.isInteger(n) || n < 0 || n > 10000) throw new HttpError(400, "Extras: enter a whole number from 0 to 10000.");
      q.extra[k] = n;
    }
  }
  save(userId, q);
  return q;
}

/** Administration → Allowances: what is waiting, what was decided lately, and every learner's standing. */
export function adminQuota() {
  const withUser = (r) => {
    const u = db.get("SELECT id, name, email FROM users WHERE id=?", r.user_id);
    const by = r.decided_by ? db.get("SELECT name FROM users WHERE id=?", r.decided_by) : null;
    return { ...publicRequest(r), user: u ? { id: u.id, name: u.name, email: u.email } : null, decidedBy: by?.name || null, standing: u ? allowance({ id: u.id, role: "learner" }) : null };
  };
  const since = periodStart().toISOString();
  return {
    // The figures on this page are the pilot's (weekly); with paid plans on, each plan's monthly figures apply.
    limited: !billingOn(),
    period: periodOf(),
    defaults: getAllowances(),
    resetsAt: periodReset().toISOString(),
    kinds: Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, { one: v.one, many: v.many }])),
    pending: db.all("SELECT * FROM quota_requests WHERE status='pending' ORDER BY created_at").map(withUser),
    recent: db.all("SELECT * FROM quota_requests WHERE status<>'pending' ORDER BY decided_at DESC LIMIT 20").map(withUser),
    learners: db.all("SELECT id, name, email, role FROM users WHERE role<>'admin' ORDER BY name").map((u) => ({ id: u.id, name: u.name, email: u.email, ...(({ courses, solves }) => ({ courses, solves }))(allowance(u)) })),
    week: Object.fromEntries(db.all("SELECT kind, COUNT(*) AS n FROM quota_events WHERE created_at>=? GROUP BY kind", since).map((r) => [r.kind, r.n])),
  };
}
export const pendingRequests = () => db.get("SELECT COUNT(*) AS n FROM quota_requests WHERE status='pending'").n;

/* ---------- telling people ---------- */

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const letter = (title, lines, link, label) => emailLetter({ title, lines, link, label });

async function push(userId, data) {
  for (const s of db.all("SELECT * FROM push_subs WHERE user_id=?", userId)) {
    try {
      if ((await sendPush(s, data)) === "gone") db.run("DELETE FROM push_subs WHERE endpoint=?", s.endpoint);
    } catch { /* a notification that cannot be delivered must not break the request */ }
  }
}

async function tellAdmins(user, r) {
  const title = `${user.name} asked for ${plural(r.amount, r.kind)}`;
  const lines = [`${user.name} (${user.email}) has used this ${periodOf()}'s allowance and is asking for ${plural(r.amount, r.kind)} more.`, r.reason ? `Their note: “${r.reason}”` : "They left no note.", "You decide whether to give more, and how many."];
  const link = `${config.origin}/admin/allowances`;
  for (const a of db.all("SELECT id, email FROM users WHERE role='admin'")) {
    await push(a.id, { title, body: r.reason || "Open Administration to answer.", url: "/admin/allowances", tag: "quota-" + r.id });
    if (mailEnabled()) await sendMail({ to: a.email, subject: `${config.appName}: ${title}`, text: `${lines.join("\n\n")}\n\nAnswer: ${link}`, html: letter(title, lines, config.origin ? link : "", "Open the request") }).catch(() => {});
  }
}

async function tellLearner(r) {
  const u = db.get("SELECT id, name, email FROM users WHERE id=?", r.user_id);
  if (!u) return;
  const ok = r.status === "approved";
  const title = ok ? `You've been given ${plural(r.granted, r.kind)}` : "Your request for more was declined";
  const lines = ok
    ? [`Good news, ${u.name.split(" ")[0]}: you have ${plural(r.granted, r.kind)} ${r.mode === "weekly" ? `more every ${periodOf()} from now on` : "extra, to use whenever you like"}.`, r.note ? `Note from the administrator: “${r.note}”` : ""].filter(Boolean)
    : [`Your request for ${plural(r.amount, r.kind)} wasn't approved this time. Your allowance resets on ${resetDay()}.`, r.note ? `Note from the administrator: “${r.note}”` : ""].filter(Boolean);
  const url = r.kind === "solves" ? "/solve" : "/new";
  await push(u.id, { title, body: lines[0], url, tag: "quota-" + r.id });
  if (mailEnabled()) await sendMail({ to: u.email, subject: `${config.appName}: ${title}`, text: `${lines.join("\n\n")}\n\n${config.origin}${url}`, html: letter(title, lines, config.origin ? config.origin + url : "", ok ? "Use it now" : "Open the app") }).catch(() => {});
}
