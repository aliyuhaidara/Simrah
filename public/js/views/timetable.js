import { api } from "../api.js";
import { enablePush } from "../push.js"; // v1.23.1: shared with My Deen
import { state } from "../main.js";
import { confirmDialog, h, icon, companionFace, sheet, toast } from "../ui.js";

const SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return null; } };
const fmt = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`; };
const inWords = (min) => (min < 60 ? `in ${min} min` : min < 1440 ? `in ${Math.round(min / 60)} h` : `in ${Math.round(min / 1440)} day${Math.round(min / 1440) === 1 ? "" : "s"}`);

/** "3h", "1h 30m", "45 min". */
const hours = (min) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ""}`);
const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const LENGTHS = [25, 45, 60, 90];

/**
 * Adding or changing study sessions. One sheet does both: pick one or more days, a time (a usual time with one tap,
 * or any exact time), a length and, if you like, a course. Nothing is assumed: the day you start from is ticked, and
 * the time is the one you said you focus best at. Clashes with sessions already on a day are caught here.
 */
function sessionSheet({ slots, index = null, day = null, d, prefs }) {
  const editing = index !== null;
  const s0 = editing ? slots[index] : null;
  const todayIdx = new Date().getDay();
  const favourite = d.options.times.find((t) => prefs.times?.includes(t.id))?.start || "19:00";
  let days = new Set(editing ? [s0.day] : [day ?? todayIdx]);
  let start = editing ? s0.start : favourite;
  let minutes = editing ? s0.minutes : prefs.minutes || 45;
  let packId = editing ? s0.packId || "" : "";
  let focus = editing ? s0.focus || "" : "";
  // v1.24.1: what the session is for: a course, or another learning tool (Deen Academy, a mock exam, flashcards…).
  const tools = d.options.activities?.length ? d.options.activities : [{ id: "course", label: "Study a course", icon: "book", course: "any" }];
  let activity = editing ? s0.activity || "course" : "course";

  return sheet(editing ? "Change this session" : "Add a session", (done) => {
    const err = h("p", { class: "form-error", role: "alert" });
    const dayRow = h("div", { class: "day-picks", role: "group", "aria-label": "Days" });
    const timeRow = h("div", { class: "time-picks", role: "group", "aria-label": "Time" });
    const exact = h("input", { class: "input time-input", type: "time", value: start, "aria-label": "Exact start time" });
    const lenRow = h("div", { class: "seg seg-even", role: "radiogroup", "aria-label": "Length" });
    const toolOf = () => tools.find((t) => t.id === activity) || tools[0];
    const what = h("div", { class: "tool-picks", role: "radiogroup", "aria-label": "What for" });
    const course = h("select", { class: "input", "aria-label": "Course" });
    const courseField = h("label", { class: "field" }, h("span", null, "Course"), course);
    const drawCourse = () => {
      const t = toolOf();
      const list = t.course === "exam" ? d.courses.filter((c) => c.exam) : d.courses;
      if (packId && !list.some((c) => c.id === packId)) packId = "";
      course.replaceChildren(h("option", { value: "" }, t.course === "exam" ? (list.length ? "Choose the course" : "None of your courses has a mock exam yet") : "Any course — Simrah picks what's due"), list.map((c) => h("option", { value: c.id, selected: packId === c.id }, c.title)));
      courseField.hidden = !t.course;
    };
    const drawWhat = () => what.replaceChildren(...tools.map((t) => {
      const b = h("button", { type: "button", class: "chip" + (activity === t.id ? " on" : ""), role: "radio", "aria-checked": String(activity === t.id) }, icon(t.icon || "book"), t.label);
      b.addEventListener("click", () => { activity = t.id; if (!editing && t.deen && minutes > 25) minutes = 20; drawWhat(); drawCourse(); draw(); });
      return b;
    }));
    const focusBox = h("input", { class: "input", maxlength: 120, value: focus, placeholder: "e.g. Past questions on depreciation" });
    const ok = h("button", { class: "btn", type: "button" });

    const clash = () => {
      const from = toMin(start), to = from + minutes;
      for (const dd of days) {
        const hit = slots.find((x, i) => i !== index && x.day === dd && toMin(x.start) < to && from < toMin(x.start) + x.minutes);
        if (hit) return `That overlaps your ${SHORT[dd]} ${fmt(hit.start)} session. Pick another time, or change that one.`;
      }
      return "";
    };
    const draw = () => {
      dayRow.replaceChildren(...ORDER.map((i) => {
        const on = days.has(i);
        const b = h("button", { type: "button", class: "day-pick" + (on ? " on" : "") + (i === todayIdx ? " today" : ""), "aria-pressed": String(on), "aria-label": d.options.days[i] }, h("b", null, SHORT[i]), i === todayIdx ? h("small", null, "today") : null);
        b.addEventListener("click", () => {
          if (editing) days = new Set([i]);
          else if (on && days.size > 1) days.delete(i);
          else days.add(i);
          draw();
        });
        return b;
      }));
      timeRow.replaceChildren(...d.options.times.map((t) => {
        const b = h("button", { type: "button", class: "chip" + (start === t.start ? " on" : ""), "aria-pressed": String(start === t.start) }, h("b", null, fmt(t.start)), h("small", null, t.label));
        b.addEventListener("click", () => { start = t.start; exact.value = start; draw(); });
        return b;
      }), h("label", { class: "chip exact" + (d.options.times.some((t) => t.start === start) ? "" : " on") }, h("small", null, "Exact time"), exact));
      lenRow.replaceChildren(...[...new Set([...LENGTHS, minutes])].sort((a, b) => a - b).map((m) => {
        const b = h("button", { type: "button", class: minutes === m ? "on" : "", role: "radio", "aria-checked": String(minutes === m) }, `${m} min`);
        b.addEventListener("click", () => { minutes = m; draw(); });
        return b;
      }));
      const n = days.size;
      ok.textContent = editing ? "Save changes" : n > 1 ? `Add ${n} sessions` : "Add session";
      const msg = clash();
      err.textContent = msg;
      ok.disabled = !n || !!msg;
    };
    exact.addEventListener("input", () => { if (/^\d\d:\d\d$/.test(exact.value)) { start = exact.value; draw(); } });
    course.addEventListener("change", () => (packId = course.value));
    focusBox.addEventListener("input", () => (focus = focusBox.value));
    ok.addEventListener("click", () => done({ days: [...days], start, minutes, packId: toolOf().course ? packId || null : null, focus: focus.trim(), activity: activity === "course" ? null : activity }));
    drawWhat(); drawCourse(); draw();
    const del = editing ? h("button", { class: "btn ghost danger-text", type: "button", onclick: () => done({ remove: true }) }, icon("trash"), "Remove") : null;
    return h("div", { class: "session-sheet" },
      h("div", { class: "field" }, h("span", null, editing ? "Day" : "Which days? Tick as many as you like"), dayRow),
      h("div", { class: "field" }, h("span", null, "What time?"), timeRow, err),
      h("div", { class: "field" }, h("span", null, "How long?"), lenRow),
      h("div", { class: "field" }, h("span", null, "What for?"), what),
      courseField,
      h("label", { class: "field" }, h("span", null, "Focus (optional)"), focusBox),
      h("div", { class: "row between sheet-actions" }, del || h("span"), h("div", { class: "row", style: { gap: "8px" } }, h("button", { class: "btn ghost", type: "button", onclick: () => done(null) }, "Cancel"), ok)));
  }, { cls: "sheet-wide" });
}

export async function timetable({ main, setTitle }) {
  setTitle("Study timetable", "/me");
  let d = await api.get("/api/timetable");
  let nudges = await api.get("/api/me/nudges").catch(() => null);
  let prefs = { ...d.prefs };
  // Each session carries a key, so a tap always changes the session that was tapped, whatever the order.
  const keyed = (list) => list.map((x) => ({ ...x, _k: x._k || x.id || Math.random().toString(36).slice(2) }));
  let slots = keyed(d.slots);
  let saving = false;

  const planCard = h("details", { class: "card plan-card" });
  const weekCard = h("div", { class: "card week-card" });
  const remindCard = h("div", { class: "card" });
  const nextBox = h("div");

  /** Every change is saved straight away: there is no separate "save" step to forget. */
  const save = async (next, message) => {
    const before = slots;
    slots = keyed(next);
    saving = true;
    drawWeek("saving");
    try {
      d = await api.put("/api/timetable", { slots, prefs, timezone: zone() });
      slots = keyed(d.slots);
      if (message) toast(next.length > slots.length ? `You can have up to ${slots.length} sessions a week.` : message);
    } catch (e) {
      slots = before;
      toast(e.message);
    } finally {
      saving = false;
      drawWeek(); drawNext(); drawRemind();
    }
  };
  const describe = (list) => list.map((x) => SHORT[x]).join(", ");

  const addOn = async (day = null) => {
    if (saving) return;
    const r = await sessionSheet({ slots, day, d, prefs });
    if (!r) return;
    const made = r.days.map((dd) => ({ day: dd, start: r.start, minutes: r.minutes, packId: r.packId, focus: r.focus, activity: r.activity }));
    await save([...slots, ...made], `Added: ${describe(r.days)} at ${fmt(r.start)}`);
  };
  const edit = async (k) => {
    if (saving) return;
    const i = slots.findIndex((x) => x._k === k);
    if (i < 0) return;
    const r = await sessionSheet({ slots, index: i, d, prefs });
    if (!r || saving) return;
    if (r.remove) return save(slots.filter((x) => x._k !== k), "Session removed");
    await save(slots.map((x) => (x._k === k ? { ...x, day: r.days[0], start: r.start, minutes: r.minutes, packId: r.packId, focus: r.focus, activity: r.activity } : x)), "Session updated");
  };

  function drawWeek(status = "") {
    const total = slots.reduce((n, s) => n + s.minutes, 0);
    const today = new Date().getDay();
    const titleOf = (id) => d.courses.find((c) => c.id === id)?.title;
    const toolOf = (s) => (d.options.activities || []).find((t) => t.id === (s.activity || "course"));
    const labelOf = (s) => {
      const t = toolOf(s), c = titleOf(s.packId);
      return !s.activity || s.activity === "course" ? c : t ? (c && t.course ? `${t.label}: ${c}` : t.label) : c;
    };
    const rows = ORDER.map((day) => {
      const items = slots.map((s, i) => ({ s, i })).filter((x) => x.s.day === day).sort((a, b) => a.s.start.localeCompare(b.s.start));
      const plus = h("button", { class: "icon-btn day-add", type: "button", "aria-label": `Add a session on ${d.options.days[day]}`, onclick: () => addOn(day) }, icon("plus"));
      return h("div", { class: "day-row" + (day === today ? " today" : "") + (items.length ? "" : " empty") },
        h("div", { class: "day-name" }, h("b", null, SHORT[day]), day === today ? h("small", null, "Today") : null),
        h("div", { class: "day-items" }, items.length ? items.map(({ s, i }) => h("button", { type: "button", class: "session-pill" + (s.activity ? ` tool-${s.activity}` : ""), disabled: saving, onclick: () => edit(s._k) },
          h("b", null, s.activity && toolOf(s) ? icon(toolOf(s).icon) : null, fmt(s.start)), h("span", null, `${s.minutes} min${labelOf(s) ? ` · ${labelOf(s)}` : ""}`), s.focus ? h("small", null, s.focus) : null)) : h("span", { class: "muted small" }, "Free")),
        plus);
    });
    weekCard.replaceChildren(
      h("div", { class: "row between week-head" },
        h("div", null, h("b", null, "Your week"), h("small", { class: "muted", style: { display: "block" } }, slots.length ? `${slots.length} session${slots.length === 1 ? "" : "s"} · ${hours(total)} a week` : "No sessions yet")),
        h("span", { class: "save-state", "aria-live": "polite" }, status === "saving" ? "Saving…" : slots.length ? h("span", null, icon("check"), "Saved") : "")),
      slots.length ? null : h("p", { class: "small muted", style: { margin: "6px 0 0" } }, "Add the times you can really keep — or let Simrah plan the week for you below."),
      h("div", { class: "week-board" }, rows),
      h("button", { class: "btn block", type: "button", style: { marginTop: "14px" }, onclick: () => addOn() }, icon("plus"), "Add a session"));
  }

  const chipGroup = (items, isOn, onToggle) => h("div", { class: "explain-chips" }, items.map(([v, label]) => {
    const b = h("button", { type: "button", class: "chip" + (isOn(v) ? " on" : ""), "aria-pressed": String(isOn(v)) }, label);
    b.addEventListener("click", () => { onToggle(v); drawPlan(); });
    return b;
  }));
  const planToggle = (key, label, sub) => {
    const input = h("input", { type: "checkbox", checked: !!prefs[key] });
    input.addEventListener("change", () => (prefs[key] = input.checked));
    return h("label", { class: "switch-row" }, h("span", null, h("b", null, label), h("small", null, sub)), h("span", { class: "switch" }, input, h("i")));
  };
  function drawPlan() {
    const hoursIn = h("input", { class: "input", type: "number", min: 1, max: 40, value: prefs.hoursPerWeek, style: { maxWidth: "120px" } });
    hoursIn.addEventListener("change", () => (prefs.hoursPerWeek = Number(hoursIn.value) || 5));
    const lengths = h("div", { class: "seg seg-even" }, d.options.lengths.map((m) => {
      const b = h("button", { type: "button", class: prefs.minutes === m ? "on" : "" }, `${m} min`);
      b.addEventListener("click", () => { prefs.minutes = m; drawPlan(); });
      return b;
    }));
    const make = h("button", { class: "btn block", type: "button" }, icon("sparkle"), slots.length ? "Replace my week with Simrah's plan" : "Plan my week");
    make.addEventListener("click", async () => {
      if (slots.length && !(await confirmDialog("Replace your week?", `Your ${slots.length} session${slots.length === 1 ? "" : "s"} will be replaced by Simrah's plan. You can change any session afterwards.`, "Replace"))) return;
      make.disabled = true;
      try {
        const r = await api.post("/api/timetable/suggest", { prefs });
        await save(r.slots, `Simrah planned ${r.slots.length} sessions. Tap any session to change it.`);
        planCard.open = false;
        weekCard.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch (e) { toast(e.message); } finally { make.disabled = false; }
    });
    planCard.replaceChildren(
      h("summary", null, h("span", { class: "plan-sum" }, companionFace(40), h("span", null, h("b", null, slots.length ? "Let Simrah re-plan your week" : "Let Simrah plan your week"), h("small", null, "Tell her when you can study; courses with a closer exam get more time, with mock exams and Deen Academy if you like."))), icon("next")),
      h("div", { class: "field" }, h("span", null, "Which days can you study?"),
        chipGroup(ORDER.map((i) => [i, SHORT[i]]), (v) => prefs.days.includes(v), (v) => (prefs.days = prefs.days.includes(v) ? prefs.days.filter((x) => x !== v) : [...prefs.days, v]))),
      h("div", { class: "field" }, h("span", null, "When do you focus best?"),
        chipGroup(d.options.times.map((t) => [t.id, `${t.label} · ${fmt(t.start)}`]), (v) => prefs.times.includes(v), (v) => (prefs.times = prefs.times.includes(v) ? prefs.times.filter((x) => x !== v) : [...prefs.times, v]))),
      h("div", { class: "field" }, h("span", null, "Session length"), lengths),
      h("label", { class: "field" }, h("span", null, "Hours a week"), hoursIn),
      d.options.exams ? planToggle("mocks", "A mock exam every week", "Timed, at the weekend, for the course whose exam is nearest.") : null,
      d.options.deen ? planToggle("deen", "Deen Academy", "Three short lessons a week and the week's Qur'an lesson on Friday, after Fajr unless you change them.") : null,
      make);
    if (!slots.length) planCard.open = true;
  }

  function drawNext() {
    nextBox.replaceChildren(d.next ? h("div", { class: "notice info next-session" }, icon("clock"), h("span", null, h("b", null, "Next session: "), `${SHORT[d.next.day]} ${fmt(d.next.start)}${d.next.course ? ` · ${d.next.course}` : ""} (${inWords(d.next.inMinutes)})`)) : null);
  }

  function emailBox(n) {
    const box = h("div", { class: "email-to" });
    const show = () => box.replaceChildren(
      h("small", { class: "muted" }, "Reminder email: ", h("b", null, n.emailTo || state.user.email), n.emailTo ? "" : " (your sign-in email)"),
      n.emailPending ? h("p", { class: "notice small", style: { margin: "8px 0 0" } }, `We sent a confirmation link to ${n.emailPending}. Reminders go there once you click it.`) : null,
      h("div", { class: "row", style: { gap: "8px", marginTop: "6px", flexWrap: "wrap" } },
        h("button", { class: "btn ghost small", type: "button", onclick: edit }, icon("pencil"), "Use a different email"),
        n.emailTo || n.emailPending ? h("button", { class: "btn ghost small", type: "button", onclick: () => save("") }, "Use my sign-in email") : null));
    const save = async (address) => {
      try {
        d = await api.post("/api/notify/email", { address });
        toast(address ? `Check ${address} and click the link to confirm.` : "Reminders will go to your sign-in email.");
        drawRemind();
      } catch (e) { toast(e.message); }
    };
    function edit() {
      const input = h("input", { class: "input", type: "email", placeholder: "e.g. you@gmail.com", value: n.emailPending || n.emailTo || "", autocomplete: "email" });
      const ok = h("button", { class: "btn small", type: "submit" }, "Send confirmation");
      const form = h("form", { class: "email-form" }, input, h("div", { class: "row", style: { gap: "8px" } }, ok, h("button", { class: "btn ghost small", type: "button", onclick: show }, "Cancel")));
      form.addEventListener("submit", async (e) => { e.preventDefault(); ok.disabled = true; await save(input.value.trim()); ok.disabled = false; });
      box.replaceChildren(h("small", { class: "muted" }, "We'll email a link to confirm it's yours. Until then, reminders keep going to your current address."), form);
      input.focus();
    }
    show();
    return box;
  }

  /** Encouraging nudges: one friendly message on days you haven't studied yet, at a time you choose. */
  function nudgeBox() {
    if (!nudges || state.config.features?.nudges === false) return null;
    const on = h("input", { type: "checkbox", checked: nudges.on });
    const times = ["07:00", "12:00", "16:00", "18:00", "19:00", "20:00", "21:00"];
    const time = h("select", { class: "input small-select", "aria-label": "Nudge time", disabled: !nudges.on }, [...new Set([...times, nudges.time])].sort().map((t) => h("option", { value: t, selected: nudges.time === t }, fmt(t))));
    const put = async (patch) => {
      try { nudges = await api.put("/api/me/nudges", patch); drawRemind(); toast(nudges.on ? `Nudges on, around ${fmt(nudges.time)}` : "Nudges off"); } catch (e) { toast(e.message); }
    };
    on.addEventListener("change", () => put({ on: on.checked }));
    time.addEventListener("change", () => put({ time: time.value }));
    return h("div", { class: "nudge-box" },
      h("hr", { class: "soft-hr" }),
      h("label", { class: "switch-row" }, h("span", null, h("b", null, "Encouraging nudges"), h("small", null, `On days you haven't studied yet, ${state.config.assistantName} sends one friendly message — your next lesson, flashcards due or your exam countdown. In the app, and on this phone when notifications are on.`)), h("span", { class: "switch" }, on, h("i"))),
      h("div", { class: "row", style: { gap: "10px", alignItems: "center", marginTop: "6px" } }, h("small", { class: "muted" }, "Around"), time));
  }

  function drawRemind() {
    const n = d.notify;
    const toggle = (on, label, sub, onChange, disabled) => {
      const input = h("input", { type: "checkbox", checked: on, disabled: !!disabled });
      input.addEventListener("change", () => onChange(input.checked, input));
      return h("label", { class: "switch-row" + (disabled ? " off" : "") }, h("span", null, h("b", null, label), h("small", null, sub)), h("span", { class: "switch" }, input, h("i")));
    };
    const setNotify = async (patch, input) => {
      try {
        d = await api.patch("/api/notify", { ...patch, timezone: zone() });
        drawRemind();
      } catch (e) { toast(e.message); if (input) input.checked = !input.checked; }
    };
    const lead = h("select", { class: "input small-select", "aria-label": "Remind me before" }, [0, 5, 10, 15, 30, 60].map((m) => h("option", { value: m, selected: n.lead === m }, m ? `${m} minutes before` : "At the start time")));
    lead.addEventListener("change", () => setNotify({ lead: Number(lead.value) }));
    const test = h("button", { class: "btn ghost small", type: "button" }, icon("bolt"), "Send me a test");
    test.addEventListener("click", async () => {
      test.disabled = true;
      try {
        const r = await api.post("/api/notify/test");
        toast(`Sent${r.push ? " to " + r.push + " device" + (r.push === 1 ? "" : "s") : ""}${r.email ? (r.push ? " and" : "") + " by email" : ""}.`);
      } catch (e) { toast(e.message); } finally { test.disabled = false; }
    });
    const calUrl = d.calendar.url || location.origin + d.calendar.path;
    const webcal = calUrl.replace(/^https?:/, "webcal:");
    const copy = h("button", { class: "btn ghost small", type: "button" }, icon("copy"), "Copy link");
    copy.addEventListener("click", async () => { try { await navigator.clipboard.writeText(calUrl); toast("Calendar link copied"); } catch { toast(calUrl); } });
    remindCard.replaceChildren(
      h("div", { class: "row between" }, h("b", null, "Reminders"), h("span", { class: "plan-chip" }, "Optional")),
      h("p", { class: "small muted", style: { margin: "4px 0 12px" } }, "Study session reminders follow your timetable. Daily career briefs have their own setting below."),
      toggle(n.push, "Phone & browser notifications", d.channels.subscribed ? `On for ${d.channels.subscribed} device${d.channels.subscribed === 1 ? "" : "s"}` : "A notification on this device before each session", async (on, input) => {
        if (!on) return setNotify({ push: false }, input);
        try { d = await enablePush(d.channels.pushKey); drawRemind(); toast("Notifications are on for this device"); } catch (e) { input.checked = false; toast(e.message); }
      }, !d.channels.push),
      toggle(n.email, "Email reminders", d.channels.email ? `To ${n.emailTo || state.user.email}` : "Not available yet — your administrator hasn't set up email.", (on, input) => setNotify({ email: on }, input), !d.channels.email),
      state.user.profile?.role && state.config.features?.futureReady !== false
        ? toggle(n.dailyBriefs !== false, "Daily AI brief", "One short field-matched brief each day, in your inbox and on the Dashboard; it also reaches this phone when phone notifications are enabled.", (on, input) => setNotify({ dailyBriefs: on }, input)) : null,
      d.channels.email ? emailBox(n) : null,
      d.channels.email ? toggle(n.news !== false, "Greetings and announcements by email", "Occasional messages for holidays and special days, and news about the app. You always get them in the app too.", (on, input) => setNotify({ news: on }, input)) : null,
      h("div", { class: "row between", style: { gap: "10px", marginTop: "10px", flexWrap: "wrap" } }, lead, n.push || n.email ? test : null),
      nudgeBox(),
      h("hr", { class: "soft-hr" }),
      h("b", null, "Add to your calendar"),
      h("p", { class: "small muted", style: { margin: "4px 0 10px" } }, "Your sessions appear in Google, Apple or Outlook Calendar — with their own reminders — and update when you change your timetable."),
      h("div", { class: "row", style: { gap: "8px", flexWrap: "wrap" } },
        h("a", { class: "btn soft small", href: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`, target: "_blank", rel: "noopener" }, icon("calendar"), "Google Calendar"),
        h("a", { class: "btn soft small", href: webcal }, icon("calendar"), "Apple / Outlook"),
        copy),
      h("p", { class: "tiny muted", style: { marginTop: "8px" } }, "Keep this link private — anyone with it can see your study times."));
  }

  drawPlan(); drawWeek(); drawNext(); drawRemind();
  const flag = new URLSearchParams(location.search).get("email");
  if (flag === "confirmed") toast("Email confirmed — reminders will go there.");
  if (flag === "invalid") toast("That confirmation link has expired or was already used. Ask for a new one below.");
  if (flag) history.replaceState(history.state, "", "/timetable");
  main.replaceChildren(
    h("h2", { class: "page-title" }, "Study timetable"),
    h("p", { class: "lead" }, "A realistic week you can keep: your courses, mock exams, flashcards and Deen Academy. Tap a day to add a session, or tap a session to change it."),
    nextBox, weekCard, planCard, remindCard,
  );
}
