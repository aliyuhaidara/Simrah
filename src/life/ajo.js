// v2.96 Ajo / Esusu: a savings circle where each person takes the pot in turn. Simrah never holds the money; it keeps the turns, who has paid
// (said by the payer, confirmed by the one who received it) and a history where every line is chained to the one before, so a changed line shows.
import { db, now } from "../db.js";
import { HttpError } from "../http.js";
import { notifyUser } from "../inbox.js";
import { ensure, first, id, isDay, money, naira, secret, sha, stamp, str, today } from "./store.js";

export const EVERY = { day: "every day", week: "every week", "2weeks": "every two weeks", month: "every month" };
const MAX = 60;
/** The day round n falls on. Months keep the starting day, or the last day of a shorter month. */
export function dueDay(start, every, n) {
  const [y, m, d] = start.split("-").map(Number), k = n - 1;
  if (every === "month") { const last = new Date(Date.UTC(y, m - 1 + k + 1, 0)).getUTCDate(); return new Date(Date.UTC(y, m - 1 + k, Math.min(d, last))).toISOString().slice(0, 10); }
  return new Date(Date.UTC(y, m - 1, d + k * { day: 1, week: 7, "2weeks": 14 }[every])).toISOString().slice(0, 10);
}
/** The draw. The seed is made, and its fingerprint shown to everyone, before anyone joins; so nobody can choose the order. */
export const drawOrder = (seed, ids) => [...ids].sort((a, b) => (sha(`${seed}|${a}`) < sha(`${seed}|${b}`) ? -1 : 1));

const lineHash = (prev, l, ajoId) => stamp("ajo", `${ajoId}|${prev}|${l.n}|${l.at}|${l.who}|${l.what}`);
function log(ajoId, who, what) { const last = db.get("SELECT n, hash FROM ajo_log WHERE ajo_id=? ORDER BY n DESC LIMIT 1", ajoId), l = { n: (last?.n || 0) + 1, at: now(), who: str(who, 80), what: str(what, 300) }; db.run("INSERT INTO ajo_log (ajo_id,n,at,who,what,hash) VALUES (?,?,?,?,?,?)", ajoId, l.n, l.at, l.who, l.what, lineHash(last?.hash || "", l, ajoId)); }
export function intactLog(ajoId) { let prev = "", n = 0; for (const l of db.all("SELECT * FROM ajo_log WHERE ajo_id=? ORDER BY n", ajoId)) { if (l.n !== ++n || lineHash(prev, l, ajoId) !== l.hash) return false; prev = l.hash; } return true; }

const peopleOf = (a) => db.all("SELECT * FROM ajo_people WHERE ajo_id=? ORDER BY pos IS NULL, pos, at", a.id);
const members = (a) => peopleOf(a).filter((p) => p.status !== "new");
const mayRun = (a, uid) => a.owner_id === uid;
function find(user, aid) { ensure(); const a = db.get("SELECT * FROM ajos WHERE id=?", str(aid, 40)); if (!a || !(mayRun(a, user.id) || db.get("SELECT 1 AS x FROM ajo_people WHERE ajo_id=? AND user_id=? AND status='in'", a.id, user.id))) throw new HttpError(404, "That circle isn't in your list."); return a; }
const owned = (user, aid) => { const a = find(user, aid); if (!mayRun(a, user.id)) throw new HttpError(403, "Only the person running the circle can do that."); return a; };
const tell = (uids, title, body, url) => { for (const u of new Set(uids.filter(Boolean))) notifyUser(u, { kind: "ajo", title, body, url }).catch(() => {}); };

function out(a, uid, full = true) {
  const all = peopleOf(a), ps = all.filter((p) => p.status !== "new"), n = ps.length, me = ps.find((p) => p.user_id === uid && p.status === "in"), pays = a.status === "forming" ? [] : db.all("SELECT * FROM ajo_pays WHERE ajo_id=?", a.id);
  const at = (r, pid, kind = "in") => pays.find((p) => p.round === r && p.person_id === pid && p.kind === kind)?.status || "";
  const rounds = a.status === "forming" ? [] : ps.map((taker) => { const r = taker.pos, payers = ps.filter((p) => p.id !== taker.id); return { n: r, due: dueDay(a.start, a.every, r), taker: taker.id, takerName: taker.name, mine: taker.id === me?.id, paid: payers.filter((p) => at(r, p.id) === "yes").length, of: payers.length, got: at(r, taker.id, "out") === "yes", ...(full ? { pays: payers.map((p) => ({ id: p.id, name: p.name, status: at(r, p.id), mine: p.id === me?.id })) } : { iPaid: me ? at(r, me.id) : "" }) }; });
  const cur = rounds.find((r) => r.paid < r.of) || null, paidOn = (p) => rounds.reduce((s, r) => s + (r.taker !== p.id && r.due < today() && at(r.n, p.id) !== "yes" ? 1 : 0), 0);
  return { id: a.id, key: a.key, name: a.name, amount: a.amount, every: a.every, everyName: EVERY[a.every], start: a.start, status: a.status, runs: mayRun(a, uid), people: n, pot: a.amount * Math.max(0, n - 1), me: me?.id || null, myTurn: me?.pos || null, myDay: me?.pos ? dueDay(a.start, a.every, me.pos) : null, now: cur ? cur.n : null, due: cur?.due || null, taker: cur?.takerName || null,
    ...(full ? { rounds, promise: a.promise, seed: a.status === "forming" ? null : a.seed, list: all.map((p) => ({ id: p.id, name: p.name, pos: p.pos, status: p.status, linked: !!p.user_id && p.status === "in", mine: p.user_id === uid, behind: a.status === "running" ? paidOn(p) : 0, ...(p.status === "asked" || p.status === "new" ? { account: mayRun(a, uid) ? db.get("SELECT name FROM users WHERE id=?", p.user_id)?.name : undefined } : {}) })), log: db.all("SELECT n, at, who, what FROM ajo_log WHERE ajo_id=? ORDER BY n DESC LIMIT 200", a.id), intact: intactLog(a.id) } : {}) };
}
export const list = (user) => { ensure(); return { circles: db.all("SELECT DISTINCT a.* FROM ajos a LEFT JOIN ajo_people p ON p.ajo_id=a.id AND p.user_id=? AND p.status='in' WHERE a.owner_id=? OR p.id IS NOT NULL ORDER BY a.created_at DESC LIMIT 60", user.id, user.id).map((a) => out(a, user.id, false)) }; };
export const view = (user, aid) => out(find(user, aid), user.id);

export function create(user, b) {
  ensure(); if (db.get("SELECT COUNT(*) AS n FROM ajos WHERE owner_id=?", user.id).n >= 20) throw new HttpError(400, "You can run up to 20 circles. Delete one you no longer need.");
  const name = str(b.name, 60), amount = money(b.amount), every = EVERY[b.every] ? b.every : "month"; if (name.length < 2) throw new HttpError(400, "Give the circle a name."); if (!amount) throw new HttpError(400, "How much does each person pay?"); if (!isDay(b.start) || b.start < today()) throw new HttpError(400, "Choose the first payment day, from today on.");
  const names = [...new Set((Array.isArray(b.people) ? b.people : []).map((n) => str(n, 60)).filter((n) => n.length > 1))].slice(0, MAX - 1), aid = id("aj"), seed = secret();
  db.tx(() => { db.run("INSERT INTO ajos (id,key,owner_id,name,amount,every,start,status,seed,promise,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)", aid, secret(), user.id, name, amount, every, b.start, "forming", seed, sha(seed), now()); if (b.me !== false) db.run("INSERT INTO ajo_people (id,ajo_id,name,user_id,status,at) VALUES (?,?,?,?,?,?)", id("ap"), aid, user.name, user.id, "in", now()); for (const n of names) db.run("INSERT INTO ajo_people (id,ajo_id,name,status,at) VALUES (?,?,?,?,?)", id("ap"), aid, n, "name", now()); log(aid, user.name, `Started the circle: ${naira(amount)} ${EVERY[every]}`); });
  return view(user, aid);
}
export function addPerson(user, aid, name) { const a = owned(user, aid), n = str(name, 60); if (a.status !== "forming") throw new HttpError(409, "The turns are already set, so nobody can be added."); if (n.length < 2) throw new HttpError(400, "What is their name?"); const ps = members(a); if (ps.length >= MAX) throw new HttpError(400, `A circle can have up to ${MAX} people.`); if (ps.some((p) => p.name.toLowerCase() === n.toLowerCase())) throw new HttpError(400, "Someone with that name is already in. Add their surname."); db.run("INSERT INTO ajo_people (id,ajo_id,name,status,at) VALUES (?,?,?,?,?)", id("ap"), a.id, n, "name", now()); log(a.id, user.name, `Added ${n}`); return out(a, user.id); }
export function removePerson(user, aid, pid) { const a = find(user, aid), p = db.get("SELECT * FROM ajo_people WHERE id=? AND ajo_id=?", str(pid, 40), a.id); if (!p) throw new HttpError(404, "They aren't in this circle."); if (!mayRun(a, user.id) && p.user_id !== user.id) throw new HttpError(403, "Only the person running the circle can do that."); if (a.status !== "forming") throw new HttpError(409, "The turns are already set, so nobody can leave the list. Settle it between you, then close the circle."); db.run("DELETE FROM ajo_people WHERE id=?", p.id); log(a.id, user.name, p.user_id === user.id ? "Left the circle" : `Removed ${p.name}`); return mayRun(a, user.id) ? out(a, user.id) : { gone: true }; }

/** What a person sees when they open the invitation link. */
export function invitation(user, key) { ensure(); const a = db.get("SELECT * FROM ajos WHERE key=?", str(key, 60)); if (!a || a.status === "closed") throw new HttpError(404, "This invitation isn't open any more."); const ps = peopleOf(a), mine = ps.find((p) => p.user_id === user.id); return { id: a.id, name: a.name, by: a.owner_id ? db.get("SELECT name FROM users WHERE id=?", a.owner_id)?.name : "", amount: a.amount, everyName: EVERY[a.every], start: a.start, status: a.status, people: ps.filter((p) => p.status !== "new").length, state: mayRun(a, user.id) || mine?.status === "in" ? "in" : mine ? "asked" : "", names: ps.filter((p) => p.status === "name").map((p) => ({ id: p.id, name: p.name })) }; }
export function join(user, key, pid) {
  const v = invitation(user, key); if (v.state) return v; const a = db.get("SELECT * FROM ajos WHERE id=?", v.id);
  if (pid) { if (!db.run("UPDATE ajo_people SET user_id=?, status='asked' WHERE id=? AND ajo_id=? AND status='name'", user.id, str(pid, 40), a.id).changes) throw new HttpError(409, "Somebody already took that name."); }
  else { if (a.status !== "forming") throw new HttpError(409, "The turns are already set. Choose your name from the list, if it is there."); if (peopleOf(a).length >= MAX + 10) throw new HttpError(400, "This circle is full."); db.run("INSERT INTO ajo_people (id,ajo_id,name,user_id,status,at) VALUES (?,?,?,?,?,?)", id("ap"), a.id, str(user.name, 60), user.id, "new", now()); }
  tell([a.owner_id], `${user.name} wants to join ${a.name}`, "Tap to let them in or say no.", `/ajo/${a.id}`); return invitation(user, key);
}
export function answer(user, aid, pid, yes) { const a = owned(user, aid), p = db.get("SELECT * FROM ajo_people WHERE id=? AND ajo_id=? AND status IN ('asked','new')", str(pid, 40), a.id); if (!p) throw new HttpError(404, "That request isn't here any more.");
  if (yes && p.status === "new" && (a.status !== "forming" || members(a).length >= MAX)) throw new HttpError(409, a.status === "forming" ? "The circle is full." : "The turns are already set, so nobody can be added.");
  if (yes) { db.run("UPDATE ajo_people SET status='in' WHERE id=?", p.id); log(a.id, user.name, `Let ${p.name} in`); } else if (p.status === "new") db.run("DELETE FROM ajo_people WHERE id=?", p.id); else db.run("UPDATE ajo_people SET status='name', user_id=NULL WHERE id=?", p.id);
  tell([p.user_id], yes ? `You're in ${a.name}` : `${a.name} didn't let you in`, yes ? "See the turns and mark what you pay." : "", yes ? `/ajo/${a.id}` : "/ajo"); return out(a, user.id); }

/** Sets the turns: a draw nobody can steer, or an order everyone agreed. After this they can't change. */
export function begin(user, aid, b = {}) {
  const a = owned(user, aid); if (a.status !== "forming") throw new HttpError(409, "The turns are already set."); const ps = members(a); if (ps.length < 2) throw new HttpError(400, "A circle needs at least two people."); if (ps.some((p) => p.status === "asked")) throw new HttpError(400, "Answer the people waiting to join first.");
  const given = Array.isArray(b.order) ? b.order.map(String) : null; if (given && (new Set(given).size !== ps.length || given.length !== ps.length || !ps.every((p) => given.includes(p.id)))) throw new HttpError(400, "The order must have everyone once."); const start = a.start < today() ? today() : a.start, order = given || drawOrder(a.seed, ps.map((p) => p.id));
  db.tx(() => { order.forEach((pid, i) => db.run("UPDATE ajo_people SET pos=? WHERE id=?", i + 1, pid)); db.run("DELETE FROM ajo_people WHERE ajo_id=? AND status='new'", a.id); db.run("UPDATE ajos SET status='running', start=? WHERE id=?", start, a.id); log(a.id, user.name, `${given ? "Set the turns by agreement" : "Drew the turns"}: ${order.map((pid, i) => `${i + 1}. ${ps.find((p) => p.id === pid).name}`).join(", ")}`); });
  tell(ps.map((p) => p.user_id).filter((u) => u !== user.id), `The turns are set in ${a.name}`, "Tap to see when it's yours.", `/ajo/${a.id}`); return view(user, a.id);
}
/** what: "paid" (I paid / they paid), "no" (it didn't come), "got" (the pot was received). */
export function mark(user, aid, b) {
  const a = find(user, aid); if (a.status !== "running") throw new HttpError(409, a.status === "forming" ? "Set the turns first." : "This circle is finished."); const ps = members(a), r = Number(b.round), taker = ps.find((p) => p.pos === r), url = `/ajo/${a.id}`; if (!taker) throw new HttpError(400, "That turn isn't in the circle.");
  const iTake = taker.user_id === user.id && taker.status === "in", takerHere = taker.user_id && taker.status === "in", runs = mayRun(a, user.id);
  if (b.what === "got") { if (!iTake && !(runs && !takerHere)) throw new HttpError(403, `${taker.name} says when they have received it.`); if (db.run("INSERT OR IGNORE INTO ajo_pays (ajo_id,round,person_id,kind,status,at) VALUES (?,?,?,?,?,?)", a.id, r, taker.id, "out", "yes", now()).changes) log(a.id, user.name, `Turn ${r}: ${taker.name} received the pot`); return view(user, a.id); }
  const p = ps.find((x) => x.id === String(b.person)); if (!p || p.id === taker.id) throw new HttpError(400, "They don't pay in this turn."); const own = p.user_id === user.id && p.status === "in", sure = iTake || (runs && (!own || !takerHere)), was = db.get("SELECT status FROM ajo_pays WHERE ajo_id=? AND round=? AND person_id=? AND kind='in'", a.id, r, p.id)?.status;
  if (!own && !sure) throw new HttpError(403, `Only ${taker.name} or the person running the circle can confirm that.`);
  if (b.what === "no") { if (!was) return view(user, a.id); if (was === "yes" && !sure) throw new HttpError(403, "This payment was confirmed. Ask the person who received it."); db.run("DELETE FROM ajo_pays WHERE ajo_id=? AND round=? AND person_id=? AND kind='in'", a.id, r, p.id); log(a.id, user.name, `Turn ${r}: took back ${p.name}'s payment`); if (!own) tell([p.user_id], `Your payment to ${a.name} wasn't confirmed`, `Turn ${r}, ${naira(a.amount)}. Talk to ${first(taker.name)}.`, url); }
  else { const st = sure ? "yes" : "said"; if (was === "yes" || was === st) return view(user, a.id); db.run("INSERT OR REPLACE INTO ajo_pays (ajo_id,round,person_id,kind,status,at) VALUES (?,?,?,?,?,?)", a.id, r, p.id, "in", st, now()); log(a.id, user.name, sure ? `Turn ${r}: confirmed ${naira(a.amount)} from ${p.name}` : `Turn ${r}: said they paid ${naira(a.amount)}`); if (!sure) tell([takerHere ? taker.user_id : a.owner_id], `${p.name} says they paid ${naira(a.amount)}`, `${a.name}, turn ${r}. Tap to confirm if it came.`, url); else if (!own) tell([p.user_id], `Your ${naira(a.amount)} was confirmed`, `${a.name}, turn ${r}.`, url); }
  const v = view(user, a.id); if (!v.now && v.status === "running") { db.run("UPDATE ajos SET status='done' WHERE id=?", a.id); log(a.id, user.name, "Everyone has paid every turn. The circle is complete"); tell(ps.map((x) => x.user_id), `${a.name} is complete`, "Everyone paid every turn.", url); return view(user, a.id); } return v;
}
export function close(user, aid) { const a = owned(user, aid); if (a.status === "running") { db.run("UPDATE ajos SET status='closed' WHERE id=?", a.id); log(a.id, user.name, "Closed the circle before the end"); tell(members(a).map((p) => p.user_id).filter((u) => u !== user.id), `${a.name} was closed`, "The history is still there.", `/ajo/${a.id}`); return view(user, a.id); } if (a.status !== "forming" && members(a).some((p) => p.user_id && p.user_id !== user.id)) throw new HttpError(409, "The others still need this history, so it stays."); db.tx(() => { for (const t of ["ajo_people", "ajo_pays", "ajo_log"]) db.run(`DELETE FROM ${t} WHERE ajo_id=?`, a.id); db.run("DELETE FROM ajos WHERE id=?", a.id); }); return { gone: true }; }

/** The day before, and on the day: whoever hasn't paid, and whoever's turn it is. */
export async function runAjo() {
  ensure(); let n = 0; const t = today(), next = new Date(Date.parse(`${t}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);
  for (const a of db.all("SELECT * FROM ajos WHERE status='running' AND reminded<>? LIMIT 5000", t)) {
    const v = out(a, ""), r = v.rounds.find((x) => x.due === t || (x.due === next && a.every !== "day")); if (!r) continue; db.run("UPDATE ajos SET reminded=? WHERE id=?", t, a.id); const when = r.due === t ? "today" : "tomorrow", who = new Map(peopleOf(a).filter((p) => p.status === "in").map((p) => [p.id, p.user_id]));
    for (const p of r.pays) if (!p.status && who.get(p.id)) { await notifyUser(who.get(p.id), { kind: "ajo", title: `${naira(a.amount)} is due ${when}`, body: `${a.name}: it's ${first(r.takerName)}'s turn.`, url: `/ajo/${a.id}` }).catch(() => {}); n++; }
    if (who.get(r.taker)) { await notifyUser(who.get(r.taker), { kind: "ajo", title: `It's your turn ${when}`, body: `${a.name}: confirm each payment as it comes.`, url: `/ajo/${a.id}` }).catch(() => {}); n++; }
  }
  return n;
}
