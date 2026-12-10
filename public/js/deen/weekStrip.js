// v1.24.1 the week in My Deen: seven days, each with its date, a ring of five arcs for the prayers, and small marks for
// azkar, a fast, the Qur'an and (on Fridays) Surah al-Kahf. Today is lit in emerald and gold; days still to come are soft.
import { h, icon } from "../ui.js";
import { FIVE } from "./prayer.js";

const NS = "http://www.w3.org/2000/svg";
const svg = (tag, attrs = {}) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); return el; };

/** Five arcs in a circle, the first `n` filled in. */
function ring(n, { off = false } = {}) {
  const box = svg("svg", { viewBox: "0 0 44 44", class: "dn-ring", "aria-hidden": "true" });
  const r = 18, gap = 0.34, step = (Math.PI * 2) / 5;
  for (let i = 0; i < 5; i++) {
    const a0 = -Math.PI / 2 + i * step + gap / 2, a1 = -Math.PI / 2 + (i + 1) * step - gap / 2;
    const p = (a) => `${(22 + r * Math.cos(a)).toFixed(2)} ${(22 + r * Math.sin(a)).toFixed(2)}`;
    box.append(svg("path", { d: `M ${p(a0)} A ${r} ${r} 0 0 1 ${p(a1)}`, class: i < n ? (off ? "on off" : "on") : "" }));
  }
  return box;
}

/**
 * `week` is the last seven days from the server ({ day, prayers, azkar, fast, ayahs, excused, kahf }), `log` today's
 * log as it is on screen now, `todayKey` the learner's date.
 */
export function weekStrip(week, todayKey, { onDay = null } = {}) {
  if (!week?.length) return null;
  const days = week.map((w) => {
    const prayed = w.excused ? 5 : FIVE.filter((id) => w.prayers?.[id] && w.prayers[id] !== "missed").length;
    return { ...w, prayed, azkar: Object.keys(w.azkar || {}).length };
  });
  const full = days.filter((w) => w.prayed === 5).length;
  const today = days.find((w) => w.day === todayKey);
  const date = (key) => new Date(key + "T12:00:00Z");
  return h("section", { class: "dn-weekcard", "aria-label": "This week" },
    h("div", { class: "dn-weekhead" },
      h("b", null, "This week"),
      h("small", null, today ? (today.prayed === 5 ? "All five prayers today. Alhamdulillah!" : `${today.prayed} of 5 prayers today`) : "")),
    h("div", { class: "dn-weekrow" }, days.map((w) => {
      const dt = date(w.day), isToday = w.day === todayKey, future = w.day > todayKey, fri = dt.getUTCDay() === 5;
      const cls = ["dn-wday", isToday ? "today" : "", future ? "future" : "", w.excused ? "off" : "", w.prayed === 5 && !w.excused ? "full" : ""].filter(Boolean).join(" ");
      const label = `${dt.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}: ${w.excused ? "days off from prayer" : `${w.prayed} of 5 prayers`}${w.azkar ? `, azkar` : ""}${w.fast ? ", fasted" : ""}`;
      const tag = onDay && !future ? "button" : "div";
      const el = h(tag, { class: cls, title: label, "aria-label": label, ...(tag === "button" ? { type: "button", onclick: () => onDay(w) } : {}) },
        h("small", { class: "dn-wname" }, dt.toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" })),
        h("span", { class: "dn-wring" }, ring(future ? 0 : w.prayed, { off: !!w.excused }), h("b", null, String(dt.getUTCDate()))),
        h("span", { class: "dn-wmarks" },
          w.azkar ? h("i", { class: "m-azkar", title: "Azkar" }, icon("sparkle")) : null,
          w.fast ? h("i", { class: "m-fast", title: "Fasted" }, icon("moon")) : null,
          w.ayahs ? h("i", { class: "m-quran", title: "Qur'an" }, icon("quran")) : null,
          fri && w.kahf ? h("i", { class: "m-kahf", title: "Surah al-Kahf" }, icon("check")) : null));
      return el;
    })),
    h("p", { class: "dn-weekfoot" }, `${full} of 7 days with all five prayers`));
}
