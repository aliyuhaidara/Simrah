import { api } from "../api.js";
import { go, state } from "../main.js";
import { online } from "../offline.js";
import { companionFace, h, icon, plural, sheet, toast } from "../ui.js";
import { say, stop as stopVoice } from "../voice.js";
import { EVENTS, FIVE, HIJRI_MONTHS, PRAYERS, countdown, dayKey, fmtTime, hijri, nextHijriDay, today as todayTimes } from "../deen/prayer.js";
import { SESSIONS, SESSION_ORDER } from "../deen/azkar.js";
import { NAMES } from "../deen/names.js";
import { FOR, RAKAHS, SALAH, WUDU, dailyFor } from "../deen/learn.js";
import { SURAHS } from "../deen/quran.js";
import { audioUrl, playUrl } from "../deen/audio.js";
import { canSayArabic, playArabic } from "../deen/arabicVoice.js";
import { soundById } from "../deen/alarmSounds.js";

/*
 * v1.23 My Deen: the hub (prayer times, the five prayers ticked off, azkar, the day's reminder and every tool), and the
 * smaller screens: settings, the calendar, fasting, learning to pray and the 99 Names. The azkar, duas and tasbih are
 * in deenAzkar.js, the Qur'an in deenQuran.js, and the qibla, Zakat and Ask Simrah in deenTools.js.
 */

/* ---------- shared by every My Deen screen ---------- */
let cache = null; // the hub's data, kept for the screens opened from it
const CACHE_KEY = "deen-hub";
export async function deenData({ fresh = false } = {}) {
  if (cache && !fresh) return cache;
  try {
    cache = await api.get("/api/deen" + (fresh ? "?fresh=" + Date.now() : ""));
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ settings: cache.settings, gender: cache.gender, admin: cache.admin, places: cache.places, methods: cache.methods, madhhabs: cache.madhhabs })); } catch { /* full */ }
  } catch (e) {
    // Offline with nothing saved: the times, azkar and duas still work from the last settings on this phone.
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(CACHE_KEY) || "null"); } catch { /* none */ }
    if (!saved) throw e;
    cache = { ...saved, offline: true, today: {}, week: [], streaks: { prayers: 0, azkar: 0 }, recent: [] };
  }
  return cache;
}
export const forgetDeen = () => { cache = null; };
/** The learner's local day and today's times, worked out on the phone. */
export function now(d) {
  const s = d.settings;
  const t = todayTimes(s.place, { method: s.method, asr: s.asr, adjust: s.adjust });
  const adjust = s.hijriAdjust ?? d.admin?.hijriAdjust ?? 0;
  return { ...t, key: dayKey(t.day), hijri: hijri(t.day, adjust), adjust };
}
export const t12 = (d, min) => fmtTime(min, d.settings.h24);
export const isFemale = (d) => (d.gender || state.user?.profile?.gender) === "female";
export const isMale = (d) => (d.gender || state.user?.profile?.gender) === "male";
export const first = () => String(state.user?.name || "").split(" ")[0];

// What was ticked offline waits on this phone and is sent when the connection is back.
const QUEUE = "deen-queue";
export async function logDay(day, patch) {
  const send = () => api.post("/api/deen/log", { day, ...patch }, { noOffline: true });
  try { return await send(); } catch (e) {
    if (e.status) throw e;
    try { const q = JSON.parse(localStorage.getItem(QUEUE) || "[]"); q.push({ day, ...patch }); localStorage.setItem(QUEUE, JSON.stringify(q.slice(-60))); } catch { /* full */ }
    return null;
  }
}
export async function flushQueue() {
  let q = [];
  try { q = JSON.parse(localStorage.getItem(QUEUE) || "[]"); } catch { return; }
  if (!q.length || !online()) return;
  localStorage.removeItem(QUEUE);
  for (const item of q) await api.post("/api/deen/log", item, { noOffline: true }).catch(() => {});
}

/** The Arabic, transliteration and meaning of a dhikr or dua (shared by azkar, duas and learning to pray). */
export function recitation(x, { tr = true, en = true, big = false } = {}) {
  return h("div", { class: "dn-recite" + (big ? " big" : "") },
    x.ar ? h("p", { class: "dn-ar", dir: "rtl", lang: "ar" }, x.ar) : null,
    x.tr && tr ? h("p", { class: "dn-tr" }, x.tr) : null,
    x.en && en ? h("p", { class: "dn-en" }, x.en) : null);
}
export function deenHead(title, sub, ic = "crescent") {
  return h("div", { class: "dn-head" }, h("span", { class: "dn-head-ico" }, icon(ic)), h("div", null, h("h2", null, title), sub ? h("p", null, sub) : null));
}
const tile = (href, ic, label, sub, tone = "") => h("a", { class: "dn-tile" + (tone ? ` ${tone}` : ""), href, "data-link": "" }, h("span", { class: "dn-tile-ico" }, icon(ic)), h("b", null, label), sub ? h("small", null, sub) : null);

/** Which azkar session fits the time of day (by the prayer times). */
export function sessionNow(t) {
  const m = t.nowMin;
  if (m >= t.times.fajr && m < t.times.dhuhr) return "morning";
  if (m >= t.times.dhuhr && m < t.times.asr) return "afternoon";
  if (m >= t.times.asr && m < t.times.isha + 30) return "evening";
  return "night";
}

/* ---------- the hub ---------- */
export async function deen({ main, setTitle, onCleanup }) {
  setTitle("My Deen", "/");
  main.className = "main deen-main";
  main.replaceChildren(h("div", { class: "skeleton", style: { height: "220px", borderRadius: "28px" } }));
  flushQueue();
  const d = await deenData({ fresh: true });
  const who = state.config.assistantName;
  let t = now(d);
  const log = d.today || {};
  const female = isFemale(d);
  const male = isMale(d);
  const excused = female && d.settings.excused?.on;

  /* The hero: dates, place and the next prayer, kept current every 30 seconds. */
  const nextName = h("b", { class: "dn-next-name" });
  const nextAt = h("span", { class: "dn-next-at" });
  const nextIn = h("span", { class: "dn-next-in" });
  const row = h("div", { class: "dn-times", role: "list" });
  const drawTimes = () => {
    t = now(d);
    const p = PRAYERS.find((x) => x.id === t.next.id);
    nextName.textContent = p.name;
    nextAt.textContent = t12(d, t.next.at);
    nextIn.textContent = countdown(t.next.inMin);
    row.replaceChildren(PRAYERS.map((x) => {
      const mark = log.prayers?.[x.id];
      const due = !x.notPrayer && t.times[x.id] <= t.nowMin;
      const el = h(x.notPrayer ? "div" : "button", {
        class: `dn-time${t.next.id === x.id ? " next" : ""}${t.current === x.id ? " now" : ""}${mark ? ` m-${mark}` : ""}${x.notPrayer ? " rise" : ""}`, role: "listitem",
        type: x.notPrayer ? null : "button", "aria-label": x.notPrayer ? null : `${x.name} ${t12(d, t.times[x.id])}${mark ? `, ${MARKS[mark].label}` : due ? ", tap to tick it off" : ""}`,
      }, h("small", null, x.name), h("b", null, t12(d, t.times[x.id]).replace(/ (am|pm)$/, "")), h("i", { class: "dn-tick" }, mark ? icon(mark === "missed" ? "x" : "check") : x.notPrayer ? icon("sun") : null));
      if (!x.notPrayer) el.addEventListener("click", () => markPrayer(x, due));
      return el;
    }));
  };
  const MARKS = {
    ontime: { label: "Prayed on time", ic: "check" },
    jamaah: { label: male ? "In congregation (jama'ah)" : "In congregation", ic: "group" },
    late: { label: "Prayed late (qada)", ic: "clock" },
    missed: { label: "Missed", ic: "x" },
  };
  const markPrayer = async (p, due) => {
    if (excused) return toast("You're on your days off. Your streak waits for you.");
    if (!due) return toast(`${p.name} isn't in yet. It's at ${t12(d, t.times[p.id])}.`);
    const v = await sheet(`${p.name} today`, (done) => h("div", { class: "stack dn-mark" },
      Object.entries(MARKS).map(([k, m]) => h("button", { class: "btn soft block" + (log.prayers?.[p.id] === k ? " on" : ""), type: "button", onclick: () => done(k) }, icon(m.ic), m.label)),
      log.prayers?.[p.id] ? h("button", { class: "btn ghost block", type: "button", onclick: () => done("") }, "Clear") : null));
    if (v === null) return;
    log.prayers = { ...(log.prayers || {}), [p.id]: v || undefined };
    if (!v) delete log.prayers[p.id];
    drawTimes();
    drawStreak();
    const r = await logDay(t.key, { prayers: { [p.id]: v || null } }).catch((e) => toast(e.message));
    if (r?.log && FIVE.every((id) => r.log.prayers?.[id] && r.log.prayers[id] !== "missed")) toast(`All five today. Alhamdulillah, ${first()}!`);
  };
  const timer = setInterval(drawTimes, 30_000);
  onCleanup(() => { clearInterval(timer); stopVoice(); });
  drawTimes();

  const hero = h("section", { class: "dn-hero" },
    h("div", { class: "dn-hero-top" },
      h("div", null,
        h("p", { class: "dn-hijri" }, h("span", { dir: "rtl", lang: "ar" }, t.hijri.monthAr), " · ", `${t.hijri.d} ${t.hijri.month} ${t.hijri.y}`),
        h("p", { class: "dn-greg" }, new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }))),
      h("a", { class: "dn-place", href: "/deen/settings", "data-link": "" }, icon("compass"), h("span", null, d.settings.place.label))),
    h("div", { class: "dn-next" }, h("small", null, "Next prayer"), h("div", null, nextName, nextAt), nextIn),
    row,
    h("p", { class: "dn-hint" }, excused ? "Days off: prayers are paused and your streak waits for you." : "Tap a prayer once you've prayed it."));

  /* First visit: where you are, and the reminders. */
  const setup = d.settings.setup ? null : setupCard(d, () => go("/deen", { replace: true }));

  /* Days off (sisters). */
  const daysOff = female ? h("div", { class: "card flat dn-off" + (excused ? " on" : "") },
    h("span", { class: "dn-off-ico" }, icon("heart")),
    h("div", { class: "grow" }, h("b", null, excused ? "Days off" : "On your days off?"),
      h("small", null, excused ? "No prayer and no fasting for now, and no make-up prayers later. Dhikr, dua and listening to the Qur'an still count." : "Switch this on during your period or after childbirth. Your prayer streak waits, and prayer reminders pause.")),
    h("button", { class: "btn small " + (excused ? "" : "soft"), type: "button", onclick: async (e) => {
      e.target.disabled = true;
      try { await api.put("/api/deen/settings", { excused: !excused }); await logDay(t.key, { excused: !excused }); forgetDeen(); go("/deen", { replace: true }); } catch (err) { e.target.disabled = false; toast(err.message); }
    } }, excused ? "End days off" : "Switch on")) : null;

  /* Azkar: four sessions, the one for now first. */
  const cur = sessionNow(t);
  const azkar = h("section", { class: "dn-sec" },
    h("div", { class: "db-sec-head" }, h("h3", null, "Azkar with ", who), h("small", null, `${Object.keys(log.azkar || {}).length} of 4 today`)),
    h("a", { class: "dn-now", href: `/deen/azkar/${cur}`, "data-link": "" }, companionFace(46),
      h("span", { class: "grow" }, h("small", null, log.azkar?.[cur] ? "Done for now, alhamdulillah" : "Now"), h("b", null, SESSIONS[cur].name),
        h("span", null, log.azkar?.[cur] ? "Say it again, or try another below." : `I'll tell you exactly what to say, one at a time. ${SESSIONS[cur].items.length} short remembrances.`)),
      h("span", { class: "dn-now-go" }, icon("play"))),
    h("div", { class: "dn-sessions" }, SESSION_ORDER.map((id) => h("a", { class: "dn-session" + (log.azkar?.[id] ? " done" : "") + (id === cur ? " cur" : ""), href: `/deen/azkar/${id}`, "data-link": "" },
      h("span", { class: "dn-session-ico" }, icon(log.azkar?.[id] ? "check" : SESSIONS[id].icon)), h("b", null, SESSIONS[id].name.replace(" azkar", "")), h("small", null, SESSIONS[id].when.split(",")[0])))));

  /* Reminders: azkar four times a day (and the prayers, if wanted). */
  const notifyCard = d.subscribed ? null : h("div", { class: "card flat dn-bell" },
    h("span", { class: "dn-off-ico" }, icon("bell")),
    h("div", { class: "grow" }, h("b", null, "Get your azkar reminders"), h("small", null, `${who} reminds you after Fajr, Dhuhr and Asr, and tells you exactly what to recite.`)),
    h("button", { class: "btn small", type: "button", onclick: (e) => turnOnReminders(d, e.target) }, "Turn on"));

  /* Friday, Ramadan and the next sunnah fast. */
  const special = specialCard(d, t, { male, female });

  /* The day's reminder, an ayah or a hadith. */
  const dayNo = Math.floor(Date.UTC(t.day.y, t.day.m - 1, t.day.d) / 86400000);
  const daily = dailyFor(dayNo);
  const reminder = h("figure", { class: "dn-daily" }, h("blockquote", null, daily.text), h("figcaption", null, daily.src));

  /* Streaks and the week. */
  const streakBox = h("div", { class: "dn-streaks" });
  const drawStreak = () => {
    const week = (d.week || []).map((w) => (w.day === t.key ? { ...w, ...log } : w));
    streakBox.replaceChildren(
      h("div", { class: "dn-streak" }, icon("flame"), h("b", null, String(d.streaks?.prayers || 0)), h("small", null, "days, all five prayers")),
      h("div", { class: "dn-streak" }, icon("sparkle"), h("b", null, String(d.streaks?.azkar || 0)), h("small", null, "days of azkar")),
      h("a", { class: "dn-streak", href: "/deen/quran", "data-link": "" }, icon("quran"), h("b", null, String(log.ayahs || 0)), h("small", null, `ayahs today · goal ${d.settings.quran.goal}`)),
      week.length ? h("div", { class: "dn-week", "aria-label": "This week" }, week.map((w) => {
        const n = w.excused ? 5 : FIVE.filter((id) => w.prayers?.[id] && w.prayers[id] !== "missed").length;
        return h("span", { class: "dn-day" + (w.day === t.key ? " today" : "") + (w.excused ? " off" : ""), title: `${w.day}: ${w.excused ? "days off" : `${n} of 5`}` },
          h("i", { style: { "--p": `${n * 20}%` } }), h("small", null, new Date(w.day + "T12:00:00Z").toLocaleDateString(undefined, { weekday: "narrow" })));
      })) : null);
  };
  drawStreak();

  const q = d.settings.quran;
  const last = q.last ? SURAHS[q.last.s - 1] : null;
  const tools = h("section", { class: "dn-sec" }, h("div", { class: "db-sec-head" }, h("h3", null, "Everything for your deen")),
    h("div", { class: "dn-tiles" },
      tile(last ? `/deen/quran/${q.last.s}?a=${q.last.a}` : "/deen/quran", "quran", "Qur'an", last ? `Continue ${last.name} ${q.last.a}` : "Read and listen", "gold"),
      tile("/deen/duas", "hands", "Duas", "For study, worry, travel…"),
      tile("/deen/ask", "chat", `Ask ${who}`, "With the evidence"),
      tile("/deen/learn", "mosque", "Learn to pray", "Wudu and salah, step by step"),
      tile("/deen/tasbih", "beads", "Tasbih", "Count your dhikr"),
      tile("/deen/qibla", "kaaba", "Qibla", "Face the Ka'bah"),
      tile("/deen/fasting", "moon", "Fasting", t.hijri.m === 9 ? "Ramadan" : "Sunnah fasts, make-up days"),
      tile("/deen/zakat", "coins", "Zakat", "Work it out"),
      tile("/deen/calendar", "calendar", "Calendar", `${HIJRI_MONTHS[t.hijri.m - 1]} ${t.hijri.y}`),
      tile("/deen/names", "star", "99 Names", "Al-Asma' al-Husna"),
      state.config.features?.islamicBooks !== false ? tile("/islamic", "library", "The Library", "Classic Islamic books") : null,
      tile("/deen/videos", "play", "Videos", "Lectures and lessons"),
      h("a", { class: "dn-tile", href: "https://www.google.com/maps/search/mosque+near+me", target: "_blank", rel: "noopener" }, h("span", { class: "dn-tile-ico" }, icon("compass")), h("b", null, "Mosques near me"), h("small", null, "Opens your map")),
      tile("/deen/settings", "sliders", "Settings", "Place, times, reminders")));

  main.replaceChildren(
    h("h1", { class: "sr-only" }, "My Deen"),
    d.offline ? h("p", { class: "notice info small" }, icon("wifioff"), " You're offline. Times, azkar and duas still work; ticks are saved when you're back.") : null,
    setup, hero, daysOff, special, azkar, notifyCard, reminder, streakBox, tools,
    h("p", { class: "tiny muted center dn-foot" }, `Prayer times: ${d.methods?.find((m) => m.id === d.settings.method)?.name || "Muslim World League"}, worked out on your phone. Your location never leaves the app.`));
}

/** Asks for notification permission and registers this phone (the same as the timetable's study reminders). */
export async function turnOnReminders(d, btn) {
  if (btn) btn.disabled = true;
  try {
    const { enablePush } = await import("../push.js");
    await enablePush(d.pushKey);
    await api.put("/api/deen/settings", { notify: d.settings.notify });
    d.subscribed = 1;
    forgetDeen();
    toast("Reminders are on. You'll hear from me after Fajr, Dhuhr and Asr, in sha' Allah.");
    btn?.closest(".dn-bell")?.remove();
    return true;
  } catch (e) {
    // A phone still holding pieces of the previous version: load the new one fully, then the learner taps again.
    if (e instanceof TypeError && /not a function|not defined/.test(e.message)) {
      toast("Simrah was just updated. Reloading, then tap Turn on again.");
      const { hardRefresh } = await import("../main.js");
      return hardRefresh(state.config?.version);
    }
    toast(e.message);
    if (btn) btn.disabled = false;
    return false;
  }
}

/** The first-visit card: your town (or exact location), your school, and reminders. */
export function setupCard(d, after) {
  const who = state.config.assistantName;
  const placeSel = h("select", { class: "input", "aria-label": "Your town" }, d.places.map((p) => h("option", { value: p.id, selected: p.id === d.settings.place.id }, p.label)));
  const here = h("button", { class: "btn ghost small", type: "button" }, icon("compass"), "Use my exact location");
  let exact = null;
  here.addEventListener("click", async () => {
    here.disabled = true;
    try { exact = await locate(); here.replaceChildren(icon("check"), `Using ${exact.label}`); } catch (e) { toast(e.message); here.disabled = false; }
  });
  const school = h("select", { class: "input", "aria-label": "Your school of law" }, d.madhhabs.map(([k, n]) => h("option", { value: k, selected: k === d.settings.madhhab }, n)));
  const remind = h("input", { type: "checkbox", checked: true });
  const save = h("button", { class: "btn block" }, "Set up My Deen");
  save.addEventListener("click", async () => {
    save.disabled = true;
    try {
      await api.put("/api/deen/settings", { place: exact || placeSel.value, madhhab: school.value, setup: true });
      if (remind.checked && !d.subscribed) await turnOnReminders(d);
      forgetDeen();
      toast("Bismillah. My Deen is ready.");
      after();
    } catch (e) { save.disabled = false; toast(e.message); }
  });
  return h("section", { class: "card dn-setup" },
    h("div", { class: "companion-hello" }, companionFace(52), h("div", { class: "bubble" }, `Assalamu alaikum, ${first()}! I'm here for your deen too: prayer times, your azkar with me every morning, afternoon and evening, the Qur'an and more. Two quick things first.`)),
    h("label", { class: "field" }, h("span", null, "Your town (for prayer times)"), placeSel, here),
    h("label", { class: "field" }, h("span", null, "The school you follow"), school, h("small", { class: "muted" }, `Most people in northern Nigeria follow the Maliki school. ${who} gives its view first when scholars differ.`)),
    h("label", { class: "check-row" }, remind, h("span", null, h("b", null, "Remind me of my azkar"), h("small", { class: "muted", style: { display: "block" } }, "After Fajr, Dhuhr and Asr, with exactly what to recite."))),
    save);
}

/** The phone's location, rounded, with its time zone. */
export function locate() {
  return new Promise((ok, no) => {
    if (!navigator.geolocation) return no(new Error("This phone can't share its location here. Choose your town instead."));
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude, zone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Lagos", label: "My location" }),
      (e) => no(new Error(e.code === 1 ? "Location is blocked for this site. Allow it in your browser settings, or choose your town." : "Your location couldn't be found just now. Choose your town instead.")),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
  });
}

/** Friday, Ramadan, or the next sunnah fast: one card for what matters today. */
function specialCard(d, t, { male, female }) {
  const wd = new Date(Date.UTC(t.day.y, t.day.m - 1, t.day.d)).getUTCDay();
  if (t.hijri.m === 9) {
    const iftarIn = t.times.maghrib - t.nowMin;
    return h("a", { class: "card dn-special ramadan", href: "/deen/fasting", "data-link": "" }, icon("moon"),
      h("div", { class: "grow" }, h("small", null, `Ramadan ${t.hijri.d}`), h("b", null, iftarIn > 0 ? `Iftar at ${t12(d, t.times.maghrib)}, ${countdown(iftarIn)}` : `Suhoor ends at ${t12(d, t.times.fajr)} (Fajr)`),
        h("span", null, female && d.settings.excused?.on ? "On your days off you don't fast; make the days up after Ramadan." : "Tick today's fast, and seek Laylat al-Qadr in the last ten nights.")), icon("next"));
  }
  if (wd === 5 || (wd === 4 && t.nowMin > t.times.maghrib)) {
    return h("a", { class: "card dn-special jumuah", href: "/deen/quran/18", "data-link": "" }, icon("mosque"),
      h("div", { class: "grow" }, h("small", null, wd === 5 ? "Jumu'ah Mubarak" : "Friday begins at Maghrib"),
        h("b", null, male ? "Ghusl, your best clothes, and go early to the masjid" : "Surah al-Kahf, and many blessings on the Prophet ﷺ"),
        h("span", null, male ? "Read Surah al-Kahf, send blessings on the Prophet ﷺ, and make dua in the last hour before Maghrib." : "Jumu'ah isn't obligatory for sisters: pray Dhuhr at home, or Jumu'ah at the masjid if you go. Make dua in the last hour before Maghrib.")), icon("next"));
  }
  const fast = nextSunnahFast(t, d);
  if (!fast) return null;
  return h("a", { class: "card flat dn-special", href: "/deen/fasting", "data-link": "" }, icon("moon"),
    h("div", { class: "grow" }, h("small", null, fast.inDays === 1 ? "Tomorrow" : `In ${fast.inDays} days`), h("b", null, fast.name), h("span", null, fast.note)), icon("next"));
}

/** The next sunnah fast from tomorrow: Monday or Thursday, the white days, or a special day. */
export function nextSunnahFast(t, d) {
  const out = [];
  const base = Date.UTC(t.day.y, t.day.m - 1, t.day.d);
  for (let i = 1; i <= 30; i++) {
    const g = new Date(base + i * 86400000);
    const day = { y: g.getUTCFullYear(), m: g.getUTCMonth() + 1, d: g.getUTCDate() };
    const hj = hijri(day, t.adjust);
    if (hj.m === 9 || (hj.m === 10 && hj.d === 1) || (hj.m === 12 && hj.d >= 10 && hj.d <= 13)) continue; // Ramadan, and the days fasting isn't allowed
    const ev = EVENTS.find((e) => e.fast && e.m === hj.m && e.d === hj.d);
    if (ev) out.push({ inDays: i, name: ev.name, note: ev.note, date: day });
    else if ([13, 14, 15].includes(hj.d)) out.push({ inDays: i, name: `The white days (${hj.d} ${hj.month})`, note: "Fasting the 13th, 14th and 15th of each month is like fasting the whole year (an-Nasa'i 2420).", date: day });
    else if ([1, 4].includes(g.getUTCDay())) out.push({ inDays: i, name: `${g.getUTCDay() === 1 ? "Monday" : "Thursday"} fast`, note: "Deeds are shown to Allah on Mondays and Thursdays, and the Prophet ﷺ liked to be fasting (at-Tirmidhi 747).", date: day });
    if (out.length) break;
  }
  return out[0] || null;
}

/* ---------- settings ---------- */
export async function deenSettings({ main, setTitle }) {
  setTitle("My Deen settings", "/deen");
  main.className = "main deen-main narrow";
  const d = await deenData({ fresh: true });
  const s = d.settings;
  let exact = s.place.id === "here" ? s.place : null;
  const placeSel = h("select", { class: "input" }, exact ? h("option", { value: "here", selected: true }, "My exact location") : null, d.places.map((p) => h("option", { value: p.id, selected: p.id === s.place.id }, p.label)));
  const here = h("button", { class: "btn ghost small", type: "button" }, icon("compass"), "Use my exact location");
  here.addEventListener("click", async () => {
    here.disabled = true;
    try {
      exact = await locate();
      if (![...placeSel.options].some((o) => o.value === "here")) placeSel.prepend(h("option", { value: "here" }, "My exact location"));
      placeSel.value = "here";
      toast("Got it. Save to use your exact location.");
    } catch (e) { toast(e.message); } finally { here.disabled = false; }
  });
  const method = h("select", { class: "input" }, d.methods.map((m) => h("option", { value: m.id, selected: m.id === s.method }, m.name)));
  const asr = h("select", { class: "input" }, h("option", { value: "standard", selected: s.asr !== "hanafi" }, "Earlier (Maliki, Shafi'i, Hanbali)"), h("option", { value: "hanafi", selected: s.asr === "hanafi" }, "Later (Hanafi)"));
  const school = h("select", { class: "input" }, d.madhhabs.map(([k, n]) => h("option", { value: k, selected: k === s.madhhab }, n)));
  const adj = Object.fromEntries(PRAYERS.map((p) => [p.id, h("input", { class: "input", type: "number", min: -30, max: 30, value: s.adjust?.[p.id] || 0, "aria-label": `${p.name} minutes` })]));
  const hijriAdj = h("select", { class: "input" }, h("option", { value: "", selected: s.hijriAdjust == null }, "Follow the app (set by the administrator)"), [-2, -1, 0, 1, 2].map((n) => h("option", { value: n, selected: s.hijriAdjust === n }, n === 0 ? "No change" : `${n > 0 ? "+" : ""}${n} day${Math.abs(n) > 1 ? "s" : ""}`)));
  const goal = h("input", { class: "input", type: "number", min: 1, max: 600, value: s.quran.goal });
  const h24 = h("input", { type: "checkbox", checked: s.h24 });
  const toggles = Object.fromEntries(["prayers", "missed", "morning", "afternoon", "evening", "night", "kahf", "ramadan"].map((k) => [k, h("input", { type: "checkbox", checked: s.notify[k] !== false && !!(s.notify[k] ?? true) })]));
  const label = { morning: "Morning azkar (after Fajr)", afternoon: "Afternoon azkar (after Dhuhr)", evening: "Evening azkar (after Asr)", night: "Before sleep (after Isha)", prayers: "Prayer alarm at each prayer time (stays on screen until you tap it)", missed: "Ask me if I missed a prayer when its time ends (only if I tick my prayers)", kahf: "Surah al-Kahf on Friday, until I've read it", ramadan: "Ramadan: suhoor, iftar and the last ten nights" };
  const save = h("button", { class: "btn big block" }, "Save");
  save.addEventListener("click", async () => {
    save.disabled = true;
    try {
      await api.put("/api/deen/settings", {
        place: placeSel.value === "here" && exact ? exact : placeSel.value, method: method.value, asr: asr.value, madhhab: school.value,
        adjust: Object.fromEntries(Object.entries(adj).map(([k, el]) => [k, Number(el.value) || 0])), hijriAdjust: hijriAdj.value === "" ? null : Number(hijriAdj.value),
        quranGoal: Number(goal.value) || 20, h24: h24.checked, notify: Object.fromEntries(Object.entries(toggles).map(([k, el]) => [k, el.checked])), setup: true,
      });
      forgetDeen();
      toast("Saved");
      go("/deen");
    } catch (e) { save.disabled = false; toast(e.message); }
  });
  main.replaceChildren(
    deenHead("Settings", "Your place, how times are worked out, and your reminders.", "sliders"),
    h("section", { class: "card stack" }, h("h3", null, "Prayer times"),
      h("label", { class: "field" }, h("span", null, "Town"), placeSel, here),
      h("label", { class: "field" }, h("span", null, "Calculation method"), method, h("small", { class: "muted" }, "Muslim World League suits most of Nigeria. If your mosque's times differ by a few minutes, set the minutes below.")),
      h("label", { class: "field" }, h("span", null, "Asr time"), asr),
      h("div", { class: "field" }, h("span", null, "Move a time by a few minutes"), h("div", { class: "dn-adjust" }, PRAYERS.map((p) => h("label", null, h("small", null, p.name), adj[p.id])))),
      h("label", { class: "check-row" }, h24, h("span", null, "24-hour times"))),
    h("section", { class: "card stack" }, h("h3", null, "Reminders"),
      d.subscribed ? h("p", { class: "small muted" }, `On for ${plural(d.subscribed, "device")}.`) : h("button", { class: "btn soft", type: "button", onclick: (e) => turnOnReminders(d, e.target) }, icon("bell"), "Turn on notifications on this phone"),
      Object.entries(toggles).map(([k, el]) => h("label", { class: "check-row" }, el, h("span", null, label[k]))),
      d.subscribed ? h("button", { class: "btn ghost small", type: "button", onclick: async () => { try { await api.post("/api/deen/test-notify", { kind: "morning" }); toast("Sent. Check your notifications."); } catch (e) { toast(e.message); } } }, "Send me a test") : null),
    // v1.30 the sounds of the alarms (the calendar options were removed).
    h("section", { class: "card stack" }, h("h3", null, "Alarm sounds"),
      h("div", { class: "dn-snds" }, ...["prayer", "azkar"].map((use) => {
        const b = h("button", { class: "dn-snd", type: "button" }, icon(use === "prayer" ? "mosque" : "sparkle"), h("span", { class: "grow" }, h("small", null, use === "prayer" ? "Prayer sound" : "Azkar sound"), h("b", null, soundById(s.sounds?.[use])?.name || "Choose")), icon("next"));
        b.addEventListener("click", async () => { const { pickSound } = await import("../deen/soundPicker.js"); if (await pickSound(d, use)) { forgetDeen(); b.querySelector("b").textContent = soundById(d.settings.sounds[use])?.name || ""; } });
        return b;
      })),
      h("label", { class: "check-row" }, h("input", { type: "checkbox", checked: !s.hideAlarms, onchange: async (e) => { try { await api.put("/api/deen/settings", { hideAlarms: !e.target.checked }); forgetDeen(); } catch (err) { toast(err.message); } } }), h("span", null, "Show the prayer alarms card on the first page of My Deen"))),
    // v1.28 My Deen with no connection: the Qur'an text, the azkar recitations and chosen surahs are saved from My data.
    h("a", { class: "card row-link", href: "/data", "data-link": "" }, h("span", { class: "tt-ico" }, icon("wifioff")),
      h("span", { class: "grow" }, h("b", null, "Use My Deen with no connection"), h("small", null, "Save the whole Qur'an, the azkar recitations and the surahs you listen to")), icon("next")),
    h("section", { class: "card stack" }, h("h3", null, "You"),
      h("label", { class: "field" }, h("span", null, "The school you follow"), school),
      h("label", { class: "field" }, h("span", null, "Hijri date"), hijriAdj, h("small", { class: "muted" }, "Nigeria follows the moon sighted by the Sultan of Sokoto, which can be a day different from Saudi Arabia.")),
      h("label", { class: "field" }, h("span", null, "Qur'an goal (ayahs a day)"), goal, h("small", { class: "muted" }, "About 20 ayahs is a page; 6,236 ayahs finish the Qur'an (a khatm)."))),
    save);
}

/* ---------- calendar ---------- */
export async function deenCalendar({ main, setTitle }) {
  setTitle("Islamic calendar", "/deen");
  main.className = "main deen-main narrow";
  const d = await deenData();
  const t = now(d);
  const list = EVENTS.map((e) => ({ ...e, at: nextHijriDay(e.m, e.d, t.day, t.adjust) })).filter((e) => e.at).sort((a, b) => a.at.inDays - b.at.inDays);
  // This Hijri month as a grid, starting from its first day.
  const start = new Date(Date.UTC(t.day.y, t.day.m - 1, t.day.d) - (t.hijri.d - 1) * 86400000);
  const cells = [];
  for (let i = 0; i < 30; i++) {
    const g = new Date(start.getTime() + i * 86400000);
    const day = { y: g.getUTCFullYear(), m: g.getUTCMonth() + 1, d: g.getUTCDate() };
    const hj = hijri(day, t.adjust);
    if (hj.m !== t.hijri.m) break;
    cells.push(h("div", { class: "dn-cal-day" + (i === t.hijri.d - 1 ? " today" : "") + ([13, 14, 15].includes(hj.d) ? " white" : "") + (g.getUTCDay() === 5 ? " fri" : "") }, h("b", null, String(hj.d)), h("small", null, `${g.getUTCDate()} ${g.toLocaleDateString(undefined, { month: "short", timeZone: "UTC" })}`)));
  }
  const lead = (start.getUTCDay() + 6) % 7; // Monday first
  main.replaceChildren(
    deenHead(`${t.hijri.month} ${t.hijri.y}`, `Today is ${t.hijri.text}.`, "calendar"),
    h("section", { class: "card" },
      h("div", { class: "dn-cal" }, ["M", "T", "W", "T", "F", "S", "S"].map((x) => h("small", { class: "dn-cal-w" }, x)), Array.from({ length: lead }, () => h("span")), cells),
      h("p", { class: "tiny muted" }, "Gold: the white days (13–15), good for fasting. Fridays are marked.")),
    h("section", { class: "dn-sec" }, h("div", { class: "db-sec-head" }, h("h3", null, "Coming up")),
      h("div", { class: "stack" }, list.map((e) => h("div", { class: "card flat dn-event" },
        h("span", { class: "dn-event-d" }, h("b", null, String(e.d)), h("small", null, HIJRI_MONTHS[e.m - 1].split(" ")[0])),
        h("div", { class: "grow" }, h("b", null, e.name), h("small", { class: "muted", style: { display: "block" } }, `${new Date(Date.UTC(e.at.y, e.at.m - 1, e.at.d)).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })} · ${e.at.inDays === 0 ? "today" : `in ${plural(e.at.inDays, "day")}`}`), h("small", null, e.note)))))),
    h("p", { class: "tiny muted" }, "Dates follow the Umm al-Qura calendar, moved by the setting in My Deen → Settings. The start of Ramadan and the Eids depend on the moon being sighted, as announced by the Sultan of Sokoto."));
}

/* ---------- fasting ---------- */
export async function deenFasting({ main, setTitle }) {
  setTitle("Fasting", "/deen");
  main.className = "main deen-main narrow";
  const d = await deenData({ fresh: true });
  const t = now(d);
  const log = d.today || {};
  const female = isFemale(d);
  const ramadan = t.hijri.m === 9;
  const qada = { ...d.settings.qada };
  const owedEl = h("b", { class: "dn-qada-n" });
  const drawQada = () => { owedEl.textContent = String(Math.max(0, qada.owed - qada.made)); };
  drawQada();
  const step = (k, n) => async () => {
    qada[k] = Math.max(0, qada[k] + n);
    drawQada();
    try { await api.put("/api/deen/settings", { qada }); forgetDeen(); } catch (e) { toast(e.message); }
  };
  const kinds = ramadan ? [["ramadan", "Fasting Ramadan today"]] : [["sunnah", "A sunnah fast"], ["qada", "Making up a Ramadan day"], ["nafl", "A voluntary fast"]];
  const fastBtns = h("div", { class: "stack" }, kinds.map(([k, label]) => h("button", { class: "btn soft block" + (log.fast === k ? " on" : ""), type: "button", onclick: async (e) => {
    const on = log.fast !== k;
    log.fast = on ? k : undefined;
    for (const b of fastBtns.querySelectorAll("button")) b.classList.remove("on");
    if (on) e.currentTarget.classList.add("on");
    await logDay(t.key, { fast: on ? k : null }).catch((err) => toast(err.message));
    if (on && k === "qada") { qada.made += 1; drawQada(); api.put("/api/deen/settings", { qada }).catch(() => {}); }
    toast(on ? "May Allah accept it from you." : "Cleared");
  } }, icon(log.fast === k ? "check" : "moon"), label)));
  const fast = nextSunnahFast(t, d);
  main.replaceChildren(
    deenHead(ramadan ? `Ramadan ${t.hijri.d}` : "Fasting", ramadan ? "Ramadan Kareem." : "Sunnah fasts, and the days of Ramadan you owe.", "moon"),
    h("section", { class: "card dn-fast-times" },
      h("div", null, h("small", null, "Suhoor ends (Fajr)"), h("b", null, t12(d, t.times.fajr))),
      h("div", null, h("small", null, "Iftar (Maghrib)"), h("b", null, t12(d, t.times.maghrib))),
      h("p", { class: "tiny muted" }, "Stop eating at the Fajr time. Break your fast at Maghrib with dates or water, and say the iftar dua (Duas → Forgiveness)."),
    ),
    female && d.settings.excused?.on ? h("p", { class: "notice info small" }, icon("heart"), " You're on your days off: you don't fast now. Add each Ramadan day you miss below and make it up later.") : h("section", { class: "card stack" }, h("h3", null, "Today"), fastBtns),
    h("section", { class: "card stack" }, h("h3", null, "Ramadan days to make up (qada)"),
      h("div", { class: "dn-qada" }, owedEl, h("span", { class: "grow" }, "days still to make up")),
      h("div", { class: "row wrap" }, h("button", { class: "btn soft small", type: "button", onclick: step("owed", 1) }, icon("plus"), "I missed a day"), h("button", { class: "btn soft small", type: "button", onclick: step("made", 1) }, icon("check"), "I made one up"), h("button", { class: "btn ghost small", type: "button", onclick: step("owed", -1) }, icon("minus"), "Undo")),
      h("p", { class: "tiny muted" }, female ? "Days missed for your period or after childbirth are made up before the next Ramadan. Make-up days can be any day except the Eids." : "Days missed for travel or sickness are made up before the next Ramadan.")),
    fast ? h("section", { class: "card flat dn-special" }, icon("moon"), h("div", { class: "grow" }, h("small", null, fast.inDays === 1 ? "Tomorrow" : `In ${fast.inDays} days`), h("b", null, fast.name), h("span", null, fast.note))) : null,
    h("section", { class: "card stack" }, h("h3", null, "Sunnah fasts"),
      h("ul", { class: "tick-list" },
        h("li", null, "Mondays and Thursdays."), h("li", null, "The white days: the 13th, 14th and 15th of every Hijri month."),
        h("li", null, "Six days of Shawwal after Eid al-Fitr."), h("li", null, "The Day of 'Arafah (9 Dhul-Hijjah)."), h("li", null, "'Ashura (10 Muharram), with the 9th."),
        h("li", null, "Never on the two Eids or the three days after Eid al-Adha."))));
}

/* ---------- learning to pray ---------- */
export async function deenLearn({ main, setTitle }) {
  setTitle("Learn to pray", "/deen");
  main.className = "main deen-main narrow";
  const d = await deenData().catch(() => ({ gender: state.user?.profile?.gender }));
  const g = isFemale(d) ? "female" : isMale(d) ? "male" : "";
  const who = state.config.assistantName;
  const step = (s, i) => h("li", { class: "card flat dn-step" }, h("span", { class: "dn-step-n" }, String(i + 1)),
    h("div", { class: "grow" }, h("b", null, s.t), s.d ? h("p", null, s.d) : null, s.ar ? recitation(s) : null, s.note ? h("p", { class: "small muted dn-note" }, icon("bulb"), " ", s.note) : null));
  main.replaceChildren(
    deenHead("Learn to pray", "Wudu and salah, step by step, with what to say.", "mosque"),
    h("details", { class: "card dn-fold", open: true }, h("summary", null, icon("drop"), " Wudu (ablution)"), h("ol", { class: "dn-steps" }, WUDU.map(step))),
    h("details", { class: "card dn-fold" }, h("summary", null, icon("mosque"), " Salah, step by step"), h("ol", { class: "dn-steps" }, SALAH.map(step))),
    h("section", { class: "card" }, h("h3", null, "How many rak'ahs"),
      h("div", { class: "dn-rakah" }, RAKAHS.map((r) => h("div", null, h("b", null, r.name), h("span", { class: "dn-rakah-n" }, String(r.fard)), h("small", null, `Sunnah: ${r.sunnah}`), h("small", null, r.loud))))),
    g ? h("section", { class: "card stack" }, h("h3", null, g === "female" ? "For sisters" : "For brothers"), FOR[g].map((x) => h("div", null, h("b", null, x.t), h("p", { class: "small" }, x.d)))) : null,
    h("a", { class: "card flat tt-link", href: "/deen/ask", "data-link": "" }, h("span", { class: "tt-ico" }, icon("chat")), h("span", null, h("b", null, `Ask ${who}`), h("small", { class: "muted", style: { display: "block" } }, "Not sure about something in your prayer? Ask, and get the evidence.")), icon("next")));
}

/* ---------- the 99 Names ---------- */
export async function deenNames({ main, setTitle }) {
  setTitle("The 99 Names of Allah", "/deen");
  main.className = "main deen-main";
  const dayNo = Math.floor(Date.now() / 86400000);
  const today = NAMES[dayNo % 99];
  const d = await deenData().catch(() => null);
  const grid = h("div", { class: "dn-names" }, NAMES.map((n) => h("button", { class: "dn-name", type: "button", onclick: (e) => {
    const on = e.currentTarget.classList.toggle("open");
    // v1.24: the administrator's recording when there is one (Hausa if there's no Arabic).
    const rec = audioUrl(d?.audio, `name:${n.n}`, "ar") || audioUrl(d?.audio, `name:${n.n}`, "ha");
    if (!on) return;
    const meaning = () => say(`${n.tr}. ${n.en}.`);
    if (rec) playUrl(rec, { onError: meaning });
    else if (canSayArabic(d?.arabicVoice)) playArabic(n.ar, { server: d?.arabicVoice, onEnd: () => say(n.en).catch(() => {}), onError: meaning });
    else meaning();
  } }, h("small", null, String(n.n)), h("b", { dir: "rtl", lang: "ar" }, n.ar), h("span", null, n.tr), h("em", null, n.en))));
  main.replaceChildren(
    deenHead("Al-Asma' al-Husna", "\"Allah has ninety-nine names; whoever learns them by heart will enter Paradise\" (al-Bukhari 2736).", "star"),
    h("section", { class: "card dn-name-day" }, h("small", null, "Name of the day"), h("b", { dir: "rtl", lang: "ar" }, today.ar), h("span", null, `${today.tr}: ${today.en}`),
      h("p", { class: "small muted" }, `Call on Allah by this name in your dua today: "Ya ${today.tr.replace(/^(Al|Ar|As|An|Ash|At|Az|Ad|Adh)-/, "")}…"`)),
    h("p", { class: "small muted" }, "Tap a name to see its meaning and hear it."),
    grid);
}

/** Today's times for the Dashboard card, from the settings saved on this phone (no request needed). */
export function dashboardDeen() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(CACHE_KEY) || "null"); } catch { /* none */ }
  if (!saved?.settings?.place) return null;
  const t = now(saved);
  return { t, d: saved, session: sessionNow(t) };
}
export const countdownText = countdown;
