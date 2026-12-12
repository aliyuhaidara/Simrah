// v2.64 Simrah Next in the chat (the phone half). Nothing here shows unless /api/next says the feature is on for this
// person: before an administrator makes Simrah Next live, that is administrators only.
//   • ask(): the trader's book, routines, payments and local information answer before the AI (no AI cost);
//   • cardEl(): rich reply cards with buttons; chipsEl(): suggestion chips under an answer;
//   • plusItems(): the one-screen + menu (Snap, Talk, Pay, My book, Routines, Family, Memory, Personality…);
//   • bigMic(): hold to talk, swipe up to lock; talk(): a spoken conversation in five languages;
//   • checkinEl(): the daily wellbeing check-in; handleUrl(): ?q= (Ask Simrah links), ?talk, ?snap, ?paid=.
import { NG_LANGS, canSpeak } from "./langs.js";
import { api } from "../api.js";
import { h, icon, sheet, toast } from "../ui.js";

let state = null, loading = null;
export const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Lagos"; } catch { return "Africa/Lagos"; } };
export function loadNext({ fresh = false } = {}) {
  if (state && !fresh) return Promise.resolve(state);
  return (loading = (!fresh && loading) || api.get("/api/next", { noOffline: true }).then((s) => (state = s)).catch(() => (state = { on: {}, prefs: {} })).finally(() => { loading = null; }));
}
export const on = (k) => !!state?.on?.[k];
export const any = () => !!state && Object.keys(state.on || {}).length > 0;
export const prefs = () => state?.prefs || {};
export const preview = () => !!state?.preview;
const naira = (n) => `₦${Number(n || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;
const plain = (md) => String(md || "").replace(/```[\s\S]*?```/g, "").replace(/[*_#`>|]/g, "").replace(/\n{3,}/g, "\n\n").trim();

/** Simrah Next's own answer (or null). Never throws: a failure just lets the chat carry on to the AI. */
export async function ask(text) {
  if (!any() || navigator.onLine === false) return null;
  // The same parsers run here first, so an ordinary message costs no extra request to the server.
  if (!(await mightBeNext(text))) return null;
  try { return (await api.post("/api/next/ask", { text, tz: tz() }, { noOffline: true })).answer || null; } catch { return null; }
}
let P = null;
/** v2.72 with routines on, a reminder goes to Simrah's routines (kept on the server and sent on time), not the phone's calendar file. */
export async function claimsRoutine(text) { if (!on("routines") || navigator.onLine === false) return false; P ||= await import("./parse.js"); return !!P.parseRoutine(String(text || "").trim()); }
async function mightBeNext(text) {
  P ||= await import("./parse.js");
  const t = String(text || "").trim();
  return (on("business") && (/^undo\b/i.test(t) || /^(?:open )?my book\??$/i.test(t) || !!P.parseLedger(t)))
    || (on("dailyWord") && /^(?:(?:the |today'?s )?word of the day|teach me a word|a word a day)\??$/i.test(t))
    || (on("routines") && (/^(?:my |show (?:my )?|list (?:my )?)(?:routines|reminders)\??$/i.test(t) || !!P.parseRoutine(t)))
    || ((on("payments") || on("transfers")) && !!P.parsePay(t))
    || (on("localInfo") && !!P.localAsk(t));
}
/** Puts an answer on a chat message. */
export function apply(bot, a) {
  if (a.card) Object.assign(bot, { card: a.card, content: a.card.md });
  else if (a.pay) Object.assign(bot, { pay: a.pay, content: payIntro(a.pay) });
  else Object.assign(bot, { content: a.md || "" });
  Object.assign(bot, { status: "done", tool: true, next: true, askAi: a.kind === "local" && a.card?.type !== "fx", followups: followupsFor(a), live: false, say: "" });
}
const payIntro = (p) => ({ airtime: "Let's buy the airtime. Check the details, then pay.", data: "Let's get the data. Pick a plan, then pay.", electricity: "Let's pay the light bill. I'll check the meter first.", transfer: "Let's send it. I'll check the name on the account first.", tv: "Let's pay the TV subscription. I'll check the smartcard first.", jamb: "Let's get your JAMB PIN. I'll check your profile code first.", waec: "Let's get the WAEC result checker PIN." }[p.kind] || "Let's do it.");
function followupsFor(a) {
  if (a.kind === "book") return ["Who owes me?", "My profit this month"];
  if (a.kind === "ledger") return a.card?.debtors ? [] : ["My profit this week", "Who owes me?", "Sales today"];
  if (a.kind === "routine") return ["My routines"];
  if (a.card?.type === "fx") return ["Convert ₦50,000 to dollars"];
  return [];
}

/* ---------------------------------------------------------------- rich cards */

export function cardEl(m, { send, draw }) {
  const c = m.card || (m.pay ? { type: "payask" } : null); if (!c) return null;
  if (c.type === "payask") return h("div", { class: "nx-card pay" }, h("div", { class: "nx-card-h" }, icon("wallet"), h("b", null, payTitle(m.pay))),
    h("button", { class: "btn small", type: "button", onclick: () => payFlow(m.pay) }, icon("wallet"), "Continue"));
  if (c.type === "word") return wordEl(m, { draw });
  if (c.type === "routines") return h("div", { class: "nx-card routines" }, h("div", { class: "nx-card-h" }, h("span", { class: "nx-card-ic" }, icon("clock")), h("b", null, c.title)),
    h("ul", { class: "nx-rlist" }, ...(c.items || []).map((r) => h("li", { class: r.stopped ? "off" : "" }, h("span", null, h("b", null, r.text), h("small", null, r.stopped ? "Stopped" : r.when)),
      r.stopped ? null : h("button", { class: "btn ghost small", type: "button", onclick: async (e) => { e.currentTarget.disabled = true; try { await api.del(`/api/next/routines/${r.id}`); r.stopped = true; draw(); } catch (err) { toast(err.message); } } }, "Stop")))),
    c.note ? h("p", { class: "nx-card-note" }, c.note) : null,
    h("div", { class: "nx-card-acts" }, h("button", { class: "btn small ghost", type: "button", onclick: () => routinesSheet() }, icon("plus"), "Add a routine")));
  const ic = { book: "receipt", fx: "trend", fuel: "bolt", weather: "cloud", exams: "calendar", notice: "info", traffic: "map", ledger: "receipt", routine: "clock", pay: "wallet" }[c.type] || "info";
  const acts = [];
  if (c.type === "ledger" && m.card.id) acts.push(h("button", { class: "btn small ghost", type: "button", onclick: async (e) => { e.currentTarget.disabled = true; try { await api.del(`/api/next/ledger/${m.card.id}`); m.card = { ...m.card, id: "", title: "Removed from your book", rows: [], note: "" }; m.content = "Removed from your book."; draw(); } catch (er) { toast(er.message); } } }, icon("undo"), "Undo"));
  if (c.type === "ledger" || c.type === "book") acts.push(h("button", { class: "btn small ghost", type: "button", onclick: () => bookSheet() }, icon("receipt"), c.type === "book" ? "Open the full book" : "My book"));
  if (c.type === "routine") acts.push(h("button", { class: "btn small ghost", type: "button", onclick: () => routinesSheet() }, icon("clock"), "My routines"));
  if (c.type === "fx") acts.push(h("button", { class: "btn small ghost", type: "button", onclick: () => send("Convert ₦100,000 to dollars") }, "Convert"));
  return h("div", { class: `nx-card ${c.type}` },
    h("div", { class: "nx-card-h" }, h("span", { class: "nx-card-ic" }, icon(ic)), h("b", null, c.title)),
    c.rows?.length ? h("dl", { class: "nx-card-rows" }, ...c.rows.flatMap(([k, v]) => [h("dt", null, k), h("dd", null, v)])) : null,
    c.debtors?.length ? h("div", { class: "nx-debtors" }, ...c.debtors.map((d) => h("button", { class: "btn small soft", type: "button", onclick: () => remindDebtor(d) }, icon("whatsapp"), `Remind ${d.who}`))) : null,
    c.note ? h("p", { class: "nx-card-note" }, c.note) : null,
    c.source ? h("small", { class: "nx-card-src" }, `Source: ${c.source}`) : null,
    acts.length ? h("div", { class: "nx-card-acts" }, ...acts) : null);
}
async function remindDebtor(d) {
  try { const r = await api.post("/api/next/ledger/remind", { who: d.who, amount: d.n }); window.open(`https://wa.me/?text=${encodeURIComponent(r.text)}`, "_blank", "noopener"); } catch (e) { toast(e.message); }
}

/* ---------------------------------------------------------------- suggestion chips */

export function chipsEl(m, { send, saveAnswer, question }) {
  if (!on("chips") || !m.ai || !m.content || m.content.length < 30) return null;
  const langs = ["ha", "yo", "ig", "pcm", "ff"].map((k) => [k, `In ${NG_LANGS.find((x) => x[0] === k)[2]}`]).filter(([k]) => k !== prefs().lang);
  const chip = (label, fn, ic) => h("button", { type: "button", class: "nx-chip", onclick: fn }, ic ? icon(ic) : null, label);
  return h("div", { class: "nx-chips", role: "group", "aria-label": "Suggestions" },
    m.content.length > 300 ? chip("Make it shorter", () => send("Make that shorter.")) : chip("Explain more", () => send("Explain that in more detail.")),
    ...langs.map(([k, l]) => chip(l, () => send(`Say that again in ${l.slice(3)}.`))),
    chip("Send to WhatsApp", () => window.open(`https://wa.me/?text=${encodeURIComponent(plain(m.content).slice(0, 3000))}`, "_blank", "noopener"), "whatsapp"),
    chip("Save to Docs", () => saveAnswer(m, "writer"), "file"),
    on("viral") && question ? chip("Share", () => shareAnswer(m, question), "share") : null);
}
/** An "Ask Simrah" link (opens the same question for a friend) and a picture card of the answer. */
export async function shareAnswer(m, question) {
  const link = `${location.origin}/chat?q=${encodeURIComponent(String(question).slice(0, 300))}&ref=share`;
  sheet("Share this answer", (close) => h("div", { class: "stack" },
    h("button", { class: "rs-exp", type: "button", onclick: async () => { close(); try { const S = await import("../share-card.js"); const pic = await S.solveCard({ question, answer: "", solution: m.content, subject: "Asked Simrah", name: "" }); await S.sharePicture(pic, { filename: "ask-simrah.png", text: `Ask Simrah: ${link}` }); } catch (e) { toast(e.message || "Couldn't make the card."); } } }, h("span", { class: "rs-act-ic" }, icon("image")), h("span", { class: "rs-act-t" }, h("b", null, "Picture card"), h("small", null, "A tidy card of the answer to post or send"))),
    h("button", { class: "rs-exp", type: "button", onclick: async () => { close(); try { if (navigator.share) await navigator.share({ title: "Ask Simrah", text: question, url: link }); else { await navigator.clipboard.writeText(link); toast("Link copied."); } } catch { /* cancelled */ } } }, h("span", { class: "rs-act-ic" }, icon("link")), h("span", { class: "rs-act-t" }, h("b", null, "Ask Simrah link"), h("small", null, "Your friend opens Simrah with the same question"))),
    h("button", { class: "rs-exp", type: "button", onclick: () => { close(); window.open(`https://wa.me/?text=${encodeURIComponent(`${plain(m.content).slice(0, 1500)}\n\nAsk Simrah yourself: ${link}`)}`, "_blank", "noopener"); } }, h("span", { class: "rs-act-ic" }, icon("whatsapp")), h("span", { class: "rs-act-t" }, h("b", null, "WhatsApp"), h("small", null, "The answer and the link, to a chat or group")))));
}

/* ---------------------------------------------------------------- the + menu */

export function plusItems({ close, opt, send, input, fit, addFiles, pick, startTalk }) {
  const items = [];
  const put = (t) => { input.value = t; fit(); input.focus(); };
  if (on("snap")) items.push(opt("scan", "Snap anything", "A bill, label, form, drug pack, sign…", async () => { const f = await pick("image/*", false, "environment"); if (f.length) { await addFiles(f); if (!input.value.trim()) put("What is this? Explain it simply and tell me anything I should do."); } }));
  if (on("voiceChat") && startTalk) items.push(opt("mic", "Talk to Simrah", "In Hausa, Yoruba, Igbo, Pidgin, Fulfulde, Kanuri, Tiv and more", () => startTalk()));
  if (on("payments")) items.push(opt("wallet", "Pay bills", "Airtime, data, light, TV, JAMB/WAEC PINs", () => payFlow({ kind: "airtime" })));
  if (on("transfers")) items.push(opt("send", "Send money", "To any bank account", () => payFlow({ kind: "transfer" })));
  // v2.72 these answer in the chat as cards you can act on
  if (on("business")) items.push(opt("receipt", "My book", "Today, this week, who owes you", () => send("My book")));
  if (on("routines")) items.push(opt("clock", "Routines", "Reminders that repeat", () => send("My routines")));
  if (on("dailyWord")) items.push(opt("globe", "A word a day", "Hausa, Yoruba, Igbo or Pidgin", () => send("Word of the day")));
  if (on("family")) items.push(opt("users", "Family", "One plan for the family", () => familySheet()));
  if (on("passes")) items.push(opt("ticket", "Day & week passes", "Pay small, use more", () => passesSheet()));
  if (on("memory")) items.push(opt("brain", "What Simrah remembers", "See, edit or delete", () => memorySheet()));
  if (on("personalAdmin")) items.push(opt("pen", "Personal admin", "Letters, forms, complaints…", () => adminStarts({ put })));
  if (on("personas") || on("replyLanguage") || on("lowData")) items.push(opt("smile", "Simrah's style", "Personality, language, data saver", () => styleSheet()));
  return items;
}

/* ---------------------------------------------------------------- sheets */

export function styleSheet() {
  const p = { ...prefs() };
  const saveP = async (patch) => { try { state.prefs = (await api.put("/api/next/prefs", patch)).prefs; Object.assign(p, state.prefs); toast("Saved."); } catch (e) { toast(e.message); } };
  return sheet("Simrah's style", () => {
    const box = h("div", { class: "stack nx-style" });
    const paint = () => box.replaceChildren(
      on("personas") ? h("h4", null, "Personality") : null,
      on("personas") ? h("div", { class: "nx-pick" }, ...(state.personas || []).map((x) => h("button", { type: "button", class: p.persona === x.id ? "on" : "", "aria-pressed": String(p.persona === x.id), onclick: async () => { p.persona = x.id; paint(); await saveP({ persona: x.id }); } }, h("b", null, x.label), h("small", null, x.note)))) : null,
      on("replyLanguage") ? h("h4", null, "Answer in") : null,
      on("replyLanguage") ? h("div", { class: "nx-pick row" }, ...[["", "Auto"], ...NG_LANGS.map(([k, , s]) => [k, s])].map(([k, l]) => h("button", { type: "button", class: (p.lang || "") === k ? "on" : "", onclick: async () => { p.lang = k; paint(); await saveP({ lang: k }); } }, l))) : null,
      on("lowData") ? h("label", { class: "switch-row" }, h("span", null, h("b", null, "Data saver"), h("small", null, "Short answers, no pictures until you tap, your phone's answers first.")), h("span", { class: "switch" }, h("input", { type: "checkbox", checked: !!p.lite, onchange: async (e) => { p.lite = e.target.checked; await saveP({ lite: p.lite }); document.documentElement.classList.toggle("nx-lite", p.lite); } }), h("i"))) : null,
      on("wellbeing") ? h("label", { class: "switch-row" }, h("span", null, h("b", null, "Daily check-in"), h("small", null, "Simrah asks how you are once a day. Your answers stay private.")), h("span", { class: "switch" }, h("input", { type: "checkbox", checked: p.checkins !== false, onchange: async (e) => { await saveP({ checkins: e.target.checked }); } }), h("i"))) : null);
    paint(); return box;
  });
}

export function memorySheet() {
  return sheet("What Simrah remembers", () => {
    const box = h("div", { class: "stack nx-mem" });
    const add = h("input", { class: "input", placeholder: "Add something for Simrah to remember", maxlength: 300 });
    const load = async () => {
      let items = []; try { items = (await api.get("/api/chat/memory")).items || []; } catch (e) { box.replaceChildren(h("p", { class: "muted" }, e.message)); return; }
      box.replaceChildren(
        h("p", { class: "muted small" }, "Simrah uses these to answer you better. Edit or delete anything; nothing here is shown to anyone else."),
        h("div", { class: "row nx-mem-add" }, add, h("button", { class: "btn small", type: "button", onclick: async () => { const t = add.value.trim(); if (t.length < 3) return; try { await api.post("/api/chat/memory", { text: t }); add.value = ""; load(); } catch (e) { toast(e.message); } } }, icon("plus"), "Add")),
        items.length ? h("ul", { class: "nx-mem-list" }, ...items.map((it) => {
          const txt = h("input", { class: "input", value: it.text, maxlength: 300, "aria-label": "Memory" });
          return h("li", null, txt,
            h("button", { class: "btn ghost small", type: "button", "aria-label": "Save change", onclick: async () => { const t = txt.value.trim(); if (t === it.text) return; try { await api.del(`/api/chat/memory/${encodeURIComponent(it.id)}`); if (t.length >= 3) await api.post("/api/chat/memory", { text: t }); toast("Updated."); load(); } catch (e) { toast(e.message); } } }, icon("check")),
            h("button", { class: "btn ghost small", type: "button", "aria-label": "Delete", onclick: async () => { try { await api.del(`/api/chat/memory/${encodeURIComponent(it.id)}`); load(); } catch (e) { toast(e.message); } } }, icon("trash")));
        })) : h("p", { class: "muted" }, "Nothing yet. Tell Simrah things like \"I run a provisions shop in Kano\" or \"remember that I prefer short answers\"."));
    };
    load(); return box;
  });
}

export function bookSheet() {
  return sheet("My book", () => {
    const box = h("div", { class: "stack nx-book" });
    const write = h("input", { class: "input", placeholder: "e.g. sold 3 bags of rice for 45k", maxlength: 200 });
    const load = async () => {
      let rows = []; try { rows = (await api.get("/api/next/ledger")).rows || []; } catch (e) { box.replaceChildren(h("p", { class: "muted" }, e.message)); return; }
      const word = { sale: "Sale", expense: "Spent", owed: "Owed to you", owe: "You owe", repaid: "Paid back" };
      box.replaceChildren(
        h("div", { class: "row nx-mem-add" }, write, h("button", { class: "btn small", type: "button", onclick: async () => { const t = write.value.trim(); if (!t) return; try { const r = await api.post("/api/next/ledger", { text: t, tz: tz() }); write.value = ""; toast(r.card?.title || "Written."); load(); } catch (e) { toast(e.message); } } }, "Write")),
        h("div", { class: "nx-quick" }, ...[["Today", "sales today"], ["This week", "my profit this week"], ["This month", "my profit this month"], ["Who owes me", "who owes me"]].map(([l, q]) => h("button", { type: "button", class: "nx-chip", onclick: async () => { try { const r = await api.post("/api/next/ledger", { text: q, tz: tz() }); const c = r.card; sheet(c.title, () => h("div", null, h("dl", { class: "nx-card-rows" }, ...c.rows.flatMap(([k, v]) => [h("dt", null, k), h("dd", null, v)])), c.note ? h("p", { class: "muted small" }, c.note) : null)); } catch (e) { toast(e.message); } } }, l))),
        rows.length ? h("ul", { class: "nx-ledger" }, ...rows.slice(0, 100).map((r) => h("li", { class: r.kind }, h("span", null, h("b", null, `${word[r.kind] || r.kind}${r.item ? ` · ${r.qty ? `${r.qty} × ` : ""}${r.item}` : ""}${r.who ? ` · ${r.who}` : ""}`), h("small", null, r.day)), h("b", null, naira(r.amount)),
          h("button", { class: "btn ghost small", type: "button", "aria-label": "Delete", onclick: async () => { try { await api.del(`/api/next/ledger/${r.id}`); load(); } catch (e) { toast(e.message); } } }, icon("trash"))))) : h("p", { class: "muted" }, "Your book is empty. Write sales, costs and debts in plain words, here or straight in the chat."),
        rows.length ? h("button", { class: "btn ghost small", type: "button", onclick: () => csv(rows) }, icon("download"), "Download (Excel/CSV)") : null);
    };
    load(); return box;
  });
}
function csv(rows) {
  const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const text = ["Date,Kind,Item,Quantity,Who,Amount", ...rows.map((r) => [r.day, r.kind, r.item, r.qty, r.who, r.amount].map(q).join(","))].join("\n");
  const a = h("a", { href: URL.createObjectURL(new Blob([text], { type: "text/csv" })), download: "simrah-book.csv" }); document.body.append(a); a.click(); a.remove();
}

export function routinesSheet({ put } = {}) {
  return sheet("Routines", (close) => {
    const box = h("div", { class: "stack" });
    const say = h("input", { class: "input", placeholder: "e.g. remind me every weekday at 6:30am to pray", maxlength: 240 });
    const load = async () => {
      let list = []; try { list = (await api.get("/api/next/routines")).list || []; } catch (e) { box.replaceChildren(h("p", { class: "muted" }, e.message)); return; }
      box.replaceChildren(
        h("div", { class: "row nx-mem-add" }, say, h("button", { class: "btn small", type: "button", onclick: async () => { try { const r = await api.post("/api/next/routines", { text: say.value, tz: tz() }); say.value = ""; toast(r.card.title); load(); } catch (e) { toast(e.message); } } }, "Add")),
        h("p", { class: "muted small" }, "Say it in plain words: \"every Friday at 4pm remind me to pay contributions\", \"remind me in 2 hours to call mum\". Notifications must be allowed on this phone."),
        list.length ? h("ul", { class: "nx-ledger" }, ...list.map((r) => h("li", null, h("span", null, h("b", null, r.text), h("small", null, r.days ? r.when : new Date(r.once_at).toLocaleString())), h("button", { class: "btn ghost small", type: "button", "aria-label": "Stop", onclick: async () => { await api.del(`/api/next/routines/${r.id}`).catch(() => {}); load(); } }, icon("trash"))))) : h("p", { class: "muted" }, "No routines yet."),
        put ? h("button", { class: "btn ghost small", type: "button", onclick: () => { close(); put("Remind me every day at 7am to "); } }, "Write one in the chat") : null);
    };
    load(); return box;
  });
}

export function familySheet() {
  return sheet("Family", () => {
    const box = h("div", { class: "stack" });
    const load = async () => {
      let f = null; try { f = (await api.get("/api/next/family")).family; } catch (e) { box.replaceChildren(h("p", { class: "muted" }, e.message)); return; }
      const act = async (body) => { try { await api.post("/api/next/family", body); load(); } catch (e) { toast(e.message); } };
      if (!f) {
        const name = h("input", { class: "input", placeholder: "Family name (optional)" }), code = h("input", { class: "input", placeholder: "Family code", maxlength: 8 });
        return box.replaceChildren(h("p", { class: "muted small" }, "Make a family and share its code, or join one. A family pass then covers everyone in it."),
          h("div", { class: "row nx-mem-add" }, name, h("button", { class: "btn small", type: "button", onclick: () => act({ action: "create", name: name.value }) }, "Make a family")),
          h("div", { class: "row nx-mem-add" }, code, h("button", { class: "btn small ghost", type: "button", onclick: () => act({ action: "join", code: code.value }) }, "Join")));
      }
      box.replaceChildren(h("h4", null, f.name),
        f.code ? h("div", { class: "nx-code" }, h("small", null, "Family code"), h("b", null, f.code), h("button", { class: "btn small soft", type: "button", onclick: () => window.open(`https://wa.me/?text=${encodeURIComponent(`Join our family on Simrah: open ${location.origin}/chat, tap + → Family → Join, and type ${f.code}`)}`, "_blank", "noopener") }, icon("whatsapp"), "Invite")) : null,
        h("ul", { class: "nx-ledger" }, ...f.members.map((m) => h("li", null, h("span", null, h("b", null, `${m.name}${m.me ? " (you)" : ""}`), h("small", null, `${m.role === "owner" ? "Made the family · " : ""}${m.plan === "free" ? "Free" : m.plan}`)),
          f.owner && !m.me ? h("button", { class: "btn ghost small", type: "button", onclick: () => act({ action: "remove", member: m.id }) }, "Remove") : null))),
        h("small", { class: "muted" }, `${f.members.length} of ${f.size} people`),
        on("passes") ? h("button", { class: "btn small", type: "button", onclick: () => passesSheet() }, icon("ticket"), "Family passes") : null,
        h("button", { class: "btn ghost small", type: "button", onclick: () => act({ action: "leave" }) }, f.owner ? "Close the family" : "Leave the family"));
    };
    load(); return box;
  });
}

export function passesSheet() {
  return sheet("Day & week passes", () => h("div", { class: "stack" },
    h("p", { class: "muted small" }, "Pay once, no subscription: card, bank transfer or USSD."),
    ...(state.passes || []).map((p) => h("button", { class: "rs-exp", type: "button", onclick: () => confirmPay({ kind: "pass", pass: p.id }) },
      h("span", { class: "rs-act-ic" }, icon(p.family ? "users" : "ticket")), h("span", { class: "rs-act-t" }, h("b", null, `${p.label} · ${naira(p.price)}`), h("small", null, `${p.days} day${p.days === 1 ? "" : "s"} of more Simrah${p.family ? " for your whole family" : ""}`))))));
}

const STARTS = [
  ["Write a complaint letter", "Write a firm but polite complaint letter to "],
  ["Letter to my landlord", "Write a letter to my landlord about "],
  ["Job application", "Write a short job application for the position of "],
  ["Permission / leave letter", "Write a letter asking for permission to "],
  ["Fill a form with me", "Help me fill this form step by step: "],
  ["NIN, passport or licence", "What are the steps, documents and official fees to get or renew my "],
  ["School fees or rent plan", "Make me a saving plan to pay ₦ for school fees/rent in months, from an income of ₦ a month."],
  ["Business name (CAC)", "How do I register a business name with CAC, step by step, and what does it cost?"],
];
function adminStarts({ put }) {
  return sheet("Personal admin", (close) => h("div", { class: "nx-pick" }, ...STARTS.map(([l, t]) => h("button", { type: "button", onclick: () => { close(); put(t); } }, h("b", null, l)))));
}

/* ---------------------------------------------------------------- payments */

const payTitle = (p) => ({ airtime: `Airtime${p.amount ? ` · ${naira(p.amount)}` : ""}${p.phone ? ` for ${p.phone}` : ""}`, data: `Data${p.size ? ` · ${p.size}` : ""}${p.phone ? ` for ${p.phone}` : ""}`, electricity: `Electricity${p.amount ? ` · ${naira(p.amount)}` : ""}`, transfer: `Send ${p.amount ? naira(p.amount) : "money"}`, tv: `TV subscription${p.provider ? ` · ${{ dstv: "DStv", gotv: "GOtv", startimes: "Startimes" }[p.provider] || p.provider}` : ""}`, jamb: "JAMB PIN", waec: "WAEC result checker PIN" }[p.kind] || "Pay");
const NETS = [["mtn", "MTN"], ["glo", "Glo"], ["airtel", "Airtel"], ["9mobile", "9mobile"]];
export async function payFlow(p = {}) {
  await loadNext();
  const kinds = [on("payments") && ["airtime", "Airtime"], on("payments") && ["data", "Data"], on("payments") && ["electricity", "Electricity"], on("payments") && ["tv", "TV"], on("payments") && ["jamb", "JAMB PIN"], on("payments") && ["waec", "WAEC PIN"], on("transfers") && ["transfer", "Send money"]].filter(Boolean);
  if (!kinds.length) return toast("Payments aren't available yet.");
  let kind = kinds.some(([k]) => k === p.kind) ? p.kind : kinds[0][0];
  const myPhone = (() => { try { return JSON.parse(localStorage.getItem("simrah.next.phone") || "\"\""); } catch { return ""; } })();
  return sheet("Pay", (close) => {
    const box = h("div", { class: "stack nx-payform" });
    const v = { network: p.network || "", phone: p.phone || (p.mine ? myPhone : ""), amount: p.amount || "", plan: "", meter: p.meter || "", disco: "", meterType: "prepaid", account: p.account || "", provider: p.provider || "dstv", card: p.card || "", action: p.action || "change", profile: "", bank: "", bankName: "", reason: "" };
    const field = (label, el) => h("label", { class: "field" }, h("span", null, label), el);
    const inp = (k, attrs = {}) => h("input", { class: "input", value: v[k], oninput: (e) => { v[k] = e.target.value; }, ...attrs });
    const paint = async () => {
      const tabs = h("div", { class: "rx-kinds" }, ...kinds.map(([k, l]) => h("button", { type: "button", class: k === kind ? "on" : "", onclick: () => { kind = k; paint(); } }, l)));
      const rows = [];
      if (kind === "airtime" || kind === "data") {
        rows.push(field("Phone number", inp("phone", { inputmode: "tel", placeholder: "080…", maxlength: 14, onchange: async (e) => { const { networkOf, phoneOf } = await import("./parse.js"); const n = networkOf(phoneOf(e.target.value)); if (n && !v.network) { v.network = n; paint(); } } })));
        rows.push(h("div", { class: "rx-kinds" }, ...NETS.map(([k, l]) => h("button", { type: "button", class: v.network === k ? "on" : "", onclick: () => { v.network = k; v.plan = ""; paint(); } }, l))));
        if (kind === "airtime") rows.push(field("Amount (₦)", inp("amount", { type: "number", min: 50, max: 50000, placeholder: "e.g. 500" })));
        else if (v.network) {
          const sel = h("select", { class: "input", onchange: (e) => { v.plan = e.target.value; } }, h("option", { value: "" }, "Loading plans…"));
          rows.push(field("Data plan", sel));
          api.get(`/api/next/pay/plans?network=${v.network}`).then((r) => { const want = String(p.size || "").toLowerCase(); sel.replaceChildren(h("option", { value: "" }, "Choose a plan"), ...r.plans.map((x) => h("option", { value: x.code, selected: v.plan === x.code || (!v.plan && want && x.name.toLowerCase().includes(want) && (v.plan = x.code)) }, `${x.name}`))); }).catch((e) => sel.replaceChildren(h("option", { value: "" }, e.message)));
        }
      }
      if (kind === "electricity") {
        rows.push(field("Electricity company", h("select", { class: "input", onchange: (e) => { v.disco = e.target.value; } }, h("option", { value: "" }, "Choose"), ...(state.discos || []).map((d) => h("option", { value: d.id, selected: v.disco === d.id }, d.name)))));
        rows.push(h("div", { class: "rx-kinds" }, ...[["prepaid", "Prepaid"], ["postpaid", "Postpaid"]].map(([k, l]) => h("button", { type: "button", class: v.meterType === k ? "on" : "", onclick: () => { v.meterType = k; paint(); } }, l))));
        rows.push(field("Meter number", inp("meter", { inputmode: "numeric", maxlength: 13 })), field("Amount (₦)", inp("amount", { type: "number", min: 500, placeholder: "e.g. 5000" })), field("Phone for the token SMS", inp("phone", { inputmode: "tel", maxlength: 14 })));
      }
      if (kind === "tv" || kind === "jamb" || kind === "waec") {
        const service = kind === "tv" ? v.provider : kind;
        if (kind === "tv") {
          rows.push(h("div", { class: "rx-kinds" }, ...[["dstv", "DStv"], ["gotv", "GOtv"], ["startimes", "Startimes"]].map(([k, l]) => h("button", { type: "button", class: v.provider === k ? "on" : "", onclick: () => { v.provider = k; v.plan = ""; if (k === "startimes") v.action = "change"; paint(); } }, l))));
          rows.push(field("Smartcard / IUC number", inp("card", { inputmode: "numeric", maxlength: 12 })));
          if (v.provider !== "startimes") rows.push(h("div", { class: "rx-kinds" }, ...[["change", "Choose a bouquet"], ["renew", "Renew current bouquet"]].map(([k, l]) => h("button", { type: "button", class: v.action === k ? "on" : "", onclick: () => { v.action = k; paint(); } }, l))));
        }
        if (kind === "jamb") rows.push(field("JAMB profile code", inp("profile", { inputmode: "numeric", maxlength: 14, placeholder: "from the SMS when you made your profile" })));
        if (!(kind === "tv" && v.action === "renew" && v.provider !== "startimes")) {
          const sel = h("select", { class: "input", onchange: (e) => { v.plan = e.target.value; } }, h("option", { value: "" }, "Loading…"));
          rows.push(field(kind === "tv" ? "Bouquet" : "Which PIN", sel));
          api.get(`/api/next/pay/plans?service=${service}`).then((r) => { const want = kind === "jamb" && p.de ? /de|direct/i : null; sel.replaceChildren(h("option", { value: "" }, "Choose"), ...r.plans.map((x) => h("option", { value: x.code, selected: v.plan === x.code || (!v.plan && want && want.test(x.code + x.name) && (v.plan = x.code)) }, `${x.name} · ${naira(x.amount)}`))); }).catch((e) => sel.replaceChildren(h("option", { value: "" }, e.message)));
        }
        rows.push(field(kind === "waec" ? "Phone number" : "Phone number (for the receipt)", inp("phone", { inputmode: "tel", placeholder: "080…", maxlength: 14 })));
        if (kind === "jamb" || kind === "waec") rows.push(h("p", { class: "muted small" }, "Your PIN is shown here right after payment and kept under Payments in this chat."));
      }
      if (kind === "transfer") {
        const sel = h("select", { class: "input", onchange: (e) => { v.bank = e.target.value; v.bankName = e.target.selectedOptions[0]?.textContent || ""; } }, h("option", { value: "" }, "Loading banks…"));
        api.get("/api/next/banks").then((r) => sel.replaceChildren(h("option", { value: "" }, "Choose the bank"), ...r.banks.map((b) => h("option", { value: b.code, selected: v.bank === b.code }, b.name)))).catch((e) => sel.replaceChildren(h("option", { value: "" }, e.message)));
        rows.push(field("Account number", inp("account", { inputmode: "numeric", maxlength: 10 })), field("Bank", sel), field("Amount (₦)", inp("amount", { type: "number", min: 100 })), field("What for (optional)", inp("reason", { maxlength: 80 })));
      }
      const go = h("button", { class: "btn big", type: "button" }, "Check details");
      go.addEventListener("click", async () => {
        if (["airtime", "data", "tv", "jamb", "waec"].includes(kind) && v.phone) try { localStorage.setItem("simrah.next.phone", JSON.stringify(v.phone)); } catch { /* private mode */ }
        go.disabled = true; close(); await confirmPay({ kind, ...v, amount: Number(v.amount) || 0 });
      });
      box.replaceChildren(tabs, ...rows, go, h("small", { class: "muted" }, preview() ? "Preview: only administrators see this until Simrah Next is live." : "You'll see everything before paying. Nothing is charged until you confirm on Paystack."));
    };
    paint(); return box;
  });
}
async function confirmPay(body) {
  let q;
  try { q = (await api.post("/api/next/pay/quote", body)).quote; } catch (e) { return toast(e.message); }
  sheet("Confirm", (close) => {
    const pay = h("button", { class: "btn big", type: "button" }, icon("wallet"), `Pay ${naira(q.total)}`);
    pay.addEventListener("click", async () => {
      pay.disabled = true;
      try { const r = await api.post("/api/next/pay/start", { ...body, confirm: true }); sessionStorage.setItem("simrah.next.paying", r.reference); location.href = r.url; }
      catch (e) { pay.disabled = false; toast(e.message); }
    });
    return h("div", { class: "stack" },
      h("dl", { class: "nx-card-rows" }, ...[["For", q.title], ["To", q.to], q.address ? ["Address", q.address] : null, ["Price", naira(q.amount)], q.fee ? ["Fee", naira(q.fee)] : null, ["Total", naira(q.total)]].filter(Boolean).flatMap(([k, v]) => [h("dt", null, k), h("dd", null, v)])),
      h("p", { class: "muted small" }, q.kind === "transfer" ? "Check the name carefully: money sent to the wrong account can't always be recovered." : "If it can't be delivered after you pay, the money is returned."),
      pay, h("button", { class: "btn ghost", type: "button", onclick: close }, "Cancel"));
  });
}

/* ---------------------------------------------------------------- talking */

/**
 * Hold to talk, swipe up to lock. `listenOnce(lang)` returns {stop(): Promise<text>}; the mic sends what was heard.
 * A short tap (under 300 ms) opens a spoken conversation instead.
 */
export function bigMic({ onText, onTalk }) {
  const btn = h("button", { class: "nx-mic", type: "button", "aria-label": "Hold to talk, swipe up to lock" }, icon("mic"));
  const lock = h("span", { class: "nx-miclock", "aria-hidden": "true" }, icon("lock"));
  const wrap = h("span", { class: "nx-micwrap" }, lock, btn);
  let rec = null, y0 = 0, t0 = 0, locked = false;
  const begin = async (e) => {
    e.preventDefault(); if (rec) { if (locked) finish(); return; }
    y0 = e.clientY; t0 = Date.now(); locked = false; wrap.classList.add("on");
    try { navigator.vibrate?.(15); } catch { /* no vibration */ }
    rec = await listenOnce(prefs().lang || "");
    if (!rec) wrap.classList.remove("on");
  };
  const move = (e) => { if (!rec || locked) return; if (y0 - e.clientY > 70) { locked = true; wrap.classList.add("locked"); try { navigator.vibrate?.(10); } catch { /* none */ } } };
  const finish = async () => {
    const r = rec; rec = null; wrap.classList.remove("on", "locked"); locked = false;
    if (!r) return;
    const text = (await r.stop()).trim();
    if (text) onText(text);
  };
  const end = (e) => {
    if (!rec || locked) return;
    if (Date.now() - t0 < 300) { const r = rec; rec = null; wrap.classList.remove("on"); r.stop(); onTalk?.(); return; }
    finish(e);
  };
  btn.addEventListener("pointerdown", begin); btn.addEventListener("pointermove", move); btn.addEventListener("pointerup", end); btn.addEventListener("pointercancel", end);
  btn.addEventListener("contextmenu", (e) => e.preventDefault());
  return wrap;
}

/** Listens until stop(): the phone's own recogniser for English; Every Nigerian language but English is heard on the server. */
export async function listenOnce(lang = "") {
  const SR = self.SpeechRecognition || self.webkitSpeechRecognition;
  const server = lang && lang !== "en" && typeof MediaRecorder !== "undefined" && navigator.mediaDevices?.getUserMedia;
  if (!server && SR) {
    const r = new SR(); r.lang = lang === "pcm" ? "en-NG" : "en-NG"; r.interimResults = false; r.continuous = true;
    let text = ""; r.onresult = (e) => { text = [...e.results].map((x) => x[0].transcript).join(" "); };
    let ended; const done = new Promise((ok) => { ended = ok; }); r.onend = () => ended(); r.onerror = () => ended();
    try { r.start(); } catch { toast("The microphone isn't available."); return null; }
    return { stop: async () => { try { r.stop(); } catch { /* stopped */ } await Promise.race([done, new Promise((ok) => setTimeout(ok, 1500))]); return text; } };
  }
  if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) { toast("This phone can't record here. Type instead."); return null; }
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { toast("Allow the microphone to talk to Simrah."); return null; }
  const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((m) => MediaRecorder.isTypeSupported?.(m)) || "";
  const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined), parts = [];
  mr.ondataavailable = (e) => e.data.size && parts.push(e.data); mr.start();
  return {
    stop: () => new Promise((ok) => {
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(parts, { type: mr.mimeType || mime || "audio/webm" });
        if (blob.size < 1200) return ok("");
        const b64 = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(",")[1] || ""); fr.readAsDataURL(blob); });
        try { const r = await api.post("/api/voice/hear", { audio: b64, mime: blob.type.split(";")[0], lang: lang || "en" }, { noOffline: true }); ok(r.text || ""); } catch (e) { toast(e.message); ok(""); }
      };
      try { mr.stop(); } catch { ok(""); }
    }),
  };
}

/** A spoken conversation: Simrah listens, answers, and reads her answer aloud in the chosen language, until closed. */
export function talk({ send, lastAnswer }) {
  let alive = true, rec = null;
  const langs = NG_LANGS.map(([k, , s]) => [k, s]);
  let lang = prefs().lang || "en";
  return sheet("Talk to Simrah", (close) => {
    const status = h("p", { class: "nx-talk-s" }, "Tap the circle and speak.");
    const orb = h("button", { class: "nx-orb", type: "button", "aria-label": "Speak" }, icon("mic"));
    const row = h("div", { class: "rx-kinds" });
    const paintLangs = () => row.replaceChildren(...langs.map(([k, l]) => h("button", { type: "button", class: lang === k ? "on" : "", onclick: async () => { lang = k; paintLangs(); try { state.prefs = (await api.put("/api/next/prefs", { lang: k === "en" ? "" : k })).prefs; } catch { /* kept for this talk */ } } }, l)));
    paintLangs();
    const turn = async () => {
      if (rec) { orb.classList.remove("on"); status.textContent = "Hearing you…"; const r = rec; rec = null; const text = (await r.stop()).trim(); if (!text || !alive) { status.textContent = "I didn't catch that. Tap and try again."; return; }
        status.textContent = `"${text.slice(0, 120)}"`; orb.classList.add("busy");
        const answer = await send(text); orb.classList.remove("busy"); if (!alive) return;
        const said = String(answer || lastAnswer() || "").replace(/[*_#`>|]/g, "");
        if (said) { status.textContent = "Simrah is speaking… tap to interrupt."; try { const V = await import("../voice.js"); if (canSpeak(lang)) await V.say(said.slice(0, 1500), { lang: lang === "pcm" ? "en" : lang }); } catch { /* reading aloud is optional */ } }
        if (alive) status.textContent = "Tap the circle to answer.";
        return;
      }
      try { (await import("../voice.js")).stop(); } catch { /* not speaking */ }
      rec = await listenOnce(lang === "en" ? "" : lang); if (!rec) return;
      orb.classList.add("on"); status.textContent = "Listening… tap when you finish.";
    };
    orb.addEventListener("click", turn);
    const box = h("div", { class: "nx-talk" }, row, orb, status, h("button", { class: "btn ghost", type: "button", onclick: () => { alive = false; if (rec) rec.stop(); import("../voice.js").then((V) => V.stop()).catch(() => {}); close(); } }, "Done"));
    return box;
  }, { cls: "nx-talk-sheet" });
}

/* ---------------------------------------------------------------- check-in, links */

export function checkinEl(onDone) {
  if (!state?.checkin) return null;
  const moods = [["great", "😄", "Great"], ["okay", "🙂", "Okay"], ["tired", "😴", "Tired"], ["stressed", "😣", "Stressed"], ["overwhelmed", "😞", "Overwhelmed"]];
  const el = h("div", { class: "nx-checkin" }, h("b", null, "How are you feeling today?"),
    h("div", { class: "nx-moods" }, ...moods.map(([k, e, l]) => h("button", { type: "button", onclick: async () => { try { const r = await api.post("/api/next/checkin", { mood: k }); state.checkin = false; el.remove(); onDone?.(r.reply); } catch (er) { toast(er.message); } } }, h("span", { "aria-hidden": "true" }, e), l))),
    h("button", { class: "nx-skip", type: "button", onclick: async () => { state.checkin = false; el.remove(); api.post("/api/next/checkin", { skip: true }).catch(() => {}); } }, "Not now"));
  return el;
}

/** Links into the chat: ?q= (an Ask Simrah link or the quick ask), ?talk, ?snap, ?paid=. */
export async function handleUrl({ send, input, fit, startTalk, snap, addCard }) {
  const u = new URL(location.href), q = u.searchParams.get("q"), paid = u.searchParams.get("paid") || u.searchParams.get("reference");
  const clean = () => { ["q", "talk", "snap", "paid", "reference", "trxref", "ref", "quick"].forEach((k) => u.searchParams.delete(k)); history.replaceState(history.state, "", u.pathname + (u.search || "")); };
  if (paid && /^snx_/.test(paid)) { clean(); try { const r = await api.get(`/api/next/pay/${encodeURIComponent(paid)}`, { noOffline: true }); addCard(r); } catch (e) { toast(e.message); } return; }
  if (q) { clean(); if (u.searchParams.get("quick") || !q.trim()) { input.value = q; fit(); input.focus(); } else send(q.slice(0, 600)); return; }
  if (u.searchParams.has("talk") && on("voiceChat")) { clean(); startTalk(); return; }
  if (u.searchParams.has("snap") && on("snap")) { clean(); snap(); return; }
  if (u.searchParams.has("quick")) { clean(); input.focus(); }
}

/* ---------------------------------------------------------------- v2.72 the word of the day and the Today card */

function wordEl(m, { draw }) {
  const c = m.card;
  const pickAns = async (i) => {
    try { const r = await api.post("/api/next/word", { choice: i, tz: tz() }, { noOffline: true }); Object.assign(c, { picked: i, right: r.right, meaning: r.meaning, words: r.words }); draw(); }
    catch (e) { toast(e.message); }
  };
  return h("div", { class: "nx-card word" },
    h("div", { class: "nx-card-h" }, h("span", { class: "nx-card-ic" }, icon("globe")), h("b", null, c.title)),
    h("p", { class: "nx-word" }, c.word),
    h("div", { class: "nx-choices", role: "group", "aria-label": "What does it mean?" }, ...c.choices.map((x, i) => h("button", { type: "button", disabled: c.picked != null,
      class: c.picked == null ? "" : x === c.meaning ? "right" : i === c.picked ? "wrong" : "", onclick: () => pickAns(i) }, x))),
    h("p", { class: "nx-card-note" }, c.picked == null ? c.note : c.right ? `Correct! ${c.words} word${c.words === 1 ? "" : "s"} learned so far. Come back tomorrow for the next one.` : `It means "${c.meaning}". A new word comes tomorrow.`));
}

/** The Today card at the top of a new chat: streak, the word of the day, today's book and the next reminder. */
export function todayEl({ send }) {
  if (!on("today")) return null;
  const box = h("section", { class: "nx-today", "aria-label": "Today with Simrah" });
  api.get(`/api/next/today?tz=${encodeURIComponent(tz())}`, { noOffline: true }).then((t) => {
    const tiles = [];
    if (t.word) tiles.push(h("button", { type: "button", class: "nx-tt", onclick: () => send("Word of the day") }, icon("globe"), h("span", null, h("small", null, `${t.word.language} word`), h("b", null, t.word.done ? `${t.word.word} ✓` : t.word.word))));
    if (t.book) tiles.push(h("button", { type: "button", class: "nx-tt", onclick: () => send("My book") }, icon("receipt"), h("span", null, h("small", null, "Sales today"), h("b", null, naira(t.book.sales)))));
    if (t.routine) tiles.push(h("button", { type: "button", class: "nx-tt", onclick: () => send("My routines") }, icon("clock"), h("span", null, h("small", null, new Date(t.routine.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })), h("b", null, t.routine.text))));
    box.replaceChildren(
      h("div", { class: "nx-today-h" }, h("span", { class: "nx-streak" }, icon("bolt"), h("b", null, String(t.streak)), t.streak === 1 ? " day" : " days in a row"),
        t.best > t.streak ? h("small", null, `Best: ${t.best}`) : t.streak > 1 ? h("small", null, "Your best yet") : h("small", null, "Come back tomorrow to keep it going")),
      tiles.length ? h("div", { class: "nx-today-tiles" }, ...tiles) : null);
  }).catch(() => box.remove());
  return box;
}
