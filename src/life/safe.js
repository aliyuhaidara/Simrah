// v2.96 Simrah Safe: trusted people who agreed to be told, a journey that checks on you, SOS, and an emergency card.
// Simrah can't call the police or send an SMS by itself; the phone does those (the page offers 112, SMS and WhatsApp).
import { db, now } from "../db.js";
import { HttpError } from "../http.js";
import { notifyUser } from "../inbox.js";
import { callHooks } from "../messages.js";
import { mailEnabled, sendMail } from "../notify/mailer.js";
import { letter, mailOrigin } from "../notify/letter.js";
import { ensure, first, id, lock, nameOf, open, secret, str } from "./store.js";

const MAX_PEOPLE = 8, KEEP_OPEN = 48 * 36e5, GRACE = [5, 10, 15, 30, 60];
const personOut = (p) => ({ id: p.id, name: p.name, phone: p.phone, email: p.email, member: !!p.member_id, status: p.status });
const people = (uid) => db.all("SELECT * FROM safe_people WHERE user_id=? ORDER BY at", uid);
const link = (key) => `${mailOrigin()}/safe/see/${key}`;
const watchOut = (w) => w && ({ id: w.id, kind: w.kind, status: w.status, dest: w.dest, note: w.note, dueAt: w.due_at, grace: w.grace, link: link(w.key), spot: open(w.spot), spotAt: w.spot_at, alertedAt: w.alerted_at, told: w.told, createdAt: w.created_at });
const current = (uid) => db.get("SELECT * FROM safe_watch WHERE user_id=? AND status IN ('on','asked','alerted') ORDER BY created_at DESC LIMIT 1", uid);
export const CARD = ["blood", "genotype", "allergies", "conditions", "medicines", "doctor", "note"];
const cardOf = (uid) => open(db.get("SELECT data FROM safe_cards WHERE user_id=?", uid)?.data) || {};

export const home = (user) => { ensure(); return { people: people(user.id).map(personOut), asked: db.all("SELECT p.id, u.name FROM safe_people p JOIN users u ON u.id=p.user_id WHERE p.member_id=? AND p.status='asked'", user.id), watching: db.all("SELECT p.id, u.name FROM safe_people p JOIN users u ON u.id=p.user_id WHERE p.member_id=? AND p.status='yes'", user.id), card: cardOf(user.id), now: watchOut(current(user.id)) || null, mail: mailEnabled(), past: db.all("SELECT * FROM safe_watch WHERE user_id=? AND status IN ('safe','cancelled') ORDER BY created_at DESC LIMIT 5", user.id).map(watchOut) }; };

export async function addPerson(user, b) {
  if (people(user.id).length >= MAX_PEOPLE) throw new HttpError(400, `You can have up to ${MAX_PEOPLE} trusted people.`);
  const name = str(b.name, 60), phone = str(b.phone, 24).replace(/[^\d+]/g, ""), email = str(b.email, 160).toLowerCase();
  if (name.length < 2) throw new HttpError(400, "What is their name?"); if (!phone && !email) throw new HttpError(400, "Add their phone number, their email address, or both.");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "That email address doesn't look right."); if (phone && phone.replace(/\D/g, "").length < 7) throw new HttpError(400, "That phone number looks too short.");
  if (people(user.id).some((p) => (email && p.email === email) || (phone && p.phone === phone))) throw new HttpError(400, "They are already in your list.");
  const member = (email && callHooks.findPerson(email)) || (phone && callHooks.findPerson(phone)) || null; if (member?.id === user.id) throw new HttpError(400, "That's you. Choose somebody else.");
  const pid = id("sp"), token = secret(), asks = member || email;
  if (asks && db.get("SELECT COUNT(*) AS n FROM safe_people WHERE user_id=? AND at>?", user.id, new Date(Date.now() - 864e5).toISOString()).n >= 10) throw new HttpError(429, "That's enough requests for today. Try again tomorrow.");
  db.run("INSERT INTO safe_people (id,user_id,name,phone,email,member_id,status,token,at) VALUES (?,?,?,?,?,?,?,?,?)", pid, user.id, name, phone, email, member?.id || null, asks ? "asked" : "phone", token, now());
  let sent = false;
  if (member) { await notifyUser(member.id, { kind: "safe", title: `${user.name} trusts you`, body: "They want Simrah to tell you if they need help. Tap to agree or say no.", url: "/safe" }); sent = true; }
  else if (email && mailEnabled()) { const url = `${mailOrigin()}/safe/agree/${token}`; try { await sendMail({ to: email, subject: `${user.name} wants you as their trusted person`, text: `${user.name} chose you as someone to tell if they need help or don't arrive from a journey. Agree here: ${url}\n\nIf you don't know them, ignore this email. You will hear nothing more.`, html: letter({ title: `${first(user.name)} trusts you`, lines: [`${user.name} chose you as someone Simrah should tell if they need help, or don't arrive from a journey.`, "You will only be written to in those cases."], link: url, label: "Answer", note: "If you don't know them, ignore this email. You will hear nothing more." }) }); sent = true; } catch (e) { console.warn("[safe mail]", e.message); } }
  return { ...home(user), sent };
}
export const dropPerson = (user, pid) => { db.run("DELETE FROM safe_people WHERE id=? AND (user_id=? OR member_id=?)", str(pid, 40), user.id, user.id); return home(user); };
export function answer(user, pid, yes) { const p = db.get("SELECT * FROM safe_people WHERE id=? AND member_id=?", str(pid, 40), user.id); if (!p) throw new HttpError(404, "That request isn't here any more."); if (yes) db.run("UPDATE safe_people SET status='yes' WHERE id=?", p.id); else db.run("DELETE FROM safe_people WHERE id=?", p.id); notifyUser(p.user_id, { kind: "safe", title: yes ? `${first(user.name)} agreed` : `${first(user.name)} can't be your trusted person`, body: yes ? "They will be told if you need help." : "You can choose somebody else.", url: "/safe" }).catch(() => {}); return home(user); }
export function invitation(token) { ensure(); const p = db.get("SELECT * FROM safe_people WHERE token=? AND member_id IS NULL AND email<>''", str(token, 60)); if (!p) throw new HttpError(404, "This invitation isn't open any more."); return { from: nameOf(p.user_id), status: p.status }; }
export function answerInvitation(token, yes) { invitation(token); if (yes) db.run("UPDATE safe_people SET status='yes' WHERE token=?", token); else db.run("DELETE FROM safe_people WHERE token=?", token); return { ok: true, yes: !!yes }; }

export function saveCard(user, b) { const c = {}; for (const k of CARD) { const v = str(b[k], k === "note" ? 400 : 200); if (v) c[k] = v; } if (Object.keys(c).length) db.run("INSERT OR REPLACE INTO safe_cards (user_id,data,at) VALUES (?,?,?)", user.id, lock(c), now()); else db.run("DELETE FROM safe_cards WHERE user_id=?", user.id); return { card: c }; }

const cleanSpot = (s) => { const lat = Number(s?.lat), lng = Number(s?.lng); return s && s.lat != null && s.lng != null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat: +lat.toFixed(5), lng: +lng.toFixed(5), acc: Math.min(99999, Math.round(Number(s.acc) || 0)) } : null; };
/** Tells everyone who agreed, inside Simrah and by email. Returns how many were told; a failure for one never stops the rest. */
async function tell(w, { title, body }) {
  let n = 0; const url = `/safe/see/${w.key}`;
  await Promise.all(people(w.user_id).filter((p) => p.status === "yes").map(async (p) => {
    let ok = false; const mail = p.email || (p.member_id && db.get("SELECT email FROM users WHERE id=?", p.member_id)?.email);
    if (p.member_id) { try { await notifyUser(p.member_id, { kind: "safe", title, body, url, tag: `safe-${w.id}` }, { email: false }); ok = true; } catch { /* the email may still go */ } }
    if (mail && mailEnabled()) { try { await sendMail({ to: mail, subject: title, text: `${body}\n\n${link(w.key)}`, html: letter({ title, lines: [body], link: link(w.key), label: "Open their page", note: "If someone is in danger in Nigeria, call 112." }) }); ok = true; } catch (e) { console.warn("[safe mail]", e.message); } }
    if (ok) n++;
  }));
  return n;
}
export function startTrip(user, b) {
  if (current(user.id)) throw new HttpError(409, "A journey or an SOS is already running. End it first.");
  const due = Date.parse(b.dueAt), dest = str(b.dest, 120); if (!dest) throw new HttpError(400, "Where are you going?");
  if (!Number.isFinite(due) || due < Date.now() + 4 * 6e4 || due > Date.now() + 48 * 36e5) throw new HttpError(400, "Choose a time between 5 minutes and 48 hours from now.");
  if (!people(user.id).some((p) => p.status === "yes")) throw new HttpError(400, "Nobody has agreed to be told yet. Add a trusted person with Simrah or an email address, and ask them to agree.");
  const spot = cleanSpot(b.spot), wid = id("sw"); db.run("INSERT INTO safe_watch (id,user_id,kind,status,dest,note,due_at,grace,key,spot,spot_at,card,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)", wid, user.id, "trip", "on", dest, str(b.note, 300), new Date(due).toISOString(), GRACE.includes(+b.grace) ? +b.grace : 15, secret(), spot ? lock(spot) : null, spot ? now() : null, b.card ? 1 : 0, now());
  return home(user);
}
export function moreTime(user, minutes) { const w = current(user.id); if (!w || w.kind !== "trip" || w.status === "alerted") throw new HttpError(404, "No journey is running."); const at = Math.max(Date.now(), Date.parse(w.due_at)) + Math.min(720, Math.max(5, Math.round(+minutes) || 30)) * 6e4; db.run("UPDATE safe_watch SET due_at=?, status='on', asked_at=NULL WHERE id=?", new Date(at).toISOString(), w.id); return home(user); }
export function moved(user, b) { const w = current(user.id), s = cleanSpot(b); if (w && s) db.run("UPDATE safe_watch SET spot=?, spot_at=? WHERE id=?", lock(s), now(), w.id); return { ok: !!(w && s) }; }
export async function sos(user, b) {
  let w = current(user.id); const s = cleanSpot(b.spot);
  if (!w) { const wid = id("sw"); db.run("INSERT INTO safe_watch (id,user_id,kind,status,note,key,card,created_at) VALUES (?,?,?,?,?,?,?,?)", wid, user.id, "sos", "on", str(b.note, 300), secret(), b.card ? 1 : 0, now()); w = db.get("SELECT * FROM safe_watch WHERE id=?", wid); }
  if (s) db.run("UPDATE safe_watch SET spot=?, spot_at=? WHERE id=?", lock(s), now(), w.id); if (b.card) db.run("UPDATE safe_watch SET card=1 WHERE id=?", w.id);
  if (w.status === "alerted" && Date.now() - Date.parse(w.alerted_at) < 3 * 6e4) return { ...home(user), told: w.told }; // pressed again: they already know
  db.run("UPDATE safe_watch SET status='alerted', alerted_at=? WHERE id=?", now(), w.id);
  const told = await tell(w, { title: `SOS from ${user.name}`, body: `${first(user.name)} pressed SOS in Simrah and may need help now.${s || w.spot ? " Their last known place is on the page." : ""} Call them first.` });
  db.run("UPDATE safe_watch SET told=? WHERE id=?", told, w.id); return { ...home(user), told };
}
export async function safeNow(user) {
  const w = current(user.id); if (!w) return home(user); const alerted = w.status === "alerted";
  db.run("UPDATE safe_watch SET status='safe', ended_at=? WHERE id=?", now(), w.id);
  if (alerted) await tell(w, { title: `${user.name} is safe`, body: `${first(user.name)} told Simrah they are safe.` }); return home(user);
}
/** The page a trusted person opens. It works only once they were told, and closes 48 hours after it ended. */
export function see(key) {
  ensure(); const w = db.get("SELECT * FROM safe_watch WHERE key=?", str(key, 60)); if (!w || !w.alerted_at || (w.ended_at && Date.now() - Date.parse(w.ended_at) > KEEP_OPEN) || Date.now() - Date.parse(w.created_at) > 7 * 864e5) throw new HttpError(404, "This page isn't open.");
  const over = w.status === "safe"; return { name: nameOf(w.user_id), kind: w.kind, status: w.status, dest: w.dest, note: w.note, dueAt: w.due_at, alertedAt: w.alerted_at, endedAt: w.ended_at, spot: over ? null : open(w.spot), spotAt: over ? null : w.spot_at, card: w.card && !over ? cardOf(w.user_id) : null };
}
let running = false;
/** Every minute: "have you arrived?" at the time, then the trusted people once the waiting time is over. */
export async function runSafe() {
  if (running) return 0; running = true; let n = 0;
  try {
    ensure();
    for (const w of db.all("SELECT * FROM safe_watch WHERE status='on' AND kind='trip' AND due_at<=? LIMIT 200", now())) { db.run("UPDATE safe_watch SET status='asked', asked_at=? WHERE id=?", now(), w.id); await notifyUser(w.user_id, { kind: "safe", title: "Have you arrived?", body: `Tap “I'm safe”, or your trusted people will be told in ${w.grace} minutes.`, url: "/safe", tag: `safe-${w.id}` }).catch(() => {}); n++; }
    for (const w of db.all("SELECT * FROM safe_watch WHERE status='asked' LIMIT 200")) {
      if (Date.parse(w.asked_at) + w.grace * 6e4 > Date.now()) continue; const name = nameOf(w.user_id);
      if (!db.run("UPDATE safe_watch SET status='alerted', alerted_at=? WHERE id=? AND status='asked'", now(), w.id).changes) continue;
      const told = await tell(w, { title: `${name} hasn't arrived`, body: `${first(name)} was going to ${w.dest} and hasn't told Simrah they arrived. Call them first.` }); db.run("UPDATE safe_watch SET told=? WHERE id=?", told, w.id); n++;
      await notifyUser(w.user_id, { kind: "safe", title: "Your trusted people were told", body: "Tap “I'm safe” to tell them you are fine.", url: "/safe", tag: `safe-${w.id}` }).catch(() => {});
    }
    db.run("DELETE FROM safe_watch WHERE created_at<?", new Date(Date.now() - 30 * 864e5).toISOString());
  } finally { running = false; } return n;
}
