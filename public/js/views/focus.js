import { api } from "../api.js";
import { fmtMinutes } from "../charts.js";
import { state } from "../main.js";
import { h, icon, plural, toast } from "../ui.js";
import { breatheSheet } from "../breathe.js";

/*
 * v1.32 Focus sessions: choose 15, 25, 45 or 60 minutes (and a course, if you like), put the phone face down and study.
 * The ring counts down; at the end the phone buzzes (no sound), the minutes are kept and count towards the week's study
 * time, and Simrah suggests a break. The session survives leaving the app: it is remembered on the phone and finished
 * when you come back.
 */
const KEY = "simrah-focus";
const R = 88, C = 2 * Math.PI * R;
const buzz = (p) => { try { navigator.vibrate?.(p); } catch { /* not on iPhone */ } };
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } };
const keep = (s) => { try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch { /* private window */ } };
const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

export async function focus({ main, setTitle, onCleanup }) {
  setTitle("Focus session", "/");
  main.className = "main focus-page";
  const [w, packs] = await Promise.all([api.get("/api/wellbeing"), api.get("/api/packs").catch(() => [])]);
  const who = state.config.assistantName;
  const ready = packs.filter((p) => p.status === "ready");
  let summary = w.focus;
  let minutes = Number(localStorage.getItem(KEY + "-len")) || 25;
  if (!w.lengths.includes(minutes)) minutes = 25;
  let tick = null, lock = null;

  const wake = async () => { try { lock = await navigator.wakeLock?.request("screen"); } catch { lock = null; } };
  const sleep = () => { try { lock?.release(); } catch { /* fine */ } lock = null; };
  const stopTick = () => { clearInterval(tick); tick = null; };
  const onVisible = () => { if (document.visibilityState === "visible" && load()?.end && !lock) wake(); };
  document.addEventListener("visibilitychange", onVisible);
  onCleanup(() => { stopTick(); sleep(); document.removeEventListener("visibilitychange", onVisible); });

  const totals = () => h("div", { class: "stat-row fc-totals" },
    h("div", { class: "stat" }, h("b", null, fmtMinutes(summary.todayMinutes)), h("span", null, "focused today")),
    h("div", { class: "stat" }, h("b", null, fmtMinutes(summary.weekMinutes)), h("span", null, "this week")),
    h("div", { class: "stat" }, h("b", null, String(summary.weekSessions)), h("span", null, summary.weekSessions === 1 ? "session" : "sessions")));

  async function save(s, mins) {
    keep(null);
    sleep();
    stopTick();
    if (mins < 1) return null;
    try {
      const r = await api.post("/api/focus", { minutes: mins, packId: s.packId || null, startedAt: s.startedAt });
      summary = r.focus;
      return r;
    } catch (e) {
      toast(e.message, "error");
      return null;
    }
  }

  function done(mins, early) {
    const brk = mins >= 45 ? 10 : 5;
    main.replaceChildren(
      h("section", { class: "card fc-done" },
        h("span", { class: "fc-done-ico" }, icon("check")),
        h("h2", null, early ? `${plural(mins, "minute")} of focus` : "Session complete"),
        h("p", { class: "muted" }, mins
          ? `${plural(mins, "minute")} added to this week's study time. Take a ${brk}-minute break: stand up, stretch, drink some water and rest your eyes.`
          : "Less than a minute, so it wasn't counted. Start again whenever you're ready."),
        h("div", { class: "row wrap fc-done-acts" },
          h("button", { class: "btn", type: "button", onclick: () => setup() }, icon("refresh"), "Another session"),
          h("button", { class: "btn soft", type: "button", onclick: () => breatheSheet() }, icon("heart"), "Breathe for two minutes"),
          h("a", { class: "btn ghost", href: "/study", "data-link": "" }, "Study plan"))),
      totals());
  }

  function run(s) {
    const title = ready.find((p) => p.id === s.packId)?.title;
    const ringSvg = `<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="${R}" class="fc-track"/><circle cx="100" cy="100" r="${R}" class="fc-fill" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg>`;
    const clock = h("b", { class: "fc-clock", role: "timer", "aria-live": "off" }, mmss(s.end ? s.end - Date.now() : s.left));
    const ring = h("div", { class: "fc-ring" }, clock, h("small", null, title || "Focus"));
    ring.insertAdjacentHTML("afterbegin", ringSvg);
    const fill = ring.querySelector(".fc-fill");
    const pauseBtn = h("button", { class: "btn soft", type: "button" });
    const endBtn = h("button", { class: "btn ghost", type: "button" }, icon("stop"), "End now");
    const total = s.minutes * 60_000;
    const left = () => (s.end ? s.end - Date.now() : s.left);
    const paint = () => {
      const l = left();
      clock.textContent = mmss(l);
      fill.setAttribute("stroke-dashoffset", String(C * (1 - Math.max(0, l) / total)));
      pauseBtn.replaceChildren(...(s.end ? [icon("pause"), "Pause"] : [icon("play"), "Carry on"]));
      document.title = s.end ? `${mmss(l)} · Focus` : "Paused · Focus";
    };
    const finish = async () => {
      buzz([200, 120, 200]);
      await save(s, s.minutes);
      done(s.minutes, false);
    };
    const loop = () => { if (!main.isConnected) return stopTick(); if (left() <= 0) return finish(); paint(); };
    pauseBtn.addEventListener("click", () => {
      if (s.end) { s.left = s.end - Date.now(); s.end = null; stopTick(); sleep(); }
      else { s.end = Date.now() + s.left; s.left = null; wake(); tick = setInterval(loop, 1000); }
      keep(s);
      paint();
    });
    endBtn.addEventListener("click", async () => {
      const used = Math.floor((total - left()) / 60_000);
      await save(s, used);
      done(used, true);
    });
    main.replaceChildren(
      h("section", { class: "fc-run" }, ring,
        h("p", { class: "muted small fc-tip" }, "Phone face down, notifications off. If your mind wanders, that's normal: just come back to the page."),
        h("div", { class: "row wrap fc-run-acts" }, pauseBtn, endBtn)));
    paint();
    if (s.end) { wake(); tick = setInterval(loop, 1000); }
  }

  function setup() {
    document.title = "Focus session";
    const lens = h("div", { class: "chip-row fc-lens", role: "radiogroup", "aria-label": "How long" }, w.lengths.map((m) => {
      const b = h("button", { class: "chip fc-len" + (m === minutes ? " on" : ""), type: "button", role: "radio", "aria-checked": String(m === minutes) }, h("b", null, String(m)), h("small", null, "min"));
      b.addEventListener("click", () => {
        minutes = m;
        try { localStorage.setItem(KEY + "-len", String(m)); } catch { /* fine */ }
        for (const x of lens.children) { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", String(x === b)); }
      });
      return b;
    }));
    const course = ready.length ? h("select", { class: "input", "aria-label": "Course" },
      h("option", { value: "" }, "Any study (no course)"), ready.map((p) => h("option", { value: p.id }, p.title))) : null;
    const start = h("button", { class: "btn big fc-start", type: "button" }, icon("play"), "Start focus");
    start.addEventListener("click", () => {
      const s = { minutes, packId: course?.value || null, startedAt: new Date().toISOString(), end: Date.now() + minutes * 60_000, left: null };
      keep(s);
      run(s);
    });
    main.replaceChildren(
      h("h2", { class: "page-title" }, "Focus session"),
      h("p", { class: "muted" }, `Choose how long, put your phone face down and study. The minutes count towards your week, and ${who} reminds you to take a break.`),
      h("section", { class: "card fc-setup" },
        h("p", { class: "fc-label" }, "How long?"), lens,
        course ? [h("p", { class: "fc-label" }, "What are you studying? (optional)"), course] : null,
        start),
      totals(),
      h("p", { class: "muted small" }, "Tip: 25 minutes of focus then a 5-minute break works well for most people. After four sessions, take a longer break."));
  }

  // Coming back to a session that was running: carry on, or keep it if it finished while you were away.
  const was = load();
  if (was?.minutes && (was.end || was.left)) {
    if (was.end && was.end <= Date.now()) {
      if (Date.now() - was.end < 6 * 3600_000) { await save(was, was.minutes); return done(was.minutes, false); }
      keep(null);
    } else return run(was);
  }
  setup();
}
