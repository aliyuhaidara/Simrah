import { api } from "../api.js";
import { state } from "../main.js";
import { online } from "../offline.js";
import { h, icon, mdEl, toast } from "../ui.js";
import { answerTools, nodesBlocks } from "../export.js";
import { dictation } from "./career.js";
import { compassWord, distanceToKaabah, qibla } from "../deen/prayer.js";
import { deenData, deenHead, isFemale, locate } from "./deen.js";

/*
 * v1.23 My Deen: the qibla (with the phone's compass where it has one), Zakat worked out in naira, and questions about
 * the deen answered by Simrah with the evidence from the Qur'an and Sunnah.
 */

/* ---------- the qibla ---------- */
export async function deenQibla({ main, setTitle, onCleanup }) {
  setTitle("Qibla", "/deen");
  main.className = "main deen-main narrow";
  const d = await deenData().catch(() => null);
  let place = d?.settings?.place || { lat: 12.0022, lng: 8.592, label: "Kano" };
  let bearing = qibla(place.lat, place.lng);
  let heading = null, aligned = false;
  const needle = h("div", { class: "dn-needle" }, h("span", { class: "dn-kaaba" }, icon("kaaba")));
  const dial = h("div", { class: "dn-dial" }, ["N", "E", "S", "W"].map((x, i) => h("b", { class: `dn-dir d${i}` }, x)), needle);
  const status = h("p", { class: "dn-qibla-status", role: "status" });
  const info = h("p", { class: "muted small center" });
  const draw = () => {
    needle.style.transform = `rotate(${bearing}deg)`;
    dial.style.transform = heading == null ? "" : `rotate(${-heading}deg)`;
    const off = heading == null ? null : ((bearing - heading + 540) % 360) - 180;
    const now = off != null && Math.abs(off) < 5;
    if (now && !aligned) { try { navigator.vibrate?.(60); } catch { /* fine */ } }
    aligned = now;
    main.classList.toggle("dn-aligned", now);
    status.textContent = heading == null ? `Face ${Math.round(bearing)}° from north (${compassWord(bearing)}).`
      : now ? "You're facing the qibla." : `Turn ${off > 0 ? "right" : "left"} ${Math.round(Math.abs(off))}°`;
    info.textContent = `From ${place.label}: ${Math.round(bearing)}° from true north, ${distanceToKaabah(place.lat, place.lng).toLocaleString()} km to the Ka'bah.`;
  };
  const onTurn = (e) => {
    let hd = typeof e.webkitCompassHeading === "number" ? e.webkitCompassHeading : e.absolute && e.alpha != null ? 360 - e.alpha : null;
    if (hd == null) return;
    hd = (hd + (screen.orientation?.angle || 0) + 360) % 360;
    heading = hd;
    draw();
  };
  const evName = "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
  const start = h("button", { class: "btn block", type: "button" }, icon("compass"), "Use the compass");
  start.addEventListener("click", async () => {
    try {
      if (typeof DeviceOrientationEvent?.requestPermission === "function" && (await DeviceOrientationEvent.requestPermission()) !== "granted") throw new Error("Allow motion and orientation to use the compass.");
      window.addEventListener(evName, onTurn);
      start.hidden = true;
      setTimeout(() => { if (heading == null) toast("This phone didn't give a compass reading. Use the direction in degrees, or the sun."); }, 3000);
    } catch (e) { toast(e.message); }
  });
  const here = h("button", { class: "btn ghost small", type: "button" }, icon("compass"), "Use my exact location");
  here.addEventListener("click", async () => {
    try { const p = await locate(); place = { ...p, label: "your location" }; bearing = qibla(p.lat, p.lng); draw(); } catch (e) { toast(e.message); }
  });
  onCleanup(() => window.removeEventListener(evName, onTurn));
  main.replaceChildren(deenHead("Qibla", "The direction of the Ka'bah in Makkah.", "kaaba"), h("div", { class: "dn-qibla" }, dial), status, info, start, h("div", { class: "center" }, here),
    h("p", { class: "tiny muted" }, "Hold the phone flat, away from metal and speakers. If the arrow jumps, move the phone in a figure of eight to settle the compass. From most of Nigeria the qibla is a little north of east."));
  draw();
}

/* ---------- Zakat ---------- */
export async function deenZakat({ main, setTitle }) {
  setTitle("Zakat", "/deen");
  main.className = "main deen-main narrow";
  const d = await deenData().catch(() => ({ admin: { goldPerGram: 140000, silverPerGram: 1700, fitrPerPerson: 3500 } }));
  const naira = (n) => "₦" + Math.round(n || 0).toLocaleString();
  const money = (label, hint) => { const el = h("input", { class: "input", type: "number", min: 0, inputmode: "decimal", placeholder: "0" }); return { el, f: h("label", { class: "field" }, h("span", null, label), el, hint ? h("small", { class: "muted" }, hint) : null) }; };
  const cash = money("Cash at home and in your bank accounts (₦)");
  const goldG = money("Gold you own (grams)", "Jewellery kept as savings counts; scholars differ on jewellery worn normally (the Maliki and most schools say no Zakat on it).");
  const silverG = money("Silver you own (grams)");
  const stock = money("Goods you hold for sale, at today's price (₦)");
  const owed = money("Money people owe you that you expect back (₦)");
  const invest = money("Savings, shares and investments (₦)");
  const debts = money("Debts you must pay now (₦)", "Only what is due now, not a whole long-term loan.");
  const goldP = h("input", { class: "input", type: "number", min: 0, value: d.admin.goldPerGram });
  const silverP = h("input", { class: "input", type: "number", min: 0, value: d.admin.silverPerGram });
  const by = h("select", { class: "input" }, h("option", { value: "gold" }, "Gold: 85 g"), h("option", { value: "silver" }, "Silver: 595 g (lower, so more people pay)"));
  const out = h("div", { class: "dn-zakat-out", "aria-live": "polite" });
  const people = h("input", { class: "input", type: "number", min: 1, value: 1 });
  const fitrOut = h("p", { class: "dn-fitr" });
  const v = (x) => Math.max(0, Number(x.el?.value ?? x.value) || 0);
  const calc = () => {
    const assets = v(cash) + v(goldG) * v(goldP) + v(silverG) * v(silverP) + v(stock) + v(owed) + v(invest);
    const net = Math.max(0, assets - v(debts));
    const nisab = by.value === "silver" ? 595 * v(silverP) : 85 * v(goldP);
    const due = net >= nisab && nisab > 0 ? net * 0.025 : 0;
    out.replaceChildren(
      h("div", null, h("small", null, "What you have, less debts due"), h("b", null, naira(net))),
      h("div", null, h("small", null, `Nisab (${by.value})`), h("b", null, naira(nisab))),
      h("div", { class: "dn-zakat-due" + (due ? " due" : "") }, h("small", null, "Zakat due (2.5%)"), h("b", null, due ? naira(due) : "None")),
      h("p", { class: "small" }, due ? "Zakat is due if you have held at least the nisab for a full Hijri year. Give it to those who are entitled (the poor, the needy, those in debt and the others in at-Tawbah 9:60)." : net ? "Below the nisab, so no Zakat is due on this. Sadaqah is always welcome." : "Fill in what you have."));
    fitrOut.textContent = `${naira(v(people) * d.admin.fitrPerPerson)} for ${v(people) || 0} ${v(people) === 1 ? "person" : "people"}, or about ${(v(people) * 2.5).toLocaleString()} kg of the staple food (rice, millet, maize).`;
  };
  main.replaceChildren(
    deenHead("Zakat", "Work out the Zakat on your wealth, and Zakat al-Fitr.", "coins"),
    h("section", { class: "card stack" }, cash.f, goldG.f, silverG.f, stock.f, invest.f, owed.f, debts.f),
    h("details", { class: "card stack" }, h("summary", null, "Prices and nisab"),
      h("label", { class: "field" }, h("span", null, "Gold price per gram (₦)"), goldP), h("label", { class: "field" }, h("span", null, "Silver price per gram (₦)"), silverP),
      h("label", { class: "field" }, h("span", null, "Measure the nisab by"), by), h("small", { class: "muted" }, d.admin.pricesAuto && d.admin.pricesAt ? `Simrah updates these from the world price of gold and silver (last updated ${new Date(d.admin.pricesAt).toLocaleDateString(undefined, { day: "numeric", month: "long" })}). A local goldsmith's price can differ a little: type it here if you prefer.` : "Prices change: check today's price with a goldsmith or bank. You can type your own here.")),
    d.admin.pricesAuto && d.admin.pricesAt ? h("p", { class: "tiny muted center dn-live-note" }, icon("refresh"), ` Today's gold price: ${naira(d.admin.goldPerGram)} a gram, updated automatically.`) : null,
    h("section", { class: "card" }, out),
    h("section", { class: "card stack" }, h("h3", null, "Zakat al-Fitr"), h("p", { class: "small" }, "Due on every Muslim before the Eid al-Fitr prayer: one sa' (about 2.5 kg) of the local staple for each person in the household. Many scholars, the Maliki among them, say to give it as food."),
      h("label", { class: "field" }, h("span", null, "People in your household"), people), fitrOut),
    h("p", { class: "tiny muted" }, `A guide only. For business, farm produce, livestock or a complicated case, ask a scholar or your local Zakat committee.`));
  for (const x of main.querySelectorAll("input, select")) x.addEventListener("input", calc);
  calc();
}

/* ---------- Ask Simrah ---------- */
const STARTERS = {
  any: [
    ["mosque", "I missed Fajr because I overslept. What should I do?"],
    ["cap", "Can I combine prayers when I have lectures or an exam?"],
    ["moon", "Does using eye drops or an inhaler break my fast?"],
    ["coins", "Is a student loan with interest allowed?"],
    ["heart", "How can I make my prayer more focused (khushu')?"],
    ["book", "What is the meaning of Surah al-'Asr?"],
  ],
  female: [["drop", "When do I make ghusl after my period, and how?"], ["userf", "Can I read the Qur'an on my phone during my period?"]],
  male: [["group", "I'm travelling on Friday. Do I still pray Jumu'ah?"], ["userf", "What should a man wear for prayer?"]],
};
export async function deenAsk({ main, setTitle, query }) {
  setTitle(`Ask ${state.config.assistantName}`, "/deen");
  main.className = "main deen-main law-main";
  const d = await deenData({ fresh: true });
  const who = state.config.assistantName;
  const turns = [];
  const gender = isFemale(d) ? "female" : d.gender === "male" ? "male" : "";
  const box = h("textarea", { class: "input", rows: 3, maxlength: 1200, placeholder: "Ask about prayer, fasting, purity, the Qur'an, money, family…", "aria-label": "Your question" });
  // v1.52 "Ask a question" on a lesson card opens this page with the lesson and card filled in.
  if (query?.get?.("q")) box.value = query.get("q").slice(0, 1200);
  const mic = dictation(box);
  const ask = h("button", { class: "btn big block", type: "submit", disabled: !online() }, icon("chat"), `Ask ${who}`);
  const thread = h("div", { class: "law-thread", "aria-live": "polite" });
  const starters = h("div", { class: "law-starters" }, [...STARTERS.any.slice(0, 4), ...(STARTERS[gender] || []), ...STARTERS.any.slice(4)].map(([ic, q]) => h("button", { class: "law-starter", type: "button", onclick: () => run(q) }, icon(ic), h("span", null, q))));
  const answerEl = (q, r) => {
    const body = h("div", { class: "card law-answer dn-answer" },
      h("p", { class: "law-direct" }, r.answer),
      r.explain ? mdEl(r.explain) : null,
      r.evidence?.length ? h("div", { class: "law-block" }, h("h4", null, "The evidence"), h("ul", { class: "dn-evidence" }, r.evidence.map((e) => h("li", null, h("b", null, e.ref), h("p", null, e.text),
      // v1.46 checked against the book: the real words, and a link to read it in full.
      e.book ? h("details", { class: "small" }, h("summary", { class: "hb-checked" }, icon("check"), `Checked in ${e.book.ref}`), h("p", null, e.book.en), h("a", { href: e.book.link, "data-link": "" }, "Read it in the book ", icon("next"))) : null)))) : null,
      r.views ? h("p", { class: "notice info small" }, icon("layers"), " ", r.views) : null,
      r.steps?.length ? h("div", { class: "law-block" }, h("h4", null, "What to do"), h("ol", { class: "path-steps" }, r.steps.map((s) => h("li", null, s)))) : null,
      r.scholar ? h("p", { class: "law-lawyer small" }, icon("mosque"), " ", r.scholar) : null,
      h("p", { class: "tiny muted law-note" }, `${who} explains what the scholars say, with the evidence. For a ruling on your own situation, ask a qualified scholar or your imam.`));
    const doc = () => ({ title: q, kind: "My Deen", blocks: nodesBlocks(body) });
    const follow = r.followUp?.length ? h("div", { class: "law-follow" }, r.followUp.map((f) => h("button", { class: "chip", type: "button", onclick: () => run(f) }, f))) : null;
    return h("div", { class: "law-turn" }, h("p", { class: "law-q" }, q), body, h("div", { class: "row wrap export-row" }, answerTools(doc)), follow);
  };
  const run = async (q) => {
    q = String(q || "").trim();
    if (q.length < 6) { box.focus(); return toast("Ask a little more: what would you like to know?"); }
    if (!online()) return toast(`You're offline. Asking ${who} needs a connection.`);
    mic?.stop();
    ask.disabled = true;
    starters.hidden = true;
    const wait = h("div", { class: "card center future-wait" }, h("i", { class: "boot-mark" }), h("p", { class: "muted" }, `${who} is looking at the evidence…`));
    thread.append(wait);
    wait.scrollIntoView({ behavior: "smooth", block: "center" });
    try {
      const r = await api.post("/api/deen/ask", { question: q, history: turns.slice(-3) });
      const el = answerEl(q, r);
      wait.replaceWith(el);
      turns.push({ q, a: [r.answer, r.explain].filter(Boolean).join(" ").slice(0, 600) });
      box.value = "";
      box.placeholder = "Ask a follow-up question…";
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) { wait.remove(); toast(e.message, "error"); }
    ask.disabled = !online();
  };
  const form = h("form", { class: "card stack law-ask" },
    h("div", { class: "field" }, h("span", { class: "row between" }, "Your question", mic?.btn || null), box), ask,
    !d.ai ? h("p", { class: "notice info small" }, `${who}'s answers need the AI, which isn't switched on yet.`) : null);
  form.addEventListener("submit", (e) => { e.preventDefault(); run(box.value); });
  const forget = async (r, el) => { try { await api.del(`/api/history/deen/${r.id}`); el.remove(); toast("Deleted"); } catch (e) { toast(e.message, "error"); } };
  const recent = d.recent?.length ? h("section", { class: "law-recent" },
    h("div", { class: "row between" }, h("h3", { class: "section-title" }, "Your recent questions"), h("a", { class: "btn ghost small", href: "/history?kind=deen", "data-link": "" }, icon("history"), "All / delete")),
    d.recent.map((r) => {
      const el = h("details", { class: "card notes-recent" }, h("summary", { class: "row between", style: { gap: "8px" } }, h("b", { class: "grow" }, r.question),
        h("button", { class: "icon-btn soft", type: "button", "aria-label": "Delete this question", onclick: (e) => { e.preventDefault(); forget(r, el); } }, icon("trash"))), answerEl(r.question, r.answer));
      return el;
    })) : null;
  main.replaceChildren(deenHead(`Ask ${who}`, "About prayer, fasting, purity, the Qur'an, money and family, with the evidence.", "chat"), form, starters, thread, recent);
  const pre = query.get("q");
  if (pre) run(pre);
}
