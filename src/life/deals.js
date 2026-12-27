// v2.96 Handshake: an agreement two people sign on their own phones. Once both signed, nothing in it can be changed: the text,
// the names and the times are hashed and stamped with Simrah's key, and anyone holding the link can check that it still matches.
import { db, now, parse, json } from "../db.js";
import { HttpError } from "../http.js";
import { notifyUser } from "../inbox.js";
import { callHooks } from "../messages.js";
import { ensure, first, id, isDay, money, naira, nameOf, secret, sha, stamp, str, today } from "./store.js";

export const KINDS = { loan: "Loan", sale: "Buying and selling", work: "Work or service", rent: "Rent", other: "Agreement" };
const signature = (b, user) => { const name = str(b?.name, 80), ink = String(b?.ink || ""); if (name.length < 3) throw new HttpError(400, "Type your full name to sign."); if (ink.length < 20 || ink.length > 12000 || !/^[ML0-9 .,-]+$/.test(ink)) throw new HttpError(400, "Sign in the box with your finger."); return { name, ink, at: now(), user: sha(user.id).slice(0, 16) }; };
const hashOf = (id, data) => sha(`${id}|${data}`);
const sealOf = (d, sigWith) => stamp("deal", `${d.id}|${d.hash}|${d.sig_by}|${sigWith}`);
const intact = (d) => hashOf(d.id, d.data) === d.hash && (!d.signed_at || sealOf(d, d.sig_with) === d.seal);
const roleOf = (d, uid) => (d.by_user === uid ? "by" : d.with_user === uid ? "with" : "");

function clean(b) {
  const kind = KINDS[b.kind] ? b.kind : "other", title = str(b.title, 100), terms = str(b.terms, 4000), amount = money(b.amount);
  if (title.length < 3) throw new HttpError(400, "Give the agreement a short title."); if (terms.length < 10) throw new HttpError(400, "Write what was agreed, in plain words."); if (kind === "loan" && !amount) throw new HttpError(400, "How much is the loan?");
  const parts = (Array.isArray(b.parts) ? b.parts : []).slice(0, 36).map((p) => ({ due: String(p?.due || ""), amount: money(p?.amount) })).filter((p) => isDay(p.due) && p.amount).sort((x, y) => (x.due < y.due ? -1 : 1));
  if (parts.length && !amount) throw new HttpError(400, "Add the full amount first."); if (parts.length && parts.reduce((n, p) => n + p.amount, 0) !== amount) throw new HttpError(400, `The payments must add up to ${naira(amount)}.`);
  return { v: 1, kind, title, terms, amount, payer: amount ? (b.payer === "by" ? "by" : "with") : "", parts, other: str(b.other, 80) };
}
const paysOf = (did) => db.all("SELECT id, by_user, amount, note, status, at FROM deal_pays WHERE deal_id=? ORDER BY at", did);
function out(d, uid, full = true) {
  const data = parse(d.data, {}), role = roleOf(d, uid), sb = parse(d.sig_by, {}), sw = parse(d.sig_with, null), pays = d.signed_at ? paysOf(d.id) : [], paid = pays.filter((p) => p.status === "yes").reduce((n, p) => n + p.amount, 0);
  let left = paid, next = null; for (const p of data.parts || []) { if (left >= p.amount) left -= p.amount; else { next = { due: p.due, amount: p.amount - left }; break; } }
  const strip = (s) => s && ({ name: s.name, ink: s.ink, at: s.at });
  return { id: d.id, key: d.key, status: d.status, ...data, kindName: KINDS[data.kind], role, mine: role === "by", byName: sb.name, withName: sw?.name || data.other || (d.invited ? nameOf(d.invited) : ""), createdAt: d.created_at, signedAt: d.signed_at, paid, left: Math.max(0, (data.amount || 0) - paid), next, late: !!next && d.status === "signed" && next.due < today(), iPay: !!data.payer && data.payer === role, waiting: pays.filter((p) => p.status === "said").length, ...(full ? { sigs: [strip(sb), strip(sw)], intact: intact(d), code: d.hash.slice(0, 12).toUpperCase(), pays: pays.map((p) => ({ id: p.id, amount: p.amount, note: p.note, status: p.status, at: p.at, mine: p.by_user === uid })) } : {}) };
}
const mine = (user, did) => { ensure(); const d = db.get("SELECT * FROM deals WHERE id=?", str(did, 40)); if (!d || !roleOf(d, user.id)) throw new HttpError(404, "That agreement isn't in your list."); return d; };
const tellOther = (d, uid, title, body) => { const to = roleOf(d, uid) === "by" ? d.with_user || d.invited : d.by_user; if (to) notifyUser(to, { kind: "deal", title, body, url: `/handshake/${d.key}` }).catch(() => {}); };

export const list = (user) => { ensure(); return { deals: db.all("SELECT * FROM deals WHERE by_user=? OR with_user=? OR (invited=? AND status='open') ORDER BY created_at DESC LIMIT 200", user.id, user.id, user.id).map((d) => out(d, user.id, false)) }; };
export function create(user, b) {
  ensure(); if (db.get("SELECT COUNT(*) AS n FROM deals WHERE by_user=? AND created_at>?", user.id, new Date(Date.now() - 864e5).toISOString()).n >= 20) throw new HttpError(429, "That's enough new agreements for today.");
  const data = json(clean(b)), to = str(b.to, 160), p = to ? callHooks.findPerson(to) : null; if (p?.id === user.id) throw new HttpError(400, "The other person can't be you."); if (to && !p) throw new HttpError(404, "Nobody on Simrah has that exact email or phone number. Leave it empty and send them the link instead.");
  const did = id("hs"), sig = json(signature(b.sign, user)); db.run("INSERT INTO deals (id,key,by_user,invited,status,data,hash,sig_by,created_at) VALUES (?,?,?,?,?,?,?,?,?)", did, secret(), user.id, p?.id || null, "open", data, hashOf(did, data), sig, now());
  const d = db.get("SELECT * FROM deals WHERE id=?", did); tellOther(d, user.id, `${user.name} sent you an agreement`, `“${parse(data, {}).title}”. Read it before you sign.`); return out(d, user.id);
}
/** By its link. While it is open anyone signed in with the link can read it (unless it was sent to one person); afterwards only the two of them. */
export function byKey(user, key) {
  ensure(); const d = db.get("SELECT * FROM deals WHERE key=?", str(key, 60)); if (!d) throw new HttpError(404, "This agreement isn't here any more.");
  if (roleOf(d, user.id) || (d.status === "open" && (!d.invited || d.invited === user.id))) return { ...out(d, user.id), canSign: d.status === "open" && d.by_user !== user.id }; throw new HttpError(403, "This agreement is between two other people.");
}
export function sign(user, key, b) {
  const v = byKey(user, key); if (!v.canSign) throw new HttpError(409, v.mine ? "You already signed. The other person signs on their own phone." : "This agreement isn't open for signing.");
  if (String(b.code || "") !== v.code) throw new HttpError(409, "This isn't the agreement you were reading. Open it again."); const d = db.get("SELECT * FROM deals WHERE id=?", v.id), sig = json(signature(b.sign, user));
  if (!db.run("UPDATE deals SET with_user=?, sig_with=?, seal=?, status='signed', signed_at=? WHERE id=? AND status='open'", user.id, sig, sealOf(d, sig), now(), d.id).changes) throw new HttpError(409, "Somebody signed it a moment ago.");
  const s = db.get("SELECT * FROM deals WHERE id=?", d.id); tellOther(s, user.id, `${user.name} signed`, `“${v.title}” is signed by both of you.`); return { ...out(s, user.id), canSign: false };
}
export function refuse(user, key) { const v = byKey(user, key); if (v.status !== "open") throw new HttpError(409, "Only an agreement that isn't signed can be withdrawn."); const d = db.get("SELECT * FROM deals WHERE id=?", v.id); if (d.by_user === user.id) { db.run("DELETE FROM deals WHERE id=? AND status='open'", d.id); return { gone: true }; } if (d.invited !== user.id) throw new HttpError(403, "Just don't sign it. Only the person it was sent to can refuse it."); db.run("UPDATE deals SET status='refused', ended_at=? WHERE id=?", now(), d.id); notifyUser(d.by_user, { kind: "deal", title: `${user.name} didn't sign`, body: `“${v.title}” was refused.`, url: `/handshake/${d.key}` }).catch(() => {}); return { gone: true }; }
export function pay(user, did, b) {
  const d = mine(user, did), v = out(d, user.id), amount = money(b.amount); if (d.status !== "signed" || !v.amount) throw new HttpError(409, "Payments are kept once both of you have signed."); if (!amount || amount > v.left) throw new HttpError(400, `Enter an amount up to ${naira(v.left)}.`);
  // the person receiving money knows it came; the person paying has to be confirmed by the one who received it
  const pid = id("hp"), sure = !v.iPay; db.run("INSERT INTO deal_pays (id,deal_id,by_user,amount,note,status,at) VALUES (?,?,?,?,?,?,?)", pid, d.id, user.id, amount, str(b.note, 120), sure ? "yes" : "said", now());
  tellOther(d, user.id, sure ? `${first(user.name)} received ${naira(amount)}` : `${first(user.name)} says they paid ${naira(amount)}`, sure ? `For “${v.title}”.` : `For “${v.title}”. Tap to confirm if you received it.`); return finish(d, user);
}
export function answerPay(user, did, pid, yes) { const d = mine(user, did), p = db.get("SELECT * FROM deal_pays WHERE id=? AND deal_id=? AND status='said'", str(pid, 40), d.id); if (!p) throw new HttpError(404, "That payment was already answered."); if (p.by_user === user.id) throw new HttpError(403, "The other person confirms this one."); const v = out(d, user.id); if (yes && p.amount > v.left) throw new HttpError(409, "That is more than what is left."); db.run("UPDATE deal_pays SET status=?, answered_at=? WHERE id=?", yes ? "yes" : "no", now(), p.id); tellOther(d, user.id, yes ? `${first(user.name)} confirmed ${naira(p.amount)}` : `${first(user.name)} says ${naira(p.amount)} didn't arrive`, `For “${v.title}”.`); return finish(d, user); }
function finish(d, user) { const v = out(db.get("SELECT * FROM deals WHERE id=?", d.id), user.id); if (v.amount && !v.left && v.status === "signed") { db.run("UPDATE deals SET status='done', ended_at=? WHERE id=?", now(), d.id); tellOther(d, user.id, "Fully paid", `“${v.title}” is complete.`); return out(db.get("SELECT * FROM deals WHERE id=?", d.id), user.id); } return v; }
/** For anyone with the link: is it real, and unchanged? Never the terms, the amount or the full names. */
export function check(key) { ensure(); const d = db.get("SELECT * FROM deals WHERE key=?", str(key, 60)); if (!d) return { found: false }; const short = (n) => { const w = String(n || "").split(/\s+/).filter(Boolean); return w.length > 1 ? `${w[0]} ${w.at(-1)[0]}.` : w[0] || ""; }; return { found: true, intact: intact(d), status: d.status, kind: KINDS[parse(d.data, {}).kind], people: [short(parse(d.sig_by, {}).name), d.sig_with ? short(parse(d.sig_with, {}).name) : ""].filter(Boolean), signedAt: d.signed_at, code: d.hash.slice(0, 12).toUpperCase() }; }
/** Once the day before a payment is due, once on the day, and once when it is three days late. Only the person who pays is told. */
export async function runDeals() {
  ensure(); let n = 0; const t = today(), day = (k) => new Date(Date.parse(`${t}T00:00:00Z`) + k * 864e5).toISOString().slice(0, 10);
  for (const d of db.all("SELECT * FROM deals WHERE status='signed' LIMIT 5000")) { const uid = parse(d.data, {}).payer === "by" ? d.by_user : d.with_user; if (!uid) continue; const v = out(d, uid, false); if (!v.next) continue; const when = { [day(1)]: "tomorrow", [t]: "today", [day(-3)]: "three days ago" }[v.next.due], tag = `${t}`; if (!when || d.reminded === tag) continue; db.run("UPDATE deals SET reminded=? WHERE id=?", tag, d.id); await notifyUser(uid, { kind: "deal", title: when === "three days ago" ? `${naira(v.next.amount)} was due ${when}` : `${naira(v.next.amount)} is due ${when}`, body: `For “${v.title}”.`, url: `/handshake/${d.key}` }).catch(() => {}); n++; }
  return n;
}
