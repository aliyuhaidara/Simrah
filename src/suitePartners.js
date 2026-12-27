// v3.0 Audit House, Connections: partners (a bank, a regulator, another firm) with keys of their own, the sealed packs sent
// both ways, the record of what was done, and transactions fetched with a practice's own Paystack, Mono or bank key.
// The rules are those of Haidar IT Solutions' own gateway. A partner's system calls /api/suite/partner?do=… and signs every
// request, so it needs no Simrah account and carries no cookie.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { config } from "./config.js";
import { db, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { masterKey, seal, unseal } from "./secretBox.js";
import { ensureSuites, getJson, limit, teamOf } from "./suites.js";

const stop = (status, message) => { throw new HttpError(status, message); };
const sha = (s) => createHash("sha256").update(s).digest("hex");
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const WINDOW = 300, KINDS = ["return", "statement", "report", "evidence", "letter", "other"], ANSWERS = ["received", "accepted", "rejected", "query"];

function text(d, k, most, needed = true) {
  const v = typeof d?.[k] === "string" ? d[k].replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim() : "";
  if (needed && !v) stop(400, `Missing: ${k}.`);
  if (v.length > most) stop(400, `Too long: ${k}.`);
  return v;
}

/* ---------- the record: each line is sealed over the one before it, so an old line cannot be changed unseen ---------- */
const ZERO = "0".repeat(64);
const lineSeal = (last, r) => createHmac("sha256", masterKey(config.dataDir)).update(JSON.stringify([last, r.t, r.team, r.who, r.what])).digest("hex");
function record(team, who, what) {
  const last = db.get("SELECT seal FROM suite_record WHERE team=? ORDER BY n DESC LIMIT 1", team)?.seal || ZERO, r = { t: now(), team, who, what };
  db.run("INSERT INTO suite_record (team, t, who, what, seal) VALUES (?,?,?,?,?)", team, r.t, who, what, lineSeal(last, r));
}
function recordOf(team) {
  let last = null, unbroken = true; const all = db.all("SELECT * FROM suite_record WHERE team=? ORDER BY n DESC LIMIT 5000", team).reverse();
  for (const r of all) { if (last !== null && !same(lineSeal(last, r), r.seal)) unbroken = false; last = r.seal; }
  return { unbroken, rows: all.slice(-200).reverse().map((r) => ({ t: r.t, who: r.who, what: r.what, client: "" })) };
}

/* ---------- packs ---------- */
const factsOf = (r) => ({ id: r.id, way: r.way, partner: r.partner, status: r.status, at: r.at, ...parse(r.facts, {}) });
function savePack(team, d, way, p) {
  const kind = text(d, "kind", 20); if (!KINDS.includes(kind)) stop(400, `Unknown kind. Use one of: ${KINDS.join(", ")}.`);
  if (typeof d.data !== "string" || !d.data) stop(400, "Missing: data.");
  if (d.data.length > 5_000_000) stop(413, "This is larger than 5 MB. Send it in parts.");
  const print = sha(d.data); if (!same(print, text(d, "sha256", 64).toLowerCase())) stop(422, "The seal does not match the data, so it was not accepted.");
  if (db.get("SELECT COUNT(*) AS n FROM suite_packs WHERE team=?", team).n >= 500) stop(409, "This practice already keeps 500 packs. Remove a partner's old packs first.");
  const id = `P${now().slice(2, 10).replace(/-/g, "")}${randomBytes(6).toString("hex")}`;
  const facts = { name: p.name, kind, title: text(d, "title", 160), period: text(d, "period", 40, false), file: text(d, "file", 120).replace(/[^A-Za-z0-9._ -]/g, "_"), bytes: Buffer.byteLength(d.data), sha256: print, reference: "", note: "" };
  db.run("INSERT INTO suite_packs VALUES (?,?,?,?,?,?,?,?)", id, team, way, p.key, "sent", JSON.stringify(facts), seal(config.dataDir, d.data), now());
  return factsOf(db.get("SELECT * FROM suite_packs WHERE id=?", id));
}
const findPack = (team, id) => db.get("SELECT * FROM suite_packs WHERE id=? AND team=?", String(id || ""), team) || stop(404, "No pack has that number.");
function openPack(r) { const f = factsOf(r), data = unseal(config.dataDir, r.data); if (!same(sha(data), f.sha256)) stop(500, "This pack no longer matches its seal."); return { ...f, data }; }
function answerPack(r, d) {
  const status = text(d, "status", 20); if (!ANSWERS.includes(status)) stop(400, "Use received, accepted, rejected or query.");
  const facts = { ...parse(r.facts, {}), reference: text(d, "reference", 80, false), note: text(d, "note", 1000, false), answered: now() };
  db.run("UPDATE suite_packs SET status=?, facts=? WHERE id=?", status, JSON.stringify(facts), r.id);
  return factsOf({ ...r, status, facts: JSON.stringify(facts) });
}

/* ---------- a practice's own provider keys ---------- */
const keysOf = (team) => { const r = db.get("SELECT body FROM suite_keys WHERE team=?", team); return r ? parse(unseal(config.dataDir, r.body), {}) : {}; };
export function linksOf(user) { const L = keysOf(teamOf(user).id); return { paystack: !!L.paystack, mono: !!L.mono, bank: !!L.bank }; }
function saveKeys(team, d) {
  const link = text(d, "link", 20), L = keysOf(team);
  if (!["paystack", "mono", "bank"].includes(link)) stop(400, "Unknown connection.");
  if (d.remove) delete L[link];
  else if (link === "paystack") { const key = text(d, "key", 200); if (!/^sk_(live|test)_[A-Za-z0-9]+$/.test(key)) stop(400, "That is not a Paystack secret key. It starts with sk_live_ or sk_test_."); L.paystack = { key }; }
  else if (link === "mono") L.mono = { key: text(d, "key", 200), account: text(d, "account", 80) };
  else {
    const b = { url: text(d, "url", 1000) }; if (!b.url.startsWith("https://")) stop(400, "The address must start with https://.");
    for (const k of ["header", "value", "list", "date", "desc", "ref", "amount", "type", "unit"]) b[k] = text(d, k, k === "value" ? 2000 : 120, k === "date" || k === "amount");
    if (b.header && (!/^[A-Za-z][A-Za-z0-9-]{1,40}$/.test(b.header) || /^(host|cookie|content-length|transfer-encoding|connection)$/i.test(b.header))) stop(400, "That header name is not allowed.");
    L.bank = b;
  }
  db.run("INSERT INTO suite_keys VALUES (?,?) ON CONFLICT(team) DO UPDATE SET body=excluded.body", team, seal(config.dataDir, JSON.stringify(L)));
  return link;
}
const dig = (d, path) => (path ? path.split(".") : []).reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), d);
/** Money in is a plus, money out is a minus, always in kobo. */
async function pull(team, link, from, to) {
  const L = keysOf(team), rows = [], row = (date, desc, ref, amt) => rows.push({ date: String(date || "").slice(0, 10), desc: String(desc ?? ""), ref: String(ref ?? ""), amt }); let cut = false;
  if (link === "paystack") {
    if (!L.paystack) stop(400, "Add your Paystack key first.");
    for (let page = 1; page <= 20; page++) {
      const d = await getJson(`https://api.paystack.co/transaction?${new URLSearchParams({ perPage: 100, page, status: "success", from: `${from}T00:00:00.000Z`, to: `${to}T23:59:59.000Z` })}`, { Authorization: `Bearer ${L.paystack.key}` }, "Paystack"), list = Array.isArray(d.data) ? d.data : [];
      for (const x of list) if ((x.currency ?? "NGN") === "NGN") row(x.paid_at ?? x.created_at, `Paystack ${x.channel ?? "payment"}`, x.reference, Math.round(Number(x.amount) || 0));
      if (list.length < 100) break; cut = page === 20;
    }
  } else if (link === "mono") {
    if (!L.mono) stop(400, "Add your Mono key and account number first.");
    const d = await getJson(`https://api.withmono.com/v2/accounts/${encodeURIComponent(L.mono.account)}/transactions?paginate=false`, { "mono-sec-key": L.mono.key }, "Mono");
    for (const x of Array.isArray(d.data) ? d.data : []) { const day = String(x.date || "").slice(0, 10); if (day < from || day > to) continue; const a = Math.abs(Math.round(Number(x.amount) || 0)); row(day, x.narration, x.id ?? x._id, x.type === "debit" ? -a : a); }
  } else if (link === "bank") {
    const b = L.bank || stop(400, "Add your bank or core system address first.");
    const list = dig(await getJson(b.url.replaceAll("{from}", from).replaceAll("{to}", to), b.header ? { [b.header]: b.value } : {}, "Your system"), b.list);
    if (!Array.isArray(list)) stop(502, "Your system answered, but the list of transactions was not where your settings say it is.");
    for (const x of list) {
      const v = String(dig(x, b.amount) ?? "").replace(/[, ]/g, ""); if (!v || !Number.isFinite(Number(v))) stop(502, "An amount in the answer is not a number.");
      let a = Math.round(Number(v) * (b.unit === "kobo" ? 1 : 100)); const t = String(dig(x, b.type) ?? "").toLowerCase(); if (b.type && t) a = t[0] === "d" ? -Math.abs(a) : Math.abs(a);
      row(dig(x, b.date), dig(x, b.desc), dig(x, b.ref), a);
    }
  } else stop(400, "Unknown connection.");
  return { rows, cut };
}

/* ---------- what somebody signed in may ask ---------- */
export const PARTNER_ASKS = new Set(["partners", "partner_add", "partner_stop", "send", "packs", "pack", "answer", "record", "pull", "links_save", "check"]);
export async function partnerAsk(user, what, id, d) {
  const t = teamOf(user), boss = t.owner === user.id, who = user.name, need = () => boss || stop(403, "Only the person who set up this practice can do this.");
  if (what === "partners") return { partners: db.all("SELECT * FROM suite_partners WHERE team=? ORDER BY made", t.id).map((p) => ({ key: p.key, name: p.name, type: p.type, rights: parse(p.rights, []), stopped: !!p.stopped, made: p.made })) };
  if (what === "packs") return { packs: db.all("SELECT id, way, partner, status, facts, at FROM suite_packs WHERE team=? ORDER BY at DESC", t.id).map(factsOf) };
  if (what === "pack") { const p = openPack(findPack(t.id, id)); record(t.id, who, `Opened ${p.id}`); return p; }
  if (what === "record") { need(); return recordOf(t.id); }
  if (what === "check") { need(); const s = seal(config.dataDir, "Naira ₦ 1,250.50"); let changed = false; try { unseal(config.dataDir, s.slice(0, -6) + (s.at(-6) === "A" ? "B" : "A") + s.slice(-5)); } catch { changed = true; } const tests = { "Locking and unlocking text works": unseal(config.dataDir, s) === "Naira ₦ 1,250.50", "Changed text is refused": changed, "Signatures match the standard example": createHmac("sha256", "Jefe").update("what do ya want for nothing?").digest("hex") === "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843", "The record is unbroken": recordOf(t.id).unbroken }; return { ok: Object.values(tests).every(Boolean), tests }; }
  if (!d) stop(405, "Use POST for this.");
  limit("partner" + user.id, 240, 3600);
  if (what === "partner_add") {
    need(); const name = text(d, "name", 120), type = text(d, "type", 40), rights = ["send", "collect"].filter((x) => Array.isArray(d.rights) && d.rights.includes(x)); if (!rights.length) stop(400, "Choose what this partner may do.");
    if (db.get("SELECT COUNT(*) AS n FROM suite_partners WHERE team=? AND stopped=0", t.id).n >= 50) stop(409, "You have 50 partners. Stop one first.");
    const key = `HK${randomBytes(8).toString("hex")}`, secret = randomBytes(32).toString("hex");
    db.run("INSERT INTO suite_partners VALUES (?,?,?,?,?,?,0,?)", key, t.id, name, type, JSON.stringify(rights), seal(config.dataDir, secret), now()); record(t.id, who, `Added partner ${name} (${key})`);
    return { key, secret };
  }
  if (what === "partner_stop") { need(); const key = text(d, "key", 18); if (!db.get("SELECT 1 FROM suite_partners WHERE key=? AND team=?", key, t.id)) stop(404, "No partner has that key."); db.run("UPDATE suite_partners SET stopped=1 WHERE key=?", key); record(t.id, who, `Stopped partner ${key}`); return { stopped: true }; }
  if (what === "send") {
    const p = db.get("SELECT * FROM suite_partners WHERE key=? AND team=? AND stopped=0", text(d, "partner", 18), t.id) || stop(404, "Choose a partner that is still connected.");
    if (!parse(p.rights, []).includes("collect")) stop(403, "This partner is not allowed to collect packs.");
    const m = savePack(t.id, d, "out", p); record(t.id, who, `Put ${m.id} out for ${p.name}`); return m;
  }
  if (what === "answer") { const r = findPack(t.id, id); if (r.way !== "in") stop(400, "Only packs you received can be answered."); const m = answerPack(r, d); record(t.id, who, `Answered ${m.id}: ${m.status}`); return m; }
  if (what === "links_save") { need(); const link = saveKeys(t.id, d); record(t.id, who, `${d.remove ? "Removed" : "Saved"} the ${link} connection`); return { ok: true }; }
  if (what === "pull") {
    const from = text(d, "from", 10), to = text(d, "to", 10), link = text(d, "link", 20); for (const x of [from, to]) if (!/^\d{4}-\d\d-\d\d$/.test(x) || Number.isNaN(Date.parse(x)) || new Date(x).toISOString().slice(0, 10) !== x) stop(400, "Choose both dates.");
    if (from > to) stop(400, "The first date is after the last date."); const r = await pull(t.id, link, from, to); record(t.id, who, `Brought in ${r.rows.length} lines from ${link}`); return r;
  }
  stop(404, "That request was not understood.");
}

/* ---------- what a partner's own system may ask: every request is signed, and works once ---------- */
export function partnerCall(req, what, id, body) {
  ensureSuites();
  const h = (n) => String(req.headers[`x-haidar-${n}`] || ""), key = h("key"), time = h("time"), nonce = h("nonce"), sec = Math.floor(Date.now() / 1000);
  if (!/^HK[0-9a-f]{16}$/.test(key) || !/^\d{10}$/.test(time) || !/^[0-9a-f]{32}$/.test(nonce)) stop(401, "The key, time or nonce header is missing or wrong.");
  if (Math.abs(sec - Number(time)) > WINDOW) stop(401, "The request is too old, or your clock is wrong.");
  limit("signed" + key, 600, 3600);
  const p = db.get("SELECT * FROM suite_partners WHERE key=?", key), secret = p ? unseal(config.dataDir, p.secret) : ZERO;
  const good = same(createHmac("sha256", secret).update([req.method, what, id, time, nonce, sha(body)].join("\n")).digest("hex"), h("signature").toLowerCase());
  if (!p || !good || p.stopped) stop(401, "The signature was not accepted.");
  db.run("DELETE FROM suite_nonces WHERE at<?", sec - WINDOW * 2 - 60);
  if (db.get("SELECT 1 FROM suite_nonces WHERE id=?", key + nonce)) stop(409, "This request was already used.");
  db.run("INSERT INTO suite_nonces VALUES (?,?)", key + nonce, sec);
  const rights = parse(p.rights, []), may = (r) => rights.includes(r) || stop(403, "This partner is not allowed to do that."), json = () => { if (req.method !== "POST") stop(405, "Use POST for this."); const d = parse(body.toString("utf8"), null); return d && typeof d === "object" ? d : stop(400, "Send the request as JSON."); };
  if (what === "partner_hello") return { hello: p.name, rights };
  if (what === "partner_send") { may("send"); const m = savePack(p.team, json(), "in", p); record(p.team, p.name, `Sent ${m.id}`); return { id: m.id, sha256: m.sha256, at: m.at, status: "sent" }; }
  if (what === "partner_packs") { may("collect"); return { packs: db.all("SELECT id, way, partner, status, facts, at FROM suite_packs WHERE team=? AND partner=? AND way='out' ORDER BY at", p.team, key).map(factsOf) }; }
  if (what === "partner_pack" || what === "partner_answer") {
    may("collect"); const r = findPack(p.team, id); if (r.partner !== key || r.way !== "out") stop(404, "No pack has that number.");
    if (what === "partner_pack") { const m = openPack(r); record(p.team, p.name, `Collected ${m.id}`); return m; }
    const m = answerPack(r, json()); record(p.team, p.name, `Answered ${m.id}: ${m.status}`); return m;
  }
  return stop(404, "That request was not understood.");
}
