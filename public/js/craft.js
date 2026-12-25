// v2.99 Simrah's movement, in one place. Seven small transitions that every page gets without asking for them:
//   toggle swash      the colour washes across a switch from its knob (craft.css alone)
//   hold to confirm   what can't be undone needs a held press, not a tap (holdToConfirm, used by ui.js confirmDialog)
//   tap pill glide    the marker slides from the old tab to the one you tapped
//   skeleton handoff  the grey placeholder dissolves into what it stood for
//   button to progress a button whose work is under way becomes its own progress bar
//   origin aware menu a menu or dialog grows out of what opened it (and the search box out of its icon: searchPop.js)
//   velocity tilt     a shelf of cards leans with the speed of the swipe, then settles
// They watch the page rather than being wired into each screen. With "reduce motion" on the phone, or Smooth mode on in
// Make it yours (it turns itself on for slower phones), nothing moves: only the parts that carry meaning (the held press, the progress) still show.
import { initCraftPages } from "./craftPages.js";
import { onPulse, pulse } from "./netPulse.js";

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.hasAttribute("data-lite");
const EASE = "cubic-bezier(.2, .8, .2, 1)", SPRING = "cubic-bezier(.3, 1.3, .45, 1)";

/* ---------- where the last press was ---------- */
let press = { at: 0, rect: null, btn: null };
const BUTTON = "button, a, summary, [role=button], [role=tab], [role=radio], input[type=submit]";
function notePress(e) {
  const el = e.target?.closest?.(BUTTON);
  if (el) press = { at: performance.now(), rect: el.getBoundingClientRect(), btn: el };
}
/** Makes `el` grow from the control that opened it. False when nothing was pressed just now. */
export function growFrom(el, within = 1200) {
  const o = press.rect, r = el.getBoundingClientRect();
  if (!o || !r.width || performance.now() - press.at > within) return false;
  const x = Math.max(0, Math.min(r.width, o.left + o.width / 2 - r.left)), y = Math.max(0, Math.min(r.height, o.top + o.height / 2 - r.top));
  el.style.transformOrigin = `${Math.round(x)}px ${Math.round(y)}px`;
  return true;
}

/* ---------- hold to confirm ---------- */
/**
 * `done` runs only after the button was held for `ms`: by finger, mouse, or the Enter or Space key. A tap says what to do.
 * A click sent by a screen reader or switch control (no press comes before it) counts at once: they can't hold.
 */
export function holdToConfirm(btn, done, { ms = 850 } = {}) {
  btn.classList.add("cx-hold");
  let start = 0, raf = 0, finished = false, pressedAt = -1e9;
  const paint = (p) => btn.style.setProperty("--cx-p", p.toFixed(3));
  const finish = () => { if (finished) return; finished = true; cancelAnimationFrame(raf); paint(1); btn.classList.remove("holding"); try { navigator.vibrate?.(18); } catch { /* not allowed */ } done(); };
  const step = () => { const p = Math.min(1, (performance.now() - start) / ms); paint(p); if (p >= 1) finish(); else raf = requestAnimationFrame(step); };
  const begin = () => { if (finished || start || btn.disabled) return; start = pressedAt = performance.now(); btn.classList.remove("short"); btn.classList.add("holding"); raf = requestAnimationFrame(step); };
  const stop = () => {
    if (!start || finished) return;
    const held = performance.now() - start; start = 0; pressedAt = performance.now();
    cancelAnimationFrame(raf); btn.classList.remove("holding"); paint(0);
    if (held < ms) { void btn.offsetWidth; btn.classList.add("short"); }
  };
  btn.addEventListener("pointerdown", (e) => { if (e.button === 0) begin(); });
  for (const t of ["pointerup", "pointerleave", "pointercancel", "blur"]) btn.addEventListener(t, stop);
  btn.addEventListener("keydown", (e) => { if (e.key !== "Enter" && e.key !== " ") return; e.preventDefault(); if (!e.repeat) begin(); });
  btn.addEventListener("keyup", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); stop(); } });
  btn.addEventListener("contextmenu", (e) => e.preventDefault());
  btn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); if (e.detail === 0 && performance.now() - pressedAt > 700) finish(); });
  return btn;
}

/* ---------- tap pill glide ---------- */
const isOn = (el) => el.matches(".on, .active, .sel, [aria-selected=true], [aria-checked=true], [aria-pressed=true], [aria-current=page]");
const seen = (s) => (s.backgroundColor && !/rgba\(.*, 0\)|transparent/.test(s.backgroundColor)) || (s.backgroundImage && s.backgroundImage !== "none");
/** The one marked control in a row, or null when none or several are marked (a row where many can be on is not tabs). */
const marked = (items) => { const on = items.filter(isOn); return on.length === 1 ? on[0] : null; };
const peers = (box, tag) => [...box.children].filter((c) => c.tagName === tag);

function glide(from, to, box, stack) {
  const keep = to.style.transition; to.style.transition = "none";
  const s = getComputedStyle(to), r = to.getBoundingClientRect(), b = box.getBoundingClientRect();
  const x0 = b.left - box.scrollLeft + from.x, y0 = b.top - box.scrollTop + from.y, dx = x0 - r.left, dy = y0 - r.top;
  if (!seen(s) || r.height > 72 || (stack ? Math.abs(dx) > 6 : Math.abs(dy) > 6) || Math.hypot(dx, dy) < 4) { to.style.transition = keep; return; }
  const pill = document.createElement("span");
  pill.className = "cx-pill"; pill.setAttribute("aria-hidden", "true");
  Object.assign(pill.style, { backgroundColor: s.backgroundColor, backgroundImage: s.backgroundImage, boxShadow: s.boxShadow, borderRadius: s.borderRadius, border: `${s.borderTopWidth} ${s.borderTopStyle} ${s.borderTopColor}`, left: `-${s.borderLeftWidth}`, top: `-${s.borderTopWidth}`, height: `${r.height}px`, width: `${r.width}px` });
  const color = s.color;
  if (s.position === "static") to.style.position = "relative";
  to.classList.add("cx-to"); box.classList.add("cx-gliding"); to.append(pill);
  const time = Math.min(420, 240 + Math.hypot(dx, dy) * 0.45);
  const run = pill.animate([{ transform: `translate(${dx}px, ${dy}px)`, width: `${from.w}px` }, { transform: "none", width: `${r.width}px` }], { duration: time, easing: SPRING });
  if (from.color && from.color !== color) to.animate([{ color: from.rest || color }, { color: from.rest || color, offset: 0.25 }, { color }], { duration: time * 0.75 });
  let over = false;
  const tidy = () => { if (over) return; over = true; pill.remove(); to.classList.remove("cx-to"); to.style.position = ""; requestAnimationFrame(() => { to.style.transition = keep; }); if (!box.querySelector(":scope > .cx-to")) box.classList.remove("cx-gliding"); };
  run.onfinish = run.oncancel = tidy; to.cxStop = () => run.cancel();
}

function watchTabs(e) {
  if (calm()) return;
  const hit = e.target.closest?.(BUTTON), box = hit?.parentElement;
  if (!box || hit.closest(".cx-no")) return;
  const dock = hit.closest(".dock"), side = hit.closest(".side-v3");
  // On the phone's bottom bar the mark sits behind the icon, and the bar is drawn again with every page.
  if (dock || side) return watchNav(hit, dock ? "dock" : "side");
  const items = peers(box, hit.tagName), was = items.length > 1 && marked(items);
  if (!was || was === hit || !items.includes(hit)) return;
  const pill = was.querySelector(":scope > .cx-pill"), r = (pill || was).getBoundingClientRect(), b = box.getBoundingClientRect();
  const from = { x: r.left - b.left + box.scrollLeft, y: r.top - b.top + box.scrollTop, w: r.width, color: getComputedStyle(was).color, rest: getComputedStyle(hit).color };
  if (r.height > 72) return;
  const at = items.indexOf(hit), n = items.length, cls = box.classList[0], tag = hit.tagName, link = tag === "A", until = performance.now() + (link ? 1500 : 700);
  const look = () => {
    // Many screens draw their tabs again on every tap, so the row may be a new element in the same place.
    const row = box.isConnected ? box : cls ? [...document.querySelectorAll(`.${CSS.escape(cls)}`)].find((x) => peers(x, tag).length === n) : null;
    const now = row && peers(row, tag), on = now?.length === n ? marked(now) : null;
    if (on && now.indexOf(on) === at && (on !== was || row !== box)) { was.cxStop?.(); return glide(from, on, row, false); }
    if (performance.now() < until) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}
function watchNav(hit, kind) {
  const find = kind === "dock" ? () => { const a = document.querySelector(".dock .dock-btn.active:not(.raised):not(.featured)"); return a && getComputedStyle(a).display !== "none" ? a.querySelector(".dock-ico") : null; } : () => document.querySelector(".side-v3 .sn-item.active");
  const was = find(), host = was?.closest(".dock, .side-v3"); if (!was) return;
  const r = was.getBoundingClientRect(), b = host.getBoundingClientRect(), from = { x: r.left - b.left, y: r.top - b.top, w: r.width }, until = performance.now() + 1500;
  const look = () => { const on = find(); if (on && on !== was && on.isConnected && !was.isConnected) { const h = on.closest(".dock, .side-v3"); return glide(from, on, h, kind === "side"); } if (performance.now() < until) requestAnimationFrame(look); };
  requestAnimationFrame(look);
}

/* ---------- skeleton handoff ---------- */
const BONES = ".skeleton, .skel, .fa-load, .prc-load";
const stood = new WeakMap(); // placeholder → where it stood, once it was really on the screen
const bonesIn = (n) => (n.nodeType !== 1 ? null : n.matches(BONES) ? n : n.childElementCount && n.childElementCount < 6 ? n.querySelector(BONES) : null);
function noteBones(el) {
  setTimeout(() => { if (!el.isConnected) return; const r = el.getBoundingClientRect(); if (r.width) stood.set(el, { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }); }, 90);
}
function handoff(el, added) {
  const at = stood.get(el); stood.delete(el);
  const fresh = added.filter((n) => n.nodeType === 1 && n.isConnected && !n.matches(BONES) && !bonesIn(n));
  if (!at || !fresh.length || calm()) return;
  if (!fresh[0].closest(".modal-back")) {
    const ghost = el.cloneNode(true); ghost.removeAttribute("id"); ghost.setAttribute("aria-hidden", "true"); ghost.removeAttribute("role");
    ghost.classList.add("cx-ghost"); Object.assign(ghost.style, { left: `${at.x}px`, top: `${at.y}px`, width: `${at.w}px`, height: `${at.h}px` });
    document.body.append(ghost); ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: "ease-out", fill: "forwards" }).onfinish = () => ghost.remove();
  }
  fresh.slice(0, 8).forEach((n, i) => n.animate([{ opacity: 0, translate: "0 6px" }, { opacity: 1, translate: "0 0" }], { duration: 300, delay: i * 35, easing: EASE, fill: "backwards" }));
}

/* ---------- button to progress ---------- */
const WORK = ".btn, .rx-btn, .link-btn, .rs-pill-btn, .rx3-new, .rx3-go, .dc-big, .hd-tile, .hh-btn, .fp-btn, .af-links button";
let working = null; // the button now showing progress
function maybeWork(btn) {
  if (!btn.matches(WORK) || btn.closest(".cx-no") || working?.btn === btn) return;
  const mine = press.btn === btn || (document.activeElement === btn) || (press.btn && btn.form && btn.form === press.btn.form);
  if (!mine || performance.now() - press.at > 4000) return;
  setTimeout(() => { if (btn.isConnected && btn.disabled && pulse.open && !working) startWork(btn); }, 140); // quick answers never flash a bar
}
function startWork(btn) {
  working = { btn, wide: btn.style.minWidth };
  btn.style.minWidth = `${Math.ceil(btn.getBoundingClientRect().width)}px`;
  btn.classList.remove("cx-done"); btn.classList.add("cx-prog"); btn.setAttribute("aria-busy", "true"); paintWork();
}
function paintWork() {
  if (!working) return;
  const { btn } = working, p = pulse.part;
  btn.classList.toggle("cx-part", p != null && p < 1);
  if (p != null) btn.style.setProperty("--cx-p", p.toFixed(3));
}
function endWork() {
  const { btn, wide } = working, good = !pulse.failed; working = null;
  btn.classList.remove("cx-prog", "cx-part"); btn.removeAttribute("aria-busy"); btn.style.minWidth = wide; btn.style.removeProperty("--cx-p");
  if (good && btn.isConnected) { btn.classList.add("cx-done"); setTimeout(() => btn.classList.remove("cx-done"), 520); }
}

/* ---------- origin aware menus ---------- */
const MENUS = ".wl-menu, .smp-menu, .dn-action-menu-items, .fav-tray, .dv2-hits, .fw-menu, .cx-menu, .ch-pk, .sx-rx, .sx-more-menu, .pr-sub, .pr-search, .of-tablebar, .ap-menu";
const shown = (m) => m.getClientRects().length > 0;
function watchMenus() {
  if (calm()) return;
  const before = new Set([...document.querySelectorAll(MENUS)].filter(shown));
  requestAnimationFrame(() => requestAnimationFrame(() => {
    for (const m of document.querySelectorAll(MENUS)) if (!before.has(m) && shown(m) && growFrom(m)) m.animate([{ opacity: 0, scale: 0.86 }, { opacity: 1, scale: 1 }], { duration: 210, easing: EASE });
  }));
}

/* ---------- velocity tilt ---------- */
const RAILS = ".db-courses, .db-chips, .db-acts, .lib-row, .dn-video-row, .vh-shelf, .el-rail, .enc-strip, .gx-hand, .cx-rail, " +
  // v3.0 chat, Simchat, Medical Desk, players, readers and editors
  ".ch-files, .ch-mfiles, .ch-sugg, .ch-follow, .ch-pics, .sx-chips, .sx-shots, .sx-tiles, .sx-emo-tabs, .hd-chips, .smp-chips, .smp-filters, .smp-shelf, .sp-modes, .dc-modes, .dc-cmodes, .dc-estrip, .dc-tpl, .of-strip, .of-tabs, .of-tabs2, .od-tabs, .pr-stamps, .pr-thumbs, .me-quick, .me-chips, .af-chips";
const MOST = 9; // degrees
const rails = new Map();
let turning = 0;
/** The lean for a speed in pixels a millisecond: gentle at first, never past MOST. */
export const leanFor = (v) => MOST * Math.tanh(v * 0.55);
function onScroll(e) {
  const el = e.target;
  if (el.nodeType !== 1 || !el.matches(RAILS) || calm()) return;
  const now = performance.now(), r = rails.get(el) || { x: el.scrollLeft, t: now, v: 0, a: 0, w: 0, fresh: true };
  const dt = now - r.t;
  if (r.fresh) { r.fresh = false; r.x = el.cxX ?? el.scrollLeft; r.t = now - 16; }
  const step = Math.max(8, now - r.t); r.v = r.v * 0.6 + ((el.scrollLeft - r.x) / step) * 0.4;
  if (dt >= 0) { r.x = el.cxX = el.scrollLeft; r.t = now; }
  rails.set(el, r); el.classList.add("cx-lean");
  if (!turning) turning = requestAnimationFrame(turn);
}
function turn() {
  turning = 0; const now = performance.now();
  for (const [el, r] of rails) {
    if (now - r.t > 40) r.v *= 0.8;
    r.w = (r.w + (leanFor(r.v) - r.a) * 0.16) * 0.72; r.a += r.w; // a soft spring
    if (!el.isConnected || (Math.abs(r.v) < 0.01 && Math.abs(r.a) < 0.06 && Math.abs(r.w) < 0.05)) { rails.delete(el); el.classList.remove("cx-lean"); el.style.removeProperty("--cx-lean"); continue; }
    el.style.setProperty("--cx-lean", `${r.a.toFixed(2)}deg`);
  }
  if (rails.size) turning = requestAnimationFrame(turn);
}
/** Something carried by a finger (the favourites button) leans into the direction it is dragged. */
export function leanWhileDragged(el) {
  let x = 0, t = 0, v = 0, stop = 0;
  const rest = () => { v = 0; el.style.rotate = ""; };
  return { move(px) { if (calm()) return; const now = performance.now(); if (t && now - t < 120) v = v * 0.7 + ((px - x) / Math.max(4, now - t)) * 0.3; x = px; t = now; el.style.rotate = `${(leanFor(v) * 2.2).toFixed(1)}deg`; clearTimeout(stop); stop = setTimeout(rest, 90); }, end() { clearTimeout(stop); t = 0; rest(); } };
}

/* ---------- start ---------- */
export function initCraft() {
  if (window.__craftOn) return;
  window.__craftOn = true;
  initCraftPages(calm);
  document.addEventListener("pointerdown", notePress, true);
  document.addEventListener("click", (e) => { notePress(e); watchMenus(); watchTabs(e); }, true);
  document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  onPulse(paintWork);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "attributes") { if (m.target.disabled) maybeWork(m.target); else if (working?.btn === m.target) endWork(); continue; }
      for (const n of m.addedNodes) {
        const b = bonesIn(n); if (b) noteBones(b);
      }
      // A page's own placeholder leaves as soon as anything real joins it.
      const page = m.target.querySelector?.(":scope > .skel-page");
      if (page && [...m.addedNodes].some((n) => n !== page && n.nodeType === 1)) { page.remove(); handoff(page, [...m.addedNodes]); }
      for (const n of m.removedNodes) { const b = bonesIn(n); if (b && !b.isConnected && stood.has(b)) handoff(b, m.addedNodes.length ? [...m.addedNodes] : list.filter((x) => x.target === m.target).flatMap((x) => [...x.addedNodes])); }
    }
    if (working && !working.btn.isConnected) working = null;
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["disabled"] });
}
