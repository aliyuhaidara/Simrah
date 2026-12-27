// v2.98 Administration → People → Emails: write to one person, the Friday and Sunday greetings, alerts, and what was sent.
import { api } from "../api.js";
import { confirmDialog, h, icon, toast } from "../ui.js";

const TABS = [["write", "Write"], ["greetings", "Greetings"], ["alerts", "Alerts"], ["sent", "Sent"]];
const CAT = { alert: "Alert", account: "Account", messages: "Messages", activity: "Round-up", news: "News", greetings: "Greeting", direct: "To one person", notice: "Notice", test: "Test" };
const num = (n) => Number(n || 0).toLocaleString("en-NG"), when = (iso) => (iso ? new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const dateOf = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
const sw = (label, note, on, change) => { const i = h("input", { type: "checkbox", checked: on }); i.addEventListener("change", () => change(i.checked, i)); return h("label", { class: "switch-row" }, h("span", null, h("b", null, label), note ? h("small", null, note) : null), h("span", { class: "switch" }, i, h("i"))); };
const field = (label, el, hint) => h("label", { class: "field" }, h("span", null, label), el, hint ? h("small", { class: "muted" }, hint) : null);
const busy = (btn, fn) => async () => { btn.disabled = true; try { await fn(); } catch (e) { toast(e.message); } finally { btn.disabled = false; } };
const button = (cls, ic, label, fn) => { const b = h("button", { class: `btn ${cls}`, type: "button" }, ic ? icon(ic) : null, label); b.addEventListener("click", busy(b, fn)); return b; };
/** The email itself, at its own size, never able to run anything. */
const frameOf = () => h("iframe", { class: "em-frame", title: "How the email looks", sandbox: "", loading: "lazy" });
const show = (m) => h("p", { class: "notice" }, m);

export async function adminEmails({ main, setTitle, query }) {
  setTitle("Emails", "/admin"); main.className = "main";
  const to = query?.get("to") || "", want = query?.get("tab"), body = h("div", { class: "em-body" });
  let tab = TABS.some(([t]) => t === want) ? want : "write", turn = 0;
  const bar = h("div", { class: "seg seg-even em-tabs", role: "tablist", "aria-label": "Emails" });
  const open = async (t) => {
    tab = t; const mine = ++turn; bar.replaceChildren(...TABS.map(([k, l]) => h("button", { type: "button", role: "tab", class: k === tab ? "on" : "", "aria-selected": String(k === tab), onclick: () => open(k) }, l)));
    const box = h("div", { class: "em-body" }, h("p", { class: "muted", role: "status" }, "Opening…")); body.replaceChildren(box);
    try { await { write, greetings, alerts, sent }[t](box, to); } catch (e) { if (mine === turn) box.replaceChildren(show(e.message)); }
  };
  main.replaceChildren(h("div", { class: "em-page wide" }, bar, body)); await open(tab);
}

/* ---------- write to one person ---------- */
async function write(box, preset) {
  const pick = async (id) => { const d = await api.get(`/api/admin/emails/to/${encodeURIComponent(id)}`, { noOffline: true }); form(d); };
  const search = () => {
    const q = h("input", { class: "input", type: "search", placeholder: "Name or email address", "aria-label": "Find a person", autocomplete: "off" }), out = h("div", { class: "em-people" });
    let t = 0, n = 0; q.addEventListener("input", () => { clearTimeout(t); t = setTimeout(async () => { const mine = ++n; if (q.value.trim().length < 2) return out.replaceChildren(); try { const r = await api.get(`/api/admin/emails/people?q=${encodeURIComponent(q.value.trim())}`, { noOffline: true }); if (mine !== n) return; out.replaceChildren(...(r.people.length ? r.people.map((p) => h("button", { type: "button", class: "em-person", onclick: () => pick(p.id).catch((e) => toast(e.message)) }, h("b", null, p.name), h("small", null, p.email))) : [h("p", { class: "muted small" }, "Nobody by that name or address.")])); } catch (e) { toast(e.message); } }, 250); });
    box.replaceChildren(h("section", { class: "card" }, h("h3", null, "Who is it for?"), q, out, h("p", { class: "small muted" }, "To write to several people or everyone, use ", h("a", { href: "/admin/occasions", "data-link": "" }, "Messages"), "."))); q.focus({ preventScroll: true });
  };
  const form = (d) => {
    const p = d.person, first = p.name.split(" ")[0];
    const subject = h("input", { class: "input", maxlength: 140 }), text = h("textarea", { class: "input", rows: 11, maxlength: 6000 }), link = h("input", { class: "input", placeholder: "/support", maxlength: 200 }), start = h("select", { class: "input" }, d.starts.map((s) => h("option", { value: s.id }, s.name)));
    text.value = d.starts[0].body; let app = true, touched = false;
    const frame = frameOf(), seen = h("details", { class: "card em-prev" }, h("summary", null, "See how it looks"), frame);
    let t = 0; const draw = () => { clearTimeout(t); t = setTimeout(async () => { if (!seen.open) return; try { frame.src = (await api.post("/api/admin/emails/preview", data(), { quiet: true })).view; } catch { /* still typing */ } }, 400); };
    const data = () => ({ to: p.id, subject: subject.value, body: text.value, link: link.value.trim(), app });
    start.addEventListener("change", async () => { const s = d.starts.find((x) => x.id === start.value); if (touched && !(await confirmDialog("Replace what you wrote?", "This start takes the place of the subject and message below.", "Replace"))) return; subject.value = s.subject; text.value = s.body; touched = false; draw(); });
    for (const el of [subject, text, link]) el.addEventListener("input", () => { touched = true; draw(); }); seen.addEventListener("toggle", draw);
    const past = h("section", { class: "card", hidden: !d.history.length }), history = (list) => { past.hidden = !list.length; past.replaceChildren(h("h3", null, `Sent to ${first} before`), ...list.map((m) => h("details", { class: "em-past" }, h("summary", null, h("b", null, m.subject), h("small", { class: m.status === "failed" ? "bad-text" : "" }, `${when(m.at)}${m.by ? ` by ${m.by}` : ""}, ${{ sent: "sent", queued: "waiting to go", sending: "going now", failed: "didn't go" }[m.status] || m.status}`)), m.error ? h("p", { class: "small bad-text" }, m.error) : null, h("p", { class: "small em-text" }, m.text)))); };
    history(d.history);
    const send = button("block", "send", `Send to ${first}`, async () => {
      if (!(await confirmDialog(`Send to ${p.name}?`, `“${subject.value.trim() || "No subject"}” goes to ${p.email}${app ? " and into the app" : ""}.`, "Send"))) return;
      const r = await api.post("/api/admin/emails/send", data()); history(r.history);
      if (r.status === "sent") { toast(`Sent to ${r.to}.`); subject.value = ""; text.value = d.starts[0].body; start.value = "blank"; touched = false; } else if (r.status === "failed") toast(`It didn't go: ${r.error}`); else toast("The mail server is busy. It will go as soon as it can.");
    });
    if (!d.on) send.disabled = true;
    box.replaceChildren(d.on ? "" : show("Email isn't set up on this server yet, so nothing can be sent."),
      h("section", { class: "card" }, h("div", { class: "em-to" }, h("div", { class: "grow" }, h("b", null, p.name), h("small", null, `${p.email}${p.paused ? ", paused account" : ""}`)), h("button", { class: "btn ghost small", type: "button", onclick: search }, "Change")),
        field("Start with", start), field("Subject", subject), field("Message", text, "{name} becomes their first name. Leave an empty line between paragraphs; start a line with - for a list."),
        field("Page the button opens (optional)", link), sw("Show it in the app too", "In their notifications, and on their phone if they allow it", true, (v) => { app = v; }), send,
        h("p", { class: "small muted" }, d.replyTo ? `Replies go to ${d.replyTo}.` : "Replies go to the address Simrah sends from. Set another under Sent.")), seen, past);
  };
  if (preset) await pick(preset); else search();
}

/* ---------- Friday and Sunday ---------- */
async function greetings(box) {
  let d = await api.get("/api/admin/greetings", { noOffline: true });
  const save = async (b, msg = "Saved.") => { d = await api.put("/api/admin/greetings", b); toast(msg); draw(); };
  const card = (s) => {
    const time = h("input", { class: "input", type: "time", value: s.time }), title = h("input", { class: "input", maxlength: 100, value: s.own?.title || "" }), text = h("textarea", { class: "input", rows: 4, maxlength: 1200 }), frame = frameOf(), subj = h("b"), day = h("small", { class: "muted" }); text.value = s.own?.text || ""; let week = 0;
    const own = () => (text.value.trim() ? { title: title.value, text: text.value } : null);
    const paint = async () => { if (!seen.open) return; try { const r = await api.post("/api/admin/greetings/preview", { slot: s.key, week, own: own() }, { quiet: true }); subj.textContent = r.subject; day.textContent = dateOf(r.date); frame.src = r.view; } catch (e) { subj.textContent = e.message; } };
    const step = (n) => { week = Math.max(0, Math.min(52, week + n)); paint(); };
    const seen = h("details", { class: "em-prev" }, h("summary", null, "See the email"), h("div", { class: "em-weeks" }, h("button", { class: "btn ghost small", type: "button", onclick: () => step(-1), "aria-label": "The week before" }, icon("back")), h("span", { class: "grow" }, day, subj), h("button", { class: "btn ghost small", type: "button", onclick: () => step(1), "aria-label": "The week after" }, icon("next"))), frame, button("soft small", "mail", "Send this one to me", async () => { const r = await api.post("/api/admin/greetings/test", { slot: s.key, week, own: own() }); toast(`Sent to ${r.to}.`); }));
    seen.addEventListener("toggle", paint); time.addEventListener("change", () => save({ [s.key]: { time: time.value } }, "Time saved.").catch((e) => { toast(e.message); time.value = s.time; }));
    const words = h("details", null, h("summary", null, s.own ? "Your own words are set for the next one" : "Write your own for the next one"), h("p", { class: "small muted" }, `Used once, on ${dateOf(s.next)}. The verse${s.key === "friday" ? ", hadith" : ""} and layout stay. {name} is their first name.`), field("Title (optional)", title), field("Message", text), h("div", { class: "row wrap em-gap" }, button("small", "check", "Use these words", () => { if (!own()) throw new Error("Write the message first."); return save({ [s.key]: { own: own() } }); }), s.own ? button("ghost small", null, "Go back to the usual", () => save({ [s.key]: { own: null } })) : null));
    return h("section", { class: "card" }, h("h3", null, s.name), h("p", { class: "small muted" }, s.about, "."),
      sw("Send it", `${s.day} at the time below, in each person's own time zone`, s.on, (v) => save({ [s.key]: { on: v } }).catch((e) => toast(e.message))),
      h("div", { class: "em-time" }, field("Time", time), h("p", { class: "small" }, h("b", null, num(s.people)), ` ${s.people === 1 ? "person gets" : "people get"} it`, s.off ? `, ${num(s.off)} said no` : "", h("br"), h("span", { class: "muted" }, `Next: ${dateOf(s.next)}`))),
      sw("In the app", "", s.app, (v) => save({ [s.key]: { app: v } }).catch((e) => toast(e.message))), sw("By email", "", s.email, (v) => save({ [s.key]: { email: v } }).catch((e) => toast(e.message))),
      s.late && s.email ? h("p", { class: "notice small" }, `At ${num(d.perHour)} emails an hour, not everyone gets it in time. The most active people go first. Raise the hourly limit under Sent if your mail server allows more.`) : null,
      s.last ? h("p", { class: "small muted" }, `Last time, ${dateOf(s.last.date)}: ${num(s.last.people)} people, ${num(s.last.sent)} emails sent${s.last.waiting ? `, ${num(s.last.waiting)} waiting` : ""}${s.last.missed ? `, ${num(s.last.missed)} didn't go` : ""}.`) : null, seen, words);
  };
  const draw = () => {
    const bible = h("select", { class: "input" }, h("option", { value: "kjv", selected: d.bible === "kjv" }, "King James Version"), h("option", { value: "web", selected: d.bible === "web" }, "World English Bible (modern)")); bible.addEventListener("change", () => save({ bible: bible.value }).catch((e) => toast(e.message)));
    box.replaceChildren(d.mail ? "" : show("Email isn't set up yet, so greetings only go into the app."), h("p", { class: "muted em-lead" }, "The verse, hadith and message change every week. People get the one for the faith on their profile; ", d.unknown ? `${num(d.unknown)} ${d.unknown === 1 ? "person hasn't" : "people haven't"} said, so they get none.` : "everyone has said theirs."), ...d.slots.map(card), h("section", { class: "card" }, field("Bible used on Sundays", bible)));
  };
  draw();
}

/* ---------- alerts to administrators ---------- */
async function alerts(box) {
  const d = await api.get("/api/admin/emails/alerts", { noOffline: true });
  const to = h("textarea", { class: "input", rows: 2, placeholder: "name@example.com" }); to.value = d.to.join("\n");
  box.replaceChildren(d.email ? "" : show("Email isn't set up yet. Alerts still appear under the bell."),
    h("section", { class: "card" }, h("h3", null, d.open.length ? "Needs you now" : "Nothing is wrong right now"),
      d.open.length ? h("ul", { class: "em-list" }, d.open.map((i) => h("li", null, h("a", { href: i.href || "/admin/control", "data-link": "" }, h("b", null, i.title), h("small", null, `${i.detail ? i.detail + " " : ""}Since ${when(i.since)}.`))))) : h("p", { class: "small muted" }, "Simrah checks every five minutes, tells you when something starts, reminds you every 12 hours, and tells you when it's over."),
      d.recent.length ? h("details", null, h("summary", null, "Over"), h("ul", { class: "em-list" }, d.recent.map((i) => h("li", null, h("b", null, i.title), h("small", null, `Ended ${when(i.at)}, after ${i.lasted}`))))) : null),
    h("section", { class: "card" }, h("h3", null, "Who gets them"), h("p", { class: "small" }, d.admins.map((a) => `${a.name} (${a.email})`).join(", ") || "There are no administrators."), field("Other addresses (up to five)", to, "One on each line. They get every alert below, with no account needed."), button("small", "check", "Save addresses", async () => { const r = await api.put("/api/admin/emails/alerts", { to: to.value }); to.value = r.to.join("\n"); toast("Saved."); })),
    h("section", { class: "card" }, h("h3", null, "What to tell you about"), Object.entries(d.kinds).map(([k, label]) => sw(label, "", d.on[k], async (v, i) => { d.on[k] = v; try { await api.put("/api/admin/emails/alerts", { on: d.on }); toast(v ? "On." : "Off."); } catch (e) { d.on[k] = !v; i.checked = !v; toast(e.message); } }))));
}

/* ---------- what was sent, and the mail server ---------- */
async function sent(box) {
  let d = await api.get("/api/admin/emails", { noOffline: true });
  const draw = () => {
    const per = h("input", { class: "input", inputmode: "numeric", value: num(d.settings.perHour) }), reply = h("input", { class: "input", type: "email", value: d.settings.replyTo, placeholder: "support@yourdomain" });
    const stat = (n, l, bad) => h("div", { class: "em-stat" + (bad && n ? " bad" : "") }, h("b", null, num(n)), h("small", null, l));
    box.replaceChildren(d.on ? "" : show("Email isn't set up on this server yet (Administration, Developer, Keys & services)."),
      h("section", { class: "card" }, h("h3", null, "Last 24 hours"), h("div", { class: "em-stats" }, stat(d.sent24, "sent"), stat(d.waiting, "waiting"), stat(d.failed24, "failed", true)),
        h("div", { class: "row wrap em-gap" }, button("soft small", "refresh", "Try the stuck ones now", async () => { const r = await api.post("/api/admin/emails/retry", {}); d = r; draw(); toast(r.sent ? `${num(r.sent)} sent.` : r.tried ? "They're in line again." : "Nothing is stuck."); }), button("ghost small", "mail", "Send me a test", async () => { const r = await api.post("/api/admin/ops/test-email", {}); toast(`Sent to ${r.sentTo}. Check spam too.`); }))),
      d.stuck.length ? h("section", { class: "card" }, h("h3", null, "Didn't go yet"), h("ul", { class: "em-list" }, d.stuck.map((m) => h("li", null, h("b", null, m.subject), h("small", null, `${m.to}, ${m.status === "failed" ? "gave up" : `tried ${m.tries} time${m.tries === 1 ? "" : "s"}, next ${when(m.next)}`}`), h("small", { class: "bad-text" }, m.error))))) : null,
      h("section", { class: "card" }, h("h3", null, "Mail server"), h("p", { class: "small muted" }, d.from ? `Simrah sends from ${d.from}.` : ""), field("Most emails in an hour", per, "Hosting companies often allow only 100 to 500 an hour. Past the limit, emails wait their turn."), field("Replies go to", reply, "Leave empty to use the address above."), button("small", "check", "Save", async () => { d = await api.put("/api/admin/emails", { perHour: per.value, replyTo: reply.value }); toast("Saved."); draw(); })),
      h("section", { class: "card" }, h("h3", null, "Latest emails"), d.recent.length ? h("ul", { class: "em-list" }, d.recent.map((m) => h("li", { class: m.ok ? "" : "bad" }, h("b", null, m.subject), h("small", null, `${m.to} · ${CAT[m.category] || m.category} · ${when(m.at)}`), m.ok ? null : h("small", { class: "bad-text" }, m.error)))) : h("p", { class: "small muted" }, "Nothing has been sent since this version was installed.")));
  };
  draw();
}
