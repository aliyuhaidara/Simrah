import { api } from "../api.js";
import { state } from "../main.js";
import { h, icon, toast } from "../ui.js";
import { countdown } from "../deen/prayer.js";
import { JUZ, SURAHS } from "../deen/quran.js";
import { EID, JUZ_PLAN_NOTE, LAST_TEN, PREPARE, RAMADAN_DUAS, REFLECTIONS, RULES, TARAWEEH_RAKAHS, VIRTUES, reflectionFor } from "../deen/ramadan.js";
import { audioUrl, playUrl, stopAll } from "../deen/audio.js";
import { canSayArabic, playArabic } from "../deen/arabicVoice.js";
import { deenData, deenHead, first, forgetDeen, isFemale, logDay, now, recitation, t12 } from "./deen.js";

/*
 * v1.24 Ramadan in My Deen: the month at a glance (which day, suhoor and iftar), today's tracker (fast, taraweeh,
 * juz, sadaqah, qiyam), the thirty days, a reflection for each day, a juz a day, the last ten nights, the duas, the
 * rules of fasting, Zakat al-Fitr, days to make up and fidya, Eid, and getting ready in Sha'ban. Outside Ramadan it
 * counts down and everything stays readable. Administrators can preview any day of the month.
 */
const naira = (n) => `₦${Math.round(n).toLocaleString("en-NG")}`;
const PARTS = [["today", "Today"], ["nights", "Last ten"], ["duas", "Duas"], ["rules", "Rules"], ["zakat", "Zakat al-Fitr"], ["qada", "Make-up & fidya"], ["eid", "Eid"], ["prepare", "Get ready"]];

export async function deenRamadan({ main, setTitle, params, onCleanup }) {
  setTitle("Ramadan", "/deen");
  main.className = "main deen-main narrow";
  main.replaceChildren(h("div", { class: "skeleton", style: { height: "260px", borderRadius: "28px" } }));
  onCleanup(stopAll);
  const [d, r] = await Promise.all([deenData(), api.get("/api/deen/ramadan")]);
  const t = now(d);
  const female = isFemale(d);
  const admin = state.user?.role === "admin";
  const inMonth = r.mode === "ramadan";
  const dayN = inMonth ? r.day : 1;

  /* ---------- the hero ---------- */
  const iftarIn = r.iftar - t.nowMin;
  const before = t.nowMin < r.suhoorEnds;
  const hero = h("section", { class: "dn-rm-hero" + (inMonth ? " on" : "") },
    h("p", { class: "dn-rm-ar", dir: "rtl", lang: "ar" }, inMonth ? "رَمَضَان كَرِيم" : r.mode === "eid" ? "عِيد مُبَارَك" : "رَمَضَان"),
    inMonth ? h("div", { class: "dn-rm-day" }, h("small", null, "Day"), h("b", null, String(r.day)), h("small", null, "of 30")) : null,
    h("h2", null, inMonth ? (before ? `Suhoor ends at ${t12(d, r.suhoorEnds)}` : iftarIn > 0 ? `Iftar at ${t12(d, r.iftar)}` : "Today's fast is complete")
      : r.mode === "eid" ? "Eid Mubarak!" : r.daysTo != null ? (r.daysTo <= 1 ? "Ramadan is almost here" : `Ramadan in about ${r.daysTo} days`) : "The month of the Qur'an"),
    h("p", null, inMonth ? (before ? `Then fast until Maghrib at ${t12(d, r.iftar)}.` : iftarIn > 0 ? `${countdown(iftarIn)}. Make du'a before you break your fast: it is not turned back.` : r.oddTonight ? `Tonight is night ${r.nightTonight}. Seek Laylat al-Qadr.` : "Taraweeh tonight, and suhoor before Fajr.")
      : r.mode === "eid" ? "Taqabbalallahu minna wa minkum. May Allah accept your fasting and prayers." : r.startsOn ? `Expected to begin around ${new Date(r.startsOn + "T12:00:00Z").toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}, once the moon is sighted.` : ""),
    inMonth ? h("div", { class: "dn-rm-times" }, h("div", null, h("small", null, "Suhoor ends (Fajr)"), h("b", null, t12(d, r.suhoorEnds))), h("div", null, h("small", null, "Iftar (Maghrib)"), h("b", null, t12(d, r.iftar)))) : null,
    r.preview ? h("p", { class: "dn-rm-preview" }, icon("eye"), " Preview: you're seeing Ramadan as it will look.") : null);

  const previewBox = admin ? previewControl(r) : null;

  /* ---------- today's tracker ---------- */
  const today = { ...(r.today || {}) };
  const save = async (patch) => {
    Object.assign(today, patch);
    try { await logDay(r.todayKey, { ramadan: patch }); forgetDeen(); } catch (e) { toast(e.message); }
    drawTracker();
    drawMonth();
  };
  const tracker = h("section", { class: "card dn-rm-track" });
  const drawTracker = () => {
    const seg = (key, opts, val) => h("div", { class: "dn-seg" }, opts.map(([v, label]) => h("button", { class: "chip", type: "button", "aria-pressed": String(val === v), onclick: () => save({ [key]: val === v ? null : v }) }, label)));
    const juz = today.juz || 0;
    tracker.replaceChildren(
      h("div", { class: "row between" }, h("h3", null, `Today, day ${dayN}`), h("small", { class: "muted" }, "Saved as you tap")),
      h("div", { class: "dn-rm-q" }, h("b", null, icon("moon"), " My fast"),
        seg("fasted", [["yes", "Fasting ✓"], ["excused", female ? "Excused (days off, ill, travel)" : "Excused (ill or travelling)"], ["no", "Not today"]], today.fasted)),
      h("div", { class: "dn-rm-q" }, h("b", null, icon("mosque"), " Taraweeh"),
        h("div", { class: "dn-seg" }, TARAWEEH_RAKAHS.map((n) => h("button", { class: "chip", type: "button", "aria-pressed": String(today.taraweeh === n), onclick: () => save({ taraweeh: today.taraweeh === n ? 0 : n }) }, `${n} rak'ahs`)))),
      h("div", { class: "dn-rm-q" }, h("b", null, icon("quran"), " Qur'an"),
        h("div", { class: "row", style: { gap: "8px", alignItems: "center" } },
          h("button", { class: "icon-btn", type: "button", "aria-label": "One juz less", onclick: () => save({ juz: Math.max(0, juz - 1) }) }, icon("minus")),
          h("span", { class: "dn-rm-juz" }, juz ? `Up to juz ${juz}` : "Not yet today"),
          h("button", { class: "icon-btn", type: "button", "aria-label": "One juz more", onclick: () => save({ juz: Math.min(30, juz + 1 || dayN) }) }, icon("plus")),
          h("a", { class: "btn soft small", href: juzHref(dayN), "data-link": "" }, `Read juz ${dayN}`))),
      h("div", { class: "dn-rm-q" }, h("b", null, icon("coins"), " Sadaqah"),
        h("div", { class: "dn-seg" }, h("button", { class: "chip", type: "button", "aria-pressed": String(!!today.sadaqah), onclick: () => save({ sadaqah: today.sadaqah ? 0 : 1 }) }, today.sadaqah ? "Given today ✓" : "I gave today"))),
      h("div", { class: "dn-rm-q" }, h("b", null, icon("moon"), " Night prayer (qiyam)"),
        h("div", { class: "dn-seg" }, h("button", { class: "chip", type: "button", "aria-pressed": String(!!today.qiyam), onclick: () => save({ qiyam: !today.qiyam }) }, today.qiyam ? "Prayed ✓" : "I prayed qiyam"))));
  };
  if (inMonth) drawTracker();

  /* ---------- the thirty days ---------- */
  const monthBox = h("section", { class: "dn-sec" });
  const drawMonth = () => {
    if (!inMonth) return monthBox.replaceChildren();
    const dayNo = (key) => Math.round((Date.parse(key + "T12:00:00Z") - Date.parse(r.start + "T12:00:00Z")) / 86400000) + 1;
    const byDay = new Map((r.days || []).map((x) => [dayNo(x.day), x]));
    byDay.set(r.day, { ...(byDay.get(r.day) || {}), ...today });
    const all = [...byDay.values()];
    const tot = { fasted: all.filter((x) => x.fasted === "yes").length, taraweeh: all.filter((x) => x.taraweeh).length, juz: Math.max(0, ...all.map((x) => x.juz || 0)), sadaqah: all.filter((x) => x.sadaqah).length };
    monthBox.replaceChildren(
      h("div", { class: "db-sec-head" }, h("h3", null, "Your month")),
      h("div", { class: "dn-rm-grid" }, Array.from({ length: 30 }, (_, i) => {
        const n = i + 1, x = byDay.get(n) || {};
        return h("span", { class: `dn-rm-cell${x.fasted === "yes" ? " fast" : x.fasted === "excused" ? " exc" : ""}${n === r.day ? " today" : ""}${n > r.day ? " later" : ""}${LAST_TEN.odd.includes(n) ? " odd" : ""}`, title: `Day ${n}` },
          h("b", null, String(n)), x.taraweeh ? h("i", { class: "t" }) : null, x.sadaqah ? h("i", { class: "s" }) : null);
      })),
      h("div", { class: "dn-rm-totals" },
        h("div", null, h("b", null, String(tot.fasted)), h("small", null, "days fasted")),
        h("div", null, h("b", null, String(tot.taraweeh)), h("small", null, "nights of taraweeh")),
        h("div", null, h("b", null, String(tot.juz)), h("small", null, "juz of 30")),
        h("div", null, h("b", null, String(tot.sadaqah)), h("small", null, "days of sadaqah"))),
      h("p", { class: "tiny muted" }, "Gold: fasted. Rose: excused (make it up later). Dots: taraweeh and sadaqah. ★ the odd nights."));
  };
  drawMonth();

  /* ---------- reflection and the juz plan ---------- */
  const refl = reflectionFor(dayN);
  const reflection = h("section", { class: "dn-rm-refl" },
    h("small", null, inMonth ? `Reflection for day ${dayN}` : "A reflection to start with"),
    h("h3", null, refl.t), h("blockquote", null, `“${refl.q}”`), h("p", { class: "dn-hadith-ref" }, refl.ref),
    h("p", { class: "dn-rm-do" }, icon("target"), " ", h("b", null, "Today: "), refl.do),
    h("details", null, h("summary", null, "All thirty"), h("ol", { class: "dn-rm-list" }, REFLECTIONS.map((x) => h("li", null, h("b", null, x.t), " · ", x.do)))));
  const juzPlan = h("section", { class: "dn-sec" },
    h("div", { class: "db-sec-head" }, h("h3", null, "A juz a day")), h("p", { class: "muted small", style: { margin: 0 } }, JUZ_PLAN_NOTE),
    h("div", { class: "dn-juz" }, JUZ.map(([s, a], i) => h("a", { class: "dn-juz-n" + (inMonth && i + 1 === dayN ? " today" : "") + (inMonth && i + 1 <= Math.max(r.totals.juz, today.juz || 0) ? " done" : ""), href: `/deen/quran/${s}?a=${a}`, "data-link": "", title: `Juz ${i + 1}: ${SURAHS[s - 1].name} ${a}` }, String(i + 1)))));

  /* ---------- the rest ---------- */
  const sec = (id, title, ic, ...body) => h("section", { class: "dn-sec dn-rm-sec", id: `rm-${id}` }, h("div", { class: "db-sec-head" }, h("h3", null, icon(ic), " ", title)), ...body);
  const duaCard = (x) => {
    const ar = audioUrl(d.audio, `ramadan:${x.id}`, "ar"), ha = audioUrl(d.audio, `ramadan:${x.id}`, "ha");
    return h("details", { class: "card flat dn-dua", open: x.id === "qadr" && r.lastTen },
      h("summary", null, h("b", null, x.title), h("small", null, x.when)), recitation(x),
      h("div", { class: "row between" }, h("small", { class: "muted" }, x.src),
        h("span", { class: "row" }, ar ? h("button", { class: "chip", type: "button", onclick: () => playUrl(ar) }, icon("speaker"), "Listen")
          : x.ar && canSayArabic(d.arabicVoice) ? h("button", { class: "chip", type: "button", onclick: () => playArabic(x.ar, { server: d.arabicVoice, onError: (m) => toast(m || "The Arabic voice couldn't be played just now.") }) }, icon("speaker"), "Listen") : null, ha ? h("button", { class: "chip", type: "button", onclick: () => playUrl(ha) }, icon("speaker"), "Hausa") : null)));
  };
  const nights = sec("nights", "The last ten nights", "star",
    h("div", { class: "card dn-rm-nights" + (r.oddTonight ? " tonight" : "") },
      r.oddTonight ? h("p", { class: "dn-rm-tonight" }, `Tonight is night ${r.nightTonight}, an odd night.`) : null,
      h("p", null, `${LAST_TEN.why} (${LAST_TEN.src})`),
      h("div", { class: "dn-nights" }, Array.from({ length: 10 }, (_, i) => { const n = 21 + i; return h("span", { class: (LAST_TEN.odd.includes(n) ? "odd" : "") + (inMonth && r.nightTonight === n ? " now" : "") }, String(n)); })),
      h("ul", { class: "dn-plan" }, LAST_TEN.plan.map((x) => h("li", null, icon("check"), x))),
      h("p", { class: "tiny muted" }, LAST_TEN.signs)),
    duaCard(RAMADAN_DUAS.find((x) => x.id === "qadr")));
  const duas = sec("duas", "Duas of the month", "hands", h("div", { class: "stack" }, RAMADAN_DUAS.filter((x) => x.id !== "qadr").map(duaCard)));
  const rules = sec("rules", "The rules of fasting", "scale",
    h("p", { class: "muted small", style: { margin: 0 } }, "Where the schools differ, the Maliki view (most followed in northern Nigeria) comes first. For a case of your own, ask your imam."),
    RULES.map((g) => h("details", { class: "card flat dn-fold" }, h("summary", null, g.title),
      h("ul", { class: "dn-rules" }, g.points.map((p) => h("li", null, h("b", null, p.t), h("p", null, p.d), p.src ? h("small", { class: "muted" }, p.src) : null))))),
    h("details", { class: "card flat dn-fold" }, h("summary", null, "Why the month matters"), h("ul", { class: "dn-rules" }, VIRTUES.map((v) => h("li", null, h("b", null, v.t), h("p", null, v.d), h("small", { class: "muted" }, v.src))))));
  const zakat = sec("zakat", "Zakat al-Fitr", "coins", fitrCalc(r));
  const qada = sec("qada", "Days to make up, and fidya", "calendar", qadaBox(d, r));
  const eid = sec("eid", "Eid al-Fitr", "star", h("ul", { class: "dn-rules card flat" }, EID.map((x) => h("li", null, h("b", null, x.t), h("p", null, x.d), x.src ? h("small", { class: "muted" }, x.src) : null))),
    duaCard(RAMADAN_DUAS.find((x) => x.id === "takbir")), duaCard(RAMADAN_DUAS.find((x) => x.id === "eid")));
  const prepare = sec("prepare", "Getting ready in Sha'ban", "lantern", h("ul", { class: "dn-plan card flat" }, PREPARE.map((x) => h("li", null, icon("check"), h("span", null, h("b", null, x.t), " ", x.d)))),
    duaCard(RAMADAN_DUAS.find((x) => x.id === "hilal")));

  const nav = h("nav", { class: "dn-chips dn-rm-nav", "aria-label": "Ramadan sections" }, PARTS.map(([id, label]) => h("button", { class: "chip", type: "button", onclick: () => document.getElementById(`rm-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }) }, label)));
  main.replaceChildren(
    deenHead("Ramadan", `${first() ? `${first()}, ` : ""}your month of fasting, Qur'an and night prayer.`, "lantern"),
    hero, previewBox, nav,
    h("div", { id: "rm-today", class: "dn-stack" }, inMonth ? tracker : null, monthBox, reflection, juzPlan),
    nights, duas, rules, zakat, qada, eid, prepare);
  if (params?.part) setTimeout(() => document.getElementById(`rm-${params.part}`)?.scrollIntoView({ block: "start" }), 50);
}

const juzHref = (n) => { const [s, a] = JUZ[Math.max(0, Math.min(29, n - 1))]; return `/deen/quran/${s}?a=${a}`; };

function previewControl(r) {
  const sel = h("select", { class: "input", "aria-label": "Preview a day of Ramadan" }, h("option", { value: "0" }, "The real date"), Array.from({ length: 30 }, (_, i) => h("option", { value: String(i + 1), selected: r.preview && r.day === i + 1 }, `Ramadan day ${i + 1}`)));
  sel.addEventListener("change", async () => {
    try { await api.post("/api/deen/ramadan/preview", { day: Number(sel.value) }); forgetDeen(); location.reload(); } catch (e) { toast(e.message); }
  });
  return h("div", { class: "card flat dn-admin-row" }, icon("shield"), h("div", { class: "grow" }, h("b", null, "Preview as administrator"), h("small", null, "See Ramadan mode on any day. Only you see this.")), sel);
}

function fitrCalc(r) {
  const people = h("input", { class: "input", type: "number", min: "1", max: "60", value: "1", inputmode: "numeric", "aria-label": "People in your care" });
  const out = h("p", { class: "dn-fitr" });
  const draw = () => {
    const n = Math.max(1, Math.min(60, Number(people.value) || 1));
    out.replaceChildren(`${n} ${n === 1 ? "person" : "people"}: about ${(n * 2.5).toLocaleString("en-NG")} kg of grain`, r.fitrPerPerson ? `, or about ${naira(n * r.fitrPerPerson)} as a guide` : "", ".");
  };
  people.addEventListener("input", draw);
  draw();
  return h("div", { class: "card flat stack" },
    h("p", { style: { margin: 0 } }, "Every Muslim who has food beyond the day's needs gives it, for themselves and everyone they provide for (children included), before the Eid prayer. It is one sa' of the local staple: rice, millet, maize, guinea corn or beans, about 2.5 kg (al-Bukhari 1503)."),
    h("label", { class: "field" }, h("span", null, "People you give for (you, your spouse, your children…)"), people), out,
    h("p", { class: "tiny muted", style: { margin: 0 } }, "The Maliki, Shafi'i and Hanbali schools give it as food; the Hanafi school allows its value in money. The Naira figure is set by your administrator from local prices. Give it to the poor in your area, a day or two before Eid at the earliest."));
}

function qadaBox(d, r) {
  const f = { owed: 0, made: 0, fidya: 0, ...(r.fastQada || d.settings.fastQada || {}) };
  const box = h("div", { class: "card flat stack" });
  const save = async (patch) => {
    Object.assign(f, patch);
    try { await api.put("/api/deen/settings", { fastQada: f }); forgetDeen(); } catch (e) { toast(e.message); }
    draw();
  };
  const counter = (label, key, note) => h("div", { class: "dn-qada" },
    h("button", { class: "icon-btn", type: "button", "aria-label": `${label}: one less`, onclick: () => save({ [key]: Math.max(0, f[key] - 1) }) }, icon("minus")),
    h("b", { class: "dn-qada-n" }, String(f[key])),
    h("button", { class: "icon-btn", type: "button", "aria-label": `${label}: one more`, onclick: () => save({ [key]: f[key] + 1 }) }, icon("plus")),
    h("div", null, h("b", null, label), h("small", { class: "muted", style: { display: "block" } }, note)));
  const draw = () => {
    const left = Math.max(0, f.owed - f.made);
    box.replaceChildren(
      h("p", { style: { margin: 0 } }, left ? `${left} day${left === 1 ? "" : "s"} still to make up. Try to finish before next Ramadan.` : f.owed ? "All your days are made up. Alhamdulillah!" : "Keep count of any Ramadan days you missed, and tick them off as you make them up."),
      counter("Days owed", "owed", "Missed for illness, travel, days off or another reason."),
      counter("Days made up", "made", "Fasted since, one by one."),
      h("hr"),
      counter("Fidya days", "fidya", "Only if you can never fast them (old age, lasting illness)."),
      f.fidya ? h("p", { class: "dn-fitr" }, `Feed one poor person for each day: ${f.fidya} meal${f.fidya === 1 ? "" : "s"}${r.fidyaPerDay ? `, about ${naira(f.fidya * r.fidyaPerDay)}` : ""}.`) : null,
      h("p", { class: "tiny muted", style: { margin: 0 } }, "Al-Baqarah 2:184. A pregnant or nursing mother who fears for herself or her baby makes the days up; the schools differ on whether she also gives fidya."));
  };
  draw();
  return box;
}
