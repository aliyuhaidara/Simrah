// v2.92 Pray: a guided time with a gentle timer, prayers for every need, the historic prayers, the rosary, and a private
// prayer journal where answered prayers become testimonies.
import { api } from "../api.js";
import { confirmDialog, h, icon, sheet, toast } from "../ui.js";
import { ACTS, HISTORIC, MYSTERIES, NEEDS, mysteryToday } from "../faith/prayers.js";
import { btn, busy, copyText, lastData, link, listenButton, loading, logDay, mySettings, nice, page, refLink, row, setLocal, tabs, today, trouble, verseCard } from "./faith.js";
import { say, stop as stopVoice } from "../voice.js";

const words = async (refs) => { const v = mySettings().version === "web" ? "web" : "kjv"; return (await api.get(`/api/faith/verses?v=${v}&refs=${encodeURIComponent(refs.join("|"))}`, { quiet: true })).verses; };
const lines = (t) => h("p", { class: "fa-lines" }, t.split("\n").flatMap((l, i) => (i ? [h("br"), l] : [l])));
async function openNeed(id) {
  const n = NEEDS.find((x) => x[0] === id); if (!n) return; const verse = h("div");
  words([n[3]]).then(([v]) => v && verse.replaceChildren(verseCard(v, { tools: false }))).catch(() => verse.replaceChildren(refLink(n[3])));
  return sheet(n[1], (close) => h("div", { class: "fa-needsheet" }, verse, h("p", { class: "fa-pray-text" }, n[4]), h("div", { class: "fa-btns" }, btn("Amen", "check", () => { logDay({ pray: true }); toast("Amen. It's marked in your day."); close(); }, ""), listenButton(n[4], "Pray with me"), btn("Copy", "copy", () => copyText(n[4])))), { cls: "fa-sheet" }).then(() => stopVoice());
}
export async function faithPray(ctx) {
  const main = page(ctx, "Pray"), need = ctx.query.get("need"), d = lastData();
  main.replaceChildren(tabs("/faith/pray"),
    h("section", { class: "fa-hero s-pray" }, h("p", { class: "fa-season" }, "A quiet place"), h("h1", null, "How long do you have?"), h("p", null, "Simrah will lead you gently, step by step."), h("div", { class: "fa-mins" }, [3, 5, 10, 20].map((m) => h("a", { href: `/faith/pray/time?m=${m}`, "data-link": "" }, h("b", null, String(m)), "min")))),
    row("/faith/pray/journal", "heart", "Prayer journal", d?.prayers?.n ? `${d.prayers.n} prayer${d.prayers.n === 1 ? "" : "s"}, ${d.prayers.a || 0} answered` : "Write what you're asking, and see God answer"),
    h("h2", { class: "fa-h" }, "What is on your heart?"), h("div", { class: "fa-needs" }, NEEDS.map(([id, t, ic]) => h("button", { type: "button", onclick: () => openNeed(id) }, icon(ic), t))),
    h("h2", { class: "fa-h" }, "Prayers of the Church"), ...HISTORIC.map(([id, t, sub, body]) => h("details", { class: "fa-fold", id: `p-${id}` }, h("summary", null, h("b", null, t), h("small", null, sub)), lines(body), h("div", { class: "fa-btns" }, listenButton(body.replace(/\n+/g, " "), "Listen"), btn("Copy", "copy", () => copyText(body))))),
    h("h2", { class: "fa-h" }, "More ways to pray"), row("/faith/pray/rosary", "beads", "The Rosary", "With today's mysteries. A Catholic devotion"), fastRow(d));
  if (need) openNeed(need);
}
function fastRow(d) {
  const on = !!d?.today?.fast, b = h("button", { class: "fa-row", type: "button", "aria-pressed": String(on) }), draw = (v) => { b.setAttribute("aria-pressed", String(v)); b.replaceChildren(h("span", { class: "fa-ic" }, icon("leaf")), h("span", { class: "grow" }, h("b", null, v ? "You're fasting today" : "Fasting today?"), h("small", null, v ? "Drink water. Turn each hunger into a prayer. Tap to end." : "Tap to mark it. Skip food only if you are well.")), v ? icon("check") : null); };
  let v = on; draw(v); b.addEventListener("click", () => { v = !v; logDay({ fast: v }); draw(v); if (v) toast("The Lord bless your fast. If you're ill, pregnant or on medicine, fast from something else."); }); return b;
}

/* ---------- a guided time ---------- */
export async function prayerTime(ctx) {
  const main = page(ctx, "Time with God", "/faith/pray", "fa-time"), mins = Math.max(1, Math.min(60, Number(ctx.query.get("m")) || 5)), all = ACTS.reduce((n, a) => n + a[3], 0), steps = ACTS.map(([t, w, ref, share]) => ({ t, w, ref, secs: Math.round((mins * 60 * share) / all) }));
  let i = 0, left = steps[0].secs, on = true, voice = false, tick = 0, lock = null; const vs = await words(steps.map((s) => s.ref)).catch(() => []); if (!main.isConnected) return;
  const count = h("b"), ringEl = h("div", { class: "fa-ring" }, count, h("small")), body = h("div", { class: "fa-tbody" });
  const show = () => { count.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`; ringEl.style.setProperty("--p", String(1 - left / steps[i].secs)); };
  const draw = () => { const s = steps[i]; ringEl.lastChild.textContent = `${i + 1} of ${steps.length}`; body.replaceChildren(h("h1", null, s.t), h("p", { class: "fa-lead" }, s.w), vs[i] ? verseCard(vs[i], { tools: false }) : null); show(); if (voice) say(`${s.t}. ${s.w}`, { rate: 0.9 }); };
  const end = () => { clearInterval(tick); lock?.release?.().catch(() => {}); logDay({ pray: true, minutes: mins }); main.replaceChildren(h("div", { class: "fa-card fa-done" }, icon("pray"), h("h1", null, "Amen"), h("p", null, `${mins} minutes with your Father. Go in peace.`), link("/faith/pray/journal", "Write it in my journal", "pencil", "btn"), link("/faith", "Back to today", "sun"))); };
  const move = (n) => { i += n; if (i < 0) i = 0; if (i >= steps.length) return end(); left = steps[i].secs; draw(); navigator.vibrate?.(60); };
  const pause = h("button", { class: "btn", type: "button", onclick: () => { on = !on; pause.replaceChildren(icon(on ? "pause" : "play"), on ? "Pause" : "Go on"); } }, icon("pause"), "Pause"), sound = h("button", { class: "btn soft", type: "button", "aria-pressed": "false", onclick: () => { voice = !voice; sound.setAttribute("aria-pressed", String(voice)); if (voice) draw(); else stopVoice(); } }, icon("speaker"), "Voice");
  main.replaceChildren(ringEl, body, h("div", { class: "fa-btns" }, pause, sound, btn("Next", "next", () => move(1)))); draw();
  tick = setInterval(() => { if (!main.contains(ringEl)) return clearInterval(tick); if (!on) return; if (--left <= 0) move(1); else show(); }, 1000);
  ctx.onCleanup?.(() => { clearInterval(tick); lock?.release?.().catch(() => {}); }); navigator.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => {});
}

/* ---------- the rosary ---------- */
const PR = Object.fromEntries(HISTORIC.map((p) => [p[0], p]));
export async function rosary(ctx) {
  const main = page(ctx, "The Rosary", "/faith/pray", "fa-time"), key = MYSTERIES[ctx.query.get("set")] ? ctx.query.get("set") : mysteryToday(new Date().getDay()), [name, list] = MYSTERIES[key]; let i = -1; const vs = await words(list.map((m) => m[1])).catch(() => []); if (!main.isConnected) return;
  const our = PR.lords[3].split("\n\n")[0] + "\nAmen.", beads = [["The Sign of the Cross", "In the name of the Father, and of the Son, and of the Holy Spirit. Amen."], ["The Apostles' Creed", PR.apostles[3]], ["Our Father", our], ...[1, 2, 3].map((n) => [`Hail Mary, ${n} of 3`, PR.hail[3], "For faith, hope and love"]), ["Glory Be", PR.gloria[3]], ...list.flatMap(([t], d) => [[t, null, `Mystery ${d + 1} of 5`, d], ["Our Father", our], ...Array.from({ length: 10 }, (_, n) => [`Hail Mary, ${n + 1} of 10`, PR.hail[3], t]), ["Glory Be", PR.gloria[3], t]]), ["Closing prayer", "Thank you, Lord, for the life, death and resurrection of your Son. Help us to live what these mysteries teach, and to receive what they promise. Through Christ our Lord. Amen."]];
  const draw = () => {
    if (i < 0) return main.replaceChildren(h("h1", null, name), h("p", null, "The mysteries for today. Tap anywhere to move to the next bead; the prayers are on the screen."), h("ol", { class: "fa-myst" }, list.map(([t, r]) => h("li", null, t, " ", refLink(r)))), btn("Begin", "play", () => { i = 0; draw(); }, ""), h("h2", { class: "fa-h" }, "Other mysteries"), h("div", { class: "fa-btns" }, Object.entries(MYSTERIES).filter(([k]) => k !== key).map(([k, [n]]) => link(`/faith/pray/rosary?set=${k}`, n, ""))));
    if (i >= beads.length) { logDay({ pray: true, minutes: 15 }); return main.replaceChildren(h("div", { class: "fa-card fa-done" }, icon("beads"), h("h1", null, "Amen"), h("p", null, "You've prayed the Rosary."), link("/faith", "Back to today", "sun", "btn"))); }
    const [t, w, sub, m] = beads[i]; main.replaceChildren(h("div", { class: "fa-bead", role: "button", tabindex: "0", "aria-label": "Next prayer", onclick: () => { i++; draw(); navigator.vibrate?.(20); }, onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); i++; draw(); } } }, h("progress", { max: beads.length, value: i }), sub ? h("p", { class: "fa-kick" }, sub) : null, h("h1", null, t), w ? lines(w) : vs[m] ? verseCard(vs[m], { tools: false }) : refLink(list[m][1]), h("small", null, "Tap for the next prayer")), h("div", { class: "fa-btns" }, i ? btn("Back", "", () => { i--; draw(); }) : null));
    main.querySelector(".fa-bead").focus({ preventScroll: true });
  }; draw();
}

/* ---------- the journal ---------- */
export async function prayerJournal(ctx) {
  const main = page(ctx, "Prayer journal", "/faith/pray"); main.replaceChildren(loading()); let list; try { list = (await api.get("/api/faith/prayers")).prayers; } catch (e) { return main.replaceChildren(trouble(e, () => prayerJournal(ctx))); }
  let show = "open"; const box = h("div", { class: "fa-prayers" }), text = h("textarea", { class: "input", rows: 3, maxlength: 800, placeholder: "Lord, I'm asking you for…", "aria-label": "A new prayer" }), who = h("input", { class: "input", maxlength: 40, placeholder: "For whom? (optional)", "aria-label": "For whom" });
  const seg = h("div", { class: "fa-seg" }), use = (r) => { list = r.prayers; const d = lastData(); if (d) setLocal({ prayers: { n: list.length, a: list.filter((p) => p.answered).length } }); draw(); };
  const act = (p, b) => api.patch(`/api/faith/prayers/${p.id}`, { day: today(), ...b }).then(use);
  const answered = (p) => sheet("God answered!", (close) => { const s = h("textarea", { class: "input", rows: 4, placeholder: "How did he answer? This is your testimony.", "aria-label": "Your testimony" }, p.story); return h("div", { class: "fa-needsheet" }, h("p", null, p.text), s, btn("Thank you, Lord", "check", (e) => busy(e.currentTarget, async () => { await act(p, { answered: true, story: s.value }); close(); import("../ui.js").then((m) => m.confetti?.()); }), "")); });
  const draw = () => {
    const open = list.filter((p) => !p.answered), done = list.filter((p) => p.answered); seg.replaceChildren(...[["open", `Praying (${open.length})`], ["done", `Answered (${done.length})`]].map(([k, t]) => h("button", { type: "button", "aria-pressed": String(k === show), onclick: () => { show = k; draw(); } }, t)));
    const rows = show === "open" ? open : done; box.replaceChildren(...(rows.length ? rows.map((p) => h("article", { class: `fa-card ${p.answered ? "ans" : ""}` }, p.about ? h("p", { class: "fa-kick" }, p.about) : null, h("p", null, p.text), p.answered && p.story ? h("p", { class: "fa-story" }, p.story) : null, h("small", { class: "muted" }, [`Since ${nice(p.at)}`, p.prayed ? `prayed on ${p.prayed} day${p.prayed === 1 ? "" : "s"}` : "", p.answered ? `answered ${nice(p.answered)}` : ""].filter(Boolean).join(" · ")),
      h("div", { class: "fa-btns" }, p.answered ? btn("Share testimony", "share", () => import("../shareHub.js").then((m) => m.shareTextHub("Testimony", `I prayed: ${p.text}\n\n${p.story || "And God answered!"}`))) : [h("button", { class: "btn small", type: "button", disabled: p.lastDay === today(), onclick: (e) => busy(e.currentTarget, () => act(p, { prayed: true })) }, icon("pray"), p.lastDay === today() ? "Prayed today" : "I prayed"), h("button", { class: "btn small soft", type: "button", onclick: () => answered(p) }, icon("sparkle"), "Answered!")], h("button", { class: "icon-btn", type: "button", "aria-label": "Delete this prayer", onclick: async () => { if (await confirmDialog("Delete this prayer?", p.text.slice(0, 120), "Delete", true)) api.del(`/api/faith/prayers/${p.id}`).then(use).catch((e) => toast(e.message)); } }, icon("trash")))))
      : [h("div", { class: "fa-card fa-empty" }, icon(show === "open" ? "pray" : "sparkle"), h("p", null, show === "open" ? "Write your first prayer above. Only you can see it." : "When God answers, tap Answered! and tell the story. You'll be glad you did."))]));
  };
  const add = btn("Add to my prayers", "plus", (e) => busy(e.currentTarget, async () => { use(await api.post("/api/faith/prayers", { text: text.value, about: who.value })); text.value = who.value = ""; show = "open"; draw(); }), "");
  main.replaceChildren(h("h1", null, "Prayer journal"), h("section", { class: "fa-card fa-form" }, text, who, add, h("small", { class: "muted" }, icon("lock"), " Private to you")), seg, box); draw();
}

