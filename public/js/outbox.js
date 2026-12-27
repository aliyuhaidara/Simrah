// v3.4 What can be changed with no internet, beyond courses and My Deen (offline.js, deenOffline.js).
//
// Each rule says how the change looks on this phone straight away, using the copy already saved here, and keeps the
// change itself for later (outboxSend.js). A request with no rule is refused as before, so nothing pretends to be saved.
import "./outboxSend.js";
import { cgpaSummary } from "./cgpaMath.js";

const box = globalThis.SimrahOutbox;
const DATA = "lwm-data-v1";
const COUNT = "simrah-outbox-n"; // the number waiting, readable at once by the banner
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/-/g, "");
const temp = () => "local-" + uid().slice(0, 12);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const now = () => new Date().toISOString();
const low = (s) => String(s || "").trim().toLowerCase();
const dayNo = (d) => Math.floor(Date.parse(`${d}T00:00:00Z`) / 864e5);

/** Changes every saved copy whose address starts this way (a query such as ?day= is part of the address). Returns the first. */
async function patch(path, change) {
  let first = null;
  if (!("caches" in globalThis)) return null;
  const c = await caches.open(DATA);
  for (const k of await c.keys()) {
    const u = new URL(k.url); if (u.pathname !== path) continue;
    try { const d = await (await c.match(k)).json(); const next = change(d) || d; first ||= next; await c.put(k, new Response(JSON.stringify(next), { headers: { "content-type": "application/json", "x-offline-edit": "1" } })); } catch { /* not a copy we can change */ }
  }
  return first;
}
const faith = (change) => patch("/api/faith", change);

/** [method, address, what it is called in the list, how it looks now]. The function returns the answer the screen expects, or undefined to refuse. */
const RULES = [
  // the kitchen
  ["POST", /^\/api\/chef\/shopping$/, "Shopping list", async (b, m, keep) => {
    const items = (b.items || []).filter((x) => String(x?.item || "").trim()), had = [];
    const d = await patch("/api/chef/shopping", (d) => { d.list ||= []; for (const x of items) { if (d.list.some((y) => !y.done && low(y.item) === low(x.item) && low(y.dish) === low(x.dish))) continue; const id = temp(); d.list.unshift({ id, item: String(x.item).trim(), qty: x.qty || null, dish: x.dish || null, done: false }); had.push({ temp: id, list: "list", match: { item: String(x.item).trim() } }); } });
    keep({ made: had }); return { list: d?.list || items.map((x) => ({ id: temp(), item: x.item, qty: x.qty || null, dish: x.dish || null, done: false })) };
  }],
  ["PATCH", /^\/api\/chef\/shopping\/([^/]+)$/, "Shopping list", async (b, m) => ({ list: (await patch("/api/chef/shopping", (d) => { for (const x of d.list) if (x.id === m[1]) x.done = !!b.done; d.list.sort((x, y) => x.done - y.done); }))?.list || [] })],
  ["POST", /^\/api\/chef\/shopping\/clear$/, "Shopping list cleared", async (b) => ({ list: (await patch("/api/chef/shopping", (d) => { d.list = b.all ? [] : d.list.filter((x) => !x.done); }))?.list || [] })],
  ["PUT", /^\/api\/chef\/plan$/, "Meal plan", async (b) => { const d = await patch("/api/chef/plan", (d) => { if (b.dish) d.days[b.day][b.meal] = b.dish; else delete d.days[b.day][b.meal]; }); return d ? { days: d.days } : undefined; }, { many: true }],
  ["POST", /^\/api\/chef\/plan\/clear$/, "Meal plan cleared", async () => ({ days: (await patch("/api/chef/plan", (d) => { d.days = Array.from({ length: 7 }, () => ({})); }))?.days || Array.from({ length: 7 }, () => ({})) })],
  ["POST", /^\/api\/chef\/favourite$/, "Favourite dish", async (b) => ({ favourites: (await patch("/api/chef", (d) => { d.favourites = (d.favourites || []).filter((x) => x !== b.dish); if (b.on) d.favourites.unshift(b.dish); }))?.favourites || [] })],
  ["POST", /^\/api\/chef\/cooked$/, "Cooking journal", async (b, m, keep) => { const id = temp(); keep({ made: [{ temp: id, list: "cooked", match: { dish_id: b.dish } }] }); const row = { id, dish_id: b.dish, stars: b.stars || null, note: b.note || null, at: now() }; return { cooked: (await patch("/api/chef/cooked", (d) => { d.cooked.unshift(row); }))?.cooked || [row] }; }],
  // study
  ["PUT", /^\/api\/career\/cgpa$/, "CGPA planner", async (b) => { const c = b.cgpa, answer = { cgpa: c, summary: cgpaSummary(c) }; await patch("/api/career/cgpa", () => answer); return answer; }],
  ["PUT", /^\/api\/timetable$/, "Timetable", async (b) => {
    const d = await patch("/api/timetable", (d) => {
      const course = new Map((d.packs || d.courses || []).map((p) => [p.id, p.title])), old = new Map((d.slots || []).map((s) => [`${s.packId || ""}|${s.activity || ""}`, s]));
      d.slots = (b.slots || []).map((s) => { const was = old.get(`${s.packId || ""}|${s.activity || ""}`); return { ...s, id: s.id || temp(), course: course.get(s.packId) || was?.course || s.course || "", href: was?.href || s.href || "/study" }; }).sort((x, y) => x.day - y.day || String(x.start).localeCompare(String(y.start)));
      if (b.prefs) d.prefs = { ...d.prefs, ...b.prefs };
    });
    return d || undefined;
  }],
  ["PUT", /^\/api\/me\/nudges$/, "Study reminders", async (b) => (await patch("/api/me/nudges", (d) => ({ ...d, ...b }))) || undefined],
  ["POST", /^\/api\/focus$/, "Focus session", async (b) => { const add = (f) => ({ todayMinutes: (f?.todayMinutes || 0) + b.minutes, weekMinutes: (f?.weekMinutes || 0) + b.minutes, weekSessions: (f?.weekSessions || 0) + 1 }); const d = await patch("/api/wellbeing", (d) => { d.focus = add(d.focus); }); return { session: { minutes: b.minutes, at: b.startedAt || now() }, focus: d?.focus || add(null) }; }],
  ["POST", /^\/api\/wellbeing\/mood$/, "Daily check-in", async (b) => { const mood = { mood: b.mood, label: String(b.mood || "").replace(/^./, (x) => x.toUpperCase()), heavy: ["stressed", "overwhelmed", "tired"].includes(b.mood), lighter: b.lighter ?? ["stressed", "overwhelmed", "tired"].includes(b.mood), day: today(), at: now() }; await patch("/api/wellbeing", (d) => { d.mood = { ...d.mood, ...mood }; }); return { mood }; }],
  ["POST", /^\/api\/exam-kit\/reflect$/, "How the exam went", async (b) => { const reflection = { how: b.how, note: String(b.note || "").slice(0, 500), at: now(), exam: null }; await patch("/api/exam-kit", (d) => { d.reflection = reflection; }); return { reflection }; }],
  // My Faith
  ["PUT", /^\/api\/faith\/marks$/, "Verse marked", async (b) => { const [book, chapter] = String(b.k).split("."); await patch(`/api/faith/marks/${book}/${chapter}`, (d) => { d.marks = (d.marks || []).filter((x) => x.k !== b.k); if (b.color || b.note) d.marks.push({ k: b.k, color: b.color || "", note: b.note || "" }); }); return { k: b.k, color: b.color || "", note: b.note || "" }; }, { many: (x) => x.k }],
  ["POST", /^\/api\/faith\/notes$/, "Sermon note", async (b, m, keep) => { const id = temp(), t = now(), row = { id, title: b.title || String(b.body || "").slice(0, 50) || "Sermon notes", body: b.body || "", meta: { date: today(), ...b.meta }, at: t, updatedAt: t }; keep({ made: [{ temp: id, id: "id" }] }); return { id, notes: (await patch("/api/faith/notes", (d) => { d.notes.unshift(row); }))?.notes || [row] }; }],
  ["PATCH", /^\/api\/faith\/notes\/([^/]+)$/, "Sermon note", async (b, m) => ({ id: m[1], notes: (await patch("/api/faith/notes", (d) => { const n = d.notes.find((x) => x.id === m[1]); if (n) Object.assign(n, b, { meta: { ...n.meta, ...b.meta }, updatedAt: now() }); }))?.notes || [] })],
  ["DELETE", /^\/api\/faith\/notes\/([^/]+)$/, "Sermon note removed", async (b, m) => ({ notes: (await patch("/api/faith/notes", (d) => { d.notes = d.notes.filter((x) => x.id !== m[1]); }))?.notes || [] })],
  ["POST", /^\/api\/faith\/prayers$/, "Prayer", async (b, m, keep) => { const id = temp(), row = { id, text: String(b.text || "").trim(), about: b.about || "", answered: null, story: "", prayed: 0, lastDay: null, at: now() }; if (row.text.length < 2) return undefined; keep({ made: [{ temp: id, list: "prayers", match: { text: row.text } }] }); return { prayers: (await patch("/api/faith/prayers", (d) => { d.prayers.unshift(row); }))?.prayers || [row] }; }],
  ["PATCH", /^\/api\/faith\/prayers\/([^/]+)$/, "Prayer", async (b, m) => ({ prayers: (await patch("/api/faith/prayers", (d) => { const p = d.prayers.find((x) => x.id === m[1]); if (!p) return; const day = b.day || today(); if (b.prayed && p.lastDay !== day) { p.prayed = (p.prayed || 0) + 1; p.lastDay = day; } if (typeof b.answered === "boolean") { p.answered = b.answered ? day : null; p.story = b.story || ""; } if (b.text !== undefined) { p.text = b.text; p.about = b.about ?? p.about; } }))?.prayers || [] })],
  ["DELETE", /^\/api\/faith\/prayers\/([^/]+)$/, "Prayer removed", async (b, m) => ({ prayers: (await patch("/api/faith/prayers", (d) => { d.prayers = d.prayers.filter((x) => x.id !== m[1]); }))?.prayers || [] })],
  ["POST", /^\/api\/faith\/memory$/, "Memory verse", async (b) => {
    const STEPS = [1, 2, 4, 7, 15, 30, 60], d0 = dayNo(b.day || today()), step = (mem) => { const x = mem[b.ref] || { step: -1, due: d0 }; if (b.remove) delete mem[b.ref]; else { if (b.ok !== undefined) { x.step = b.ok ? Math.min(STEPS.length - 1, x.step + 1) : 0; x.due = d0 + (b.ok ? STEPS[x.step] : 1); } mem[b.ref] = x; } return mem; };
    const d = await faith((d) => { d.memory = step(d.memory || {}); }); return { memory: d?.memory || step({}) };
  }],
  ["POST", /^\/api\/faith\/plans\/([^/]+)$/, "Reading plan", async (b, m) => {
    const d = await faith((d) => {
      d.plans ||= []; const p = d.plans.find((x) => x.id === m[1]);
      if (b.action === "leave") d.plans = d.plans.filter((x) => x.id !== m[1]);
      else if (p && b.action === "catchup") p.start = new Date((dayNo(b.day || today()) - p.done.length) * 864e5).toISOString().slice(0, 10);
      else if (p && Number.isInteger(b.index)) { const s = new Set(p.done); if (b.action === "undo") s.delete(b.index); else s.add(b.index); p.done = [...s].sort((x, y) => x - y); let n = 0; while (s.has(n)) n++; p.next = Math.min(n, p.total - 1); p.finished = p.done.length >= p.total; }
    });
    return d?.plans?.some((x) => x.id === m[1]) || b.action === "leave" ? { plans: d?.plans || [] } : undefined; // starting a plan needs its list of days from the server
  }],
  ["POST", /^\/api\/faith\/lessons\/([^/]+)$/, "Bible lesson", async (b, m) => { await faith((d) => { d.done = { ...d.done, [decodeURIComponent(m[1])]: Math.max(d.done?.[decodeURIComponent(m[1])] || 0, b.score || 0) }; }); return { score: b.score || 0, courseDone: false }; }],
  ["PUT", /^\/api\/faith\/settings$/, "My Faith settings", async (b) => { const d = await faith((d) => { d.settings = { ...d.settings, ...b }; }); return d ? { settings: d.settings } : undefined; }],
  ["POST", /^\/api\/faith\/day$/, "Today's reading and prayer", async () => ({ ok: true })],
  // recall decks
  ["DELETE", /^\/api\/recall\/decks\/([^/]+)$/, "Recall deck removed", async (b, m) => { await patch("/api/recall", (d) => { if (Array.isArray(d.decks)) d.decks = d.decks.filter((x) => x.id !== m[1]); }); return { ok: true }; }],
  // safety: the card another person would need, and "I'm safe"
  ["PUT", /^\/api\/safe\/card$/, "Emergency card", async (b) => { const d = await patch("/api/safe", (d) => { d.card = { ...d.card, ...b }; }); return d || undefined; }],
];

const later = { count: Number((() => { try { return localStorage.getItem(COUNT); } catch { return 0; } })()) || 0 };
async function recount() {
  const list = await box.all().catch(() => []);
  later.count = list.length; later.turned = list.filter((x) => x.failed).length;
  try { localStorage.setItem(COUNT, String(later.count)); } catch { /* private window */ }
  window.dispatchEvent(new CustomEvent("outbox"));
  return list;
}
export const waiting = () => later.count;
/** How many of them the server has turned down: they wait for the person, not for the internet. */
export const turned = () => later.turned || 0;
export const list = () => box.all();
export const forget = async (n) => { await box.remove(n); return recount(); };
export const again = async (n) => { const it = (await box.all()).find((x) => x.n === n); if (it) { delete it.failed; await box.put(it); } await recount(); return sendAll(); };
export const clearOutbox = async () => { await box.clear().catch(() => {}); await recount(); };

/** Answers a change made with no connection and keeps it for later. Undefined when this change needs the internet. */
export async function keepForLater(method, path, body = {}) {
  const bare = path.split("?")[0], rule = RULES.find(([m, re]) => m === method && re.test(bare));
  if (!rule || !globalThis.indexedDB) return undefined;
  const m = rule[1].exec(bare), extra = {}, answer = await rule[3](body, m.map((x) => x && decodeURIComponent(x)), (x) => Object.assign(extra, x));
  if (answer === undefined) return undefined;
  const old = (await box.all()).filter((x) => !x.failed), made = old.find((x) => x.made?.some((y) => bare.includes(y.temp)));
  const same = old.findLast((x) => x.method === method && x.path === path && !x.made);
  if (made && method === "DELETE") { for (const x of old) if (x === made || x.path.includes(bare.split("/").pop())) await box.remove(x.n); } // made and removed offline: the server never needs to know
  else if (made && method === "PATCH" && /\/notes\//.test(bare)) await box.put({ ...made, body: { ...made.body, ...body } });
  else if (same && (method === "PUT" || method === "PATCH") && (!rule[4]?.many || (typeof rule[4].many === "function" && rule[4].many(same.body) === rule[4].many(body)))) await box.put({ ...same, body: { ...same.body, ...body }, at: now() });
  else await box.put({ id: uid(), method, path, body: method === "DELETE" ? undefined : body, title: rule[2], at: now(), ...extra });
  await recount();
  navigator.serviceWorker?.ready.then((r) => r.sync?.register("simrah-outbox")).catch(() => {}); // sent by the phone itself when the internet is back, where the browser can
  return typeof answer === "object" && answer ? { ...answer, offline: true } : answer;
}

/** Sends what is waiting. Screens that show it are refreshed from the server's own copy afterwards. */
export async function sendAll() {
  if (navigator.onLine === false || !later.count) return { sent: 0, left: later.count };
  const r = await box.send().catch(() => ({ sent: 0, stop: "server", paths: [] }));
  await recount();
  if (r.sent) {
    try { const c = await caches.open(DATA); for (const k of await c.keys()) { const x = await c.match(k); if (x?.headers.get("x-offline-edit")) { const u = new URL(k.url); fetch(u.pathname + u.search, { credentials: "same-origin" }).catch(() => {}); } } } catch { /* the next visit refreshes it */ }
    window.dispatchEvent(new CustomEvent("synced", { detail: r.sent }));
  }
  return r;
}
if (globalThis.indexedDB && typeof window !== "undefined") recount();
