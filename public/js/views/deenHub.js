import { api } from "../api.js";
import { go, state } from "../main.js";
import { companionFace, h, icon, sheet, toast } from "../ui.js";
import { stop as stopVoice } from "../voice.js";
import { FIVE, HIJRI_MONTHS, PRAYERS, countdown } from "../deen/prayer.js";
import { SESSIONS, SESSION_ORDER } from "../deen/azkar.js";
import { SURAHS } from "../deen/quran.js";
import { shareHadithPicture } from "../deen/shareCard.js";
import { weekStrip } from "../deen/weekStrip.js";
import { prayerSyncCard } from "../deen/prayerSync.js";
import { audioUrl, playUrl, stopAll } from "../deen/audio.js";
import { canSayArabic, playArabic } from "../deen/arabicVoice.js";
import { deenData, first, flushQueue, forgetDeen, isFemale, isMale, logDay, nextSunnahFast, now, sessionNow, setupCard, t12 } from "./deen.js";

/*
 * v1.24 the My Deen hub, redesigned. A sky that follows the day (dawn, day, dusk, night) with the sun's path and the
 * five prayers on it; what matters right now (Surah al-Kahf on Friday, Ramadan, days off); then four tabs:
 *   Today     the azkar of the moment, the daily hadith with Simrah's note, the next sunnah fast, streaks
 *   Learn     Deen Academy (fiqh and Shari'a, with levels), Ask Simrah, learning to pray, the Names, the hadith
 *   Together  Nikah for a couple and Usrah for the family
 *   Tools     the Qur'an, Ramadan, tasbih, qibla, Zakat, the calendar and settings
 * v1.30: three tabs. The sky, the prayer times and the alarms are on Today only. Learn and Together became one
 * Deen Academy (views/deenCampus.js), entered by enrolling; the tools are grouped by what a learner needs.
 */
const NS = "http://www.w3.org/2000/svg";
const svg = (tag, attrs = {}, ...kids) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v); for (const c of kids.flat()) if (c) el.append(c); return el; };
const tabPref = { get: () => { try { return localStorage.getItem("deen-tab") || "today"; } catch { return "today"; } }, set: (v) => { try { localStorage.setItem("deen-tab", v); } catch { /* private */ } } };
const ARABIC_DIGITS = (n) => String(n).replace(/\d/g, (x) => "٠١٢٣٤٥٦٧٨٩"[x]);

/** dawn, day, dusk or night, from today's times. */
export function phaseOf(t) {
  const m = t.nowMin, x = t.times;
  if (m < x.fajr || m >= x.isha + 20) return "night";
  if (m < x.sunrise + 40) return "dawn";
  if (m < x.asr + 60) return "day";
  if (m < x.maghrib + 25) return "dusk";
  return "night";
}

/** The sun's path from sunrise to sunset, with Dhuhr and Asr on it and the sun (or moon) where it is now. */
function skyArc(t, d) {
  // v2.26 compact: a low, wide arc that never grows past a slim band (see .dn-arc in v224.css).
  const W = 360, H = 82, cx = 180, base = 60, rx = 150, ry = 44;
  const at = (min) => {
    const f = Math.max(0, Math.min(1, (min - t.times.sunrise) / (t.times.maghrib - t.times.sunrise)));
    const a = Math.PI * (1 - f);
    return [cx + rx * Math.cos(a), base - ry * Math.sin(a)];
  };
  const day = t.nowMin >= t.times.sunrise && t.nowMin <= t.times.maghrib;
  const [sx, sy] = day ? at(t.nowMin) : [t.nowMin < t.times.sunrise ? 44 : 316, 22];
  const dot = (id, label) => {
    const [x, y] = id === "fajr" ? [cx - rx + 4, base + 9] : id === "isha" ? [cx + rx - 4, base + 9] : at(t.times[id]);
    const done = d.today?.prayers?.[id] && d.today.prayers[id] !== "missed";
    return svg("g", { class: `arc-dot${t.next.id === id ? " next" : ""}${done ? " done" : ""}` },
      svg("circle", { cx: x, cy: y, r: t.next.id === id ? 4.6 : 3.2 }),
      svg("text", { x: id === "maghrib" ? x - 8 : x, y: id === "fajr" || id === "isha" ? y + 12 : y - 8, "text-anchor": id === "maghrib" ? "end" : "middle" }, label));
  };
  const travelled = day ? `M ${cx - rx} ${base} A ${rx} ${ry} 0 0 1 ${sx.toFixed(1)} ${sy.toFixed(1)}` : null;
  return svg("svg", { class: "dn-arc", viewBox: `0 0 ${W} ${H + 14}`, role: "img", "aria-label": day ? "The sun's path today, with where it is now" : "Night" },
    svg("line", { x1: 8, x2: W - 8, y1: base, y2: base, class: "arc-horizon" }),
    svg("path", { d: `M ${cx - rx} ${base} A ${rx} ${ry} 0 0 1 ${cx + rx} ${base}`, class: "arc-path" }),
    travelled ? svg("path", { d: travelled, class: "arc-done" }) : null,
    ["fajr", "dhuhr", "asr", "maghrib", "isha"].map((id) => dot(id, PRAYERS.find((p) => p.id === id).name)),
    day ? svg("g", { class: "arc-sun" }, svg("circle", { cx: sx.toFixed(1), cy: sy.toFixed(1), r: 10, class: "glow" }), svg("circle", { cx: sx.toFixed(1), cy: sy.toFixed(1), r: 5.5 }))
      : svg("path", { class: "arc-moon", d: `M ${sx + 4} ${sy - 7} a 8 8 0 1 0 5 13 a 6.5 6.5 0 1 1 -5 -13 z` }));
}

export async function deenHub({ main, setTitle, onCleanup, query }) {
  setTitle("My Deen", "/");
  main.className = "main deen-main dn2";
  main.replaceChildren(h("div", { class: "skeleton", style: { height: "300px", borderRadius: "28px" } }));
  flushQueue();
  const d = await deenData({ fresh: true });
  const who = state.config.assistantName;
  let t = now(d);
  const log = d.today || {};
  const female = isFemale(d);
  const male = isMale(d);
  const excused = female && d.settings.excused?.on;
  onCleanup(() => { stopVoice(); stopAll(); });

  /* ---------- the sky ---------- */
  const sky = h("section", { class: "dn-sky" });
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
    log.prayers = { ...(log.prayers || {}) };
    if (v) log.prayers[p.id] = v; else delete log.prayers[p.id];
    drawSky();
    drawStreak();
    const r = await logDay(t.key, { prayers: { [p.id]: v || null } }).catch((e) => toast(e.message));
    if (r?.log && FIVE.every((id) => r.log.prayers?.[id] && r.log.prayers[id] !== "missed")) toast(`All five today. Alhamdulillah, ${first()}!`);
  };
  const drawSky = () => {
    t = now(d);
    sky.dataset.phase = phaseOf(t);
    const p = PRAYERS.find((x) => x.id === t.next.id);
    sky.replaceChildren(
      h("div", { class: "dn-sky-top" },
        h("div", null,
          h("p", { class: "dn-sky-ar", dir: "rtl", lang: "ar" }, `${ARABIC_DIGITS(t.hijri.d)} ${t.hijri.monthAr} ${ARABIC_DIGITS(t.hijri.y)}`),
          h("p", { class: "dn-greg" }, `${t.hijri.d} ${t.hijri.month} · ${new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}`)),
        h("a", { class: "dn-place", href: "/deen/settings", "data-link": "" }, icon("compass"), h("span", null, d.settings.place.label))),
      skyArc(t, d),
      h("div", { class: "dn-next" },
        h("small", null, "Next prayer"),
        h("div", null, h("b", { class: "dn-next-name" }, p.name), h("span", { class: "dn-next-ar", dir: "rtl", lang: "ar" }, p.ar), h("span", { class: "dn-next-at" }, t12(d, t.next.at))),
        h("span", { class: "dn-next-in" }, countdown(t.next.inMin))),
      h("div", { class: "dn-times", role: "list" }, PRAYERS.map((x) => {
        const mark = log.prayers?.[x.id];
        const due = !x.notPrayer && t.times[x.id] <= t.nowMin;
        const el = h(x.notPrayer ? "div" : "button", {
          class: `dn-time${t.next.id === x.id ? " next" : ""}${t.current === x.id ? " now" : ""}${mark ? ` m-${mark}` : ""}${x.notPrayer ? " rise" : ""}`, role: "listitem",
          type: x.notPrayer ? null : "button", "aria-label": x.notPrayer ? null : `${x.name} ${t12(d, t.times[x.id])}${mark ? `, ${MARKS[mark].label}` : due ? ", tap to tick it off" : ""}`,
        }, h("small", null, x.name), h("b", null, t12(d, t.times[x.id]).replace(/ (am|pm)$/, "")), h("i", { class: "dn-tick" }, mark ? icon(mark === "missed" ? "x" : "check") : x.notPrayer ? icon("sun") : null));
        if (!x.notPrayer) el.addEventListener("click", () => markPrayer(x, due));
        return el;
      })),
      h("p", { class: "dn-hint" }, excused ? "Days off: prayers are paused and your streak waits for you." : "Tap a prayer once you've prayed it."));
  };
  const timer = setInterval(drawSky, 30_000);
  onCleanup(() => clearInterval(timer));
  drawSky();

  /* ---------- what matters right now ---------- */
  const setup = d.settings.setup ? null : setupCard(d, () => go("/deen", { replace: true }));
  const kahf = kahfCard(d);
  const ramadan = ramadanCard(d, t);
  const daysOff = female ? h("div", { class: "card flat dn-off" + (excused ? " on" : "") },
    h("span", { class: "dn-off-ico" }, icon("heart")),
    h("div", { class: "grow" }, h("b", null, excused ? "Days off" : "On your days off?"),
      h("small", null, excused ? "No prayer and no fasting for now, and no make-up prayers later. Dhikr, du'a and listening to the Qur'an still count." : "Switch this on during your period or after childbirth. Your prayer streak waits, and prayer reminders pause.")),
    h("button", { class: "btn small " + (excused ? "" : "soft"), type: "button", onclick: async (e) => {
      e.target.disabled = true;
      try {
        await api.put("/api/deen/settings", { excused: !excused });
        await logDay(t.key, { excused: !excused });
        forgetDeen();
        go("/deen", { replace: true });
      } catch (err) { toast(err.message); e.target.disabled = false; }
    } }, excused ? "I'm back" : "Switch on")) : null;

  /* ---------- the tabs ---------- */
  // v2.24 the Islamic Library is a place of its own on the home page.
  const TABS = [["today", "Today", "sun"], ["library", "Library", "library"], ["school", "Academy", "cap"], ["tools", "Tools", "compass"]];
  const asked = { learn: "school", together: "school" }[query?.get("tab")] || query?.get("tab");
  let tab = TABS.some(([id]) => id === asked) ? asked : ({ learn: "school", together: "school" }[tabPref.get()] || tabPref.get());
  if (!TABS.some(([id]) => id === tab)) tab = "today";
  const pane = h("div", { class: "dn-pane", role: "tabpanel" });
  const tabBar = h("div", { class: "dn-tabs", role: "tablist", "aria-label": "My Deen" });
  const streakBox = h("div", { class: "dn-streaks" });
  const drawStreak = () => {
    const week = (d.week || []).map((w) => (w.day === t.key ? { ...w, ...log } : w));
    streakBox.replaceChildren(
      h("div", { class: "dn-streak" }, icon("flame"), h("b", null, String(d.streaks?.prayers || 0)), h("small", null, "days, all five prayers")),
      h("div", { class: "dn-streak" }, icon("sparkle"), h("b", null, String(d.streaks?.azkar || 0)), h("small", null, "days of azkar")),
      h("a", { class: "dn-streak", href: "/deen/quran", "data-link": "" }, icon("quran"), h("b", null, String(log.ayahs || 0)), h("small", null, `ayahs today · goal ${d.settings.quran.goal}`)),
      weekStrip(week, t.key));
  };
  const panes = {
    today: () => todayPane(d, t, log, { drawStreak, streakBox }),
    school: () => {
      const box = h("div", { class: "dn-stack" }, h("div", { class: "skeleton", style: { height: "160px", borderRadius: "22px" } }));
      import("./deenCampus.js").then((m) => box.replaceChildren(m.campus(d))).catch(() => box.replaceChildren(h("p", { class: "notice info small" }, "Deen Academy couldn't open. Check your connection.")));
      return box;
    },
    tools: () => toolsPane(d, t),
    library: () => libraryPane(),
  };
  // v1.30 the sky, the alarms and what matters today belong to Today only.
  const enrolNote = d.school && !d.school.enrol && !d.offline ? h("a", { class: "dn-enrol-note", href: "/deen/school/enrol", "data-link": "" },
    h("span", { class: "dn-student-seal" }, icon("cap")), h("div", { class: "grow" }, h("small", null, "New · Deen Academy"), h("b", null, "Enrol to keep learning"),
      h("span", null, "Learn on your own, as a couple and as a family, in one place. Your progress is kept.")), icon("next")) : null;
  const foot = h("p", { class: "tiny muted center dn-foot" }, `Prayer times: ${d.methods?.find((m) => m.id === d.settings.method)?.name || "Muslim World League"}, worked out on your phone. Your location never leaves the app.`);
  const todayOnly = [setup, enrolNote, sky, portals(d), prayerSyncCard(d), kahf, ramadan, daysOff].filter(Boolean);
  const show = (id) => {
    tab = id;
    tabPref.set(id);
    for (const b of tabBar.children) { const on = b.dataset.tab === id; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; }
    for (const el of [...todayOnly, foot]) el.hidden = id !== "today";
    pane.replaceChildren(panes[id]());
    history.replaceState(history.state, "", id === "today" ? "/deen" : `/deen?tab=${id}`);
  };
  for (const [id, label, ic] of TABS) tabBar.append(h("button", { class: "dn-tab", role: "tab", type: "button", "data-tab": id, onclick: () => show(id) }, icon(ic), h("span", null, label)));
  tabBar.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const i = TABS.findIndex(([id]) => id === tab);
    const j = (i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length;
    show(TABS[j][0]);
    tabBar.children[j].focus();
  });

  if (!document.getElementById("v224-style")) document.head.append(h("link", { id: "v224-style", rel: "stylesheet", href: "/css/v224.css?v=2.24.0" }));
  const hr = new Date().getHours();
  const head = h("header", { class: "dn3-head" },
    // v2.26 the Qur'an opens from the floating button at the bottom of every Deen page (main.js), not from here.
    // v2.26 just the salam and the Islamic date (no greeting or name).
    h("div", { class: "dn3-greet" }, h("p", { class: "dn3-salam big", dir: "rtl", lang: "ar" }, "السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللهِ"), h("p", { class: "dn3-hijri" }, h("span", { class: "dn3-orn", "aria-hidden": "true" }, "۞"), `${t.hijri.d} ${t.hijri.month} ${t.hijri.y} AH`, h("span", { class: "dn3-orn", "aria-hidden": "true" }, "۞"))));
  void hr; void first;
  main.classList.add("dn3");
  main.replaceChildren(
    h("h1", { class: "sr-only" }, "My Deen"),
    head,
    d.offline ? h("p", { class: "notice info small" }, icon("wifioff"), " You're offline. Times, azkar and duas still work; ticks are saved when you're back.") : null,
    tabBar, ...todayOnly, pane, foot);
  show(tab);
}

/* ---------- v2.24 the doors of My Deen ---------- */
function portals(d) {
  const q = d.settings.quran, last = q?.last ? SURAHS[q.last.s - 1] : null;
  const door = (href, ic, title, sub, tone) => h("a", { class: `dn3-door tone-${tone}`, href, "data-link": "" }, h("span", { class: "dn3-door-ic" }, icon(ic)), h("b", null, title), h("small", null, sub));
  return h("nav", { class: "dn3-doors", "aria-label": "My Deen" },
    door(last ? `/deen/quran/${q.last.s}?a=${q.last.a}` : "/deen/quran", "quran", "The Qur'an", last ? `Continue ${last.name}` : "100+ reciters, tafsir", "gold"),
    door("/deen/library", "library", "Islamic Library", "Books by subject, tafsir, videos", "emerald"),
    door("/deen/books", "scroll", "Hadith Collections", "Bukhari, Muslim, the Sunan…", "teal"),
    door("/deen/school", "cap", "Deen Academy", "Lessons and certificates", "blue"),
    door("/deen/duas", "hands", "Duas & azkar", "For every part of the day", "violet"),
    door("/deen/videos", "play", "Islamic videos", "Lectures by subject", "rose"),
    door("/deen/ask", "chat", "Ask about Islam", "Answers with evidence", "emerald"),
    door("/deen/qibla", "kaaba", "Qibla", "Face the Ka'bah", "gold"));
}

/* ---------- v2.24 the Library tab ---------- */
function libraryPane() {
  const box = h("div", { class: "dn-stack" }, h("div", { class: "skeleton", style: { height: "220px", borderRadius: "22px" } }));
  Promise.all([import("./deenLibrary.js"), api.get("/api/deen/library")]).then(([m, lib]) => {
    box.replaceChildren(
      h("a", { class: "dn3-lib-hero", href: "/deen/library", "data-link": "" }, h("p", { class: "lb-hero-ar", dir: "rtl", lang: "ar" }, "المكتبة الإسلامية"), h("b", null, "The Islamic Library"), h("small", null, `${lib.stats.books} books · ${lib.stats.hadith.toLocaleString()} hadith · ${lib.stats.videos} videos`), h("span", { class: "dn3-lib-go" }, "Open the library", icon("next"))),
      ...lib.shelves.slice(0, 4).map((s) => h("section", { class: "lb-shelf compact" }, h("div", { class: "lb-shelf-h" }, h("span", { class: `lb-shelf-ic tone-${s.tone}` }, icon(s.ic || "book")), h("div", { class: "grow" }, h("h2", null, s.title)), h("a", { class: "lb-more", href: `/deen/library/${s.id}`, "data-link": "" }, "All", icon("next"))),
        h("div", { class: "lb-row" }, s.books.slice(0, 8).map((b) => m.bookCover(b, s.tone))))),
      h("a", { class: "btn soft block", href: "/deen/library", "data-link": "" }, icon("library"), "Every shelf"));
  }).catch(() => box.replaceChildren(h("p", { class: "notice info small" }, "The library couldn't open. Check your connection.")));
  return box;
}

/* ---------- Friday: Surah al-Kahf ---------- */
const markKahf = (day) => { try { localStorage.setItem("kahf-done", day); } catch { /* private */ } };
function kahfCard(d) {
  const k = d.kahf;
  if (!k || (!k.friday && !k.thursdayNight)) return null;
  if (k.done) markKahf(k.day);
  if (k.done) return h("div", { class: "card flat dn-kahf done" }, h("span", { class: "dn-off-ico" }, icon("check")), h("div", { class: "grow" }, h("b", null, "Surah al-Kahf recited"), h("small", null, "A light between the two Fridays, in sha' Allah. Jumu'ah Mubarak.")));
  const btn = h("button", { class: "btn small", type: "button" }, icon("check"), "I've recited it");
  const card = h("section", { class: "dn-kahf" },
    h("div", { class: "dn-kahf-top" },
      h("div", null, h("small", null, k.friday ? "Jumu'ah Mubarak" : "Friday begins at Maghrib"), h("p", { class: "dn-kahf-ar", dir: "rtl", lang: "ar" }, "سُورَةُ الْكَهْف"), h("b", null, "Surah al-Kahf, before Maghrib")),
      h("span", { class: "dn-kahf-ico" }, icon("quran"))),
    h("p", { class: "dn-kahf-h" }, `“${k.hadith.text}”`, h("small", null, k.hadith.ref)),
    h("div", { class: "row wrap", style: { gap: "8px" } }, h("a", { class: "btn gold small", href: "/deen/quran/18", "data-link": "" }, icon("play"), "Read it now"), btn),
    h("small", { class: "dn-kahf-note" }, "I'll keep reminding you through the day until you tell me you've read it."));
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    try { const r = await api.post("/api/deen/kahf", {}); markKahf(r.day); forgetDeen(); card.replaceWith(kahfCard({ kahf: { ...k, done: new Date().toISOString() } })); toast("JazakAllahu khayran. No more reminders today."); } catch (e) { btn.disabled = false; toast(e.message); }
  });
  return card;
}

/* ---------- Ramadan, Eid, or the month before ---------- */
function ramadanCard(d, t) {
  const r = d.ramadan;
  if (!r || r.mode === "year") return null;
  if (r.mode === "soon") return h("a", { class: "dn-ramadan soon", href: "/deen/ramadan", "data-link": "" }, icon("lantern"),
    h("div", { class: "grow" }, h("small", null, "Sha'ban · get ready"), h("b", null, r.daysTo === 0 ? "Ramadan begins tonight" : `Ramadan in about ${r.daysTo} day${r.daysTo === 1 ? "" : "s"}`), h("span", null, "Make up missed fasts, plan your Qur'an and learn the rules.")), icon("next"));
  if (r.mode === "eid") return h("a", { class: "dn-ramadan eid", href: "/deen/ramadan/eid", "data-link": "" }, icon("star"),
    h("div", { class: "grow" }, h("small", { dir: "rtl", lang: "ar" }, "عِيد مُبَارَك"), h("b", null, "Eid Mubarak!"), h("span", null, "Taqabbalallahu minna wa minkum. Six days of Shawwal next.")), icon("next"));
  const iftarIn = r.iftar - t.nowMin;
  const before = t.nowMin < r.suhoorEnds;
  return h("a", { class: "dn-ramadan", href: "/deen/ramadan", "data-link": "" },
    h("div", { class: "dn-ramadan-day" }, h("small", null, "Day"), h("b", null, String(r.day))),
    h("div", { class: "grow" },
      h("small", null, h("span", { dir: "rtl", lang: "ar" }, "رَمَضَان مُبَارَك"), r.preview ? " · preview" : ""),
      h("b", null, before ? `Suhoor ends at ${t12(d, r.suhoorEnds)}` : iftarIn > 0 ? `Iftar at ${t12(d, r.iftar)} · ${countdown(iftarIn)}` : "Fast complete. Taraweeh tonight?"),
      h("span", null, r.oddTonight ? `Tonight is night ${r.nightTonight}: seek Laylat al-Qadr.` : r.lastTen ? "The last ten nights: the best of the year." : "Tick your fast, your juz and taraweeh.")),
    icon("next"));
}

/* ---------- Today ---------- */
function todayPane(d, t, log, { drawStreak, streakBox }) {
  const who = state.config.assistantName;
  const cur = sessionNow(t);
  const azkar = h("section", { class: "dn-sec" },
    h("a", { class: "dn-now", href: `/deen/azkar/${cur}`, "data-link": "" },
      h("span", { class: "grow" }, h("small", null, log.azkar?.[cur] ? "Done for now, alhamdulillah" : "Now"), h("b", null, SESSIONS[cur].name, " ", h("span", { class: "dn-now-ar", dir: "rtl", lang: "ar" }, SESSIONS[cur].ar)),
        h("span", null, log.azkar?.[cur] ? "Say it again, or try another below." : `I'll tell you exactly what to say, one at a time. ${SESSIONS[cur].items.length} short remembrances.`)),
      h("span", { class: "dn-now-go" }, icon("play"))),
    h("div", { class: "dn-sessions" }, SESSION_ORDER.map((id) => h("a", { class: "dn-session" + (log.azkar?.[id] ? " done" : "") + (id === cur ? " cur" : ""), href: `/deen/azkar/${id}`, "data-link": "" },
      h("span", { class: "dn-session-ico" }, icon(log.azkar?.[id] ? "check" : SESSIONS[id].icon)), h("b", null, SESSIONS[id].name.replace(" azkar", "")), h("small", null, SESSIONS[id].when.split(",")[0])))));
  // v1.29 turning reminders on now lives in the prayer alarms card at the top of My Deen.
  const fast = nextSunnahFast(t, d);
  drawStreak();
  return h("div", { class: "dn-stack" },
    azkar, hadithCard(d),
    fast ? h("a", { class: "card flat dn-special", href: "/deen/fasting", "data-link": "" }, icon("moon"),
      h("div", { class: "grow" }, h("small", null, fast.inDays === 1 ? "Tomorrow" : `In ${fast.inDays} days`), h("b", null, fast.name), h("span", null, fast.note)), icon("next")) : null,
    streakBox);
}

/** Today's hadith: the Arabic, the meaning, what it teaches, and Simrah's note for this learner. */
export function hadithCard(d, { full = false } = {}) {
  const hd = d.hadith;
  if (!hd) return null;
  const who = state.config.assistantName;
  const noteBox = h("div", { class: "dn-hadith-note" });
  const rec = audioUrl(d.audio, `hadith:${hd.id}`, "ar"), recHa = audioUrl(d.audio, `hadith:${hd.id}`, "ha");
  let note = null;
  const drawNote = (n) => { note = n; noteBox.replaceChildren(h("div", { class: "dn-guide" }, companionFace(34), h("p", null, h("b", null, `${who}'s note for you`), h("span", null, n.note), n.action ? h("small", null, icon("target"), " ", n.action) : null))); };
  const ask = async (btn) => {
    btn.disabled = true;
    btn.replaceChildren(icon("sparkle"), "Writing…");
    try { const r = await api.post("/api/deen/hadith/note", {}); drawNote(r.note); } catch (e) {
      btn.disabled = false; btn.replaceChildren(icon("sparkle"), `${who}'s note for you`); toast(e.message);
    }
  };
  if (d.note?.on) {
    if (d.note.plan) {
      const b = h("button", { class: "btn soft small", type: "button" }, icon("sparkle"), `${who}'s note for you`);
      b.addEventListener("click", () => ask(b));
      noteBox.append(b);
      // Already written today? Show it straight away.
      api.get("/api/deen/hadith").then((r) => r.note && drawNote(r.note)).catch(() => {});
    } else if (state.config.billing) noteBox.append(h("a", { class: "tiny muted", href: "/plans", "data-link": "" }, icon("lock"), ` ${who}'s personal note on the hadith comes with Plus.`));
  }
  return h("section", { class: "dn-hadith" + (full ? " full" : "") },
    h("div", { class: "dn-hadith-top" }, h("span", { class: "dn-hadith-badge" }, icon("scroll"), "Hadith of the day"), h("small", null, hd.theme)),
    // v1.46 a hadith from al-Bukhari or Muslim: the Arabic carries the whole chain, so it is folded, and the card links
    // to the book it comes from instead of "What it teaches".
    hd.ar && !hd.fromBook ? h("p", { class: "dn-hadith-ar", dir: "rtl", lang: "ar" }, hd.ar) : null,
    h("blockquote", null, `“${hd.en}”`),
    h("p", { class: "dn-hadith-ref" }, hd.fromBook ? h("a", { href: hd.link, "data-link": "" }, hd.ref) : hd.ref),
    hd.fromBook ? (hd.ar ? h("details", { class: "dn-hadith-meaning" }, h("summary", null, "The Arabic, with its chain"), h("p", { class: "dn-ar", dir: "rtl", lang: "ar" }, hd.ar)) : null)
      : h("details", { class: "dn-hadith-meaning", open: full }, h("summary", null, "What it teaches"), h("p", null, hd.meaning)),
    hd.fromBook ? h("a", { class: "tiny dn-hadith-more", href: `/deen/books/${hd.col}/${hd.chapter}`, "data-link": "" }, `From ${hd.chapterTitle}: read the whole book `, icon("next")) : null,
    h("div", { class: "row wrap", style: { gap: "6px" } },
      rec ? h("button", { class: "chip", type: "button", onclick: () => playUrl(rec) }, icon("speaker"), "Listen")
        : hd.ar && hd.ar.length <= 700 && canSayArabic(d.arabicVoice) ? h("button", { class: "chip", type: "button", onclick: () => playArabic(hd.ar, { server: d.arabicVoice, onError: (m) => toast(m || "The Arabic voice couldn't be played just now.") }) }, icon("speaker"), "Listen") : null,
      recHa ? h("button", { class: "chip", type: "button", onclick: () => playUrl(recHa) }, icon("speaker"), "Hausa") : null,
      h("button", { class: "chip dn-share-chip", type: "button", onclick: (e) => { const b = e.currentTarget; b.disabled = true; shareHadithPicture(hd.fromBook ? { ...hd, ar: "" } : { ...hd, link: hd.link || "/deen/hadith" }, note).catch(() => toast("Couldn't open sharing. Try again.")).finally(() => { b.disabled = false; }); } }, icon("share"), "Share")),
    noteBox,
    full ? null : h("a", { class: "tiny dn-hadith-more", href: "/deen/hadith", "data-link": "" }, "All the hadith, and al-Bukhari and Muslim ", icon("next")));
}

const tile = (href, ic, label, sub, tone = "") => h("a", { class: "dn-tile" + (tone ? ` ${tone}` : ""), href, "data-link": "" }, h("span", { class: "dn-tile-ico" }, icon(ic)), h("b", null, label), sub ? h("small", null, sub) : null);

/* ---------- Tools, grouped by need (v1.30) ---------- */
function toolsPane(d, t) {
  const q = d.settings.quran;
  const last = q.last ? SURAHS[q.last.s - 1] : null;
  const admin = state.user?.role === "admin";
  const owed = Object.values(d.settings.prayerQada || {}).reduce((n, x) => n + Math.max(0, (x.owed || 0) - (x.made || 0)), 0);
  const fastsOwed = Math.max(0, (d.settings.qada?.owed || 0) - (d.settings.qada?.made || 0));
  const k = d.settings.khatm;
  const group = (title, ic, ...tiles) => h("section", { class: "dn-tools-group" }, h("h3", { class: "dn-tools-h" }, icon(ic), title), h("div", { class: "dn-tiles" }, tiles.filter(Boolean)));
  return h("div", { class: "dn-stack" },
    group("Prayer", "mosque",
      tile("/deen/qibla", "kaaba", "Qibla", "Face the Ka'bah"),
      tile("/deen/qada", "clock", "Make-up prayers", owed ? `${owed} to make up` : "Prayers you owe"),
      tile("/deen/learn", "mosque", "Learn to pray", "Wudu and salah"),
      h("a", { class: "dn-tile", href: "https://www.google.com/maps/search/mosque+near+me", target: "_blank", rel: "noopener" }, h("span", { class: "dn-tile-ico" }, icon("compass")), h("b", null, "Mosques near me"), h("small", null, "Opens your map"))),
    group("Qur'an", "quran",
      tile(last ? `/deen/quran/${q.last.s}?a=${q.last.a}` : "/deen/quran", "quran", "Qur'an", last ? `Continue ${last.name} ${q.last.a}` : "Read and listen", "gold"),
      tile("/deen/khatm", "target", "Khatm planner", k ? `${k.done.length} of 30 juz` : "Finish it in your time")),
    group("Fasting & Ramadan", "moon",
      tile("/deen/ramadan", "lantern", "Ramadan", d.ramadan?.mode === "ramadan" ? `Day ${d.ramadan.day}` : d.ramadan?.daysTo != null ? `In ${d.ramadan.daysTo} days` : "Fasting month"),
      tile("/deen/fasting", "moon", "Fasting", fastsOwed ? `${fastsOwed} days to make up` : "Sunnah fasts, make-up days")),
    group("Wealth", "coins", tile("/deen/zakat", "coins", "Zakat", "Work it out")),
    isMale(d) ? null : group("For sisters", "heart",
      tile("/deen/cycle", "drop", "Period & purity", "Where you are, what to do", "rose")),
    group("Remembrance", "beads",
      tile("/deen/tasbih", "beads", "Tasbih", "Count your dhikr"),
      tile("/deen/duas", "hands", "Duas", "For every part of the day"),
      tile("/deen/names", "star", "99 Names", "Al-Asma' al-Husna"),
      tile("/deen/hadith", "scroll", "Hadith", "With meanings")),
    group("Time & settings", "calendar",
      tile("/deen/calendar", "calendar", "Calendar", `${HIJRI_MONTHS[t.hijri.m - 1]} ${t.hijri.y}`),
      tile("/deen/settings", "sliders", "Settings", "Place, times, sounds")),
    admin ? h("div", { class: "card flat dn-admin-row" }, icon("shield"), h("div", { class: "grow" }, h("b", null, "Administrator"), h("small", null, "Record azkar, duas and alarm calls, choose the reciter, set prices and preview Ramadan.")),
      h("a", { class: "btn soft small", href: "/admin/deen/audio", "data-link": "" }, icon("mic"), "Recordings"),
      h("a", { class: "btn ghost small", href: "/admin/deen", "data-link": "" }, "Settings")) : null);
}
