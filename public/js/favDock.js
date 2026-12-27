// v2.58 Favourites widget: a small, transparent icon on the edge of the screen. Tap it for the apps you chose; drag it up,
// down or to the other edge. People create it themselves (Profile → Favourites widget, or Apps), and pick the apps there.
// The favourites are the same pinned apps as in Apps (press and hold an app to pin it).
import { h, icon, sheet, toast } from "./ui.js";
import { leanWhileDragged } from "./craft.js";
import { go, state } from "./main.js";
import { visibleApps, noteAppUse } from "./views/apps.js";
import { isPhone } from "./wsMode.js";

const uid = () => state.user?.id || "guest";
const KEY = () => `simrah.widget.${uid()}`, PINS = () => `simrah.apps.pins.${uid()}`;
const load = () => { try { return { on: false, side: "right", y: 0.4, ...(JSON.parse(localStorage.getItem(KEY())) || {}) }; } catch { return { on: false, side: "right", y: 0.4 }; } };
const save = (v) => { try { localStorage.setItem(KEY(), JSON.stringify(v)); } catch { /* private */ } };
export const favs = () => { try { return JSON.parse(localStorage.getItem(PINS())) || []; } catch { return []; } };
const setFavs = (a) => { try { localStorage.setItem(PINS(), JSON.stringify(a.slice(0, 12))); } catch { /* private */ } };
export const widgetOn = () => !!load().on;
export const setWidgetOn = (on) => { save({ ...load(), on }); placeFavWidget(); };

let el = null, tray = null;
const closeTray = () => { tray?.remove(); tray = null; document.removeEventListener("pointerdown", outside, true); };
const outside = (e) => { if (tray && !tray.contains(e.target) && !el?.contains(e.target)) closeTray(); };
const catalog = () => { const m = new Map(); for (const [, , items] of visibleApps()) for (const a of items) m.set(a[0], a); return m; };

/** Choose the favourite apps (and remove the widget). */
export function editFavs() {
  closeTray();
  const by = catalog(), chosen = new Set(favs().filter((id) => by.has(id)));
  sheet("Favourites widget", (close) => {
    const list = h("div", { class: "fw-pick" });
    const paint = () => list.replaceChildren(...visibleApps().map(([t, , items]) => h("section", null, h("h4", null, t), h("div", { class: "fw-grid" }, items.map(([id, label, , ic, , , tone]) => {
      const on = chosen.has(id);
      return h("button", { type: "button", class: "fw-opt" + (on ? " on" : ""), "aria-pressed": String(on), style: { "--c": tone }, onclick: () => { on ? chosen.delete(id) : chosen.add(id); if (chosen.size > 12) { chosen.delete(id); toast("Up to 12 favourites."); } paint(); } }, h("span", { class: "fw-ic" }, icon(ic)), h("small", null, label), on ? h("i", { class: "fw-tick" }, icon("check")) : null);
    })))));
    paint();
    const done = h("button", { class: "btn big", type: "button", onclick: () => { setFavs([...chosen]); const v = load(); save({ ...v, on: true }); close(); placeFavWidget(); toast(chosen.size ? "Your favourites widget is ready, on the edge of the screen." : "Pick at least one app for your widget."); } }, icon("check"), "Save widget");
    const off = h("button", { class: "btn ghost small", type: "button", onclick: () => { setWidgetOn(false); close(); toast("Widget removed. Add it again from Profile or Apps."); } }, "Remove the widget");
    return h("div", { class: "stack" }, h("p", { class: "small muted" }, "Choose up to 12 apps. They sit in a small see-through icon on the edge of your screen. Drag it anywhere along the edge."), list, done, off);
  });
}

function openTray() {
  if (tray) return closeTray();
  const by = catalog(), ids = favs().filter((id) => by.has(id));
  const v = load();
  tray = h("div", { class: `fav-tray ${v.side}`, role: "dialog", "aria-label": "Favourite apps" },
    ids.length ? h("div", { class: "fw-apps" }, ids.map((id) => { const [, label, , ic, path, , tone] = by.get(id); return h("a", { class: "fw-app", href: path, "data-link": "", style: { "--c": tone }, onclick: () => { noteAppUse(id); closeTray(); } }, h("span", { class: "fw-ic" }, icon(ic)), h("small", null, label)); }))
      : h("p", { class: "small muted fw-empty" }, "No favourites yet."),
    h("button", { class: "fw-edit", type: "button", onclick: editFavs }, icon("pencil"), ids.length ? "Edit favourites" : "Choose apps"));
  const r = el.getBoundingClientRect();
  tray.style.top = `${Math.min(Math.max(8, r.top - 8), innerHeight - 330)}px`;
  document.body.append(tray);
  document.addEventListener("pointerdown", outside, true);
}

export function placeFavWidget() {
  const v = load();
  const hide = !state.user || !v.on || document.body.classList.contains("ch-on") || /^\/(?:research\/|business\/)?chat(?:\/|$)/.test(location.pathname);
  if (hide) { el?.remove(); el = null; closeTray(); return; }
  if (!el) {
    el = h("button", { class: "fav-widget", type: "button", "aria-label": "Favourite apps", title: "Favourite apps" }, icon("star"));
    // tap opens; dragging moves it along the edge and to the other side
    let sx = 0, sy = 0, moved = false, drag = false; const lean = leanWhileDragged(el);
    el.addEventListener("pointerdown", (e) => { drag = true; moved = false; sx = e.clientX; sy = e.clientY; el.setPointerCapture(e.pointerId); });
    el.addEventListener("pointermove", (e) => { if (!drag) return; if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 8) { moved = true; closeTray(); } if (moved) { lean.move(e.clientX); el.classList.add("drag"); el.style.top = `${Math.min(Math.max(70, e.clientY - 18), innerHeight - 140)}px`; el.style.left = `${e.clientX - 18}px`; el.style.right = "auto"; } });
    el.addEventListener("pointerup", (e) => { drag = false; lean.end(); el.classList.remove("drag"); if (moved) { const side = e.clientX < innerWidth / 2 ? "left" : "right", y = Math.min(0.9, Math.max(0.1, e.clientY / innerHeight)); save({ ...load(), side, y }); el.style.left = ""; el.style.right = ""; el.style.top = ""; apply(); } else openTray(); });
    el.addEventListener("pointercancel", () => { drag = false; lean.end(); el.classList.remove("drag"); });
  }
  apply();
  if (!el.isConnected) document.body.append(el);
}
function apply() { const v = load(); el.className = `fav-widget ${v.side}`; el.style.top = `${Math.round(v.y * 100)}%`; }
