// v2.99 The search icon at the top of every page opens out into a search box: apps first, then your own things, then Simrah.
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
const recent = () => { try { return JSON.parse(localStorage.getItem(`simrah.apps.recent.${state.user?.id || "guest"}`)) || []; } catch { return []; } };

export function openSearch(from) {
  if (open) return;
  const o = from.getBoundingClientRect(), wide = innerWidth >= 700, w = wide ? 460 : innerWidth - 16;
  const left = wide ? Math.max(8, Math.min(innerWidth - w - 8, o.right - w)) : 8, top = Math.max(8, o.top - 6);
  let all = [], at = 0;
  const q = h("input", { type: "search", placeholder: "Search Simrah", "aria-label": "Search Simrah", autocomplete: "off", enterkeyhint: "go", role: "combobox", "aria-expanded": "true", "aria-controls": "cxs-out", maxlength: 120 });
  const out = h("div", { class: "cxs-out", id: "cxs-out", role: "listbox", "aria-label": "Results" });
  const panel = h("div", { class: "cxs-panel", role: "dialog", "aria-modal": "true", "aria-label": "Search", style: { left: `${left}px`, top: `${top}px`, width: `${w}px`, maxHeight: `min(560px, calc(var(--vvh, 100dvh) - ${top + 12}px))` } },
    h("div", { class: "cxs-bar" }, icon("search"), q, h("button", { type: "button", "aria-label": "Close search", onclick: () => close() }, icon("close"))), out);
  const back = h("div", { class: "cxs-back", onclick: () => close() });
  const hit = (ic, label, sub, href, used) => h("a", { class: "cxs-hit", role: "option", id: `cxs-${Math.random().toString(36).slice(2, 8)}`, href, "data-link": "", onclick: () => { used?.(); close({ focus: false }); } }, h("span", null, icon(ic)), h("span", { class: "grow" }, h("b", null, label), sub ? h("small", null, sub) : null));
  const mark = () => { const list = [...out.querySelectorAll(".cxs-hit")]; at = Math.max(0, Math.min(list.length - 1, at)); list.forEach((x, i) => { x.classList.toggle("at", i === at); x.setAttribute("aria-selected", String(i === at)); }); if (list[at]) q.setAttribute("aria-activedescendant", list[at].id); return list; };
  const draw = () => {
    const text = q.value.trim(), env = currentEnv(), app = (a) => hit(a.ic, a.label, a.sub, a.href, a.used);
    if (!text) { const used = recent().map((id) => all.find((a) => a.id === id)).filter(Boolean).slice(0, 5); const list = used.length ? used : all.slice(0, 5); out.replaceChildren(h("h4", null, used.length ? "Used lately" : "Apps"), ...list.map(app)); }
    else out.replaceChildren(...rank(all, text).slice(0, 7).map(app),
      hit("folder", `Find “${text}” in my things`, "Your courses, documents and chats", `/find?q=${encodeURIComponent(text)}`),
      state.config?.features?.chat !== false ? hit("chat", `Ask Simrah “${text}”`, "", `${env ? `/${env}` : ""}/chat?q=${encodeURIComponent(text)}`) : null);
    at = 0; mark();
  };
  const shape = () => { const p = panel.getBoundingClientRect(); return `inset(${Math.max(0, o.top - p.top)}px ${Math.max(0, p.right - o.right)}px ${Math.max(0, p.bottom - o.bottom)}px ${Math.max(0, o.left - p.left)}px round 20px)`; };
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
  places().then((l) => {
    all = l; draw();
    if (!calm()) panel.animate([{ clipPath: shape() }, { clipPath: "inset(0 0 0 0 round 22px)" }], { duration: 300, easing: "cubic-bezier(.2, .85, .25, 1)" });
  }).catch(() => { all = []; draw(); });
}
export const closeSearch = () => open?.close({ focus: false });
