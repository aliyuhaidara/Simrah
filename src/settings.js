import { config } from "./config.js";
import { db, parse } from "./db.js";

/*
 * Settings an administrator can change in the app (no restart needed): contact details and extra answers for Simrah.
 * Environment variables (SUPPORT_EMAIL, SUPPORT_WHATSAPP…) still work as defaults.
 */

const DEFAULT_CONTACT = {
  company: "Haidar IT Solutions",
  slogan: "Solve it right. Live it well.", // v3.1 drawn inside the badge (public/js/poweredBy.js SLOGAN)
  phone: "+2347037573658",
  whatsapp: "",
  email: "info@haidar.com.ng",
  website: "https://haidar.com.ng",
  address: "",
  hours: "",
  about: "Haidar IT Solutions builds secure software, enterprise automation, financial intelligence platforms, virtual academy learning, IT infrastructure and cybersecurity services for organisations in Nigeria.",
};

const get = (key, fallback) => {
  try {
    const row = db.get("SELECT value FROM settings WHERE key=?", key);
    return row ? parse(row.value, fallback) : fallback;
  } catch {
    return fallback;
  }
};
const put = (key, value) => db.run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", key, JSON.stringify(value));

export function getContact() {
  const env = { ...(config.support.email ? { email: config.support.email } : {}), ...(config.support.whatsapp ? { whatsapp: config.support.whatsapp } : {}) };
  const saved = get("contact", {});
  const c = { ...DEFAULT_CONTACT, ...env, ...Object.fromEntries(Object.entries(saved).filter(([, v]) => v !== undefined)) };
  if (c.slogan === "Applications that do the work, not just record it") c.slogan = DEFAULT_CONTACT.slogan; // the 3.0 slogan, saved along with the company name
  if (!c.whatsapp && c.phone) c.whatsapp = c.phone; // most Nigerian business lines are on WhatsApp too
  return c;
}

const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export function saveContact(input) {
  const c = {
    company: text(input.company, 80), slogan: text(input.slogan, 90) || getContact().slogan, phone: text(input.phone, 30), whatsapp: text(input.whatsapp, 30), email: text(input.email, 120),
    website: text(input.website, 200), address: text(input.address, 200), hours: text(input.hours, 120), about: text(input.about, 600),
  };
  if (c.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) throw new Error("Enter a valid support email.");
  if (c.website && !/^https?:\/\//.test(c.website)) c.website = "https://" + c.website;
  put("contact", c);
  return getContact();
}

/** Extra questions and answers the admin teaches Simrah (e.g. fees, office location, policies). */
export const getFaq = () => (get("faq", []) || []).filter((f) => f && f.q && f.a);
export function saveFaq(list) {
  const clean = (Array.isArray(list) ? list : []).slice(0, 60).map((f) => ({ q: text(f.q, 200), a: text(f.a, 1500) })).filter((f) => f.q && f.a);
  put("faq", clean);
  return clean;
}

/** Longer notes the admin gives Simrah (policies, programmes, local facts). title + optional keywords + text. */
export const getKnowledge = () => (get("knowledge", []) || []).filter((k) => k && k.title && k.text);
export function saveKnowledge(list) {
  const clean = (Array.isArray(list) ? list : []).slice(0, 80).map((k) => ({ title: text(k.title, 120), keywords: text(k.keywords, 200), text: text(k.text, 2500), on: k.on !== false })).filter((k) => k.title && k.text);
  put("knowledge", clean);
  return clean;
}

/** Contact lines in Markdown, ready for Simrah's answers. */
export function contactMarkdown() {
  const c = getContact();
  const digits = (n) => n.replace(/[^\d+]/g, "");
  return [
    c.phone && `📞 **Phone:** [${c.phone}](tel:${digits(c.phone)})`,
    c.whatsapp && `💬 **WhatsApp:** [${c.whatsapp}](https://wa.me/${digits(c.whatsapp).replace("+", "")})`,
    c.email && `✉️ **Email:** [${c.email}](mailto:${c.email})`,
    c.website && `🌐 **Website:** [${c.website.replace(/^https?:\/\//, "")}](${c.website})`,
    c.address && `📍 **Address:** ${c.address}`,
    c.hours && `🕘 **Hours:** ${c.hours}`,
  ].filter(Boolean).map((l) => "- " + l).join("\n");
}

/**
 * The picture and words a link to Simrah shows in WhatsApp, Facebook, LinkedIn, X… (Administration → App → Link card).
 * v3.4 an administrator picks one of these, or puts in their own picture, and may change the words. Each card also has an address of
 * its own (/?card=study), so a card can be sent to the people it suits whatever is chosen for everyone.
 * Drawn by tools/make-og-v340.mjs. New drawings need new file names, or the apps keep showing the copy they saved.
 */
const ABOUT = "One app for study, work and home: ask Simrah, build a course from its code, WAEC, NECO and JAMB, research and thesis writing, business books, Word, Excel, slides and PDF, meetings and documents with Office Desk, data analysis with Insight Studio, audits with Audit House, CV Studio, law, health, live TV and radio, My Deen and My Faith. Many tools work with no internet. Start free.";
const wideCard = (file, o) => ({ path: `/brand/${file}`, width: 1200, height: 630, ...o });
export const SHARE_CARDS = {
  wide: wideCard("cards/apps-v340.jpg", { name: "Everything Simrah does", title: "tell Simrah what you need, and get it done", text: ABOUT, alt: "Simrah's chat on a phone, beside small cards: School and exams, Research, Business, Insight Studio, Office Desk, Audit House, My Deen, My Faith. Powered by Haidar IT Solutions." }),
  square: { path: "/brand/cards/apps-square-v340.jpg", width: 1200, height: 1200, name: "The same, square", title: "tell Simrah what you need, and get it done", text: ABOUT, alt: "Simrah's chat on a phone, beside small cards for her apps. Powered by Haidar IT Solutions." },
  study: wideCard("cards/study-v340.jpg", { name: "For students", title: "your subjects, your exams, your pace", text: "WAEC, NECO, JAMB, IJMB and university courses, taught topic by topic with practice in the exam's own style. Snap a question and see the working. Lessons you open are kept for when there is no internet. Start free.", alt: "The School hub on a phone, beside small cards: WAEC and NECO, JAMB, IJMB, University, Snap and solve, Past questions, Thesis writing, Works offline." }),
  work: wideCard("cards/work-v340.jpg", { name: "For offices and business", title: "run the office from your phone", text: "Send documents for review, signature and stamp, give tasks, hold video meetings, write letters, prepare payslips and invoices, analyse data and carry out an audit, all in one app. Start free.", alt: "Office work on a phone, beside small cards: Office Desk, Meetings, Word, Excel and PDF, Insight Studio, Audit House, Invoices, Payslips, Sign and stamp." }),
  faith: wideCard("cards/faith-v340.jpg", { name: "My Deen and My Faith", title: "Qur'an, hadith and the Bible, every day", text: "Read and listen to the Qur'an, prayer times and azkar, hadith books and the Rawdatul Ilm Academy for Muslims; Bible reading, plans and a prayer journal for Christians. Works offline once saved.", alt: "The Qur'an page on a phone, beside small cards: Read the Qur'an, Prayer times, Daily azkar, Hadith books, The Academy, Read the Bible, Prayer journal, Reading plans." }),
  simrah: wideCard("og-simrah-1200x630-v321.jpg", { name: "Simrah and her screens", title: "tell Simrah what you need, and get it done", text: ABOUT, alt: "Simrah, large, beside three phones: the chat, the School hub and the Qur'an." }),
};
const cardSaved = () => { const s = get("linkCard", null); return s && typeof s === "object" ? s : {}; };
export const getShareCard = () => {
  const c = get("shareCard", "wide");
  return SHARE_CARDS[c] || (c === "own" && cardSaved().own) ? c : c === "bestSquare" ? "square" : "wide"; // v3.0 the "best apps" cards were retired
};
export function saveShareCard(card) {
  if (!SHARE_CARDS[card] && !(card === "own" && cardSaved().own)) throw new Error("Choose one of the link preview cards.");
  put("shareCard", card);
  return card;
}
/** One card with its picture and words. The administrator's own words go with the card chosen for everyone. */
export function linkCard(id = "") {
  const chosen = getShareCard(), key = SHARE_CARDS[id] || (id === "own" && cardSaved().own) ? id : chosen, s = cardSaved();
  const c = key === "own" ? { path: `/link-card/${s.own.v}.${s.own.type}`, width: s.own.w, height: s.own.h, name: "Your own picture", title: SHARE_CARDS.wide.title, text: ABOUT, alt: "" } : SHARE_CARDS[key];
  const mine = key === chosen;
  return { id: key, ...c, title: (mine && s.title) || c.title, text: (mine && s.text) || c.text, ownTitle: mine && !!s.title };
}
export const linkCardSaved = cardSaved;
export function saveLinkCard(change) { put("linkCard", { ...cardSaved(), ...change }); }

/**
 * How the course catalogue takes in courses:
 *   review — learners can offer a finished course; an administrator approves it before others see it (default)
 *   open   — a learner's offer is listed straight away
 *   admin  — only administrators add courses
 *   off    — no catalogue
 */
export const CATALOGUE_MODES = ["review", "open", "admin", "off"];
export const getCatalogueMode = () => {
  const m = get("catalogueMode", "review");
  return CATALOGUE_MODES.includes(m) ? m : "review";
};
export function saveCatalogueMode(mode) {
  if (!CATALOGUE_MODES.includes(mode)) throw new Error("Choose how the Library should work.");
  put("catalogueMode", mode);
  return mode;
}

/**
 * Pilot allowances (used while BILLING is off): how many course uploads and Quick Solve questions each learner
 * gets a week, and how many questions to the companion a day. An administrator can change them, raise one
 * learner's allowance, or grant extras when a learner asks (see quota.js).
 */
export const DEFAULT_ALLOWANCES = { courses: 2, solves: 2, assistantDay: 30, past: 2, deenDay: 5 };
const ALLOWANCE_MAX = { courses: 50, solves: 500, assistantDay: 1000, past: 100, deenDay: 500 };
export function getAllowances() {
  const saved = get("allowances", {}) || {};
  const out = { ...DEFAULT_ALLOWANCES };
  for (const k of Object.keys(out)) if (Number.isInteger(saved[k]) && saved[k] >= 0 && saved[k] <= ALLOWANCE_MAX[k]) out[k] = saved[k];
  return out;
}
export function saveAllowances(input = {}) {
  const next = getAllowances();
  for (const k of Object.keys(next)) {
    if (input[k] === undefined) continue;
    // An empty box must not quietly become 0 for everyone.
    const n = typeof input[k] === "number" || (typeof input[k] === "string" && input[k].trim() !== "") ? Number(input[k]) : NaN;
    if (!Number.isInteger(n) || n < 0 || n > ALLOWANCE_MAX[k]) throw new Error(`Enter a whole number from 0 to ${ALLOWANCE_MAX[k]} in every box.`);
    next[k] = n;
  }
  put("allowances", next);
  return next;
}

/**
 * Monthly AI spending cap in naira (0 = no cap), and the exchange rate used to turn the providers' dollar prices into
 * naira. Token prices are quoted in US dollars, so the app prices in dollars and shows and caps in naira.
 */
export const DEFAULT_USD_NGN = 1330; // about ₦1,330 to the dollar, October 2026
// v1.30: by default the rate follows today's market rate (fxRate.js, or the Zakat prices' copy of it, whichever is
// newer, while it is under a week old). The administrator can switch that off and type their own.
const FX_STALE_MS = 7 * 86400_000;
export function liveUsdNgn(now = Date.now()) {
  const a = get("fxUsdNgn", null), b = get("deenPrices", null);
  const best = [a && { rate: Number(a.rate), at: a.at }, b && { rate: Number(b.usdNgn), at: b.at }]
    .filter((x) => x && x.rate > 0 && x.at && now - Date.parse(x.at) < FX_STALE_MS)
    .sort((x, y) => Date.parse(y.at) - Date.parse(x.at))[0];
  return best || null;
}
export const usdNgnAuto = () => get("usdNgnAuto", true) !== false;
export const getUsdNgn = () => {
  if (usdNgnAuto()) { const live = liveUsdNgn(); if (live) return live.rate; }
  const saved = Number(get("usdNgn", 0));
  if (saved > 0) return saved;
  const env = Number(process.env.AI_USD_NGN);
  return env > 0 ? env : DEFAULT_USD_NGN;
};
export function saveUsdNgn(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 100 || n > 100000) throw new Error("Enter how many naira one US dollar costs, for example 1330.");
  put("usdNgn", Math.round(n * 100) / 100);
  return getUsdNgn();
}
export const saveUsdNgnAuto = (on) => put("usdNgnAuto", !!on);
export const getAiBudget = () => {
  const n = Number(get("aiBudgetNgn", 0));
  if (Number.isFinite(n) && n > 0) return n;
  const usd = Number(get("aiBudgetUsd", 0)); // a cap set in dollars by an earlier version
  return Number.isFinite(usd) && usd > 0 ? Math.round(usd * getUsdNgn()) : 0;
};
export function saveAiBudget(value) {
  const n = typeof value === "number" || (typeof value === "string" && value.trim() !== "") ? Number(value) : NaN;
  if (!Number.isFinite(n) || n < 0 || n > 1_000_000_000) throw new Error("Enter the monthly budget in naira (0 for no cap).");
  put("aiBudgetNgn", Math.round(n));
  put("aiBudgetUsd", 0);
  return getAiBudget();
}
/** Meta's additional search grounding price, in USD per 1,000 completed search queries. */
export const getAiGroundingRate = () => {
  const n = Number(get("aiGroundingUsdPer1000", 2.5));
  return Number.isFinite(n) && n >= 0 && n <= 1000 ? n : 2.5;
};
export function saveAiGroundingRate(value) {
  const n = typeof value === "number" || (typeof value === "string" && value.trim() !== "") ? Number(value) : NaN;
  if (!Number.isFinite(n) || n < 0 || n > 1000) throw new Error("Enter a grounding price from $0 to $1,000 per 1,000 queries.");
  put("aiGroundingUsdPer1000", Math.round(n * 10000) / 10000);
  return getAiGroundingRate();
}
export const getFlag = (key, fallback = null) => get("flag:" + key, fallback);
export const setFlag = (key, value) => put("flag:" + key, value);

/** Generic access for the other settings modules (control.js, plans.js, nudges.js). */
export const getSetting = (key, fallback) => get(key, fallback);
export const putSetting = (key, value) => put(key, value);
