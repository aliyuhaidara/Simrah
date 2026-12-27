import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "./config.js";
import { db, json, now, parse } from "./db.js";
import { getSetting, putSetting } from "./settings.js";
import { sendPush } from "./notify/webpush.js";
import { completeJsonFull } from "./engine/ai.js";
import { readProfile } from "./engine/profile.js";
import { getFeatures } from "./control.js";
import { ASR, FIVE, METHODS, PRAYERS, dayIn, dayKey, fmtTime, prayerTimes, zoneOffset, hijri, nextHijriDay } from "../public/js/deen/prayer.js";
import { LAST_TEN, ramadanWords } from "../public/js/deen/ramadan.js";
import { hadithById, hadithFor } from "../public/js/deen/hadith.js";
import { booksLoaded, checkCitation, dailyBookHadith, readingProgress } from "./hadithBooks.js";
import { ALL_LESSONS, lessonById, levelFor } from "../public/js/deen/school.js";
import { livePrices } from "./deenPrices.js";
import { profileBrief } from "./engine/profile.js";
import { SESSIONS, SESSION_ORDER, reminderWords } from "../public/js/deen/azkar.js";
import { SURAHS, TOTAL_AYAHS, globalAyah } from "../public/js/deen/quran.js";
import { PLACES, WORLD, COUNTRIES, DEFAULT_PLACE, placeById } from "../public/js/deen/places.js";
import { DEFAULT_RECITER, RECITERS } from "../public/js/deen/reciters.js";
import { DEFAULT_SOUNDS, cleanSounds, soundById } from "../public/js/deen/alarmSounds.js";
import { knowledgeCount, readEnrol } from "./deenCampus.js";
import { assertStageOpen, graduate, schoolOverview } from "./deenProgram.js";

/*
 * v1.23 My Deen: everything a Muslim learner needs, beside their studies. Prayer times worked out from their place
 * (no web service), azkar four times a day with a notification that says exactly what to recite, the Qur'an with a
 * reciter and Hausa and English meanings, a daily tracker (prayers, azkar, Qur'an, fasting) that knows brothers from
 * sisters, and questions about the deen answered by Simrah with the evidence. Shown to learners who chose Islam or
 * Personal (seesIslamic); a section for Christian learners can sit beside it later in the same way.
 */

export const DEEN_HISTORY = "_deen";
export const MADHHABS = [["maliki", "Maliki"], ["shafii", "Shafi'i"], ["hanafi", "Hanafi"], ["hanbali", "Hanbali"], ["", "No preference"]];
const NOTIFY_KEYS = [...SESSION_ORDER, "prayers", "missed", "ramadan", "kahf"];
// When each azkar notification goes out: minutes after the prayer it follows.
export const AFTER_MINUTES = { morning: 20, afternoon: 25, evening: 20, night: 90 };
const PRAYER_MARKS = ["ontime", "jamaah", "late", "missed"];

const num = (v, lo, hi, d = 0) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Math.round(Number(v)))) : d);
const str = (v, n) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, n) : "");

/* ---------- what the administrator sets (Administration → My Deen) ---------- */
export const DEEN_DEFAULTS = { hijriAdjust: 0, method: "mwl", goldPerGram: 140000, silverPerGram: 1700, fitrPerPerson: 3500, fidyaPerDay: 1500, place: DEFAULT_PLACE, hadithNote: true, autoPrices: true, reciter: DEFAULT_RECITER, hadithSource: "books", showDailyVerseOnHome: false, showDailyHadithOnHome: false };
/** What the administrator set, with the live gold and silver prices over the typed ones while "automatic prices" is on. */
export const getDeenAdmin = () => {
  const a = { ...DEEN_DEFAULTS, ...(getSetting("deen", {}) || {}) };
  const live = a.autoPrices !== false ? livePrices() : null;
  return live ? { ...a, goldPerGram: live.goldPerGram, silverPerGram: live.silverPerGram, pricesAt: live.at, pricesAuto: true } : { ...a, pricesAuto: false };
};
/** The administrator's own typed settings, without the live prices laid over them. */
export const typedDeenAdmin = () => ({ ...DEEN_DEFAULTS, ...(getSetting("deen", {}) || {}) });
export function saveDeenAdmin(input = {}) {
  const cur = typedDeenAdmin();
  const next = {
    hijriAdjust: input.hijriAdjust !== undefined ? num(input.hijriAdjust, -2, 2) : cur.hijriAdjust,
    method: METHODS[input.method] ? input.method : cur.method,
    goldPerGram: input.goldPerGram !== undefined ? num(input.goldPerGram, 0, 10_000_000) : cur.goldPerGram,
    silverPerGram: input.silverPerGram !== undefined ? num(input.silverPerGram, 0, 1_000_000) : cur.silverPerGram,
    fitrPerPerson: input.fitrPerPerson !== undefined ? num(input.fitrPerPerson, 0, 1_000_000) : cur.fitrPerPerson,
    fidyaPerDay: input.fidyaPerDay !== undefined ? num(input.fidyaPerDay, 0, 1_000_000) : cur.fidyaPerDay,
    hadithNote: input.hadithNote !== undefined ? !!input.hadithNote : cur.hadithNote,
    showDailyVerseOnHome: input.showDailyVerseOnHome !== undefined ? !!input.showDailyVerseOnHome : !!cur.showDailyVerseOnHome,
    showDailyHadithOnHome: input.showDailyHadithOnHome !== undefined ? !!input.showDailyHadithOnHome : !!cur.showDailyHadithOnHome,
    // v1.46 where the hadith of the day comes from: the whole of al-Bukhari and Muslim (once loaded), or the short selection.
    hadithSource: ["books", "selection"].includes(input.hadithSource) ? input.hadithSource : cur.hadithSource === "selection" ? "selection" : "books",
    autoPrices: input.autoPrices !== undefined ? !!input.autoPrices : cur.autoPrices !== false,
    // v1.30 the Qur'an reciter everyone hears.
    reciter: RECITERS.some((r) => r.id === input.reciter && r.mode === "ayah") ? input.reciter : cur.reciter || DEFAULT_RECITER, // v2.22 ayah-by-ayah voices only
    place: placeById(input.place) ? input.place : cur.place,
    // v2.65 reciters the school added (male or female): a name and an https folder holding 001.mp3 … 114.mp3
    extraReciters: Array.isArray(input.extraReciters) ? cleanExtraReciters(input.extraReciters) : cur.extraReciters || [],
  };
  putSetting("deen", next);
  return next;
}

/** v2.65 keeps only well-formed added reciters: https folders, short names, at most 40. */
export function cleanExtraReciters(list) {
  const out = [];
  for (const x of list.slice(0, 40)) {
    const server = String(x?.server || "").trim(), name = String(x?.name || "").trim();
    if (!name || !/^https:\/\/[^\s"'<>]+$/.test(server) || server.length > 300) continue;
    out.push({ id: String(x.id || `r${Date.now().toString(36)}${out.length}`).replace(/[^a-z0-9_-]/gi, "").slice(0, 24) || `r${out.length}`, name: name.replace(/[<>]/g, "").slice(0, 80), ar: String(x.ar || "").slice(0, 80), note: String(x.note || "").slice(0, 120), server, gender: x.gender === "f" ? "f" : "m", tags: String(x.tags || "melodious").replace(/[^a-z ]/gi, "").slice(0, 60) });
  }
  return out;
}

/* ---------- a learner's own settings ---------- */
export function readDeen(user) {
  const d = parse(user?.deen, {}) || {};
  const admin = getDeenAdmin();
  const place = d.place?.lat != null ? d.place : placeById(admin.place) || placeById(DEFAULT_PLACE);
  return {
    setup: !!d.setupAt,
    place,
    method: METHODS[d.method] ? d.method : admin.method,
    asr: ASR[d.asr] ? d.asr : "standard",
    adjust: d.adjust || {},
    hijriAdjust: Number.isFinite(d.hijriAdjust) ? d.hijriAdjust : null, // null: follow the administrator's setting
    madhhab: MADHHABS.some(([k]) => k === d.madhhab) ? d.madhhab : "maliki",
    // v1.25 prayer alarms and the missed-prayer check are on for everyone; from then on a learner's own choice stands.
    notify: { morning: true, afternoon: true, evening: true, night: false, prayers: true, missed: true, ramadan: true, kahf: true, ...(d.notify || {}), ...(d.notifyV === 2 ? {} : { prayers: true, missed: true }) },
    excused: d.excused?.on ? { on: true, since: d.excused.since } : { on: false },
    qada: { owed: d.qada?.owed || 0, made: d.qada?.made || 0 },
    fastQada: { owed: d.fastQada?.owed || 0, made: d.fastQada?.made || 0, fidya: d.fastQada?.fidya || 0 },
    learned: d.learned && typeof d.learned === "object" ? d.learned : {},
    quran: { last: d.quran?.last || null, furthest: d.quran?.furthest || 0, khatmas: d.quran?.khatmas || 0, goal: d.quran?.goal || 20 },
    h24: !!d.h24,
    // v1.30 the alarm sounds, and whether the prayer alarms card is folded away on the first page.
    // v1.30 make-up prayers owed, per prayer (Tools → Make-up prayers).
    prayerQada: Object.fromEntries(FIVE.map((k) => [k, { owed: d.prayerQada?.[k]?.owed || 0, made: d.prayerQada?.[k]?.made || 0 }])),
    sounds: cleanSounds(d.sounds || {}, DEFAULT_SOUNDS),
    hideAlarms: !!d.hideAlarms,
    // v1.30 the khatm planner: finish the Qur'an in a set number of days, ticking off each juz.
    khatm: d.khatm?.days ? { start: d.khatm.start, days: d.khatm.days, done: Array.isArray(d.khatm.done) ? d.khatm.done : [] } : null,
  };
}
const raw = (user) => parse(user?.deen, {}) || {};

/** Validates settings from the client and saves them. Returns the new settings. */
export function saveDeen(user, input = {}) {
  const d = raw(user);
  if (input.place !== undefined) {
    const p = input.place;
    const known = typeof p === "string" ? placeById(p) : p?.id && placeById(p.id);
    if (known) { d.place = known; if (known.method && input.method === undefined && !d.setupAt) d.method = known.method; }
    else if (p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)) && Math.abs(p.lat) <= 66 && Math.abs(p.lng) <= 180) {
      // A place from the phone's location: rounded to about 1 km, which is plenty for prayer times.
      const zone = typeof p.zone === "string" && /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(p.zone) ? p.zone : "Africa/Lagos";
      d.place = { id: "here", label: str(p.label, 60) || "My location", lat: Math.round(p.lat * 100) / 100, lng: Math.round(p.lng * 100) / 100, zone };
    }
  }
  if (input.method !== undefined && METHODS[input.method]) d.method = input.method;
  if (input.asr !== undefined && ASR[input.asr]) d.asr = input.asr;
  if (input.adjust && typeof input.adjust === "object") d.adjust = Object.fromEntries(PRAYERS.map((p) => [p.id, num(input.adjust[p.id], -30, 30)]).filter(([, v]) => v));
  if (input.hijriAdjust !== undefined) d.hijriAdjust = input.hijriAdjust === null || input.hijriAdjust === "" ? undefined : num(input.hijriAdjust, -2, 2);
  if (input.madhhab !== undefined && MADHHABS.some(([k]) => k === input.madhhab)) d.madhhab = input.madhhab;
  if (input.notify && typeof input.notify === "object") { d.notify = Object.fromEntries(NOTIFY_KEYS.map((k) => [k, input.notify[k] !== undefined ? !!input.notify[k] : readDeen(user).notify[k]])); d.notifyV = 2; }
  if (input.excused !== undefined) d.excused = input.excused ? { on: true, since: d.excused?.on ? d.excused.since : now() } : { on: false };
  if (input.qada && typeof input.qada === "object") d.qada = { owed: num(input.qada.owed, 0, 3000, d.qada?.owed || 0), made: num(input.qada.made, 0, 3000, d.qada?.made || 0) };
  if (input.fastQada && typeof input.fastQada === "object") {
    const f = d.fastQada || {};
    d.fastQada = { owed: num(input.fastQada.owed, 0, 3000, f.owed || 0), made: num(input.fastQada.made, 0, 3000, f.made || 0), fidya: num(input.fastQada.fidya, 0, 3000, f.fidya || 0) };
  }
  if (input.quranGoal !== undefined) d.quran = { ...(d.quran || {}), goal: num(input.quranGoal, 1, 6236, 20) };
  if (input.h24 !== undefined) d.h24 = !!input.h24;
  if (input.sounds && typeof input.sounds === "object") d.sounds = cleanSounds(input.sounds, cleanSounds(d.sounds || {}, DEFAULT_SOUNDS));
  if (input.hideAlarms !== undefined) d.hideAlarms = !!input.hideAlarms;
  if (input.prayerQada && typeof input.prayerQada === "object") {
    const cur = d.prayerQada || {};
    d.prayerQada = Object.fromEntries(FIVE.map((k) => { const x = input.prayerQada[k] || {}, c = cur[k] || {}; return [k, { owed: num(x.owed, 0, 50000, c.owed || 0), made: num(x.made, 0, 50000, c.made || 0) }]; }));
  }
  if (input.khatm !== undefined) {
    const k = input.khatm;
    if (!k) delete d.khatm;
    else if (typeof k === "object") {
      const start = typeof k.start === "string" && /^\d{4}-\d{2}-\d{2}$/.test(k.start) ? k.start : d.khatm?.start || new Date().toISOString().slice(0, 10);
      const done = [...new Set((Array.isArray(k.done) ? k.done : d.khatm?.done || []).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 30))].sort((a, b) => a - b);
      if (done.length === 30 && (d.khatm?.done || []).length < 30) d.quran = { ...(d.quran || {}), khatmas: (d.quran?.khatmas || 0) + 1 };
      d.khatm = { start, days: num(k.days, 1, 365, d.khatm?.days || 30), done };
    }
  }
  if (input.setup) d.setupAt = d.setupAt || now();
  db.run("UPDATE users SET deen=? WHERE id=?", json(d), user.id);
  return readDeen({ deen: json(d) });
}

/** Today's prayer times for a learner, plus their local day. */
export function timesFor(user, at = new Date()) {
  const s = readDeen(user);
  const offset = zoneOffset(s.place.zone, at);
  const day = dayIn(s.place.zone, at);
  return { s, day, offset, key: dayKey(day), times: prayerTimes(day, s.place.lat, s.place.lng, { method: s.method, asr: s.asr, adjust: s.adjust, offset }) };
}
export const hijriAdjustFor = (s) => (s.hijriAdjust ?? getDeenAdmin().hijriAdjust);

/* ---------- the daily tracker ---------- */
const validDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ""));
export const dayLog = (userId, day) => parse(db.get("SELECT data FROM deen_days WHERE user_id=? AND day=?", userId, day)?.data, {}) || {};

/** Merges what the learner ticked into a day's log: prayers, azkar sessions, Qur'an ayahs, a fast, tasbih. */
export function logDay(user, day, input = {}) {
  if (!validDay(day)) throw Object.assign(new Error("Which day?"), { status: 400 });
  const log = dayLog(user.id, day);
  if (input.prayers && typeof input.prayers === "object") {
    log.prayers = { ...(log.prayers || {}) };
    for (const id of FIVE) {
      const v = input.prayers[id];
      if (v === null || v === "") delete log.prayers[id];
      else if (PRAYER_MARKS.includes(v)) log.prayers[id] = v;
    }
  }
  if (input.azkar && typeof input.azkar === "object") {
    log.azkar = { ...(log.azkar || {}) };
    for (const id of SESSION_ORDER) if (input.azkar[id] !== undefined) input.azkar[id] ? (log.azkar[id] = true) : delete log.azkar[id];
  }
  if (input.ayahs !== undefined) log.ayahs = num((log.ayahs || 0) + Number(input.ayahs || 0), 0, 6236);
  if (input.fast !== undefined) log.fast = ["ramadan", "sunnah", "qada", "nafl"].includes(input.fast) ? input.fast : undefined;
  if (input.tasbih !== undefined) log.tasbih = num((log.tasbih || 0) + Number(input.tasbih || 0), 0, 100000);
  if (input.excused !== undefined) log.excused = !!input.excused || undefined;
  if (input.ramadan && typeof input.ramadan === "object") {
    const r = { ...(log.ramadan || {}) }, v = input.ramadan;
    if (v.fasted !== undefined) ["yes", "no", "excused"].includes(v.fasted) ? (r.fasted = v.fasted) : delete r.fasted;
    if (v.taraweeh !== undefined) num(v.taraweeh, 0, 40) ? (r.taraweeh = num(v.taraweeh, 0, 40)) : delete r.taraweeh;
    if (v.juz !== undefined) num(v.juz, 0, 30) ? (r.juz = num(v.juz, 0, 30)) : delete r.juz;
    if (v.sadaqah !== undefined) v.sadaqah ? (r.sadaqah = num(v.sadaqah === true ? 1 : v.sadaqah, 1, 100_000_000, 1)) : delete r.sadaqah;
    if (v.qiyam !== undefined) v.qiyam ? (r.qiyam = true) : delete r.qiyam;
    if (v.note !== undefined) str(v.note, 400) ? (r.note = str(v.note, 400)) : delete r.note;
    log.ramadan = r;
    if (r.fasted === "yes" && !log.fast) log.fast = "ramadan";
  }
  if (input.kahf !== undefined) input.kahf ? (log.kahf = log.kahf || now()) : delete log.kahf;
  db.run("INSERT INTO deen_days (user_id, day, data, updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id, day) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at", user.id, day, json(log), now());
  return log;
}

const prevDay = (day) => { const t = new Date(day + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10); };
/** A day counts when all five prayers are ticked as prayed (or it was one of a sister's days off). */
const prayedAll = (log) => !!log.excused || FIVE.every((id) => log.prayers?.[id] && log.prayers[id] !== "missed");
const anyAzkar = (log) => !!log.excused || Object.keys(log.azkar || {}).length > 0;
/** Streaks of whole days, counted back from today (today still counts as open until it is done). */
export function streaks(userId, today) {
  const rows = new Map(db.all("SELECT day, data FROM deen_days WHERE user_id=? AND day<=? ORDER BY day DESC LIMIT 400", userId, today).map((r) => [r.day, parse(r.data, {}) || {}]));
  const count = (ok) => {
    let n = 0, d = today;
    if (!ok(rows.get(d) || {})) d = prevDay(d);
    while (ok(rows.get(d) || {})) { n++; d = prevDay(d); }
    return n;
  };
  return { prayers: count(prayedAll), azkar: count(anyAzkar) };
}
export function lastDays(userId, today, n = 7) {
  const out = [];
  let d = today;
  for (let i = 0; i < n; i++) { out.unshift({ day: d, ...dayLog(userId, d) }); d = prevDay(d); }
  return out;
}

/** Records reading up to an ayah: the bookmark, the furthest point (for the khatm) and the ayahs read today. */
export function readTo(user, { surah, ayah, day }) {
  const s = SURAHS[surah - 1];
  if (!s || !(ayah >= 1 && ayah <= s.ayahs)) throw Object.assign(new Error("That ayah isn't in the Qur'an."), { status: 400 });
  const d = raw(user);
  const q = d.quran || {};
  const g = globalAyah(surah, ayah);
  const from = q.last ? globalAyah(q.last.s, q.last.a) : 0;
  const gained = g > from ? Math.min(g - from, 600) : 0;
  q.last = { s: surah, a: ayah, at: now() };
  let finished = false;
  if (g >= TOTAL_AYAHS && (q.furthest || 0) < TOTAL_AYAHS) { q.khatmas = (q.khatmas || 0) + 1; finished = true; }
  q.furthest = g >= TOTAL_AYAHS ? 0 : Math.max(q.furthest || 0, g);
  d.quran = q;
  db.run("UPDATE users SET deen=? WHERE id=?", json(d), user.id);
  if (gained && validDay(day)) logDay(user, day, { ayahs: gained });
  return { quran: readDeen({ deen: json(d) }).quran, gained, finished };
}

/* ---------- the Qur'an text: fetched once per surah and kept on the server ---------- */
const quranDir = () => resolve(config.dataDir, "quran");
const apiBase = () => (process.env.QURAN_API || "https://api.alquran.cloud/v1").replace(/\/$/, "");
export const EDITIONS = { ar: "quran-uthmani", en: "en.sahih", ha: "ha.gumi" };
const inflight = new Map();
const BASMALA_START = /^بِسْمِ\s+[^\s]+\s+[^\s]+\s+[^\s]+\s*/;

async function fetchEdition(n, edition) {
  const res = await fetch(`${apiBase()}/surah/${n}/${edition}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`The Qur'an service answered ${res.status}.`);
  const body = await res.json();
  if (!Array.isArray(body?.data?.ayahs)) throw new Error("The Qur'an service sent something unexpected.");
  return body.data.ayahs;
}

/** One surah: [{ a, ar, en, ha, juz, page }]. From the server's copy, or fetched and kept. */
export async function surahText(n) {
  n = Number(n);
  if (!(n >= 1 && n <= 114)) throw Object.assign(new Error("There are 114 surahs."), { status: 404 });
  const file = resolve(quranDir(), `${n}.json`);
  if (existsSync(file)) { try { return JSON.parse(readFileSync(file, "utf8")); } catch { /* fetch again */ } }
  if (inflight.has(n)) return inflight.get(n);
  const job = (async () => {
    const ar = await fetchEdition(n, EDITIONS.ar);
    // The meanings are a bonus: if one can't be fetched now, the Arabic still shows (and it is tried again later).
    const [en, ha] = await Promise.all([fetchEdition(n, EDITIONS.en).catch(() => null), fetchEdition(n, EDITIONS.ha).catch(() => null)]);
    const ayahs = ar.map((x, i) => ({
      a: x.numberInSurah || i + 1,
      // Every surah but al-Fatihah and at-Tawbah begins with the basmala in this edition's first ayah; it is shown as a heading instead.
      ar: i === 0 && n !== 1 && n !== 9 ? String(x.text).replace(BASMALA_START, "").trim() || x.text : x.text,
      en: en?.[i]?.text || "", ha: ha?.[i]?.text || "", juz: x.juz || null, page: x.page || null,
    }));
    const out = { n, name: SURAHS[n - 1].name, ayahs, complete: !!(en && ha), at: now() };
    mkdirSync(quranDir(), { recursive: true });
    if (out.complete) writeFileSync(file, JSON.stringify(out));
    return out;
  })().finally(() => inflight.delete(n));
  inflight.set(n, job);
  return job;
}
export function quranSaved() {
  try { return readdirSync(quranDir()).filter((f) => /^\d+\.json$/.test(f)).length; } catch { return 0; }
}
let saving = null;
/** Administrators: keep the whole Qur'an on the server, so it never depends on the outside service again. */
export function saveWholeQuran() {
  if (saving) return saving.state;
  const state = { running: true, done: 0, failed: 0, startedAt: now() };
  saving = { state };
  (async () => {
    for (let n = 1; n <= 114; n++) {
      try { await surahText(n); state.done++; } catch { state.failed++; }
    }
    state.running = false;
    state.finishedAt = now();
    setTimeout(() => { saving = null; }, 60_000).unref?.();
  })();
  return state;
}
export const quranSaveState = () => saving?.state || null;

/* ---------- notifications: azkar four times a day, and each prayer if wanted ---------- */
/** What is due for a learner within the next `window` minutes of `at`: [{ kind, at (minutes), title, body, url }]. */
export function dueNotices(user, at = new Date(), window = 10) {
  const s = readDeen(user);
  const { times, offset, key } = timesFor(user, at);
  const local = new Date(at.getTime() + offset * 60000);
  const nowMin = local.getUTCHours() * 60 + local.getUTCMinutes();
  const first = String(user.name || "").split(" ")[0];
  const out = [];
  for (const id of SESSION_ORDER) {
    if (!s.notify[id]) continue;
    const when = Math.min(times[SESSIONS[id].after] + AFTER_MINUTES[id], 1430); // never past midnight
    if (nowMin >= when && nowMin < when + window) out.push({ kind: id, day: key, ...reminderWords(id, first) });
  }
  const at_ = (when) => nowMin >= when && nowMin < when + window;
  // v1.25 an alarm at each prayer time: it stays on screen, buzzes like an alarm, and "I've prayed" ticks it in My Deen.
  const log = dayLog(user.id, key);
  const off = s.excused.on || !!log.excused;
  if (s.notify.prayers && !off) {
    for (const p of PRAYERS) {
      if (p.notPrayer || log.prayers?.[p.id]) continue;
      if (at_(times[p.id])) out.push({ kind: `p-${p.id}`, day: key, ...prayerAlarm(p, fmtTime(times[p.id], s.h24), first), url: "/deen", ...prayedButtons(p.id, key) });
    }
  }
  // v1.25 a missed prayer: when a prayer's time has ended and it isn't ticked. Only for learners who tick their prayers
  // (at least one in the last two weeks), so nobody is told they missed a prayer they simply didn't record.
  if (s.notify.missed && !off && tracksPrayers(user.id, key)) {
    for (const [id, end] of MISSED_ENDS(times)) {
      if (log.prayers?.[id] || !at_(end + 5)) continue;
      const p = PRAYERS.find((x) => x.id === id);
      out.push({ kind: `m-${id}`, day: key, ...missedWords(p, fmtTime(end, s.h24), first), url: "/deen", ...prayedButtons(id, key, true) });
    }
  }
  // v1.24 Ramadan: suhoor 40 minutes before Fajr, iftar at Maghrib, the odd nights of the last ten, Zakat al-Fitr and Eid.
  if (s.notify.ramadan) {
    const h = hijri(timesFor(user, at).day, hijriAdjustFor(s));
    if (h.m === 9 && !s.excused.on) {
      if (at_(Math.max(0, times.fajr - 40))) out.push({ kind: "r-suhoor", day: key, ...ramadanWords("suhoor", { first, time: fmtTime(times.fajr, s.h24) }) });
      if (at_(times.maghrib)) out.push({ kind: "r-iftar", day: key, ...ramadanWords("iftar", { first, day: h.d }) });
    }
    if (h.m === 9 && LAST_TEN.odd.includes(h.d + 1) && at_(Math.min(times.isha + 60, 1430))) out.push({ kind: "r-qadr", day: key, ...ramadanWords("qadr", { first, night: h.d + 1 }) });
    if (h.m === 9 && h.d === 28 && at_(times.asr + 30)) out.push({ kind: "r-fitr", day: key, ...ramadanWords("fitr", { first }) });
    if (h.m === 10 && h.d === 1 && at_(times.fajr + 15)) out.push({ kind: "r-eid", day: key, ...ramadanWords("eid", { first }) });
  }
  // v1.24 Surah al-Kahf on Friday: up to four reminders through the day until the learner says they've recited it.
  if (s.notify.kahf && isFriday(timesFor(user, at).day) && !dayLog(user.id, key).kahf) {
    KAHF_TIMES(times).forEach((when, i) => {
      if (at_(when)) out.push({ kind: `kahf-${i + 1}`, day: key, ...kahfWords(first, i), actions: [{ action: "done", title: "I've recited it ✓" }, { action: "open", title: "Read it now" }], requireInteraction: true, done: "/api/deen/kahf" });
    });
  }
  return out;
}

/** Daily Islamic content is independent of Deen Academy enrolment and azkar/prayer reminder preferences. */
async function dailyFaithNotices(user, at = new Date()) {
  if (readProfile(user).religion !== "islam") return [];
  const { key, offset } = timesFor(user, at);
  const local = new Date(at.getTime() + offset * 60000);
  if (local.getUTCHours() * 60 + local.getUTCMinutes() < 9 * 60) return [];
  const out = [];
  if (!db.get("SELECT 1 FROM deen_sent WHERE user_id=? AND day=? AND kind='hadith-day'", user.id, key)) {
    const h = todaysHadith(key);
    out.push({ kind: "hadith-day", day: key, title: "📜 Hadith of the Day", body: `${h.en}${h.ref ? ` · ${h.ref}` : h.chapterTitle ? ` · ${h.chapterTitle}` : ""}`.slice(0, 240), url: "/deen/hadith" });
  }
  if (!db.get("SELECT 1 FROM deen_sent WHERE user_id=? AND day=? AND kind='verse-day'", user.id, key)) {
    try {
      const v = await verseOfDay(user, at);
      out.push({ kind: "verse-day", day: key, title: "📖 Verse of the Day", body: `${v.ayah.en} · ${v.reference}`.slice(0, 240), url: `/deen/quran/${v.surah.n}?a=${v.ayah.a}` });
    } catch (error) { console.warn("[deen] daily verse notification", error.message); }
  }
  // v2.89 a gentle evening nudge to recite, only on a day they have not read any Qur'an yet.
  const nowMin = local.getUTCHours() * 60 + local.getUTCMinutes();
  if (nowMin >= 20 * 60 && !db.get("SELECT 1 FROM deen_sent WHERE user_id=? AND day=? AND kind='quran-day'", user.id, key)) {
    const read = dayLog(user.id, key).ayahs;
    if (!(Number(read) > 0)) {
      const first = String(user.name || "").split(" ")[0];
      out.push({ kind: "quran-day", day: key, title: "\ud83d\udcd6 Time for your Qur'an", body: `Even one page tonight${first ? `, ${first}` : ""}. "The one who recites the Qur'an and is skilled in it will be with the noble angels" (al-Bukhari 4937). Tap to recite.`, url: "/deen/quran" });
    }
  }
  return out;
}

/* ---------- v1.25 prayer alarms and missed prayers ---------- */
/** When each prayer's time ends: Fajr at sunrise, Dhuhr at Asr, Asr at Maghrib, Maghrib at Isha. (Isha runs into the night, so no check.) */
export const MISSED_ENDS = (times) => [["fajr", times.sunrise], ["dhuhr", times.asr], ["asr", times.maghrib], ["maghrib", times.isha]];
const ALARM_BUZZ = [500, 250, 500, 250, 500, 250, 900];
export function prayerAlarm(p, time, first = "") {
  const lines = {
    fajr: "As-salatu khayrun min an-nawm: prayer is better than sleep.",
    dhuhr: "Leave what you're doing for a few minutes: the prayer first, then back to your work.",
    asr: "Guard the middle prayer (al-Baqarah 2:238). The day is not over yet.",
    maghrib: "The sun has set. Maghrib's time is short, so pray now.",
    isha: "End the day with Allah, then rest.",
  };
  return { title: `🕌 ${p.name} · ${time}`, body: `It's time for ${p.name}${first ? `, ${first}` : ""}. ${lines[p.id] || ""}`, requireInteraction: true, vibrate: ALARM_BUZZ };
}
export function missedWords(p, ended, first = "") {
  return {
    title: `Did you pray ${p.name}?`,
    body: `${p.name}'s time ended at ${ended}${first ? `, ${first}` : ""}. If you prayed, tap "I prayed it". If not, pray it now: "Whoever forgets a prayer, let him pray it when he remembers it" (al-Bukhari 597, Muslim 684).`,
    requireInteraction: false, vibrate: [200, 120, 200],
  };
}
const prayedButtons = (id, day, late = false) => ({
  actions: [{ action: "done", title: late ? "I prayed it ✓" : "I've prayed ✓" }, { action: "open", title: "Open My Deen" }],
  done: `/api/deen/prayed/${id}/${day}`, doneMsg: { title: "Alhamdulillah 🤍", body: "Ticked in My Deen. May Allah accept it." },
});
function tracksPrayers(userId, day) {
  const from = new Date(Date.parse(day + "T12:00:00Z") - 14 * 86400000).toISOString().slice(0, 10);
  return db.all("SELECT data FROM deen_days WHERE user_id=? AND day>=? AND day<=?", userId, from, day).some((r) => Object.keys((parse(r.data, {}) || {}).prayers || {}).length > 0);
}
/** "I've prayed" from the alarm or the missed-prayer notification. Today or the two days before only. */
export function markPrayed(user, id, day) {
  if (!FIVE.includes(id)) throw Object.assign(new Error("Which prayer?"), { status: 400 });
  const today = timesFor(user).key;
  const age = (Date.parse(today + "T12:00:00Z") - Date.parse(String(day) + "T12:00:00Z")) / 86400000;
  if (!(age >= 0 && age <= 2)) throw Object.assign(new Error("That day is too far back."), { status: 400 });
  const log = dayLog(user.id, day);
  if (log.prayers?.[id] && log.prayers[id] !== "missed") return log;
  return logDay(user, day, { prayers: { [id]: "ontime" } });
}

/** v2.89 ticks one azkar session for today (from the reminder's "I've done it" button). */
export function markAzkarDone(user, id) {
  if (!SESSION_ORDER.includes(id)) throw Object.assign(new Error("Which azkar?"), { status: 400 });
  return logDay(user, timesFor(user).key, { azkar: { [id]: true } });
}

/** v1.25 the five prayers for the next weeks as a calendar (.ics) with an alarm at each, for the phone's own calendar. */
export function prayerIcs(user, { days = 60, appName = "Simrah", origin = "" } = {}) {
  const s = readDeen(user);
  const seen = new Set();
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const utc = (key, mins, offset) => { const t = new Date(Date.parse(key + "T00:00:00Z") + Math.round(mins - offset) * 60000); return t.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); };
  const ev = [];
  for (let i = -1; i <= days; i++) {
    const { key, times, offset } = timesFor(user, new Date(Date.now() + i * 86400000));
    if (seen.has(key)) continue;
    seen.add(key);
    for (const p of PRAYERS) {
      if (p.notPrayer) continue;
      const at = times[p.id];
      ev.push(["BEGIN:VEVENT", `UID:prayer-${user.id}-${key}-${p.id}@learnwithsimrah`, `DTSTAMP:${stamp}`, `DTSTART:${utc(key, at, offset)}`, `DTEND:${utc(key, at + 15, offset)}`,
        `SUMMARY:🕌 ${p.name} (${p.ar})`, `DESCRIPTION:Time for ${p.name}. ${appName.replace(/[,;\\]/g, (c) => `\\${c}`)}${origin ? ` · ${origin}/deen` : ""}`, "TRANSP:TRANSPARENT",
        "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${p.name} prayer`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT"].join("\r\n"));
    }
  }
  const fold = (line) => {
    // Lines over 75 bytes are folded, without cutting a letter (or an emoji) in two.
    const out = [];
    let cur = "", bytes = 0;
    for (const ch of line) {
      const n = Buffer.byteLength(ch);
      if (bytes + n > 73) { out.push(cur); cur = " "; bytes = 1; }
      cur += ch; bytes += n;
    }
    return [...out, cur].join("\r\n");
  };
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Simrah//Prayer times//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:Prayer times · ${s.place.label || "My Deen"}`, "X-PUBLISHED-TTL:PT12H", "REFRESH-INTERVAL;VALUE=DURATION:PT12H", ...ev, "END:VCALENDAR"].flatMap((x) => x.split("\r\n")).map(fold).join("\r\n") + "\r\n";
}

let deenRunning = false;
export async function runDeenReminders(at = new Date()) {
  if (deenRunning) return { skipped: true };
  deenRunning = true;
  let sent = 0;
  try {
    const deenOn = getFeatures().myDeen !== false;
    // Learners who chose Islam get the azkar reminders from the start (they can turn them off in My Deen); anyone else
    // only once they have set My Deen up themselves.
    const users = db.all("SELECT u.id, u.name, u.deen, u.profile FROM users u WHERE COALESCE(u.suspended,0)=0 AND EXISTS (SELECT 1 FROM push_subs s WHERE s.user_id=u.id)");
    for (const user of users) {
      const profile = readProfile(user);
      if (profile.religion === "christianity" || (!user.deen && profile.religion !== "islam")) continue;
      let due;
      try { due = deenOn ? dueNotices(user, at) : []; due.push(...await dailyFaithNotices(user, at)); } catch { continue; }
      for (const n of due) {
        // Claim first so a second runner can't send it twice.
        if (!db.run("INSERT OR IGNORE INTO deen_sent (user_id, day, kind, sent_at) VALUES (?,?,?,?)", user.id, n.day, n.kind, now()).changes) continue;
        for (const s of db.all("SELECT * FROM push_subs WHERE user_id=?", user.id)) {
          try {
            const extra = n.actions ? { actions: n.actions, requireInteraction: !!n.requireInteraction, done: n.done, doneMsg: n.doneMsg, day: n.day } : {};
            if (n.vibrate) extra.vibrate = n.vibrate;
            // v1.30 the learner's chosen sound (played by the app when it is open) and its own buzz.
            const use = n.kind.startsWith("p-") ? "prayer" : SESSION_ORDER.includes(n.kind) ? "azkar" : null;
            if (use) {
              const choice = readDeen(user).sounds;
              const snd = soundById(use === "prayer" && n.kind === "p-fajr" && choice.fajr && soundById(choice.prayer)?.kind === "voice" ? "fajr" : choice[use]);
              if (snd) { extra.sound = snd.id; extra.vibrate = snd.buzz; }
            }
            const r = await sendPush(s, { title: n.title, body: n.body, url: n.url, tag: n.kind.startsWith("kahf") ? "deen-kahf" : `deen-${n.kind}`, ...extra }, { ttl: 1800, urgency: n.kind.startsWith("p-") ? "high" : "normal" });
            if (r === "gone") db.run("DELETE FROM push_subs WHERE endpoint=?", s.endpoint);
            else sent++;
          } catch { /* one phone failing doesn't stop the rest */ }
        }
      }
    }
    db.run("DELETE FROM deen_sent WHERE sent_at < ?", new Date(Date.now() - 4 * 86400000).toISOString());
  } finally {
    deenRunning = false;
  }
  return { sent };
}

/* ---------- v1.24 Surah al-Kahf on Friday ---------- */
export const isFriday = ({ y, m, d }) => new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 5;
/** Morning, after Jumu'ah, after Asr, and before Maghrib (when Friday ends). */
export const KAHF_TIMES = (t) => [Math.max(t.fajr + 90, 8 * 60), t.dhuhr + 75, t.asr + 20, Math.max(t.asr + 40, t.maghrib - 40)];
const KAHF_LINES = [
  "It's Friday. Whoever reads Surah al-Kahf on Friday, a light shines for him between the two Fridays.",
  "Have you read Surah al-Kahf yet today? Even a few pages now, and finish later.",
  "Friday is passing. Surah al-Kahf takes about 25 minutes: let's do it before Maghrib.",
  "Last call before Maghrib: Surah al-Kahf, the light between two Fridays.",
];
export function kahfWords(first, i = 0) {
  return { title: "سُورَةُ الْكَهْف · Surah al-Kahf 📖", body: `${first ? `${first}, ` : ""}${KAHF_LINES[i] || KAHF_LINES[0]} Tap "I've recited it" when you're done.`, url: "/deen/quran/18" };
}
export const KAHF_HADITH = { text: "Whoever reads Surah al-Kahf on the day of Jumu'ah, a light will shine for him between the two Fridays.", ref: "al-Hakim 2/368; al-Bayhaqi. Graded sahih by al-Albani (Sahih al-Jami' 6470)" };

/** This Friday for a learner: is it Friday where they are, and have they recited al-Kahf? */
export function kahfState(user, at = new Date()) {
  const { day, key, times } = timesFor(user, at);
  const friday = isFriday(day);
  const log = dayLog(user.id, key);
  const local = new Date(at.getTime() + zoneOffset(readDeen(user).place.zone, at) * 60000);
  const nowMin = local.getUTCHours() * 60 + local.getUTCMinutes();
  // Thursday after Maghrib counts too: the Islamic day begins at sunset.
  const thursdayNight = new Date(Date.UTC(day.y, day.m - 1, day.d)).getUTCDay() === 4 && nowMin >= times.maghrib;
  return { friday, thursdayNight, day: key, done: friday ? log.kahf || null : null, endsAt: times.maghrib, hadith: KAHF_HADITH };
}
/** "I've recited it": logged on Friday (or on Thursday night, for the Friday that follows). */
export function confirmKahf(user, at = new Date()) {
  const st = kahfState(user, at);
  let day = st.day;
  if (!st.friday && st.thursdayNight) { const t = new Date(day + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + 1); day = t.toISOString().slice(0, 10); }
  else if (!st.friday) throw Object.assign(new Error("Surah al-Kahf is for Friday (from Thursday's Maghrib). Come back then, in sha' Allah."), { status: 400 });
  logDay(user, day, { kahf: true });
  return { done: true, day };
}

/* ---------- v1.24 Ramadan ---------- */
/**
 * Where the learner is in the year: "ramadan" (day 1 to 30), "eid" (1 to 3 Shawwal), "soon" (Sha'ban), or "year" (the
 * rest). With `preview` (administrators, or switched on for everyone), a Ramadan day is pretended so it can be checked.
 */
export function ramadanState(user, at = new Date(), { preview = 0 } = {}) {
  const { s, day, key, times } = timesFor(user, at);
  const admin = getDeenAdmin();
  let h = hijri(day, hijriAdjustFor(s));
  const pretend = preview ? Math.max(1, Math.min(30, Number(preview) || 21)) : 0;
  if (pretend) h = { ...h, m: 9, d: pretend };
  const mode = h.m === 9 ? "ramadan" : h.m === 10 && h.d <= 3 ? "eid" : h.m === 8 ? "soon" : "year";
  const next = mode === "ramadan" ? null : nextHijriDay(9, 1, day, hijriAdjustFor(s));
  const start = mode === "ramadan" ? (() => { const t = new Date(key + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() - (h.d - 1)); return t.toISOString().slice(0, 10); })() : null;
  const rows = start ? db.all("SELECT day, data FROM deen_days WHERE user_id=? AND day>=? AND day<=? ORDER BY day", user.id, start, key).map((r) => ({ day: r.day, ...(parse(r.data, {}) || {}) })) : [];
  const totals = { fasted: 0, taraweeh: 0, juz: 0, sadaqah: 0, qiyam: 0, excused: 0 };
  for (const r of rows) {
    const x = r.ramadan || {};
    if (x.fasted === "yes") totals.fasted++;
    if (x.fasted === "excused" || (r.excused && x.fasted !== "yes")) totals.excused++;
    if (x.taraweeh) totals.taraweeh++;
    if (x.juz) totals.juz = Math.max(totals.juz, x.juz);
    if (x.sadaqah) totals.sadaqah++;
    if (x.qiyam) totals.qiyam++;
  }
  return {
    mode, preview: !!pretend, hijri: h, day: mode === "ramadan" ? h.d : null, start,
    daysTo: next ? next.inDays : null, startsOn: next ? dayKey(next) : null,
    lastTen: mode === "ramadan" && h.d >= 20, nightTonight: mode === "ramadan" ? h.d + 1 : null,
    oddTonight: mode === "ramadan" && LAST_TEN.odd.includes(h.d + 1),
    suhoorEnds: times.fajr, iftar: times.maghrib, today: dayLog(user.id, key).ramadan || {}, todayKey: key,
    days: rows.map((r) => ({ day: r.day, ...(r.ramadan || {}) })), totals,
    fastQada: s.fastQada, fitrPerPerson: admin.fitrPerPerson, fidyaPerDay: admin.fidyaPerDay, notify: s.notify.ramadan,
  };
}

/* ---------- v1.24 the daily hadith, with Simrah's note for this learner ---------- */
const NOTE_SYSTEM = `You are Simrah, a warm Muslim study companion in Nigeria. You are given today's hadith with its explanation and a short description of one learner. Write a personal note that connects this hadith to their life today: their studies or work, their stage of life, the season (for example Ramadan or exams). Be gentle and encouraging, never preachy. Do not add new hadith, rulings or quotes; do not invent facts about the learner. British spelling.`;
/** v1.46 The hadith of a day: from Sahih al-Bukhari and Sahih Muslim once they are loaded (unless the administrator
 * chose the short selection), otherwise from the selection with meanings. */
export function todaysHadith(key) {
  if (getDeenAdmin().hadithSource !== "selection") { try { const b = dailyBookHadith(key); if (b) return b; } catch {} }
  return hadithFor(key);
}
export async function hadithNote(user, at = new Date(), { create = true } = {}) {
  const { key } = timesFor(user, at);
  const h = todaysHadith(key);
  const row = db.get("SELECT hadith_id, note FROM deen_notes WHERE user_id=? AND day=?", user.id, key);
  if (row && row.hadith_id === h.id) return parse(row.note, null);
  if (!create) return null;
  const season = (() => { const r = ramadanState(user, at); return r.mode === "ramadan" ? `It is day ${r.day} of Ramadan.` : r.mode === "soon" ? `Ramadan begins in about ${r.daysTo} days.` : ""; })();
  const brief = profileBrief(user) || `Name: ${String(user.name || "").split(" ")[0]}`;
  const { data } = await completeJsonFull({
    system: NOTE_SYSTEM, purpose: "hadith", userId: user.id, maxTokens: 450, fast: true,
    messages: [{ role: "user", parts: [{ text: `Today's hadith (${h.ref}): ${h.en}\n${h.meaning ? `What it teaches: ${h.meaning}` : `From: ${h.chapterTitle || h.ref}`}\n\nThe learner:\n${brief}\n${season}\n\nReturn ONLY JSON: {"note": "2 or 3 sentences to them, by first name", "action": "one small thing to do today, under 15 words"}` }] }],
  });
  const note = { note: str(data?.note, 600), action: str(data?.action, 140) };
  if (!note.note) return null;
  db.run("INSERT INTO deen_notes (user_id, day, hadith_id, note, created_at) VALUES (?,?,?,?,?) ON CONFLICT(user_id, day) DO UPDATE SET hadith_id=excluded.hadith_id, note=excluded.note, created_at=excluded.created_at", user.id, key, h.id, json(note), now());
  db.run("DELETE FROM deen_notes WHERE created_at < ?", new Date(Date.now() - 40 * 86400000).toISOString());
  return note;
}
export function hadithToday(user, at = new Date()) {
  const { key } = timesFor(user, at);
  return { day: key, hadith: todaysHadith(key) };
}

/** A shared daily verse, cycled through the full Qur'an by each learner's local prayer day. */
export async function verseOfDay(user, at = new Date()) {
  const { key } = timesFor(user, at);
  const dayNumber = Math.floor(Date.parse(`${key}T00:00:00Z`) / 86400000);
  let index = ((dayNumber % TOTAL_AYAHS) + TOTAL_AYAHS) % TOTAL_AYAHS + 1;
  let surah = SURAHS.find((s) => { if (index <= s.ayahs) return true; index -= s.ayahs; return false; });
  if (!surah) { surah = SURAHS[0]; index = 1; }
  const text = await surahText(surah.n);
  const ayah = text.ayahs[index - 1];
  if (!ayah?.ar || !ayah?.en) throw new Error("The Arabic text and English meaning for today's verse aren't available yet.");
  return { day: key, surah: { n: surah.n, name: surah.name, en: surah.en }, ayah: { a: ayah.a, ar: ayah.ar, en: ayah.en }, reference: `${surah.name} ${surah.n}:${ayah.a}` };
}

/* ---------- v1.24 Deen Academy ---------- */
/** Saves a lesson's quiz score (the best is kept). Returns the learner's progress. */
export function saveLesson(user, lessonId, score) {
  const lesson = lessonById(lessonId);
  if (!lesson) throw Object.assign(new Error("That lesson isn't in Deen Academy."), { status: 404 });
  assertStageOpen(user, 1);
  const d = raw(user);
  const learned = d.learned && typeof d.learned === "object" ? d.learned : {};
  const pct = num(score, 0, 100);
  learned[lessonId] = Math.max(learned[lessonId] || 0, pct, 1);
  d.learned = learned;
  db.run("UPDATE users SET deen=? WHERE id=?", json(d), user.id);
  const p = schoolProgress(learned);
  // v1.48 every lesson of every subject finished (courses, Knowledge Library and books): Deen Academy certificate.
  const c = graduate(user);
  if (c) p.certificate = c;
  try { p.program = schoolOverview(user); } catch { /* the lesson is saved */ }
  return p;
}
export function schoolProgress(learned = {}) {
  const done = ALL_LESSONS.filter((l) => learned[l.id]).length;
  const [, level, levelAr] = levelFor(done);
  return { learned, done, total: ALL_LESSONS.length, level, levelAr };
}

/* ---------- Ask Simrah about the deen ---------- */
const SYSTEM = `You are Simrah, a warm and knowledgeable Muslim study companion helping a learner in Nigeria with questions about Islam: belief, worship, purification, prayer, fasting, zakat, Hajj, the Qur'an, du'a, character, family, money and everyday life.
How you answer:
- Follow the Qur'an and the authentic Sunnah as understood by Ahl as-Sunnah wal-Jama'ah and the four schools of law. Be gentle, clear and encouraging, never harsh.
- Start with the direct answer. Then explain simply.
- Give the evidence: ayahs with surah and number, and hadith with the collection (and number when you are sure). Never invent a hadith, a number or a scholar's words. If a hadith is weak, say so.
- Where the schools differ, say so briefly and give the learner's chosen school first (default Maliki, the school most followed in northern Nigeria). Do not call other valid views wrong.
- Do not declare any person or group a disbeliever, and do not attack other Muslims, scholars or sects.
- For a personal ruling (divorce, inheritance shares, a specific business deal, medical cases, oaths), give the general principle and tell them to ask a qualified local scholar or their imam, briefly.
- Answer for the learner's gender where it matters (for example purity, dress, prayer at the mosque) with dignity and modesty.
- If someone is in danger, being abused, or thinking of harming themselves, tell them to get help now (a trusted adult, the imam, 112) and be kind.
- Do not answer questions that are not about Islam or a Muslim's life: say gently that this is My Deen and point them to Simrah's other tools.
British spelling. Plain text inside JSON strings (short Markdown lists are fine in "explain").`;
const SCHEMA = `{"answer": "the direct answer in 1-3 sentences",
"explain": "the explanation, under 220 words",
"evidence": [{"ref": "e.g. Al-Baqarah 2:183, or Sahih al-Bukhari 1903", "text": "what it says, translated"}],
"views": "one or two sentences if the schools differ, starting with the learner's school; otherwise an empty string",
"steps": ["what to do, in order, if it is a practical question; otherwise empty"],
"scholar": "one sentence if they should ask a local scholar; otherwise an empty string",
"followUp": ["2 or 3 short questions they may ask next"]}
1-4 pieces of evidence.`;
const arr = (v, n, len = 300) => (Array.isArray(v) ? v : []).map((x) => str(String(x ?? ""), len)).filter(Boolean).slice(0, n);

export async function askDeen(user, { question, history = [] }) {
  const p = readProfile(user);
  const s = readDeen(user);
  const school = MADHHABS.find(([k]) => k === s.madhhab)?.[1] || "no particular school";
  const who = [p.gender === "female" ? "a Muslim woman (sister)" : p.gender === "male" ? "a Muslim man (brother)" : "a Muslim learner",
    `who follows the ${school} school`, s.excused.on ? "currently on her days off from prayer (menstruation or nifas)" : ""].filter(Boolean).join(", ");
  const material = [
    history.length ? `Earlier in this conversation:\n${history.slice(-3).map((h) => `Q: ${str(h.q, 400)}\nA: ${str(h.a, 600)}`).join("\n")}` : "",
    `About the person: ${who}. First name ${String(user.name || "").split(" ")[0] || "unknown"}.`,
    `Question: ${str(question, 1200)}`,
  ].filter(Boolean).join("\n\n");
  const { data } = await completeJsonFull({
    system: SYSTEM, purpose: "deen", userId: user.id, maxTokens: 2000, fast: true,
    messages: [{ role: "user", parts: [{ text: `${material}\n\nReturn ONLY a JSON object with exactly these keys:\n${SCHEMA}` }] }],
  });
  const r = data || {};
  return {
    ai: true, answer: str(r.answer, 800), explain: str(r.explain, 2400),
    // v1.46 a hadith from al-Bukhari or Muslim is checked against the book: the real text and a link to read it.
    evidence: (Array.isArray(r.evidence) ? r.evidence : []).slice(0, 5).map((e) => ({ ref: str(e?.ref, 160), text: str(e?.text, 700) })).filter((e) => e.ref || e.text)
      .map((e) => { let book = null; try { book = checkCitation(e.ref); } catch {} return book ? { ...e, book } : e; }),
    views: str(r.views, 600), steps: arr(r.steps, 8), scholar: str(r.scholar, 400), followUp: arr(r.followUp, 3, 160),
  };
}
export const deenAnswerText = (r) => [r.answer, r.explain,
  r.evidence?.length ? `Evidence:\n${r.evidence.map((e) => `- ${e.ref}: ${e.text}`).join("\n")}` : "",
  r.views, r.steps?.length ? r.steps.map((x, i) => `${i + 1}. ${x}`).join("\n") : "", r.scholar].filter(Boolean).join("\n\n");

/** The hub: settings, today's log and times, streaks and the week. */
export function hub(user, at = new Date()) {
  const { s, day, key, times } = timesFor(user, at);
  const p = readProfile(user);
  return {
    settings: s, day: key, times, hijri: hijri(day, hijriAdjustFor(s)), gender: p.gender || "",
    today: dayLog(user.id, key), week: lastDays(user.id, key, 7), streaks: streaks(user.id, key),
    kahf: kahfState(user, at), ramadan: (({ mode, day, daysTo, startsOn, lastTen, oddTonight, nightTonight, suhoorEnds, iftar, today, preview }) => ({ mode, day, daysTo, startsOn, lastTen, oddTonight, nightTonight, suhoorEnds, iftar, today, preview }))(ramadanState(user, at, { preview: user.role === "admin" ? previewDay(user) : 0 })),
    hadith: hadithToday(user, at).hadith, school: { ...schoolProgress(s.learned), program: (() => { try { return user.id ? schoolOverview(user) : null; } catch { return null; } })(), enrol: readEnrol(user), knowledge: user.id ? knowledgeCount(user) : null, hadithBooks: (() => { try { if (!user.id || !booksLoaded()) return null; const r = readingProgress(user.id); return { done: r.done, total: r.total }; } catch { return null; } })(), certificate: db.get("SELECT id, score, issued_at AS issuedAt FROM certificates WHERE user_id=? AND kind='deen' AND revoked=0", user.id) || null },
    admin: (({ goldPerGram, silverPerGram, fitrPerPerson, hijriAdjust, pricesAt, pricesAuto }) => ({ goldPerGram, silverPerGram, fitrPerPerson, hijriAdjust, pricesAt: pricesAt || null, pricesAuto }))(getDeenAdmin()),
    places: PLACES.map(({ id, label }) => ({ id, label })), countries: COUNTRIES.map(([c, list]) => [c, list.map((p) => [p.id, p.city])]), methods: Object.entries(METHODS).map(([id, m]) => ({ id, name: m.name, note: m.note })), madhhabs: MADHHABS,
  };
}

/** The Ramadan day an administrator sees, to check Ramadan mode before the month; 0 = the real date. */
export const previewDay = (user) => { const d = raw(user); return Number.isInteger(d.preview) ? d.preview : 0; };
export function setPreviewDay(user, n) {
  const d = raw(user);
  if (n) d.preview = num(n, 1, 30); else delete d.preview;
  db.run("UPDATE users SET deen=? WHERE id=?", json(d), user.id);
  return previewDay({ deen: json(d) });
}

/** Numbers for the administrator. */
export function deenStats() {
  const day = new Date().toISOString().slice(0, 10);
  const one = (sql, ...a) => db.get(sql, ...a)?.n || 0;
  return {
    setUp: one("SELECT COUNT(*) AS n FROM users WHERE deen LIKE '%\"setupAt\"%'"),
    reminders: one("SELECT COUNT(DISTINCT u.id) AS n FROM users u JOIN push_subs s ON s.user_id=u.id WHERE u.deen IS NOT NULL"),
    activeWeek: one("SELECT COUNT(DISTINCT user_id) AS n FROM deen_days WHERE day >= ?", new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10)),
    azkarToday: one("SELECT COUNT(*) AS n FROM deen_days WHERE day=? AND data LIKE '%\"azkar\"%'", day),
    sentToday: one("SELECT COUNT(*) AS n FROM deen_sent WHERE day=?", day),
    questions: one("SELECT COUNT(*) AS n FROM tutor_messages WHERE pack_id=? AND role='user'", DEEN_HISTORY),
    notesToday: one("SELECT COUNT(*) AS n FROM deen_notes WHERE created_at >= ?", new Date(Date.now() - 86400000).toISOString()),
    kahfFriday: one("SELECT COUNT(*) AS n FROM deen_days WHERE day >= ? AND data LIKE '%\"kahf\"%'", new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10)),
    learners: one("SELECT COUNT(*) AS n FROM users WHERE deen LIKE '%\"learned\"%'"),
    circles: one("SELECT COUNT(*) AS n FROM usrah_groups"),
    quranSaved: quranSaved(),
  };
}
