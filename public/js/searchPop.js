// v2.99 The search icon at the top of every page opens out into a search box: apps first, then your own things, then Simrah.
// v3.6 It is a command bar too: Ctrl K (or / ) opens it in the middle of a computer's screen, and besides apps it finds settings, the pages of
// Administration, and things to do ("new chat", "dark look", "sign out"). The arrow keys move, Enter opens, and Esc closes.
import { state } from "./main.js";
import { h, icon, layerOpened } from "./ui.js";
import { calm } from "./craft.js";
import { allowedApps, currentEnv } from "./featureHub.js";

let open = null;
/** Apps this person may open, as { id, label, sub, ic, href, words }. */
async function places() {
  if (currentEnv() && !(state.user?.role === "admin" && !state.viewAs)) return allowedApps().map((a) => ({ id: a.id, label: a.label, sub: a.sub, ic: a.icon, href: a.href, words: "" }));
  const A = await import("./views/apps.js"), out = new Map();
  for (const [, , items] of A.visibleApps()) for (const [id, label, sub, ic, href] of items) if (!out.has(id)) out.set(id, { id, label, sub, ic, href, words: A.FIND_BY[id] || "", used: () => A.noteAppUse(id) });
  return [...out.values()];
}
/** Names that start with what was typed come first, then names that hold it, then what the app is for. */
export function rank(list, text) {
  const t = text.trim().toLowerCase(); if (!t) return [];
  const score = (a) => { const n = a.label.toLowerCase(); return n.startsWith(t) ? 0 : n.split(/\s+/).some((w) => w.startsWith(t)) ? 1 : n.includes(t) ? 2 : `${a.sub} ${a.words}`.toLowerCase().includes(t) ? 3 : 9; };
  return list.map((a) => [score(a), a]).filter(([s]) => s < 9).sort((a, b) => a[0] - b[0] || a[1].label.localeCompare(b[1].label)).map(([, a]) => a);
}
/** Settings and things to do, as { label, sub, ic, words, href } or { …, run }. */
async function doings() {
  const f = state.config?.features || {}, env = currentEnv(), L = await import("./look.js"), { signOut } = await import("./main.js"), dark = document.documentElement.dataset.theme === "dark", on = (k) => f[k] !== false, base = env ? `/${env}` : "";
  const D = (label, sub, ic, words, to, group = "Do") => ({ label, sub, ic, words, group, ...(typeof to === "string" ? { href: to } : { run: to }) });
  const list = [
    on("chat") && D("New chat", "Start again with Simrah", "chat", "conversation ask message", `${base}/chat?new=1`), D(dark ? "Light look" : "Dark look", "Change how Simrah looks now", dark ? "sun" : "moon", "theme night colour mode", () => L.setMode(dark ? "light" : "dark")),
    matchMedia("(min-width: 900px)").matches && D(document.documentElement.classList.contains("side-folded") ? "Open the side menu" : "Fold the side menu", "Ctrl B", "layout", "sidebar wide narrow", () => foldSide()), D("Load this page again", "", "refresh", "reload refresh", () => dispatchEvent(new Event("simrah:again"))), D("Sign out", "Leave this account on this device", "logout", "log out exit", () => signOut()),
  ];
  if (!env) for (const [label, sub, ic, words, href, flag] of [["Profile", "Photo, name and school", "user", "account edit picture", "/me"], ["Sign-in and devices", "Password, fingerprint, two steps", "lock", "security change password logout", "/me/signin"], ["Plans", "What each plan includes, and its price", "star", "upgrade pay subscribe", "/plans"], ["Emails and reminders", "Choose what reaches you, and where", "mail", "notification alarm", "/emails"], ["Notifications", "", "bell", "inbox messages", "/inbox"], ["Make it yours", "Colours, text size, movement", "palette", "look theme font size smooth", "/look"], ["What Simrah remembers", "See it or delete it", "bookmark", "memory", "/chat?memory=1", "chat"], ["History", "Your past answers and chats", "history", "", "/history"], ["Ready for no internet", "What is kept on this device", "download", "offline data storage", "/data"], ["Help and support", "Contact us or report a problem", "lifebuoy", "contact complaint", "/support", "support"]]) if (!flag || on(flag)) list.push(D(label, sub, ic, words, href, "Settings"));
  if (state.user?.role === "admin" && !state.viewAs) { const [T, A] = await Promise.all([import("./adminTabs.js"), import("./adminAccess.js")]); for (const g of T.ADMIN_TAB_GROUPS) for (const [href, label] of g.tabs) if (A.canSeeAdmin(href)) list.push(D(label, `Administration, ${g.title}`, g.icon, "admin", href, "Administration")); }
  return list.filter(Boolean);
}
/** Folds the computer's side menu to its icons, or opens it again (Ctrl B). */
export function foldSide(on = !document.documentElement.classList.contains("side-folded")) { document.documentElement.classList.toggle("side-folded", on); try { localStorage.setItem("side-folded", on ? "1" : "0"); } catch { /* private window */ } for (const b of document.querySelectorAll(".sn-fold")) { b.setAttribute("aria-expanded", String(!on)); b.title = b.ariaLabel = on ? "Open the menu (Ctrl B)" : "Fold the menu (Ctrl B)"; } }
const recent = () => { try { return JSON.parse(localStorage.getItem(`simrah.apps.recent.${state.user?.id || "guest"}`)) || []; } catch { return []; } };

export function openSearch(from, { middle = false } = {}) {
  if (open) return;
  const o = from.getBoundingClientRect(), wide = innerWidth >= 700, bar = middle && wide, w = bar ? Math.min(640, innerWidth - 40) : wide ? 460 : innerWidth - 16;
  const left = bar ? (innerWidth - w) / 2 : wide ? Math.max(8, Math.min(innerWidth - w - 8, o.right - w)) : 8, top = bar ? Math.max(24, innerHeight * 0.14) : Math.max(8, o.top - 6);
  let all = [], acts = [], at = 0;
  const q = h("input", { type: "search", placeholder: bar ? "Find an app, a setting or something to do" : "Search Simrah", "aria-label": "Search Simrah", autocomplete: "off", enterkeyhint: "go", role: "combobox", "aria-expanded": "true", "aria-controls": "cxs-out", maxlength: 120 });
  const out = h("div", { class: "cxs-out", id: "cxs-out", role: "listbox", "aria-label": "Results" });
  const panel = h("div", { class: `cxs-panel${bar ? " cxs-mid" : ""}`, role: "dialog", "aria-modal": "true", "aria-label": "Search", style: { left: `${left}px`, top: `${top}px`, width: `${w}px`, maxHeight: `min(560px, calc(var(--vvh, 100dvh) - ${top + 12}px))` } },
    h("div", { class: "cxs-bar" }, icon("search"), q, h("button", { type: "button", "aria-label": "Close search", onclick: () => close() }, icon("close"))), out, wide ? h("footer", { class: "cxs-keys", "aria-hidden": "true" }, h("kbd", null, "↑"), h("kbd", null, "↓"), " to move", h("kbd", null, "Enter"), " to open", h("kbd", null, "Esc"), " to close") : null);
  const back = h("div", { class: "cxs-back", onclick: () => close() });
  const doit = (d) => (d.href ? hit(d.ic, d.label, d.sub, d.href) : h("button", { type: "button", class: "cxs-hit", role: "option", id: `cxs-${Math.random().toString(36).slice(2, 8)}`, onclick: () => { close({ focus: false }); d.run(); } }, h("span", null, icon(d.ic)), h("span", { class: "grow" }, h("b", null, d.label), d.sub ? h("small", null, d.sub) : null)));
  const hit = (ic, label, sub, href, used) => h("a", { class: "cxs-hit", role: "option", id: `cxs-${Math.random().toString(36).slice(2, 8)}`, href, "data-link": "", onclick: () => { used?.(); close({ focus: false }); } }, h("span", null, icon(ic)), h("span", { class: "grow" }, h("b", null, label), sub ? h("small", null, sub) : null));
  const mark = () => { const list = [...out.querySelectorAll(".cxs-hit")]; at = Math.max(0, Math.min(list.length - 1, at)); list.forEach((x, i) => { x.classList.toggle("at", i === at); x.setAttribute("aria-selected", String(i === at)); }); if (list[at]) q.setAttribute("aria-activedescendant", list[at].id); return list; };
  const draw = () => {
    const text = q.value.trim(), env = currentEnv(), app = (a) => hit(a.ic, a.label, a.sub, a.href, a.used);
    const under = (title, L) => (L.length ? [h("h4", null, title), ...L] : []);
    if (!text) { const used = recent().map((id) => all.find((a) => a.id === id)).filter(Boolean).slice(0, bar ? 6 : 5); const list = used.length ? used : all.slice(0, 5); out.replaceChildren(...under(used.length ? "Used lately" : "Apps", list.map(app)), ...under("Do", acts.filter((d) => d.group === "Do").slice(0, bar ? 5 : 2).map(doit))); }
    else { const found = rank(all, text).slice(0, 7), A = rank(acts, text), names = new Set(found.map((x) => x.label)), group = (g, n) => under(g, A.filter((d) => d.group === g && !names.has(d.label)).slice(0, n).map(doit)), ask = [hit("folder", `Find “${text}” in my things`, "Your courses, documents and chats", `/find?q=${encodeURIComponent(text)}`), state.config?.features?.chat !== false ? hit("chat", `Ask Simrah “${text}”`, "", `${env ? `/${env}` : ""}/chat?q=${encodeURIComponent(text)}`) : null].filter(Boolean);
      // the group with a name that starts with these words comes first
      const starts = (L) => L.some((x) => x && x.label.toLowerCase().startsWith(text.toLowerCase())), parts = [["Apps", found], ...[["Do", 3], ["Settings", 4], ["Administration", 6]].map(([g, n]) => [g, A.filter((d) => d.group === g), n])].filter(([, L]) => L.length);
      parts.sort((x, y) => starts(y[1]) - starts(x[1]));
      out.replaceChildren(...parts.flatMap(([g, L, n]) => (g === "Apps" ? (A.length ? under(g, L.map(app)) : L.map(app)) : group(g, n))), ...(A.length ? under("Or", ask) : ask)); }
    at = 0; mark();
  };
  const shape = () => { const p = panel.getBoundingClientRect(); if (bar) return "inset(0 8% 30% 8% round 26px)"; return `inset(${Math.max(0, o.top - p.top)}px ${Math.max(0, p.right - o.right)}px ${Math.max(0, p.bottom - o.bottom)}px ${Math.max(0, o.left - p.left)}px round 20px)`; };
  const keys = (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return close(); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); at += e.key === "ArrowDown" ? 1 : -1; mark()[at]?.scrollIntoView({ block: "nearest" }); }
    if (e.key === "Enter" && e.target === q) { e.preventDefault(); mark()[at]?.click(); }
    if (e.key === "Tab") { const list = [q, panel.querySelector(".cxs-bar button"), ...out.querySelectorAll(".cxs-hit")], i = list.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === list.length - 1) { e.preventDefault(); list[e.shiftKey ? list.length - 1 : 0].focus(); } }
  };
  function close({ focus = true } = {}) {
    if (!open) return; open = null; release(); panel.removeEventListener("keydown", keys); back.remove(); from.setAttribute("aria-expanded", "false");
    if (focus && from.isConnected) from.focus({ preventScroll: true });
    if (calm() || !panel.isConnected) return panel.remove();
    panel.inert = true; panel.animate([{ clipPath: "inset(0 0 0 0 round 22px)", opacity: 1 }, { clipPath: shape(), opacity: 0.2 }], { duration: 170, easing: "ease-in", fill: "forwards" }).onfinish = () => panel.remove();
  }
  const release = layerOpened(() => close());
  open = { close }; panel.addEventListener("keydown", keys); q.addEventListener("input", draw);
  from.setAttribute("aria-expanded", "true"); document.body.append(back, panel); q.focus({ preventScroll: true });
  doings().then((l) => { acts = l; if (open && all.length) draw(); }).catch(() => {});
  places().then((l) => {
    all = l; draw();
    if (!calm()) panel.animate([{ clipPath: shape() }, { clipPath: "inset(0 0 0 0 round 22px)" }], { duration: 300, easing: "cubic-bezier(.2, .85, .25, 1)" });
  }).catch(() => { all = []; draw(); });
}
export const closeSearch = () => open?.close({ focus: false });
