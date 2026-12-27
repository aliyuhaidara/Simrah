// v3.4 Administration → Monitor → Alerts: every alert and incident, opened in full in the app (it used to be only in the email).
//   /admin/alerts        what needs you now, everything, and what is dealt with
//   /admin/alerts/:id    one alert: what happened, the details, how the incident went on, what to do, and who dealt with it
import { api } from "../api.js";
import { canSeeAdmin } from "../adminAccess.js";
import { go } from "../main.js";
import { confirmDialog, h, icon, toast } from "../ui.js";

const full = (iso) => (iso ? new Date(iso).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const clock = (iso) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const day = (iso) => { const d = new Date(iso), t = new Date(), k = (x) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`, y = new Date(t); y.setDate(t.getDate() - 1); return k(d) === k(t) ? "Today" : k(d) === k(y) ? "Yesterday" : d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }); };
const span = (a, b) => { const m = Math.max(1, Math.round((Date.parse(b) - Date.parse(a)) / 60_000)); return m < 60 ? `${m} minute${m === 1 ? "" : "s"}` : m < 2880 ? `${Math.round(m / 60)} hour${Math.round(m / 60) === 1 ? "" : "s"}` : `${Math.round(m / 1440)} days`; };
const stateOf = (a) => (a.kind === "resolved" ? ["ok", "Over"] : a.done ? ["ok", "Dealt with"] : a.going ? ["now", "Going on"] : a.going === false ? ["ok", "Over"] : a.urgent ? ["look", "Look at this"] : ["", ""]);
const PICTURE = { signup: "user", login: "user", profile: "user", payment: "wallet", subscription: "wallet", security: "lock", error: "flag", attention: "flag", ai: "sparkle", build: "book", update: "download", daily: "calendar", resolved: "check", feedback: "chat", community: "group" };
const pic = (kind) => { try { return icon(PICTURE[kind] || "bell"); } catch { return icon("bell"); } };

const line = (a) => { const [tone, word] = stateOf(a); return h("a", { class: `al-row ${tone}`, href: `/admin/alerts/${a.id}`, "data-link": "" }, h("span", { class: "al-ic", "aria-hidden": "true" }, pic(a.kind)),
  h("span", { class: "al-main" }, h("b", null, a.title), a.text ? h("span", null, a.text) : null, h("small", null, `${a.tag}, ${clock(a.at)}`, word ? h("em", { class: tone }, word) : null)), icon("next")); };
const byDay = (list) => { const g = new Map(); for (const a of list) { const d = day(a.at); (g.get(d) || g.set(d, []).get(d)).push(a); } return [...g].map(([d, L]) => h("section", { class: "al-day" }, h("h3", null, d), h("div", { class: "al-card" }, L.map(line)))); };

export async function adminAlerts({ main, setTitle, query }) {
  setTitle("Alerts", "/admin");
  let show = ["now", "all", "done"].includes(query?.get("show")) ? query.get("show") : "now", kind = "", q = "", turn = 0;
  const tabs = h("div", { class: "seg seg-even al-tabs", role: "tablist", "aria-label": "Which alerts" }), list = h("div", { class: "al-list" }), kinds = h("select", { class: "input", "aria-label": "Kind of alert" });
  const find = h("input", { class: "input", type: "search", placeholder: "Search alerts", "aria-label": "Search alerts", autocomplete: "off" });
  const all = h("button", { class: "btn ghost small", type: "button" }, icon("check"), "Mark all as dealt with");
  all.addEventListener("click", async () => { if (!(await confirmDialog("Mark every alert as dealt with?", "They stay in the list under Dealt with. An incident that is still going on will tell you again.", "Mark all"))) return; try { await api.post("/api/admin/alerts/done-all", {}); draw(); } catch (e) { toast(e.message); } });
  const get = (before = "") => api.get(`/api/admin/alerts?${new URLSearchParams({ show, kind, q, before })}`, { noOffline: true });
  async function draw() {
    const mine = ++turn;
    tabs.replaceChildren(...[["now", "Needs you"], ["all", "Everything"], ["done", "Dealt with"]].map(([k, l]) => h("button", { type: "button", role: "tab", class: k === show ? "on" : "", "aria-selected": String(k === show), onclick: () => { show = k; draw(); } }, l)));
    let d; try { d = await get(); } catch (e) { if (mine === turn) list.replaceChildren(h("p", { class: "notice" }, e.message)); return; }
    if (mine !== turn) return;
    if (kinds.options.length !== d.kinds.length + 1) kinds.replaceChildren(h("option", { value: "" }, "Every kind"), ...d.kinds.map((k) => h("option", { value: k.kind, selected: k.kind === kind }, `${k.label} (${k.n})`)));
    all.hidden = show !== "now" || !d.alerts.length;
    if (!d.alerts.length) { list.replaceChildren(h("div", { class: "al-none" }, icon("check"), h("b", null, show === "now" ? "Nothing needs you now" : "Nothing here"), h("p", null, show === "now" ? "A new incident, error or security alert appears here at once, and in your bell." : q || kind ? "Try another word or kind." : "Alerts are kept here for six months."))); return; }
    const more = (at) => { const b = h("button", { class: "btn soft", type: "button" }, "Show older ones"); b.addEventListener("click", async () => { b.disabled = true; try { const e = await get(at); b.replaceWith(...byDay(e.alerts), ...(e.more ? [more(e.more)] : [])); } catch (x) { toast(x.message); b.disabled = false; } }); return b; };
    list.replaceChildren(...byDay(d.alerts), ...(d.more ? [more(d.more)] : []));
  }
  let wait; find.addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(() => { q = find.value; draw(); }, 250); }); kinds.addEventListener("change", () => { kind = kinds.value; draw(); });
  main.replaceChildren(h("div", { class: "al-page" }, tabs, h("div", { class: "al-find" }, find, kinds), list, h("div", { class: "row wrap al-foot" }, all, h("a", { class: "btn ghost small", href: "/admin/emails?tab=alerts", "data-link": "" }, icon("sliders"), "Choose which alerts you get"))));
  await draw();
}

const blocks = (lines) => lines.map((l) => (typeof l === "string" ? h("p", null, l) : l?.heading ? h("h3", null, l.heading) : Array.isArray(l?.list) ? h("ul", null, l.list.map((x) => h("li", null, x))) : l?.quote ? h("blockquote", null, l.from ? h("b", null, l.from) : null, l.quote) : l?.scripture ? h("blockquote", null, l.scripture) : null));
const asText = (a) => [a.title, full(a.at), "", ...a.lines.map((l) => (typeof l === "string" ? l : l?.heading ? l.heading + ":" : l?.list ? l.list.map((x) => "- " + x).join("\n") : l?.quote || "")), "", ...a.facts.map(([k, v]) => `${k}: ${v}`)].join("\n").trim();

export async function adminAlert({ main, setTitle, params }) {
  setTitle("Alert", "/admin/alerts"); main.className = "main";
  let a;
  try { a = await api.get(`/api/admin/alerts/${encodeURIComponent(params.id)}`, { noOffline: true }); } catch (e) { main.replaceChildren(h("div", { class: "al-none" }, icon("bell"), h("b", null, "This alert can't be opened"), h("p", null, e.message), h("a", { class: "btn soft", href: "/admin/alerts", "data-link": "" }, "See all alerts"))); return; }
  const draw = () => {
    const i = a.incident, [tone, word] = stateOf({ ...a, going: i && a.kind === "attention" ? !i.closed : null });
    const done = h("button", { class: `btn ${a.done ? "ghost" : "soft"}`, type: "button" }, icon(a.done ? "refresh" : "check"), a.done ? "Open it again" : "Mark as dealt with");
    done.addEventListener("click", async () => { done.disabled = true; try { a = await api.post(`/api/admin/alerts/${a.id}`, { done: !a.done }); draw(); toast(a.done ? "Marked as dealt with." : "Opened again."); } catch (e) { toast(e.message); done.disabled = false; } });
    const copy = h("button", { class: "btn ghost", type: "button" }, icon("copy"), "Copy the details"); copy.addEventListener("click", async () => { try { await navigator.clipboard.writeText(asText(a)); toast("Copied."); } catch { toast("Your browser didn't allow copying."); } });
    const page = a.href && !a.href.startsWith("/admin/alerts") && canSeeAdmin(a.href.split("?")[0]) ? a.href : "", fix = a.help?.href && a.help.href !== page && canSeeAdmin(a.help.href) ? a.help.href : "";
    main.replaceChildren(h("article", { class: "al-one" },
      h("header", { class: `al-head ${a.urgent && a.kind !== "resolved" ? "alert" : a.kind === "resolved" ? "good" : ""}` }, h("p", null, a.tag, word ? h("em", { class: tone }, word) : null), h("h1", null, a.title), h("time", { datetime: a.at }, full(a.at))),
      a.lines.length ? h("section", { class: "al-say" }, blocks(a.lines)) : null,
      a.facts.length ? h("dl", { class: "al-facts" }, a.facts.map(([k, v]) => h("div", null, h("dt", null, k), h("dd", null, v)))) : null,
      i ? h("section", { class: "al-line" }, h("h2", null, "How it went"), h("ol", null, h("li", null, h("b", null, "Started"), h("span", null, full(i.opened))), i.closed ? h("li", { class: "end" }, h("b", null, `Over, after ${span(i.opened, i.closed)}`), h("span", null, full(i.closed))) : h("li", { class: "on" }, h("b", null, `Still going on, ${span(i.opened, new Date().toISOString())} so far`), h("span", null, `Last checked ${full(i.seen)}`)))) : null,
      a.help ? h("section", { class: "al-help" }, h("h2", null, "What to do"), h("ol", null, a.help.steps.map((s) => h("li", null, s)))) : null,
      a.done ? h("p", { class: "al-by" }, icon("check"), `Dealt with by ${a.done.by}, ${full(a.done.at)}`) : null,
      h("div", { class: "al-do" }, page ? h("a", { class: "btn", href: page, "data-link": "" }, "Open the page it is about", icon("next")) : null, fix ? h("a", { class: page ? "btn soft" : "btn", href: fix, "data-link": "" }, "Go and fix it", icon("next")) : null, a.old || a.kind === "resolved" ? null : done, copy),
      a.others.length ? h("section", { class: "al-more" }, h("h2", null, "Other alerts about this"), h("div", { class: "al-card" }, a.others.map(line))) : null));
  };
  draw();
}
