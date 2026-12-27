// v2.64 Simrah Next: the everyday-assistant features, built in but NOT live. One dedicated switch in Administration →
// Simrah Next makes them live for everyone; until then only administrators see them (to try them first). Each feature
// also has its own switch, so a part can be held back after going live. Features that need an outside service
// (WhatsApp, bill payments, transfers) also stay off until that service is set up, whatever the switches say.
//
// What lives here (the server half; the phone half is public/js/next/):
//   • the switches, and what each person may use (nextFor);
//   • local information: the dollar rate, fuel prices, exam and NYSC dates, official notices, traffic notes (kept by
//     administrators) and the weather (Open-Meteo, free, no key), as small cards;
//   • the trader's book: sales, expenses and who owes what, written in plain words in the chat or on WhatsApp;
//   • routines: "remind me every weekday at 6:30 to …", sent by push and WhatsApp at the person's local time (on the
//     app's existing reminder tick: no extra timer or process);
//   • family accounts: one person makes a family, others join with a code, and a family pass covers everyone;
//   • day and week passes in naira (Paystack), on top of the normal monthly plans;
//   • bills inside the chat: airtime, data and electricity (Monnify, or VTpass) paid with Paystack, and bank transfers
//     (Paystack Transfers), each only after the person has paid and the amount is confirmed.
import { passSettings } from "./passes.js";
import { monnifyBills, checkMonnify } from "./monnifyBills.js";
import { NG_LANGS, NG_LANG_BY } from "./nigerianLanguages.js";
import { randomBytes, randomUUID } from "node:crypto";
import { config } from "./config.js";
import { db, json, now, parse } from "./db.js";
import { HttpError } from "./http.js";
import { getSetting, getUsdNgn, putSetting } from "./settings.js";
import { seal, unseal } from "./secretBox.js";
import { describeDays } from "../public/js/next/parse.js";
import { canUseEnv } from "./envAccess.js";

/* ------------------------------------------------------------------ the switches */

export const NEXT_GROUPS = [
  ["talk", "Talk and chat"],
  ["life", "Daily life"],
  ["money", "Money and payments"],
  ["screen", "One chat screen"],
  ["grow", "Growth and pricing"],
];
/** Every Simrah Next feature: group, name, what it does, and what it needs before it can work. */
export const NEXT_FEATURES = {
  voiceChat: { group: "talk", label: "Voice chat in Nigerian languages", note: "Talk to Simrah and she talks back. English uses the phone's own listening. Hausa, Yoruba, Igbo, Pidgin, Fulfulde, Kanuri, Tiv, Ibibio, Efik, Edo, Ijaw, Igala and Nupe are heard on the server (Keys & services → Simrah's voice → hearing). Hausa, Yoruba, Igbo, Pidgin and Fulfulde are also spoken aloud; the others are answered in writing. Accuracy is best for Hausa, Yoruba and Igbo." },
  replyLanguage: { group: "talk", label: "Answers in Nigerian languages", note: "People choose the language Simrah answers in (English, Hausa, Yoruba, Igbo, Pidgin, Fulfulde, Kanuri, Tiv, Ibibio, Efik, Edo, Ijaw, Igala or Nupe), for the whole chat or one answer." },
  personas: { group: "talk", label: "Personalities and modes", note: "Friend, Teacher, Coach, Business adviser, Straight talk and Pidgin buddy: the same Simrah, a different manner." },
  whatsappChat: { group: "talk", label: "Simrah on WhatsApp: full chat", note: "On the connected WhatsApp number Simrah answers anything (not only school questions), keeps the trader's book, sets routines, answers local questions and reads voice notes. Needs Simrah on WhatsApp set up (Keys & services → WhatsApp)." },
  memory: { group: "talk", label: "Memory people can see and edit", note: "A page listing everything Simrah remembers about the person: add, edit or delete any item, or switch memory off." },
  localInfo: { group: "life", label: "Local knowledge", note: "The dollar rate, fuel prices, JAMB/WAEC/NECO/NYSC dates, CBN, FIRS, NIMC and other official notices, traffic notes and the weather, as cards, without the AI. Administrators keep prices, dates and notices up to date below." },
  lowData: { group: "life", label: "Low-data and no-data answers", note: "A Data saver switch: shorter answers, no pictures until tapped, the phone's own answers first, and questions saved and sent when the network comes back." },
  snap: { group: "life", label: "Snap anything", note: "A camera button: photograph a bill, a label, a form, a receipt, a drug pack, a sign or homework and ask about it." },
  business: { group: "life", label: "Business assistant for small traders", note: "\"Sold 3 bags of rice for 45k\", \"spent 2k on transport\", \"Musa owes me 5k\", \"my profit this week\": a sales, expenses and debts book kept in plain words, with summaries and a debt reminder message to send." },
  personalAdmin: { group: "life", label: "Personal admin", note: "Ready starts for letters, complaints, applications, forms, CVs, rent and school-fee plans, and official processes (NIN, passport, licence)." },
  routines: { group: "life", label: "Reminders and routines in plain speech", note: "\"Remind me every weekday at 6:30 to pray\", \"remind me in 2 hours to call mum\": kept on the server and sent by push and WhatsApp at the right local time." },
  wellbeing: { group: "life", label: "Wellbeing check-ins", note: "Once a day in the chat: how are you feeling? A hard day gets a gentler Simrah, a breathing minute and a kind word; moods stay private." },
  payments: { group: "money", label: "Airtime, data and electricity in the chat", note: "\"Buy 1000 MTN airtime for 0803…\", \"pay my light bill\": paid with Paystack, then delivered through VTpass. Needs VTpass keys (below) and Paystack." },
  transfers: { group: "money", label: "Bank transfers in the chat", note: "Send money to a bank account: Simrah checks the name on the account, the person pays with Paystack, and Paystack Transfers sends it. Needs Paystack Transfers on your Paystack business (OTP for transfers switched off). Check the payment-services rules that apply to you before going live." },
  family: { group: "money", label: "Family accounts", note: "A parent or guardian makes a family and shares a code; up to 6 people join. A family pass covers everyone in it." },
  passes: { group: "grow", label: "Day and week passes", note: "Naira-friendly paying: a day pass and a week pass (and family passes) that give a paid plan for that time, paid with card, bank transfer or USSD through Paystack." },
  chips: { group: "screen", label: "Suggestion chips", note: "Under each answer: Make it shorter, In Hausa / Yoruba / Igbo / Fulfulde and more, Send to WhatsApp, Save to Docs, and more." },
  bigMic: { group: "screen", label: "Bigger mic: hold to talk, swipe up to lock", note: "A large mic button: hold to talk and let go to send, or swipe up to keep listening hands-free." },
  cards: { group: "screen", label: "Rich reply cards", note: "Prices, weather, payments, routines and the trader's book answer as tidy cards with buttons, not walls of text." },
  oneScreen: { group: "screen", label: "One chat screen with everything", note: "A + menu in the chat with every tool in one place: Snap, Talk, Pay, My book, Routines, Family, Memory, Personal admin." },
  shareIn: { group: "screen", label: "Share to Simrah from any app", note: "Share text, links, photos and files from any app into the chat (the installed app appears in the phone's share sheet)." },
  shortcuts: { group: "screen", label: "Home-screen shortcuts and quick ask", note: "Long-press the app icon for Ask, Talk, Snap and My book; a quick-ask page that opens straight to the keyboard (the closest an installed web app gets to a widget or lock-screen button)." },
  today: { group: "grow", label: "Today card and streak", note: "At the top of a new chat: how many days in a row they've used Simrah, today's sales, the next reminder and the word of the day. It brings people back each day, with no AI cost." },
  dailyWord: { group: "talk", label: "A word a day in Nigerian languages", note: "One everyday word in Hausa, Yoruba, Igbo or Pidgin (their answer language, else Hausa) with a one-tap quiz. Words learned are counted." },
  viral: { group: "grow", label: "Share cards and Ask Simrah links", note: "Share any answer as an \"Ask Simrah\" link that opens the same question for a friend, and invite friends to Simrah." },
};
export const NEXT_KEYS = Object.keys(NEXT_FEATURES);

const DEFAULT_PASSES = {
  day: { label: "Day pass", days: 1, price: 150, plan: "plus", family: false, on: true },
  week: { label: "Week pass", days: 7, price: 700, plan: "plus", family: false, on: true },
  familyWeek: { label: "Family week pass", days: 7, price: 1500, plan: "plus", family: true, on: true },
  familyMonth: { label: "Family month pass", days: 30, price: 5000, plan: "plus", family: true, on: true },
};
const DEFAULTS = { live: false, on: {}, local: { fuel: [], exams: [], notices: [], traffic: [] }, passes: DEFAULT_PASSES, fees: { bill: 0, transfer: 50 }, vend: { mode: "sandbox" }, familySize: 6, wellbeingHour: 18 };

export function nextSettings() {
  const s = getSetting("simrahNext", {}) || {};
  return { ...DEFAULTS, ...s, on: { ...(s.on || {}) }, local: { ...DEFAULTS.local, ...(s.local || {}) }, passes: { ...DEFAULT_PASSES, ...(s.passes || {}) }, fees: { ...DEFAULTS.fees, ...(s.fees || {}) }, vend: { ...DEFAULTS.vend, ...(s.vend || {}) } };
}
const save = (s) => putSetting("simrahNext", s);

/** The live switch: off until an administrator turns it on. */
export const nextLive = () => nextSettings().live === true;
/** One feature's own switch (on by default, so going live brings everything unless held back). */
export const featureSwitch = (k) => nextSettings().on[k] !== false;
/** Does this feature have what it needs to work? */
export function ready(k) {
  if (k === "payments") return vendReady() && paystackOk();
  if (k === "transfers") return paystackOk();
  if (k === "passes") return paystackOk() && passSettings().sellPlans; // v2.97 one way to pay for AI: src/passes.js
  if (k === "whatsappChat") return !!(config.whatsapp?.token && config.whatsapp?.phoneId);
  return true;
}
export const paystackOk = () => !!config.paystack?.secretKey;

/** Is this feature on for this person? Administrators always (to try it first); everyone else only once live. */
export function nextOn(k, user) {
  if (!NEXT_FEATURES[k] || !ready(k)) return false;
  if (user?.role === "admin") return true;
  if (k === "business" && user && !canUseEnv(user, "business")) return false; // v2.74 the trader's book is a Business tool
  return nextLive() && featureSwitch(k);
}
/** What the phone is told: { live, preview, on: {feature: true…} }. */
export function nextFor(user) {
  const on = {};
  for (const k of NEXT_KEYS) if (nextOn(k, user)) on[k] = true;
  return { live: nextLive(), preview: user?.role === "admin" && !nextLive(), on };
}

/** For Administration → Simrah Next. */
export function nextAdmin() {
  const s = nextSettings();
  return {
    live: s.live, groups: NEXT_GROUPS,
    features: NEXT_KEYS.map((k) => ({ key: k, ...NEXT_FEATURES[k], on: s.on[k] !== false, ready: ready(k) })),
    local: s.local, passes: s.passes, fees: s.fees, familySize: s.familySize, wellbeingHour: s.wellbeingHour,
    vend: { mode: s.vend.mode, provider: vendProvider(), providerName: vendProvider() === "vtpass" ? "VTpass" : "Monnify", apiKeySet: !!s.vend.apiKey, publicKeySet: !!s.vend.publicKey, secretKeySet: !!s.vend.secretKey, ready: vendReady() },
    paystack: paystackOk(), whatsapp: !!(config.whatsapp?.token && config.whatsapp?.phoneId),
    stats: stats(),
  };
}
const clip = (v, n) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
const cleanRows = (list, fields, max = 80) => (Array.isArray(list) ? list : []).slice(0, max).map((r) => Object.fromEntries(fields.map(([k, n]) => [k, clip(r?.[k], n)]))).filter((r) => Object.values(r).some(Boolean));
export function saveNextAdmin(b = {}) {
  const s = nextSettings();
  if (typeof b.live === "boolean") s.live = b.live;
  if (b.on && typeof b.on === "object") for (const k of NEXT_KEYS) if (typeof b.on[k] === "boolean") s.on[k] = b.on[k];
  if (b.local && typeof b.local === "object") {
    s.local = {
      fuel: cleanRows(b.local.fuel, [["product", 20], ["place", 40], ["price", 20], ["unit", 20], ["date", 20], ["source", 80]]),
      exams: cleanRows(b.local.exams, [["exam", 20], ["what", 120], ["date", 40], ["note", 240], ["source", 120]]),
      notices: cleanRows(b.local.notices, [["body", 40], ["title", 120], ["text", 900], ["date", 20], ["source", 160]]),
      traffic: cleanRows(b.local.traffic, [["place", 60], ["text", 300], ["date", 30]], 40),
    };
  }
  if (b.passes && typeof b.passes === "object") {
    for (const [k, p] of Object.entries(b.passes)) {
      if (!s.passes[k] || !p) continue;
      const price = Math.round(Number(p.price)), days = Math.round(Number(p.days));
      s.passes[k] = { ...s.passes[k], label: clip(p.label, 40) || s.passes[k].label, price: price >= 50 && price <= 1e6 ? price : s.passes[k].price, days: days >= 1 && days <= 366 ? days : s.passes[k].days, plan: /^[a-z]{2,20}$/.test(p.plan || "") ? p.plan : s.passes[k].plan, on: p.on !== false };
    }
  }
  if (b.fees) { for (const k of ["bill", "transfer"]) { const v = Math.round(Number(b.fees[k])); if (v >= 0 && v <= 5000) s.fees[k] = v; } }
  if (Number(b.familySize) >= 2 && Number(b.familySize) <= 12) s.familySize = Math.round(Number(b.familySize));
  if (Number(b.wellbeingHour) >= 6 && Number(b.wellbeingHour) <= 22) s.wellbeingHour = Math.round(Number(b.wellbeingHour));
  if (b.vend && typeof b.vend === "object") {
    if (["sandbox", "live"].includes(b.vend.mode)) s.vend.mode = b.vend.mode;
    if (["monnify", "vtpass"].includes(b.vend.provider)) s.vend.provider = b.vend.provider;
    for (const k of ["apiKey", "publicKey", "secretKey"]) {
      if (b.vend[k] === "") delete s.vend[k];
      else if (typeof b.vend[k] === "string" && b.vend[k].trim()) s.vend[k] = seal(config.dataDir, b.vend[k].trim().slice(0, 200));
    }
  }
  save(s);
  return nextAdmin();
}

/** Home-screen shortcuts (long-press the app icon): added to the manifest only once Simrah Next is live. */
export function nextShortcuts(manifest) {
  if (!nextLive() || !featureSwitch("shortcuts")) return manifest;
  const icon = [{ src: "/icons/icon-192.png?v=6", sizes: "192x192" }];
  const add = [["Ask Simrah", "Ask", "/chat?quick=1&source=shortcut"], featureSwitch("voiceChat") && ["Talk to Simrah", "Talk", "/chat?talk=1&source=shortcut"], featureSwitch("snap") && ["Snap anything", "Snap", "/chat?snap=1&source=shortcut"]].filter(Boolean)
    .map(([name, short_name, url]) => ({ name, short_name, url, icons: icon }));
  manifest.shortcuts = [...add, ...(manifest.shortcuts || []).filter((s) => !add.some((a) => a.url === s.url))].slice(0, 6);
  return manifest;
}

/* ------------------------------------------------------------------ tables */

let made = false;
export function tables() {
  if (made) return; made = true;
  db.exec(`CREATE TABLE IF NOT EXISTS next_ledger (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, amount REAL NOT NULL, item TEXT, qty REAL, who TEXT, note TEXT, day TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS next_ledger_user ON next_ledger(user_id, day);
    CREATE TABLE IF NOT EXISTS next_routines (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, text TEXT NOT NULL, time TEXT, days TEXT, once_at TEXT, tz TEXT, next_at TEXT, last_at TEXT, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS next_routines_due ON next_routines(active, next_at);
    CREATE TABLE IF NOT EXISTS next_families (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, name TEXT NOT NULL, code TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS next_family_members (family_id TEXT NOT NULL, user_id TEXT NOT NULL UNIQUE, role TEXT NOT NULL DEFAULT 'member', joined_at TEXT NOT NULL, PRIMARY KEY (family_id, user_id));
    CREATE TABLE IF NOT EXISTS next_payments (reference TEXT PRIMARY KEY, user_id TEXT NOT NULL, kind TEXT NOT NULL, details TEXT NOT NULL, amount INTEGER NOT NULL, fee INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL, result TEXT, created_at TEXT NOT NULL, paid_at TEXT, done_at TEXT);
    CREATE INDEX IF NOT EXISTS next_payments_user ON next_payments(user_id, created_at);
    CREATE TABLE IF NOT EXISTS next_prefs (user_id TEXT PRIMARY KEY, data TEXT NOT NULL, updated_at TEXT NOT NULL);`);
  // v2.81 reminders set from any chat ("remind me tomorrow at 8 to …") are kept here too and are sent even when the
  // Simrah Next routines switch is off: source 'chat' marks them.
  try { db.exec("ALTER TABLE next_routines ADD COLUMN source TEXT"); } catch { /* already there */ }
}
function stats() {
  tables();
  const n = (sql, ...p) => db.get(sql, ...p)?.n || 0;
  return {
    ledgerPeople: n("SELECT COUNT(DISTINCT user_id) n FROM next_ledger"), ledgerRows: n("SELECT COUNT(*) n FROM next_ledger"),
    routines: n("SELECT COUNT(*) n FROM next_routines WHERE active=1"), families: n("SELECT COUNT(*) n FROM next_families"),
    payments: n("SELECT COUNT(*) n FROM next_payments WHERE status='done'"), paymentsNaira: n("SELECT COALESCE(SUM(amount),0) n FROM next_payments WHERE status='done'"),
    failed: n("SELECT COUNT(*) n FROM next_payments WHERE status IN ('failed','refund')"),
  };
}

/* ------------------------------------------------------------------ each person's choices */

export const PERSONAS = {
  "": { label: "Simrah", note: "Her usual self" },
  friend: { label: "Friend", note: "Warm and chatty", prompt: "Talk like a warm, caring friend: relaxed, encouraging, a little humour, never preachy." },
  teacher: { label: "Teacher", note: "Patient, step by step", prompt: "Be a patient teacher: explain step by step with simple examples, check understanding, and end with one quick question." },
  coach: { label: "Coach", note: "Pushes you to act", prompt: "Be a motivating coach: direct, positive, focused on the next concrete action, and hold the person to it." },
  business: { label: "Business adviser", note: "Naira, margins, customers", prompt: "Be a practical Nigerian small-business adviser: think in naira, margins, cash flow and customers; give actions a trader can do this week." },
  straight: { label: "Straight talk", note: "Short, no fluff", prompt: "Be blunt and brief: the answer first, no padding, no pleasantries." },
  pidgin: { label: "Pidgin buddy", note: "Correct Naija Pidgin", prompt: "Answer in natural Nigerian Pidgin English, friendly and clear (keep facts, numbers and names exact)." },
};
export function prefsOf(userId) {
  tables();
  const p = parse(db.get("SELECT data FROM next_prefs WHERE user_id=?", userId)?.data, {}) || {};
  return { persona: PERSONAS[p.persona] ? p.persona : "", lang: (p.lang === "" || NG_LANG_BY[p.lang]) ? p.lang : "", lite: !!p.lite, checkins: p.checkins !== false, lastCheck: p.lastCheck || "" };
}
export function savePrefs(userId, b = {}) {
  const cur = prefsOf(userId);
  const next = { ...cur };
  if (typeof b.persona === "string" && PERSONAS[b.persona]) next.persona = b.persona;
  if (typeof b.lang === "string" && b.lang === "" || NG_LANG_BY[b.lang]) next.lang = b.lang;
  if (typeof b.lite === "boolean") next.lite = b.lite;
  if (typeof b.checkins === "boolean") next.checkins = b.checkins;
  if (typeof b.lastCheck === "string") next.lastCheck = b.lastCheck.slice(0, 10);
  db.run("INSERT INTO next_prefs (user_id, data, updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at", userId, json(next), now());
  return next;
}
const LANG_NAMES = Object.fromEntries(NG_LANGS.map((l) => [l.code, l.name]));
/** Extra instructions for one chat answer, from the person's choices (only the features that are on for them). */
export function chatLines(user, b = {}) {
  const p = prefsOf(user.id), out = [];
  const persona = typeof b.persona === "string" && PERSONAS[b.persona] ? b.persona : p.persona;
  if (nextOn("personas", user) && PERSONAS[persona]?.prompt) out.push(PERSONAS[persona].prompt);
  const lang = typeof b.lang === "string" && LANG_NAMES[b.lang] ? b.lang : p.lang;
  if (nextOn("replyLanguage", user) && lang && lang !== "en") out.push(`Reply in ${LANG_NAMES[lang]}, written the way native speakers write it today (keep names, numbers and technical terms exact; add the English for any hard term in brackets).`);
  if (nextOn("lowData", user) && (b.lite === true || p.lite)) out.push("Data saver is on: answer in under 90 words, plain text, no tables, unless the person asks for more. Never refuse a picture or diagram because of the data saver: the app shows free, small pictures from Wikimedia Commons for those, so just explain the topic briefly.");
  return out;
}

/* ------------------------------------------------------------------ local information */

const naira = (n) => `₦${Number(n || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;
const cache = new Map();
async function getJson(url, ms = 30 * 60_000) {
  const hit = cache.get(url); if (hit && Date.now() - hit.at < ms) return hit.v;
  const r = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { accept: "application/json" } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const v = await r.json(); cache.set(url, { v, at: Date.now() }); if (cache.size > 300) cache.delete(cache.keys().next().value);
  return v;
}
const WMO = { 0: "Clear sky", 1: "Mostly clear", 2: "Partly cloudy", 3: "Cloudy", 45: "Fog", 48: "Fog", 51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle", 61: "Light rain", 63: "Rain", 65: "Heavy rain", 80: "Rain showers", 81: "Rain showers", 82: "Heavy showers", 95: "Thunderstorm", 96: "Thunderstorm with hail", 99: "Thunderstorm with hail" };
const words = (s) => String(s || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);

/**
 * A card for a local question ({kind} from localAsk), or null when Simrah has nothing checked to say (the AI then
 * answers). Cards: { type, title, rows: [[label, value]], note, source, md }.
 */
export async function localCard(ask, { text = "", user = null } = {}) {
  const s = nextSettings().local, low = String(text).toLowerCase();
  const profilePlace = (() => { try { const p = parse(user?.profile, {}) || {}; return p.state || p.city || p.location || ""; } catch { return ""; } })();
  if (ask?.kind === "fx") {
    const rate = getUsdNgn();
    return card("fx", "Dollar to naira", [["$1", naira(rate)], ["$100", naira(rate * 100)], ["₦10,000", `$${(10000 / rate).toFixed(2)}`]], "The official-market rate Simrah uses, updated every few hours. Street (parallel) rates differ by place and time.", "open.er-api.com");
  }
  if (ask?.kind === "fuel") {
    const rows = (s.fuel || []).filter((r) => !ask.product || String(r.product).toLowerCase().includes(ask.product.slice(0, 5)));
    if (!rows.length) return null;
    const here = rows.filter((r) => r.place && low.includes(String(r.place).toLowerCase()));
    const use = (here.length ? here : rows).slice(0, 8);
    return card("fuel", `${ask.product[0].toUpperCase()}${ask.product.slice(1)} prices`, use.map((r) => [`${r.place || "Nigeria"}${r.product && !ask.product ? ` · ${r.product}` : ""}`, `${/^\d/.test(r.price) ? naira(r.price) : r.price}${r.unit ? ` / ${r.unit}` : " / litre"}`]), `Pump prices change often and differ between stations.${use[0]?.date ? ` Last checked ${use[0].date}.` : ""}`, use[0]?.source || "Kept by Simrah's team");
  }
  if (ask?.kind === "exams") {
    const rows = (s.exams || []).filter((r) => !ask.exam || String(r.exam).toLowerCase().replace(/\s/g, "").includes(ask.exam));
    if (!rows.length) return null;
    return card("exams", `${(ask.exam || "Exam").toUpperCase()} dates`, rows.slice(0, 8).map((r) => [r.what || r.exam, r.date || "To be announced"]), rows.map((r) => r.note).filter(Boolean).slice(0, 2).join(" ") || "Always confirm on the official portal before you pay or travel.", rows.find((r) => r.source)?.source || "Official announcements");
  }
  if (ask?.kind === "notice" || ask?.kind === "traffic") {
    const list = ask.kind === "traffic" ? s.traffic || [] : s.notices || [];
    const q = words(text);
    const scored = list.map((r) => ({ r, n: words(`${r.body} ${r.title} ${r.text} ${r.place}`).filter((w) => q.includes(w)).length })).filter((x) => x.n >= (ask.kind === "traffic" ? 1 : 2)).sort((a, b) => b.n - a.n);
    if (!scored.length) return null;
    const top = scored[0].r;
    return ask.kind === "traffic"
      ? card("traffic", `Traffic: ${top.place}`, scored.slice(0, 4).map(({ r }) => [r.place, r.text]), `Reported ${top.date || "recently"}. Roads change quickly; check before you leave.`, "Kept by Simrah's team")
      : card("notice", top.title || top.body, [[top.body || "Notice", top.date || ""]], top.text, top.source || top.body);
  }
  if (ask?.kind === "weather") {
    const place = clip(ask.place || profilePlace || "Abuja", 40);
    try {
      const g = await getJson(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&countryCode=NG&name=${encodeURIComponent(place)}`, 7 * 86_400_000);
      const at = g?.results?.[0]; if (!at) return null;
      const w = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${at.latitude}&longitude=${at.longitude}&current=temperature_2m,weather_code,relative_humidity_2m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=Africa%2FLagos&forecast_days=2`);
      const c = w.current || {}, d = w.daily || {};
      return card("weather", `Weather in ${at.name}`, [["Now", `${Math.round(c.temperature_2m)}°C · ${WMO[c.weather_code] || "—"}`], ["Today", `${Math.round(d.temperature_2m_min?.[0])}–${Math.round(d.temperature_2m_max?.[0])}°C · rain ${d.precipitation_probability_max?.[0] ?? "?"}%`], ["Tomorrow", `${Math.round(d.temperature_2m_min?.[1])}–${Math.round(d.temperature_2m_max?.[1])}°C · ${WMO[d.weather_code?.[1]] || ""} · rain ${d.precipitation_probability_max?.[1] ?? "?"}%`], ["Humidity", `${c.relative_humidity_2m ?? "?"}%`]], "", "Open-Meteo");
    } catch { return null; }
  }
  return null;
}
function card(type, title, rows, note = "", source = "") {
  const md = `**${title}**\n\n${rows.map(([a, b]) => `- ${a}: **${b}**`).join("\n")}${note ? `\n\n${note}` : ""}${source ? `\n\n_Source: ${source}_` : ""}`;
  return { type, title, rows, note, source, md };
}

/* ------------------------------------------------------------------ the trader's book */

const localDay = (d = new Date(), tz = "Africa/Lagos") => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
function periodRange(period, tz) {
  const today = new Date(`${localDay(new Date(), tz)}T00:00:00Z`), d = (n) => new Date(today.getTime() + n * 86_400_000).toISOString().slice(0, 10);
  const dow = today.getUTCDay() || 7; // Monday first
  if (period === "yesterday") return [d(-1), d(-1), "yesterday"];
  if (period === "week") return [d(1 - dow), d(0), "this week"];
  if (period === "lastweek") return [d(1 - dow - 7), d(-dow), "last week"];
  if (period === "month") return [`${d(0).slice(0, 8)}01`, d(0), "this month"];
  if (period === "lastmonth") { const m = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1)); const e = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 0)); return [m.toISOString().slice(0, 10), e.toISOString().slice(0, 10), "last month"]; }
  if (period === "all") return ["0000-01-01", "9999-12-31", "so far"];
  return [d(0), d(0), "today"];
}
/** Write one line in the book (from parseLedger) and answer with a card. */
export function ledgerAdd(user, e, { tz = "Africa/Lagos" } = {}) {
  tables();
  if (e.report) return ledgerReport(user, e, { tz });
  const id = randomUUID();
  db.run("INSERT INTO next_ledger (id, user_id, kind, amount, item, qty, who, note, day, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)", id, user.id, e.kind, e.amount, clip(e.item, 80) || null, e.qty || null, clip(e.who, 60) || null, null, localDay(new Date(), tz), now());
  const word = { sale: "Sale", expense: "Expense", owed: "Owed to you", owe: "You owe", repaid: "Paid back" }[e.kind];
  const [from, to] = periodRange("today", tz);
  const t = totals(user.id, from, to);
  const rows = [[word, naira(e.amount)]];
  if (e.item) rows.push(["For", `${e.qty ? `${e.qty} × ` : ""}${e.item}`]);
  if (e.who) rows.push(["Who", e.who]);
  if (e.who && ["owed", "repaid"].includes(e.kind)) rows.push([`${e.who} still owes`, naira(balanceOf(user.id, e.who))]);
  rows.push(["Today so far", `sales ${naira(t.sale)} · spent ${naira(t.expense)}`]);
  return { ...card("ledger", "Written in your book", rows, "Say \"undo\" to remove it, or \"my profit this week\" for a summary.", ""), id, undo: id };
}
function totals(userId, from, to) {
  const r = db.all("SELECT kind, SUM(amount) a, COUNT(*) n FROM next_ledger WHERE user_id=? AND day BETWEEN ? AND ? GROUP BY kind", userId, from, to);
  const o = { sale: 0, expense: 0, owed: 0, owe: 0, repaid: 0, n: 0 }; for (const x of r) { o[x.kind] = x.a || 0; o.n += x.n; } return o;
}
function balanceOf(userId, who) {
  const r = db.all("SELECT kind, SUM(amount) a FROM next_ledger WHERE user_id=? AND LOWER(who)=LOWER(?) GROUP BY kind", userId, who);
  const g = Object.fromEntries(r.map((x) => [x.kind, x.a || 0]));
  return Math.max(0, (g.owed || 0) - (g.repaid || 0));
}
export function ledgerReport(user, e, { tz = "Africa/Lagos" } = {}) {
  tables();
  if (e.report === "owed" || e.report === "owe") {
    const rows = db.all("SELECT who, kind, SUM(amount) a FROM next_ledger WHERE user_id=? AND who IS NOT NULL GROUP BY LOWER(who), kind", user.id);
    const by = new Map(); for (const r of rows) { const k = r.who.toLowerCase(); const o = by.get(k) || { who: r.who, owed: 0, repaid: 0, owe: 0 }; o[r.kind] = (o[r.kind] || 0) + (r.a || 0); by.set(k, o); }
    const list = [...by.values()].map((o) => ({ who: o.who, n: e.report === "owe" ? o.owe : o.owed - o.repaid })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
    if (!list.length) return card("ledger", e.report === "owe" ? "You owe nobody" : "Nobody owes you", [["Total", naira(0)]], "Write \"Musa owes me 5000\" to add a debt.");
    const c = card("ledger", e.report === "owe" ? "Who you owe" : "Who owes you", [...list.slice(0, 12).map((x) => [x.who, naira(x.n)]), ["Total", naira(list.reduce((s, x) => s + x.n, 0))]], e.report === "owe" ? "" : "Tap Remind to send a polite payment reminder on WhatsApp.");
    c.debtors = e.report === "owe" ? [] : list.slice(0, 12);
    return c;
  }
  const [from, to, label] = periodRange(e.period, tz);
  const t = totals(user.id, from, to);
  if (!t.n) return card("ledger", `Nothing in your book ${label}`, [["Sales", naira(0)]], "Write things like \"sold 3 bags of rice for 45k\" or \"spent 2k on transport\".");
  const top = db.all("SELECT item, SUM(amount) a, SUM(COALESCE(qty,1)) q FROM next_ledger WHERE user_id=? AND kind='sale' AND day BETWEEN ? AND ? AND item IS NOT NULL GROUP BY LOWER(item) ORDER BY a DESC LIMIT 3", user.id, from, to);
  const spend = db.all("SELECT item, SUM(amount) a FROM next_ledger WHERE user_id=? AND kind='expense' AND day BETWEEN ? AND ? GROUP BY LOWER(item) ORDER BY a DESC LIMIT 3", user.id, from, to);
  const profit = t.sale - t.expense;
  const rows = [["Sales", naira(t.sale)], ["Spent", naira(t.expense)], [profit >= 0 ? "Profit" : "Loss", naira(Math.abs(profit))]];
  if (top.length) rows.push(["Best sellers", top.map((x) => `${x.item} (${naira(x.a)})`).join(", ")]);
  if (spend.length) rows.push(["Biggest costs", spend.map((x) => `${x.item || "other"} (${naira(x.a)})`).join(", ")]);
  return card("ledger", `Your business ${label}`, rows, "Profit here is sales minus what you wrote down as spent, so write every cost for a true picture.");
}
export function ledgerUndo(user, id) {
  tables();
  const r = db.run("DELETE FROM next_ledger WHERE id=? AND user_id=?", id, user.id);
  return { ok: r.changes > 0 };
}
export function ledgerList(user, { limit = 200 } = {}) {
  tables();
  return db.all("SELECT id, kind, amount, item, qty, who, day, created_at FROM next_ledger WHERE user_id=? ORDER BY created_at DESC LIMIT ?", user.id, Math.min(1000, limit));
}
export const debtReminder = (who, amount, from) => `Hello ${who}, good day. This is a gentle reminder about the ${naira(amount)} balance${from ? ` with ${from}` : ""}. Kindly let me know when you can pay. Thank you!`;

/* ------------------------------------------------------------------ routines */

export function nextRun(time, days, tz, after = new Date()) {
  const [H, M] = String(time).split(":").map(Number);
  for (let i = 0; i < 9; i++) {
    const probe = new Date(after.getTime() + i * 86_400_000);
    const ymd = localDay(probe, tz);
    const dow = new Date(`${ymd}T12:00:00Z`).getUTCDay();
    if (!days.includes(dow)) continue;
    const at = zoned(ymd, H, M, tz);
    if (at > after) return at;
  }
  return null;
}
/** The instant when the wall clock in tz shows ymd H:M. */
function zoned(ymd, H, M, tz) {
  const guess = new Date(`${ymd}T${String(H).padStart(2, "0")}:${String(M).padStart(2, "0")}:00Z`);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(guess).map((p) => [p.type, p.value]));
  const shown = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute);
  return new Date(guess.getTime() - (shown - guess.getTime()));
}
const safeTz = (tz) => { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return tz; } catch { return "Africa/Lagos"; } };
export function routineAdd(user, r, { tz = "Africa/Lagos" } = {}) {
  tables(); tz = safeTz(tz);
  if (db.get("SELECT COUNT(*) n FROM next_routines WHERE user_id=? AND active=1", user.id).n >= 40) throw new HttpError(409, "You have 40 routines already. Delete some first.");
  const id = randomUUID();
  const at = r.at ? new Date(r.at) : nextRun(r.time, r.days, tz);
  if (!at || Number.isNaN(at.getTime())) throw new HttpError(400, "I couldn't work out when to remind you.");
  if (at.getTime() < Date.now() - 60_000) throw new HttpError(400, "That time has already passed. Tell me a time that's still ahead.");
  db.run("INSERT INTO next_routines (id, user_id, text, time, days, once_at, tz, next_at, active, created_at, source) VALUES (?,?,?,?,?,?,?,?,1,?,?)", id, user.id, clip(r.text, 140), r.time || null, r.days ? json(r.days) : null, r.at ? at.toISOString() : null, tz, at.toISOString(), now(), r.source || null);
  const when = r.days ? `${describeDays(r.days)} at ${r.time}` : new Intl.DateTimeFormat("en-NG", { timeZone: tz, weekday: "short", hour: "numeric", minute: "2-digit" }).format(at);
  return { ...card("routine", r.days ? "Routine set" : "Reminder set", [["What", clip(r.text, 140)], ["When", when], ["Next", new Intl.DateTimeFormat("en-NG", { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(at)]], "Simrah sends it as a notification (and on WhatsApp if it is connected). Say \"my routines\" to see or stop them."), id };
}
export function routineList(user) {
  tables();
  return db.all("SELECT id, text, time, days, once_at, tz, next_at, last_at FROM next_routines WHERE user_id=? AND active=1 ORDER BY next_at", user.id).map((r) => ({ ...r, days: parse(r.days, null), when: r.days ? `${describeDays(parse(r.days, []))} at ${r.time}` : r.once_at }));
}
/**
 * v2.81 "Adjust the time to 7:30" / "make it Friday instead": moves a reminder the person owns. A one-off keeps its day
 * (in its own time zone) and takes the new clock time; a routine keeps its days and takes the new time.
 */
export function routineMove(user, id, { time = "", at = null } = {}) {
  tables();
  const r = db.get("SELECT * FROM next_routines WHERE id=? AND user_id=? AND active=1", id, user.id);
  if (!r) throw new HttpError(404, "I can't find that reminder any more. It may have been sent already.");
  const tz = safeTz(r.tz || "Africa/Lagos");
  let next;
  if (at) next = new Date(at);
  else if (!/^\d{2}:\d{2}$/.test(time)) throw new HttpError(400, "Tell me the new time, like 7:30am.");
  else if (r.days) next = nextRun(time, parse(r.days, []), tz);
  else { const [H, M] = time.split(":").map(Number); next = zoned(localDay(new Date(r.next_at), tz), H, M, tz); }
  if (!next || Number.isNaN(next.getTime())) throw new HttpError(400, "I couldn't work out the new time.");
  if (next.getTime() < Date.now() - 60_000) throw new HttpError(400, "That new time has already passed. Tell me a time that's still ahead.");
  db.run("UPDATE next_routines SET next_at=?, time=?, once_at=? WHERE id=?", next.toISOString(), r.days ? time : r.time, r.days ? null : next.toISOString(), id);
  return { id, text: r.text, next_at: next.toISOString(), tz, days: parse(r.days, null), time: r.days ? time : null };
}
export function routineStop(user, id) { tables(); return { ok: db.run("UPDATE next_routines SET active=0 WHERE id=? AND user_id=?", id, user.id).changes > 0 }; }

/**
 * Sends what is due. Runs on the app's existing one-minute reminder tick (no timer of its own) and on the cron route,
 * so it costs one indexed query a minute when nothing is due. Each routine is claimed with a single UPDATE before it
 * is sent, so two app processes (or the app and cron) never send it twice.
 */
let routinesBusy = false;
export async function runRoutines(at = new Date(), { deliver = defaultDeliver } = {}) {
  if (routinesBusy) return 0;
  tables();
  const iso = at.toISOString();
  if (!db.get("SELECT 1 FROM next_routines WHERE active=1 AND next_at <= ? LIMIT 1", iso)) return 0; // the usual case: nothing due
  routinesBusy = true;
  let sent = 0;
  try {
    const due = db.all("SELECT * FROM next_routines WHERE active=1 AND next_at <= ? ORDER BY next_at LIMIT 100", iso);
    for (const r of due) {
      const n = r.once_at ? null : nextRun(r.time, parse(r.days, []), r.tz || "Africa/Lagos", new Date(Math.max(at.getTime(), Date.parse(r.next_at)) + 60_000));
      const claim = db.run("UPDATE next_routines SET next_at=?, last_at=?, active=? WHERE id=? AND next_at=? AND active=1", n ? n.toISOString() : r.next_at, iso, n ? 1 : 0, r.id, r.next_at);
      if (!claim.changes) continue; // another process took it
      // A reminder more than six hours late (the server was asleep) is skipped, not sent at the wrong time.
      if (at.getTime() - Date.parse(r.next_at) > 6 * 3600_000) continue;
      const user = db.get("SELECT * FROM users WHERE id=? AND COALESCE(suspended,0)=0", r.user_id);
      if (!user || (r.source !== "chat" && !nextOn("routines", user))) continue;
      try { await deliver(user, r); sent++; } catch (e) { console.warn("[next] routine", e.message); }
    }
  } finally { routinesBusy = false; }
  return sent;
}
async function defaultDeliver(user, r) {
  // v2.90.4 the entry goes under the bell, and the reminder RINGS: a repeating high-urgency push to every phone (even when
  // general phone notifications were never switched on, since they asked for this one) plus an alarm in an open app.
  try { const { notifyUser } = await import("./inbox.js"); await notifyUser(user.id, { kind: "reminder", title: "⏰ Reminder", body: r.text, url: "/chat" }, { push: false }); } catch (e) { console.warn("[next] reminder inbox", e.message); }
  try { (await import("./reminderRing.js")).startRing(user.id, r.text); } catch (e) { console.warn("[next] reminder ring", e.message); }
  if (user.wa_phone) { try { const wa = await import("./whatsapp.js"); if (wa.waEnabled()) await wa.sendText(user.wa_phone, `⏰ *Reminder:* ${r.text}`); } catch { /* the push already went */ } }
}

/* ------------------------------------------------------------------ family accounts */

const code6 = () => { const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; const b = randomBytes(6); return [...b].map((x) => A[x % A.length]).join(""); };
export function familyOf(user) {
  tables();
  const m = db.get("SELECT f.*, m.role FROM next_family_members m JOIN next_families f ON f.id=m.family_id WHERE m.user_id=?", user.id);
  if (!m) return null;
  const members = db.all("SELECT u.id, u.name, u.plan, u.plan_until, m.role FROM next_family_members m JOIN users u ON u.id=m.user_id WHERE m.family_id=? ORDER BY m.role DESC, m.joined_at", m.id);
  return { id: m.id, name: m.name, code: m.role === "owner" ? m.code : undefined, owner: m.role === "owner", size: nextSettings().familySize, members: members.map((x) => ({ id: x.id, name: x.name, role: x.role, me: x.id === user.id, plan: x.plan_until > now() ? x.plan : "free" })) };
}
export function familyCreate(user, name) {
  tables();
  if (familyOf(user)) throw new HttpError(409, "You are already in a family. Leave it first.");
  const id = randomUUID(); let code = code6(); while (db.get("SELECT 1 FROM next_families WHERE code=?", code)) code = code6();
  db.tx(() => { db.run("INSERT INTO next_families (id, owner_id, name, code, created_at) VALUES (?,?,?,?,?)", id, user.id, clip(name, 60) || `${String(user.name || "My").split(" ")[0]}'s family`, code, now()); db.run("INSERT INTO next_family_members (family_id, user_id, role, joined_at) VALUES (?,?,?,?)", id, user.id, "owner", now()); });
  return familyOf(user);
}
export function familyJoin(user, code) {
  tables();
  if (familyOf(user)) throw new HttpError(409, "You are already in a family. Leave it first.");
  const f = db.get("SELECT * FROM next_families WHERE code=?", String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, ""));
  if (!f) throw new HttpError(404, "That family code isn't right. Ask the person who made the family to check it.");
  if (db.get("SELECT COUNT(*) n FROM next_family_members WHERE family_id=?", f.id).n >= nextSettings().familySize) throw new HttpError(409, "That family is full.");
  db.run("INSERT INTO next_family_members (family_id, user_id, role, joined_at) VALUES (?,?,?,?)", f.id, user.id, "member", now());
  return familyOf(user);
}
export function familyLeave(user, memberId = "") {
  tables();
  const f = familyOf(user); if (!f) return { ok: true };
  if (memberId && memberId !== user.id) {
    if (!f.owner) throw new HttpError(403, "Only the person who made the family can remove people.");
    db.run("DELETE FROM next_family_members WHERE family_id=? AND user_id=? AND role<>'owner'", f.id, memberId);
    return familyOf(user);
  }
  if (f.owner) db.tx(() => { db.run("DELETE FROM next_family_members WHERE family_id=?", f.id); db.run("DELETE FROM next_families WHERE id=?", f.id); });
  else db.run("DELETE FROM next_family_members WHERE family_id=? AND user_id=?", f.id, user.id);
  return { ok: true };
}

/* ------------------------------------------------------------------ passes and payments */

function vendKeys() {
  const v = nextSettings().vend, open = (x) => { try { return x ? unseal(config.dataDir, x) : ""; } catch { return ""; } };
  // an install that already has VTpass keys keeps VTpass until the administrator switches
  return { provider: v.provider === "vtpass" || v.provider === "monnify" ? v.provider : v.publicKey ? "vtpass" : "monnify", mode: v.mode, apiKey: open(v.apiKey), publicKey: open(v.publicKey), secretKey: open(v.secretKey) };
}
export const vendProvider = () => vendKeys().provider;
export const vendReady = () => { const k = vendKeys(); return !!(k.apiKey && k.secretKey && (k.provider === "monnify" || k.publicKey)); };
const vtBase = () => (vendKeys().mode === "live" ? "https://vtpass.com/api" : "https://sandbox.vtpass.com/api");
let vtFetch = (url, opts) => fetch(url, opts);
export const setVendFetch = (fn) => { vtFetch = fn; }; // tests
let monnifyVt = null;
async function vt(method, path, body) {
  const k = vendKeys();
  if (!vendReady()) throw new HttpError(503, "Bill payments aren't set up yet.");
  // v2.78 Monnify is the default provider; VTpass stays as an option. Monnify's adapter answers in the same shapes.
  if (k.provider === "monnify") { monnifyVt ||= monnifyBills({ keys: vendKeys, fetcher: (u, o) => vtFetch(u, o) }); return monnifyVt(method, path, body || {}); }
  const headers = method === "GET" ? { "api-key": k.apiKey, "public-key": k.publicKey } : { "api-key": k.apiKey, "secret-key": k.secretKey, "content-type": "application/json" };
  let res, data;
  try { res = await vtFetch(vtBase() + path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30_000) }); data = await res.json().catch(() => null); }
  catch { throw new HttpError(502, "Couldn't reach the bill-payment service. Try again in a moment."); }
  if (!data) throw new HttpError(502, `The bill-payment service said HTTP ${res?.status}.`);
  return data;
}
export const DISCOS = { ikeja: ["ikeja-electric", "Ikeja Electric (IKEDC)"], eko: ["eko-electric", "Eko Electric (EKEDC)"], abuja: ["abuja-electric", "Abuja Electric (AEDC)"], kano: ["kano-electric", "Kano Electric (KEDCO)"], ph: ["portharcourt-electric", "Port Harcourt Electric (PHED)"], jos: ["jos-electric", "Jos Electric (JED)"], kaduna: ["kaduna-electric", "Kaduna Electric (KAEDCO)"], enugu: ["enugu-electric", "Enugu Electric (EEDC)"], ibadan: ["ibadan-electric", "Ibadan Electric (IBEDC)"], benin: ["benin-electric", "Benin Electric (BEDC)"], aba: ["aba-electric", "Aba Power"], yola: ["yola-electric", "Yola Electric (YEDC)"] };
const AIRTIME = { mtn: "mtn", glo: "glo", airtel: "airtel", "9mobile": "etisalat" };
const DATA = { mtn: "mtn-data", glo: "glo-data", airtel: "airtel-data", "9mobile": "etisalat-data" };

/** Data bundles for a network (from VTpass, cached for a day). */
export async function dataPlans(network) {
  if (!DATA[network]) throw new HttpError(400, "Choose MTN, Glo, Airtel or 9mobile.");
  return vtPlans(DATA[network]);
}
/** v2.64.3 JAMB PINs, the WAEC result checker and TV subscriptions: the same plan lookup, by VTpass service. */
export const PIN_SERVICES = { jamb: "JAMB PIN", waec: "WAEC result checker PIN" };
export const TV_SERVICES = { dstv: "DStv", gotv: "GOtv", startimes: "Startimes" };
export async function vtPlans(serviceID) {
  const key = `vtplans:${serviceID}`, hit = cache.get(key);
  if (hit && Date.now() - hit.at < 86_400_000) return hit.v;
  const r = await vt("GET", `/service-variations?serviceID=${encodeURIComponent(serviceID)}`);
  const list = (r?.content?.variations || r?.content?.varations || []).map((v) => ({ code: v.variation_code, name: v.name, amount: Math.round(Number(v.variation_amount) || 0) })).filter((v) => v.code && v.amount > 0).slice(0, 80);
  cache.set(key, { v: list, at: Date.now() });
  return list;
}
export const servicePlans = (service) => (DATA[service] ? dataPlans(service) : PIN_SERVICES[service] || TV_SERVICES[service] ? vtPlans(service) : Promise.reject(new HttpError(400, "Choose a service.")));

/** A VTpass request ID: the Lagos date and time (YYYYMMDDHHII) and then a unique tail, as VTpass requires. */
const lagosStamp = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()).replace(/\D/g, "");
// VTpass's own examples are 12 date digits + ~7 lowercase letters/digits (v2.64.4: was 24 chars, which sandbox answered with code 083)
export const vtRequestId = (tail = randomBytes(8).toString("hex")) => `${lagosStamp()}${String(tail).replace(/[^a-z0-9]/gi, "").toLowerCase().slice(-8)}`;

/**
 * v2.64.2 Sandbox tests for the VTpass "Request API access" form, which asks for the request ID of one successful
 * sandbox purchase per service. Runs only in sandbox mode (no real money, no Paystack), using VTpass's documented
 * sandbox numbers: phone 08011111111, prepaid meter 1111111111111. One service at a time, so shared hosting is not
 * loaded. Returns [{ service, name, requestId, ok, status, note }].
 */
export const SANDBOX_SERVICES = [
  ...Object.entries({ mtn: "MTN Airtime VTU", glo: "GLO Airtime VTU", airtel: "Airtel Airtime VTU", "9mobile": "T2 (9mobile) Airtime VTU" }).map(([k, name]) => ({ id: `airtime-${k}`, name, group: "Airtime", serviceID: AIRTIME[k], kind: "airtime" })),
  ...Object.entries({ mtn: "MTN Data", glo: "GLO Data", airtel: "Airtel Data", "9mobile": "T2 (9mobile) Data" }).map(([k, name]) => ({ id: `data-${k}`, name, group: "Data", serviceID: DATA[k], network: k, kind: "data" })),
  ...Object.entries(DISCOS).map(([k, d]) => ({ id: `power-${k}`, name: d[1], group: "Electricity", serviceID: d[0], kind: "electricity" })),
  { id: "jamb", name: "JAMB PIN VENDING (UTME & Direct Entry)", group: "Education", serviceID: "jamb", kind: "jamb" },
  { id: "waec", name: "WAEC Result Checker PIN", group: "Education", serviceID: "waec", kind: "waec" },
  ...Object.entries({ dstv: "DSTV Subscription", gotv: "Gotv Payment", startimes: "Startimes Subscription" }).map(([k, name]) => ({ id: `tv-${k}`, name, group: "TV", serviceID: k, kind: "tv" })),
];
/** Buys, and if VTpass answers "pending" (099) or "system error" (083) asks again by request ID: VTpass can record the
 * purchase and still answer 083, so treating that as a failure would refund someone who was already served. */
async function vtPay(body, wait = 3000) {
  let r = await vt("POST", "/pay", body);
  if (r?.code === "099" || r?.code === "083" || r?.content?.transactions?.status === "pending") {
    await new Promise((ok) => setTimeout(ok, wait));
    const again = await vt("POST", "/requery", { request_id: body.request_id }).catch(() => null);
    if (again && (again.code === "000" || again.content?.transactions)) r = again;
  }
  return r;
}
export async function sandboxTest(id) {
  if (vendKeys().provider !== "vtpass") throw new HttpError(409, "These sandbox tests are for VTpass's access form. With Monnify, use \"Check my keys\" and try a small purchase in sandbox mode.");
  if (vendKeys().mode !== "sandbox") throw new HttpError(409, "Switch the VTpass mode to Sandbox first: these tests must never use real money.");
  if (!vendReady()) throw new HttpError(409, "Save your VTpass sandbox keys first.");
  const svc = SANDBOX_SERVICES.find((x) => x.id === id); if (!svc) throw new HttpError(400, "Unknown service.");
  const phone = "08011111111", requestId = vtRequestId();
  let body;
  if (svc.kind === "airtime") body = { request_id: requestId, serviceID: svc.serviceID, amount: 100, phone };
  else if (svc.kind === "data") {
    const plans = await dataPlans(svc.network).catch(() => []);
    const plan = [...plans].sort((a, b) => a.amount - b.amount)[0];
    if (!plan) return { service: svc.id, name: svc.name, requestId: "", ok: false, status: "no plans", note: "VTpass returned no data plans for this network." };
    body = { request_id: requestId, serviceID: svc.serviceID, billersCode: phone, variation_code: plan.code, amount: plan.amount, phone };
  } else if (svc.kind === "jamb" || svc.kind === "waec" || svc.kind === "tv") {
    const plans = await vtPlans(svc.serviceID).catch(() => []);
    const plan = [...plans].sort((a, b) => a.amount - b.amount)[0];
    if (!plan) return { service: svc.id, name: svc.name, requestId: "", ok: false, status: "no plans", note: "VTpass returned no plans for this service." };
    body = { request_id: requestId, serviceID: svc.serviceID, variation_code: plan.code, amount: plan.amount, phone };
    if (svc.kind === "jamb") { body.billersCode = "0123456789"; await vt("POST", "/merchant-verify", { billersCode: body.billersCode, serviceID: "jamb", type: plan.code }).catch(() => null); }
    else if (svc.kind === "tv") { body.billersCode = "1212121212"; if (svc.serviceID !== "startimes") Object.assign(body, { subscription_type: "change", quantity: 1 }); await vt("POST", "/merchant-verify", { billersCode: body.billersCode, serviceID: svc.serviceID }).catch(() => null); }
    else Object.assign(body, { quantity: 1 });
  } else {
    await vt("POST", "/merchant-verify", { billersCode: "1111111111111", serviceID: svc.serviceID, type: "prepaid" }).catch(() => null);
    body = { request_id: requestId, serviceID: svc.serviceID, billersCode: "1111111111111", variation_code: "prepaid", amount: 1000, phone };
  }
  const r = await vtPay(body, 2500);
  const st = r?.content?.transactions?.status || "";
  // 099 "pending" is how the sandbox answers for most products, and VTpass lists those purchases as completed: they count.
  const pending = r?.code === "099" || st === "pending";
  const ok = r?.code === "000" || pending;
  return { service: svc.id, name: svc.name, group: svc.group, requestId, ok, status: st || r?.response_description || `code ${r?.code ?? "?"}`, note: ok ? "" : clip(r?.response_description || r?.content?.errors || "", 160), raw: ok ? undefined : clip(JSON.stringify({ code: r?.code, response_description: r?.response_description, content: r?.content?.errors || r?.content?.transactions?.status || undefined }), 400), sent: ok ? undefined : { serviceID: body.serviceID, amount: body.amount, phone: body.phone, billersCode: body.billersCode, variation_code: body.variation_code } };
}

/** v2.64.4 Tells the admin which VTpass key is wrong (never returns a key). */
export async function checkVendKeys() {
  if (vendKeys().provider === "monnify") return checkMonnify({ keys: vendKeys, fetcher: (u, o) => vtFetch(u, o) });
  const k = vendKeys(), out = { mode: k.mode, base: vtBase(), lengths: { apiKey: k.apiKey.length, publicKey: k.publicKey.length, secretKey: k.secretKey.length }, checks: [] };
  const hint = { apiKey: k.apiKey.startsWith("PK_") ? "looks like a public key (PK_…)" : k.apiKey.startsWith("SK_") ? "looks like a secret key (SK_…)" : "", publicKey: k.publicKey && !k.publicKey.startsWith("PK_") ? "should start with PK_" : "", secretKey: k.secretKey && !k.secretKey.startsWith("SK_") ? "should start with SK_" : "" };
  out.hints = Object.fromEntries(Object.entries(hint).filter(([, v]) => v));
  // A reply that got as far as VTpass's own checks (000, or 015 "invalid request id" for the made-up ID) means the key was accepted.
  const probe = async (name, method, path, body, accept = []) => {
    try {
      const r = await vt(method, path, body), code = String(r?.code ?? r?.response_description ?? "");
      out.checks.push({ name, ok: ["000", "1", ...accept].includes(code), detail: clip(JSON.stringify({ code: r?.code, description: r?.response_description || r?.description || "" }), 240) });
    } catch (e) { out.checks.push({ name, ok: false, detail: e.message }); }
  };
  await probe("Public key (GET service list)", "GET", "/services?identifier=airtime");
  await probe("Secret key (POST requery)", "POST", "/requery", { request_id: vtRequestId("check") }, ["015"]);
  return out;
}

let psCall = null;
async function paystack(method, path, body) { psCall ||= (await import("./paystack.js")).paystackCall; return psCall(method, path, body); }
export const setPaystackCall = (fn) => { psCall = fn; }; // tests

/** Checks what someone wants to pay for and returns a quote (no money moves). */
export async function quote(user, b = {}, { wallet = false } = {}) {
  // v2.81 paid from the Simrah wallet: bills need only the bill provider's keys and transfers only Paystack, whether or
  // not Simrah Next is live. The wallet charges no extra fee for bills (the money is already in the app).
  const can = (k) => (wallet ? (k === "transfers" ? paystackOk() : k === "passes" ? false : vendReady()) : nextOn(k, user));
  const fees = wallet ? { ...nextSettings().fees, bill: 0 } : nextSettings().fees, kind = String(b.kind || "");
  const amount = Math.round(Number(b.amount) || 0);
  if (kind === "airtime") {
    if (!can("payments")) throw new HttpError(404, "Bill payments aren't available yet.");
    const phone = String(b.phone || "").replace(/\D/g, "").replace(/^234/, "0");
    if (!/^0[789][01]\d{8}$/.test(phone)) throw new HttpError(400, "Type an 11-digit Nigerian phone number.");
    if (!AIRTIME[b.network]) throw new HttpError(400, "Choose the network: MTN, Glo, Airtel or 9mobile.");
    if (amount < 50 || amount > 50_000) throw new HttpError(400, "Airtime is from ₦50 to ₦50,000.");
    return { kind, network: b.network, phone, amount, fee: fees.bill, total: amount + fees.bill, title: `${amount.toLocaleString("en-NG")} ${b.network.toUpperCase()} airtime`, to: phone };
  }
  if (kind === "data") {
    if (!can("payments")) throw new HttpError(404, "Bill payments aren't available yet.");
    const phone = String(b.phone || "").replace(/\D/g, "").replace(/^234/, "0");
    if (!/^0[789][01]\d{8}$/.test(phone)) throw new HttpError(400, "Type an 11-digit Nigerian phone number.");
    const plans = await dataPlans(b.network); const p = plans.find((x) => x.code === b.plan);
    if (!p) throw new HttpError(400, "Choose a data plan.");
    return { kind, network: b.network, phone, plan: p.code, planName: p.name, amount: p.amount, fee: fees.bill, total: p.amount + fees.bill, title: p.name, to: phone };
  }
  if (kind === "electricity") {
    if (!can("payments")) throw new HttpError(404, "Bill payments aren't available yet.");
    const d = DISCOS[b.disco]; if (!d) throw new HttpError(400, "Choose your electricity company.");
    const meter = String(b.meter || "").replace(/\D/g, ""), type = b.meterType === "postpaid" ? "postpaid" : "prepaid";
    if (meter.length < 6 || meter.length > 13) throw new HttpError(400, "Type your meter number.");
    if (amount < 500 || amount > 200_000) throw new HttpError(400, "Electricity is from ₦500 to ₦200,000.");
    const v = await vt("POST", "/merchant-verify", { billersCode: meter, serviceID: d[0], type });
    const name = v?.content?.Customer_Name; if (!name || v?.content?.error) throw new HttpError(400, v?.content?.error || "That meter number wasn't found. Check it and the electricity company.");
    const phone = String(b.phone || "").replace(/\D/g, "") || "08000000000";
    return { kind, disco: b.disco, discoName: d[1], meter, meterType: type, phone, name: clip(name, 80), address: clip(v?.content?.Address, 120), amount, fee: fees.bill, total: amount + fees.bill, title: `${d[1]} · ${type}`, to: `${clip(name, 80)} (${meter})` };
  }
  if (kind === "jamb" || kind === "waec" || kind === "tv") {
    if (!can("payments")) throw new HttpError(404, "Bill payments aren't available yet.");
    const phone = String(b.phone || "").replace(/\D/g, "").replace(/^234/, "0");
    if (!/^0[789][01]\d{8}$/.test(phone)) throw new HttpError(400, "Type an 11-digit Nigerian phone number.");
    if (kind === "tv") {
      if (!TV_SERVICES[b.provider]) throw new HttpError(400, "Choose DStv, GOtv or Startimes.");
      const card = String(b.card || "").replace(/\D/g, "");
      if (card.length < 8 || card.length > 12) throw new HttpError(400, "Type the smartcard or IUC number.");
      const v = await vt("POST", "/merchant-verify", { billersCode: card, serviceID: b.provider });
      const c = v?.content || {};
      if (!c.Customer_Name || c.error) throw new HttpError(400, c.error || "That smartcard number wasn't found. Check it and the provider.");
      const renew = b.action === "renew" && b.provider !== "startimes";
      let plan = null, amount = 0;
      if (renew) { amount = Math.round(Number(c.Renewal_Amount) || 0); if (!(amount > 0)) throw new HttpError(400, "Simrah couldn't find the renewal amount for this card. Choose a bouquet instead."); }
      else { plan = (await vtPlans(b.provider)).find((x) => x.code === b.plan); if (!plan) throw new HttpError(400, "Choose a bouquet."); amount = plan.amount; }
      return { kind, provider: b.provider, card, action: renew ? "renew" : "change", plan: plan?.code || "", planName: plan?.name || c.Current_Bouquet || "Renewal", phone, name: clip(c.Customer_Name, 80), amount, fee: fees.bill, total: amount + fees.bill, title: `${TV_SERVICES[b.provider]} · ${renew ? `renew ${clip(c.Current_Bouquet, 40) || "current bouquet"}` : plan.name}`, to: `${clip(c.Customer_Name, 80)} (${card})` };
    }
    if (kind === "jamb") {
      const plan = (await vtPlans("jamb")).find((x) => x.code === b.plan); if (!plan) throw new HttpError(400, "Choose the JAMB PIN you need.");
      const profile = String(b.profile || "").replace(/\D/g, "");
      if (profile.length < 8 || profile.length > 14) throw new HttpError(400, "Type the JAMB profile code (sent to you by SMS when you created your profile).");
      const v = await vt("POST", "/merchant-verify", { billersCode: profile, serviceID: "jamb", type: plan.code });
      if (!v?.content?.Customer_Name || v?.content?.error) throw new HttpError(400, v?.content?.error || "That JAMB profile code wasn't found. Check it and the PIN type.");
      return { kind, plan: plan.code, planName: plan.name, profile, phone, name: clip(v.content.Customer_Name, 80), amount: plan.amount, fee: fees.bill, total: plan.amount + fees.bill, title: plan.name, to: `${clip(v.content.Customer_Name, 80)} (${profile})` };
    }
    const plan = (await vtPlans("waec")).find((x) => x.code === b.plan); if (!plan) throw new HttpError(400, "Choose the WAEC PIN you need.");
    return { kind, plan: plan.code, planName: plan.name, phone, amount: plan.amount, fee: fees.bill, total: plan.amount + fees.bill, title: plan.name, to: phone };
  }
  if (kind === "transfer") {
    if (!can("transfers")) throw new HttpError(404, "Transfers aren't available yet.");
    const account = String(b.account || "").replace(/\D/g, ""), bank = String(b.bank || "").replace(/\D/g, "");
    if (!/^\d{10}$/.test(account)) throw new HttpError(400, "Type the 10-digit account number.");
    if (!bank) throw new HttpError(400, "Choose the bank.");
    if (amount < 100 || amount > 200_000) throw new HttpError(400, "Transfers are from ₦100 to ₦200,000 here.");
    const r = await paystack("GET", `/bank/resolve?account_number=${account}&bank_code=${bank}`).catch(() => null);
    if (!r?.account_name) throw new HttpError(400, "That account wasn't found at that bank. Check the number and the bank.");
    return { kind, account, bank, bankName: clip(b.bankName, 60), name: clip(r.account_name, 80), amount, fee: fees.transfer, total: amount + fees.transfer, title: `Send ${naira(amount)}`, to: `${clip(r.account_name, 80)} · ${account}`, reason: clip(b.reason, 80) };
  }
  if (kind === "pass") {
    if (!can("passes")) throw new HttpError(404, "Passes aren't available yet.");
    const p = nextSettings().passes[b.pass]; if (!p || p.on === false) throw new HttpError(400, "Choose a pass.");
    const fam = p.family ? familyOf(user) : null;
    if (p.family && !fam) throw new HttpError(409, "Make or join a family first (Family, in the chat's + menu).");
    return { kind, pass: b.pass, label: p.label, days: p.days, plan: p.plan, family: !!p.family, people: fam ? fam.members.length : 1, amount: p.price, fee: 0, total: p.price, title: p.label, to: fam ? `${fam.name} (${fam.members.length} people)` : user.name };
  }
  throw new HttpError(400, "Choose what to pay for.");
}

/** Starts a Paystack payment for a quote; the bill is delivered only after Paystack confirms the full amount. */
export async function startPay(user, b = {}, origin = "") {
  tables();
  const q = await quote(user, b);
  const reference = `snx_${Date.now().toString(36)}_${randomUUID().slice(0, 8)}`;
  const out = await paystack("POST", "/transaction/initialize", { email: user.email, amount: q.total * 100, reference, callback_url: `${config.origin || origin}/chat?paid=${reference}`, metadata: { userId: user.id, kind: `next-${q.kind}`, custom_fields: [{ display_name: "For", variable_name: "for", value: q.title }] } });
  db.run("INSERT INTO next_payments (reference, user_id, kind, details, amount, fee, status, created_at) VALUES (?,?,?,?,?,?,?,?)", reference, user.id, q.kind, json(q), q.amount, q.fee, "pending", now());
  return { url: out.authorization_url, reference, quote: q };
}

/** After paying (the return page or Paystack's webhook): confirm with Paystack, then deliver once. */
export async function settle(reference, { userId = null } = {}) {
  tables();
  const p = db.get("SELECT * FROM next_payments WHERE reference=?", reference);
  if (!p || (userId && p.user_id !== userId)) throw new HttpError(404, "We couldn't find that payment.");
  if (["done", "failed", "refund", "vending"].includes(p.status)) return view(p);
  const t = await paystack("GET", `/transaction/verify/${encodeURIComponent(reference)}`);
  if (t.status !== "success") { if (["failed", "abandoned", "reversed"].includes(t.status)) db.run("UPDATE next_payments SET status=? WHERE reference=? AND status='pending'", t.status === "abandoned" ? "abandoned" : "failed", reference); return view(db.get("SELECT * FROM next_payments WHERE reference=?", reference)); }
  if (Math.round((t.amount || 0) / 100) < p.amount + p.fee) { db.run("UPDATE next_payments SET status='refund', result=? WHERE reference=?", json({ error: "The amount paid was less than the price." }), reference); return view(db.get("SELECT * FROM next_payments WHERE reference=?", reference)); }
  // Claim it: only one caller moves pending → vending.
  const claimed = db.run("UPDATE next_payments SET status='vending', paid_at=? WHERE reference=? AND status='pending'", now(), reference).changes;
  if (!claimed) return view(db.get("SELECT * FROM next_payments WHERE reference=?", reference));
  const q = parse(p.details, {});
  let result, status;
  try { ({ result, status } = await deliverPaid(p, q)); }
  catch (e) { result = { error: e.message }; status = "refund"; }
  db.run("UPDATE next_payments SET status=?, result=?, done_at=? WHERE reference=?", status, json(result), now(), reference);
  if (status === "refund") {
    try { const { alertAdmins } = await import("./notify/alerts.js"); await alertAdmins("payment", { title: "Simrah Next payment to refund", lines: [`${reference}: ${q.title} for ₦${p.amount + p.fee} was paid but not delivered (${result?.error || "unknown"}).`, "Refund it from the Paystack dashboard."], href: "/admin/next" }); } catch { /* the admin page lists it too */ }
  }
  return view(db.get("SELECT * FROM next_payments WHERE reference=?", reference));
}
/** Delivers a paid bill, transfer or pass. v2.81 exported for the wallet. */
export async function deliverPaid(p, q) {
  if (q.kind === "pass") return { result: applyPass(p.user_id, q), status: "done" };
  if (q.kind === "transfer") {
    const rec = await paystack("POST", "/transferrecipient", { type: "nuban", name: q.name, account_number: q.account, bank_code: q.bank, currency: "NGN" });
    const tr = await paystack("POST", "/transfer", { source: "balance", amount: q.amount * 100, recipient: rec.recipient_code, reason: q.reason || "Sent with Simrah", reference: `${p.reference}_t` });
    return { result: { transfer: tr.transfer_code || "", status: tr.status }, status: ["success", "pending", "processing", "received"].includes(tr.status) ? "done" : "refund" };
  }
  const requestId = vtRequestId(p.reference);
  const body = q.kind === "airtime" ? { request_id: requestId, serviceID: AIRTIME[q.network], amount: q.amount, phone: q.phone }
    : q.kind === "data" ? { request_id: requestId, serviceID: DATA[q.network], billersCode: q.phone, variation_code: q.plan, amount: q.amount, phone: q.phone }
      : q.kind === "jamb" ? { request_id: requestId, serviceID: "jamb", billersCode: q.profile, variation_code: q.plan, amount: q.amount, phone: q.phone }
        : q.kind === "waec" ? { request_id: requestId, serviceID: "waec", variation_code: q.plan, quantity: 1, amount: q.amount, phone: q.phone }
          : q.kind === "tv" ? { request_id: requestId, serviceID: q.provider, billersCode: q.card, amount: q.amount, phone: q.phone, ...(q.provider === "startimes" ? { variation_code: q.plan } : q.action === "renew" ? { subscription_type: "renew", quantity: 1 } : { variation_code: q.plan, subscription_type: "change", quantity: 1 }) }
            : { request_id: requestId, serviceID: DISCOS[q.disco][0], billersCode: q.meter, variation_code: q.meterType, amount: q.amount, phone: q.phone };
  const r = await vtPay(body, 4000);
  const st = r?.content?.transactions?.status;
  const cards = Array.isArray(r?.cards) ? r.cards.map((c) => `${c.Serial ? `Serial ${c.Serial} · ` : ""}PIN ${c.Pin || c.pin || ""}`).join("; ") : "";
  const token = cards || r?.purchased_code || r?.token || r?.mainToken || "";
  if (r?.code === "000" && (st === "delivered" || st === "successful")) return { result: { requestId, token: clip(token, 120), units: r?.units || r?.mainTokenUnits || "" }, status: "done" };
  if (r?.code === "000" || r?.code === "099") return { result: { requestId, pending: true }, status: "done" };
  return { result: { requestId, error: clip(r?.response_description || "Not delivered", 160) }, status: "refund" };
}
function applyPass(userId, q) {
  const fam = q.family ? familyOf({ id: userId }) : null;
  const ids = fam ? fam.members.map((m) => m.id) : [userId];
  const applied = [], skipped = [];
  db.tx(() => {
    for (const id of ids) {
      const u = db.get("SELECT id, plan, plan_until FROM users WHERE id=?", id); if (!u) continue;
      const active = u.plan && u.plan !== "free" && u.plan_until && u.plan_until > now();
      if (active && u.plan !== q.plan) { skipped.push(id); continue; } // never swap someone off a different paid plan
      const base = active ? Date.parse(u.plan_until) : Date.now();
      const until = new Date(base + q.days * 86_400_000).toISOString();
      db.run("UPDATE users SET plan=?, plan_until=? WHERE id=?", q.plan, until, id);
      applied.push({ id, until });
    }
  });
  return { applied: applied.length, skipped: skipped.length, until: applied.find((a) => a.id === userId)?.until || applied[0]?.until || null };
}
function view(p) {
  const q = parse(p.details, {}), r = parse(p.result, {}) || {};
  const word = { pending: "Waiting for payment", vending: "Paid · delivering…", done: r.pending ? "Paid · on its way" : "Done", failed: "Payment failed", abandoned: "Payment not finished", refund: "Paid but not delivered: we will refund you" }[p.status] || p.status;
  const rows = [["For", q.title], ["To", q.to], ["Paid", naira(p.amount + p.fee)], ["Status", word]];
  if (r.token) rows.push([q.kind === "jamb" || q.kind === "waec" ? "PIN" : "Token", r.token]);
  if (r.units) rows.push(["Units", String(r.units)]);
  if (r.until) rows.push(["Plan until", new Date(r.until).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })]);
  return { reference: p.reference, status: p.status, ...card("pay", q.title || "Payment", rows, p.status === "refund" ? "The money will be returned to you. Our team has been told." : "", "") };
}
export function myPayments(user) { tables(); return db.all("SELECT * FROM next_payments WHERE user_id=? ORDER BY created_at DESC LIMIT 30", user.id).map(view); }
export function adminPayments() { tables(); return db.all("SELECT p.*, u.name, u.email FROM next_payments p LEFT JOIN users u ON u.id=p.user_id ORDER BY p.created_at DESC LIMIT 100").map((p) => ({ ...view(p), who: p.name || p.email || p.user_id, created_at: p.created_at })); }

/* ------------------------------------------------------------------ wellbeing check-in */

/** Should the chat ask "how are you today?" (once a day, after the chosen hour, if they haven't answered)? */
export function checkinDue(user, at = new Date()) {
  if (!nextOn("wellbeing", user)) return false;
  const p = prefsOf(user.id); if (!p.checkins) return false;
  const day = localDay(at), hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "2-digit", hourCycle: "h23" }).format(at));
  if (p.lastCheck === day || hour < 9) return false;
  try { const m = db.get("SELECT 1 FROM moods WHERE user_id=? AND day=?", user.id, day); if (m) return false; } catch { /* no moods table yet */ }
  return true;
}
export const CARE = {
  great: "Love that! Keep the momentum: what is one thing you want to get done today?",
  okay: "Okay is fine. Small steps today are enough. I'm here if you need anything.",
  stressed: "That sounds heavy. Try this: breathe in for 4, hold for 4, out for 6, three times. Then tell me the one thing worrying you most and we'll break it down together.",
  overwhelmed: "Thank you for telling me. You don't have to do everything today. Let's pick just one small thing. And if it ever feels like too much, please talk to someone you trust, and in an emergency call 112.",
  tired: "Rest is part of the work. A short break, water, and an early night can change tomorrow. Want me to set a reminder to sleep on time?",
};
