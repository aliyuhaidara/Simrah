import { api } from "../api.js";
import { confirmDialog, h, icon, scene, sheet, toast } from "../ui.js";
import { FIVE, PRAYERS } from "../deen/prayer.js";
import { JUZ, SURAHS } from "../deen/quran.js";
import { RULES, addDays, daysBetween, prayersOnPurity, rulesFor, whereNow } from "../deen/cycle.js";
import { deenData, deenHead, forgetDeen, isMale, logDay, now } from "./deen.js";

/*
 * v1.30 the tools that care for a learner's own needs (My Deen → Tools):
 *   /deen/cycle   the period and purity guide for sisters: where she is by her school's rules, and what to do
 *   /deen/qada    make-up prayers owed, per prayer, with a plan to finish
 *   /deen/khatm   finishing the Qur'an in a set number of days, a juz at a time
 */
const today = () => new Date().toLocaleDateString("en-CA");
const nice = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
const pname = (id) => PRAYERS.find((p) => p.id === id)?.name || id;

/* ---------- the period and purity guide ---------- */
export async function deenCycle({ main, setTitle }) {
  setTitle("Period & purity guide", "/deen?tab=tools");
  main.className = "main deen-main narrow";
  const d = await deenData({ fresh: true });
  if (isMale(d)) return main.replaceChildren(h("div", { class: "empty" }, scene("securing"), h("h3", null, "This guide is for sisters"), h("a", { class: "btn soft", href: "/deen?tab=tools", "data-link": "" }, "My Deen tools")));
  let cycles = (await api.get("/api/deen/cycles")).cycles;
  const madhhab = d.settings.madhhab || "maliki";
  const r = rulesFor(madhhab);
  const box = h("div", { class: "dn-stack" });

  const setExcused = async (on) => {
    try { await api.put("/api/deen/settings", { excused: on }); await logDay(now(d).key, { excused: on }); d.settings.excused = { on }; } catch { /* the guide still works */ }
    forgetDeen();
  };
  const pickDay = (title, label, { kind = false, min = null } = {}) => sheet(title, (done) => {
    const day = h("input", { class: "input", type: "date", value: today(), max: today(), min: min || undefined });
    let k = "hayd";
    const kinds = kind ? h("div", { class: "dn-seg-row" }, [["hayd", "My period"], ["nifas", "After childbirth (nifas)"]].map(([id, n]) => h("button", { class: "chip", type: "button", "aria-pressed": String(id === k), onclick: (e) => { k = id; for (const b of kinds.children) b.setAttribute("aria-pressed", String(b === e.currentTarget)); } }, n))) : null;
    return h("div", { class: "stack" }, kinds, h("label", { class: "field" }, h("span", null, label), day),
      h("button", { class: "btn block", type: "button", onclick: () => done(day.value ? { day: day.value, kind: k } : null) }, icon("check"), "Save"));
  });

  const started = async () => {
    const v = await pickDay("It has started", "The day the bleeding started", { kind: true });
    if (!v) return;
    try { cycles = (await api.post("/api/deen/cycles", { kind: v.kind, start: v.day })).cycles; await setExcused(true); draw(); toast("Noted. Prayers and fasting are paused, and so is your streak."); } catch (e) { toast(e.message); }
  };
  const stopped = async (open) => {
    const v = await pickDay("It has stopped", "The day it stopped (when you saw purity)", { min: open.start });
    if (!v) return;
    try {
      cycles = (await api.put(`/api/deen/cycles/${open.id}`, { kind: open.kind, start: open.start, end: v.day, note: open.note })).cycles;
      await setExcused(false);
      draw(v.day === today());
    } catch (e) { toast(e.message); }
  };

  const statusCard = (w, justPure) => {
    const open = w.open;
    const stopBtn = open ? h("button", { class: "btn gold block", type: "button", onclick: () => stopped(open) }, icon("check"), "It has stopped") : null;
    if (w.state === "pure") {
      const t = now(d);
      const pray = justPure ? prayersOnPurity(t.times, t.nowMin, madhhab) : [];
      return h("section", { class: "dn-cyc pure" },
        h("small", null, "Purity (tuhr)"), h("h2", null, justPure ? "You're pure again. Alhamdulillah" : "You're in purity"),
        h("p", null, justPure ? "Make ghusl, then pray. You don't make up the prayers of the days off, only the Ramadan fasts you missed." : "Pray and fast as usual."),
        pray.length ? h("p", { class: "dn-cyc-pray" }, icon("mosque"), ` Pray now, after your ghusl: ${pray.map(pname).join(" and ")}${madhhab === "maliki" ? " (in the Maliki school, purity with time left for a rak'ah makes the prayer due)" : ""}.`) : null,
        w.next ? h("p", { class: "dn-cyc-next" }, icon("calendar"), w.inDays > 0 ? ` Next period expected around ${nice(w.next)} (in ${w.inDays} day${w.inDays === 1 ? "" : "s"}).` : ` Your period was expected around ${nice(w.next)}.`) : h("p", { class: "small muted" }, "Note two or three periods and I'll tell you when to expect the next."),
        h("button", { class: "btn block", type: "button", onclick: started }, icon("drop"), "My period started"));
    }
    if (w.state === "nifas") return h("section", { class: "dn-cyc on" },
      h("small", null, "After childbirth (nifas)"), h("h2", null, `Day ${w.day} of nifas`),
      h("p", null, `No prayer or fasting. As soon as the bleeding stops, even before ${r.nifasMax} days, make ghusl and pray. If it goes on past ${nice(w.until)} (${r.nifasMax} days in the ${r.name} school), make ghusl and pray from then.`), stopBtn);
    if (w.state === "period") return h("section", { class: "dn-cyc on" },
      h("small", null, "Your period (hayd)"), h("h2", null, `Day ${w.day}`),
      h("p", null, "No prayer and no fasting now, and you don't make up these prayers later. Dhikr, du'a and listening to the Qur'an still count."),
      h("p", { class: "dn-cyc-next" }, icon("clock"), w.habit ? ` Your usual is about ${w.habit} days.` : "", ` If it goes past ${nice(w.until)} (day ${w.max}), it is no longer a period: make ghusl and pray.`), stopBtn);
    if (w.state === "istizhar") return h("section", { class: "dn-cyc wait" },
      h("small", null, "Waiting (istizhar)"), h("h2", null, `Day ${w.day}, past your usual ${w.habit}`),
      h("p", null, `In the Maliki school, when bleeding goes past your usual length you wait up to three more days (never past 15), until ${nice(w.until)}. If it stops by then, it was your period. If it goes on, make ghusl and pray: the rest is istihadah.`), stopBtn);
    if (w.state === "tooSoon") return h("section", { class: "dn-cyc warn" },
      h("small", null, "Too soon after your last period"), h("h2", null, "Pray and fast"),
      h("p", null, `Only ${w.gap} day${w.gap === 1 ? "" : "s"} of purity since your last period. At least ${w.tuhr} days must pass in the ${r.name} school, so this bleeding is istihadah: pray and fast as normal${madhhab === "maliki" ? ", and making wudu for each prayer is recommended" : ", with wudu for each prayer"}. If it continues past day ${w.tuhr} of purity, a new period may begin; ask a scholar if unsure.`), stopBtn);
    return h("section", { class: "dn-cyc warn" },
      h("small", null, w.nifas ? "Past the limit of nifas" : "Past the limit of a period"), h("h2", null, "Make ghusl and pray"),
      h("p", null, `This is istihadah (irregular bleeding), not ${w.nifas ? "nifas" : "a period"}. Make ghusl once now, then pray and fast as normal${madhhab === "maliki" ? ". In the Maliki school it doesn't break your wudu, but a fresh wudu for each prayer is recommended" : ", with a fresh wudu for each prayer"}. Intimacy is allowed. If it goes on for a long time, see a doctor too.`), stopBtn);
  };

  const history = () => cycles.length ? h("section", null, h("h3", { class: "section-title" }, "Your record"),
    h("ul", { class: "dn-cyc-list" }, cycles.map((c) => h("li", null,
      h("span", { class: "dn-tile-ico" }, icon(c.kind === "nifas" ? "family" : "drop")),
      h("div", { class: "grow" }, h("b", null, `${nice(c.start)} → ${c.end ? nice(c.end) : "now"}`), h("small", null, `${c.kind === "nifas" ? "Nifas" : "Period"} · ${c.end ? `${daysBetween(c.start, c.end) + 1} days` : `day ${daysBetween(c.start, today()) + 1}`}`)),
      h("button", { class: "icon-btn", type: "button", "aria-label": "Remove", onclick: async () => {
        try { cycles = (await api.del(`/api/deen/cycles/${c.id}`)).cycles; draw(); } catch (e) { toast(e.message); }
      } }, icon("trash")))))) : null;

  const rulings = () => h("section", { class: "dn-stack" }, h("h3", { class: "section-title" }, `What to do · ${r.name} school`),
    rule("During the days off", [
      "Don't pray or fast. The prayers are forgiven, not made up; the Ramadan fasts are made up later (Sahih Muslim 335, from 'A'ishah).",
      "No tawaf of the Ka'bah, no staying in the mosque, and no intimacy until she is pure and has made ghusl (Qur'an 2:222).",
      madhhab === "maliki" ? "In the Maliki school she may recite the Qur'an from memory, and read from the mushaf while learning or teaching. Otherwise, touching the mushaf waits until purity." : "Reciting from the mushaf and touching it wait until purity; dhikr and du'a are open to her.",
      "Dhikr, du'a, istighfar, salawat on the Prophet ﷺ, listening to the Qur'an, charity and learning all carry on. Your azkar streak counts.",
    ]),
    rule("When it stops", [
      "Purity is known by dryness or the clear white discharge (al-qassah al-bayda'), which the Maliki school counts as the stronger sign for a woman who sees it.",
      "Make ghusl: intention, wash the private parts, wudu, then pour water over the whole body three times, rubbing it in (dalk is required in the Maliki school) and reaching the roots of the hair.",
      madhhab === "maliki" ? "If she becomes pure with time for a rak'ah before sunset, Dhuhr and 'Asr are due (with time for five, both; for less, 'Asr). Before Fajr, Maghrib and 'Isha are due the same way." : "Pray the prayer whose time she is in when she becomes pure.",
      "Make up every Ramadan day you missed before the next Ramadan. Note them under Fasts to make up, above.",
    ]),
    rule("Istihadah: bleeding that isn't a period", [
      `Bleeding past the limit (${r.max} days${madhhab === "maliki" ? ", or her usual plus three" : ""}), or before ${r.tuhr} days of purity have passed, is istihadah.`,
      madhhab === "maliki" ? "She makes ghusl once, then prays, fasts and may be intimate. The bleeding doesn't break her wudu in the Maliki school; a fresh wudu for each prayer is recommended." : "She makes ghusl once, then prays and fasts, making a fresh wudu for each prayer.",
      "If she can tell her period's blood (darker, thicker, with its smell) from the rest, she goes by that after enough days of purity. Ask a scholar for an unusual pattern.",
    ]),
    rule("After childbirth (nifas)", [
      `At most ${r.nifasMax} days in the ${r.name} school. There is no minimum: when it stops, she makes ghusl and prays, even after a few days.`,
      "Bleeding after the limit is istihadah. Fasts missed are made up; prayers are not.",
    ]),
    h("details", { class: "card flat dn-rule" }, h("summary", null, h("b", null, "The four schools side by side")),
      h("table", { class: "dn-cyc-table" }, h("thead", null, h("tr", null, h("th", null, ""), h("th", null, "Period max"), h("th", null, "Purity min"), h("th", null, "Nifas max"))),
        h("tbody", null, Object.entries(RULES).map(([k, x]) => h("tr", { class: k === madhhab ? "on" : "" }, h("td", null, x.name), h("td", null, `${x.max} days`), h("td", null, `${x.tuhr} days`), h("td", null, `${x.nifasMax} days`))))),
      h("p", { class: "tiny muted" }, "The Hanafi school also sets a minimum period of three days. Change your school in My Deen settings.")));
  const rule = (title, items) => h("details", { class: "card flat dn-rule" }, h("summary", null, h("b", null, title)), h("ul", null, items.map((x) => h("li", null, x))));

  const draw = (justPure = false) => {
    const w = whereNow(cycles, madhhab, today());
    box.replaceChildren(
      statusCard(w, justPure),
      h("a", { class: "card flat dn-special", href: "/deen/fasting", "data-link": "" }, icon("moon"), h("div", { class: "grow" }, h("b", null, "Fasts to make up"), h("small", null, `${Math.max(0, d.settings.qada.owed - d.settings.qada.made)} Ramadan days noted`)), icon("next")),
      rulings(), history(),
      h("p", { class: "tiny muted center" }, icon("lock"), " Private: only you see this, not your family circles and not the administrators. These are the general rulings; for an unusual pattern ask a scholar, and see a doctor for pain or very heavy bleeding."));
  };
  main.replaceChildren(deenHead("Period & purity guide", `For sisters: where you are, and what to do, by the ${r.name} school.`, "drop"), box);
  draw();
}

/* ---------- make-up prayers ---------- */
export async function deenQada({ main, setTitle }) {
  setTitle("Make-up prayers", "/deen?tab=tools");
  main.className = "main deen-main narrow";
  const d = await deenData({ fresh: true });
  const q = Object.fromEntries(FIVE.map((k) => [k, { ...(d.settings.prayerQada?.[k] || { owed: 0, made: 0 }) }]));
  const box = h("div", { class: "dn-stack" });
  let timer = null;
  const save = () => { clearTimeout(timer); timer = setTimeout(() => api.put("/api/deen/settings", { prayerQada: q }).then(() => forgetDeen()).catch((e) => toast(e.message)), 500); };
  const left = (k) => Math.max(0, q[k].owed - q[k].made);
  const draw = () => {
    const total = FIVE.reduce((n, k) => n + left(k), 0);
    const perDay = 5;
    box.replaceChildren(
      h("section", { class: "dn-qada-hero" },
        h("b", null, String(total)), h("small", null, total === 1 ? "prayer left to make up" : "prayers left to make up"),
        total ? h("p", null, `With one make-up after each of the five prayers, you'll finish in about ${Math.ceil(total / perDay)} day${Math.ceil(total / perDay) === 1 ? "" : "s"}. More when you can.`) : h("p", null, "Nothing owed. Alhamdulillah.")),
      h("div", { class: "dn-qada-rows" }, FIVE.map((k) => h("div", { class: "dn-qada-row" },
        h("div", { class: "grow" }, h("b", null, pname(k)), h("small", null, `${q[k].made} made of ${q[k].owed} owed`), h("i", { class: "dn-track-bar", style: { "--p": `${q[k].owed ? (q[k].made / q[k].owed) * 100 : 0}%` } })),
        h("span", { class: "dn-qada-left" }, String(left(k))),
        h("button", { class: "btn small", type: "button", disabled: !left(k), onclick: () => { q[k].made++; save(); draw(); } }, icon("check"), "Made one")))),
      h("details", { class: "card flat dn-rule" }, h("summary", null, h("b", null, "How many do I owe?")),
        h("div", { class: "stack" },
          h("p", { class: "small" }, "Count from when you reached puberty (or became Muslim). Your best honest estimate is enough; take the higher number when unsure."),
          (() => {
            const yrs = h("input", { class: "input", type: "number", min: 0, max: 60, step: "0.5", placeholder: "Years" });
            const mon = h("input", { class: "input", type: "number", min: 0, max: 11, placeholder: "Months" });
            return h("div", { class: "row wrap", style: { gap: "8px" } }, yrs, mon, h("button", { class: "btn soft", type: "button", onclick: () => {
              const days = Math.round((Number(yrs.value) || 0) * 365 + (Number(mon.value) || 0) * 30);
              if (!days) return toast("Enter the years or months you missed.");
              for (const k of FIVE) q[k].owed += days;
              save(); draw(); toast(`Added ${days} days of each prayer.`);
            } }, icon("plus"), "Add"));
          })(),
          h("div", { class: "dn-qada-edit" }, FIVE.map((k) => h("label", { class: "field" }, h("span", null, `${pname(k)} owed`),
            h("input", { class: "input", type: "number", min: 0, max: 50000, value: q[k].owed, onchange: (e) => { q[k].owed = Math.max(0, Math.round(Number(e.target.value) || 0)); q[k].made = Math.min(q[k].made, q[k].owed); save(); draw(); } })))))),
      h("details", { class: "card flat dn-rule" }, h("summary", null, h("b", null, "The rulings")),
        h("ul", null,
          h("li", null, "A prayer missed, even for a reason, must be made up; the Maliki school says as soon as you can, as much as you can each day without harming your livelihood or health (Sahih Muslim 684: “Whoever forgets a prayer or sleeps through it, let him pray it when he remembers.”)."),
          h("li", null, "Pray each make-up as it was missed: two rak'ahs for Fajr, four for Dhuhr, 'Asr and 'Isha (two if missed while travelling), three for Maghrib. Pray them aloud or quietly as the original."),
          h("li", null, "A few missed prayers (five or fewer) are prayed in order, before the prayer that is due now, in the Maliki school. Many are prayed in order as best you can."),
          h("li", null, "Making up is allowed at any time, even after Fajr and 'Asr. Sincere repentance comes with it."),
          h("li", null, "A sister doesn't make up the prayers of her period or nifas."))),
      h("p", { class: "tiny muted center" }, "Only you see this."));
  };
  main.replaceChildren(deenHead("Make-up prayers", "Prayers you owe, one at a time, until none are left.", "clock"), box);
  draw();
}

/* ---------- the khatm planner ---------- */
export async function deenKhatm({ main, setTitle }) {
  setTitle("Khatm planner", "/deen?tab=tools");
  main.className = "main deen-main narrow";
  const d = await deenData({ fresh: true });
  let k = d.settings.khatm;
  const box = h("div", { class: "dn-stack" });
  const save = async (v) => {
    try { const r = await api.put("/api/deen/settings", { khatm: v }); k = r.settings ? r.settings.khatm : v; forgetDeen(); } catch (e) { toast(e.message); }
    draw();
  };
  const juzLink = (n) => `/deen/quran/${JUZ[n - 1][0]}?a=${JUZ[n - 1][1]}`;
  const draw = () => {
    if (!k) {
      const opts = [[3, "3 days"], [7, "A week"], [10, "10 days"], [15, "15 days"], [30, "A month"], [60, "Two months"]];
      box.replaceChildren(
        h("section", { class: "dn-khatm-hero" }, h("p", { class: "dn-ar", dir: "rtl", lang: "ar" }, "خَتْمُ الْقُرْآن"),
          h("h2", null, "Finish the whole Qur'an"), h("p", null, "Choose how long. I'll share the 30 juz over the days and show you today's portion.")),
        h("div", { class: "dn-khatm-pick" }, opts.map(([n, label]) => h("button", { class: "dn-choice", type: "button", onclick: () => save({ days: n, start: today(), done: [] }) },
          h("span", { class: "grow" }, h("b", null, label), h("small", null, n <= 30 ? `${Math.round((30 / n) * 10) / 10} juz a day` : `A juz every ${n / 30} days`)), icon("next")))),
        h("p", { class: "tiny muted center" }, "'Abdullah ibn 'Amr was told to finish it in a month, then no less than three days (Sahih al-Bukhari 5052)."));
      return;
    }
    const day = Math.max(1, daysBetween(k.start, today()) + 1);
    const done = new Set(k.done);
    const shouldBe = Math.min(30, Math.ceil((day / k.days) * 30));
    const todays = [];
    for (let n = Math.ceil(((day - 1) / k.days) * 30) + 1; n <= shouldBe; n++) todays.push(n);
    const behind = Math.max(0, shouldBe - done.size);
    const finished = done.size === 30;
    box.replaceChildren(
      h("section", { class: "dn-khatm-hero" + (finished ? " done" : "") },
        h("div", { class: "dn-school-ring big", style: { "--p": `${(done.size / 30) * 100}%` } }, h("b", null, String(done.size)), h("small", null, "of 30")),
        h("div", { class: "grow" },
          h("small", null, `Day ${Math.min(day, k.days)} of ${k.days} · ends ${nice(addDays(k.start, k.days - 1))}`),
          h("h2", null, finished ? "Khatm complete. MashaAllah!" : todays.length && todays.every((n) => done.has(n)) ? "Today's portion is done" : todays.length ? `Today: juz ${todays.length > 1 ? `${todays[0]} to ${todays.at(-1)}` : todays[0]}` : "Keep going"),
          h("p", null, finished ? "Make the du'a of khatm, and may Allah accept it." : behind > todays.length ? `${behind} juz to catch up, including today's.` : day > k.days ? "Past your plan. Finish at your own pace." : "On track, alhamdulillah."),
          !finished && todays[0] ? h("a", { class: "btn gold small", href: juzLink(todays.find((n) => !done.has(n)) || todays[0]), "data-link": "" }, icon("play"), "Read today's portion") : null)),
      h("div", { class: "dn-juz-grid" }, Array.from({ length: 30 }, (_, i) => i + 1).map((n) => h("button", {
        class: "dn-juz" + (done.has(n) ? " done" : "") + (todays.includes(n) ? " today" : ""), type: "button", "aria-pressed": String(done.has(n)), "aria-label": `Juz ${n}${done.has(n) ? ", read" : ""}`,
        onclick: () => { const v = done.has(n) ? k.done.filter((x) => x !== n) : [...k.done, n]; k = { ...k, done: v }; save(k); if (v.length === 30 && !done.has(n)) toast("Khatm complete! May Allah accept it from you."); },
      }, h("b", null, String(n)), h("small", null, SURAHS[JUZ[n - 1][0] - 1].name)))),
      h("p", { class: "tiny muted center" }, "Tap a juz when you've read it."),
      h("div", { class: "row wrap center", style: { gap: "8px" } },
        h("button", { class: "btn ghost small", type: "button", onclick: async () => { if (await confirmDialog("Start a new plan?", "This plan's ticks are cleared.", "Start again")) save(null); } }, icon("refresh"), "New plan")));
  };
  main.replaceChildren(deenHead("Khatm planner", "Finish the Qur'an in the time you choose.", "quran"), box);
  draw();
}
