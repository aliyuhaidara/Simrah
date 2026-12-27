// v3.6 Small designs every page gets, taken as ideas from the interface libraries Haidar asked us to study (transitions.dev, Bencho, BoardUI,
// Obsidian UI, Aceternity, HorizonX, Astryx) and written for Simrah from nothing. No imports, so other apps can use the file as it is.
//   notices      short messages stand in a small pile, with a tick or a warning; push one aside to be rid of it
//   sheets       pulled down by their top edge to close, as in a phone's own apps
//   refresh      pull a page down to load it again (the Android app has no browser button for it)
//   copy         a copy button turns into a tick
//   numbers      the figures of a page arrive digit by digit
// Styles are in public/css/fine.css. Nothing moves with "reduce motion", or while Smooth mode is on.
const mk = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(Boolean)); return e; };
const svg = (d, cls = "") => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); s.setAttribute("class", cls); const p = document.createElementNS(s.namespaceURI, "path"); p.setAttribute("d", d); p.setAttribute("pathLength", "1"); s.append(p); return s; };
const TICK = "M5 12.5l4.6 4.6L19 7.4", BANG = "M12 6.5v7M12 17.4v.1";
let still = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return true; } };

/* ---------- notices ---------- */
const MOST = 3, pile = []; // newest first
export const kindOfNotice = (msg, kind = "") => (/^(good|ok|success)$/.test(kind) ? "good" : /^(bad|error)$/.test(kind) ? "bad" : kind ? "" : /^(saved|copied|sent|done|kept|added|updated|removed|deleted|marked|back online)\b|\b(copied|saved|sent|is on|added|updated)\.?$/i.test(msg) ? "good" : "");
function place() {
  const front = pile[0]?.h; pile.forEach((n, i) => { n.el.style.setProperty("--i", i); n.el.style.setProperty("--fh", `${front}px`); n.el.classList.toggle("behind", i > 0); n.el.classList.toggle("gone", i >= MOST); });
  // opened out, each stands above the one before it
  let up = 0; for (const n of pile) { n.el.style.setProperty("--up", `${up}px`); up += n.h + 8; }
}
function drop(n, how = "") {
  const i = pile.indexOf(n); if (i < 0) return; pile.splice(i, 1); clearTimeout(n.z); n.el.classList.add("leaving"); place();
  if (still() || !n.el.animate) return n.el.remove(); const x = how === "left" ? -120 : how === "right" ? 120 : 0;
  const a = n.el.animate([{}, { opacity: 0, transform: x ? `translate(${x}%, 0)` : "translateY(14px) scale(.96)" }], { duration: 190, easing: "ease-in", fill: "forwards" }); a.onfinish = a.oncancel = () => n.el.remove();
}
const wait = (n) => { clearTimeout(n.z); n.z = setTimeout(() => drop(n), n.ms); };
/** Shows a short message in `host`. `act`: { label, run } puts a button on it. The same words again only nudge the one that is there. */
export function notice(host, msg, kind = "", { act = null, ms = 0 } = {}) {
  msg = String(msg ?? ""); if (!msg) return null; const same = pile[0]; ms ||= Math.min(8000, Math.max(2600, 1300 + msg.length * 48)) + (act ? 2500 : 0);
  if (same && same.msg === msg && !act) { same.ms = ms; wait(same); if (!still()) same.el.animate?.([{ scale: 1 }, { scale: 1.035 }, { scale: 1 }], { duration: 220 }); return same.el; }
  const look = kindOfNotice(msg, kind), n = { msg, ms, el: null, z: 0 };
  n.el = mk("div", `fn-note ${look} ${/^(good|bad|ok|error)$/.test(kind) ? "" : kind}`, look ? mk("i", "fn-sign", svg(look === "good" ? TICK : BANG)) : null, mk("span", "", msg));
  if (act) { const b = mk("button", "fn-act", act.label); b.type = "button"; b.addEventListener("click", () => { drop(n); act.run(); }); n.el.append(b); }
  let g = null;
  n.el.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; g = { x: e.clientX, y: e.clientY, dx: 0, at: performance.now() }; try { n.el.setPointerCapture(e.pointerId); } catch { /* gone already */ } clearTimeout(n.z); });
  n.el.addEventListener("pointermove", (e) => { if (!g) return; g.dx = e.clientX - g.x; n.el.style.setProperty("--x", `${g.dx}px`); n.el.style.opacity = String(Math.max(0.2, 1 - Math.abs(g.dx) / 240)); });
  const up = () => { if (!g) return; const d = g.dx, v = d / Math.max(1, performance.now() - g.at); g = null; if (Math.abs(d) > 80 || Math.abs(v) > 0.5) return drop(n, d < 0 ? "left" : "right"); n.el.style.removeProperty("--x"); n.el.style.opacity = ""; if (Math.abs(d) < 6) host.classList.toggle("open", pile.length > 1 && !host.classList.contains("open")); wait(n); };
  n.el.addEventListener("pointerup", up); n.el.addEventListener("pointercancel", up);
  host.append(n.el); n.h = n.el.offsetHeight; pile.unshift(n); while (pile.length > MOST + 1) drop(pile[pile.length - 1]); place(); wait(n); if (pile.length < 2) host.classList.remove("open");
  if (!still()) n.el.animate?.([{ opacity: 0, transform: "translateY(22px) scale(.94)" }, { opacity: 1, transform: "none" }], { duration: 300, easing: "cubic-bezier(.2, 1.1, .4, 1)" });
  return n.el;
}
export function clearNotices() { for (const n of [...pile]) { pile.splice(pile.indexOf(n), 1); clearTimeout(n.z); n.el.remove(); } }
function heldNotices(host) { host.addEventListener("pointerenter", (e) => { if (e.pointerType !== "mouse") return; host.classList.toggle("open", pile.length > 1); pile.forEach((n) => clearTimeout(n.z)); }, true); host.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !host.contains(e.relatedTarget)) { host.classList.remove("open"); pile.forEach(wait); } }, true); }

/* ---------- a sheet is pulled down to close ---------- */
/** `handles` are the parts of `sheet` that can be held; `close` runs when it was pulled far or fast enough. Phones only: on a computer it is a dialog. */
export function pullSheet(sheet, handles, close, { when = () => innerWidth < 700, veil = null } = {}) {
  let g = null; const set = (d) => { sheet.style.transform = d ? `translateY(${d}px)` : ""; if (veil) veil.style.setProperty("--pulled", String(Math.max(0, Math.min(1, d / 420)))); };
  sheet.addEventListener("pointerdown", (e) => { if (!when() || e.button > 0 || !e.target.closest(handles) || e.target.closest("button, a, input, select, textarea")) return; g = { y: e.clientY, d: 0, last: e.clientY, at: performance.now(), v: 0 }; sheet.getAnimations?.().forEach((a) => a.finish?.()); try { sheet.setPointerCapture(e.pointerId); } catch { /* fine */ } });
  sheet.addEventListener("pointermove", (e) => { if (!g) return; const t = performance.now(), dt = Math.max(1, t - g.at); g.v = 0.7 * g.v + 0.3 * ((e.clientY - g.last) / dt); g.last = e.clientY; g.at = t; const d = e.clientY - g.y; g.d = d > 0 ? d : d * 0.12; sheet.classList.add("fn-pulling"); set(g.d); });
  const up = () => { if (!g) return; const { d, v } = g; g = null; sheet.classList.remove("fn-pulling"); if (d > Math.min(150, sheet.offsetHeight * 0.32) || (v > 0.55 && d > 24)) { if (still() || !sheet.animate) return close(); const a = sheet.animate([{ transform: `translateY(${d}px)` }, { transform: "translateY(105%)" }], { duration: 190, easing: "ease-in", fill: "forwards" }); a.onfinish = a.oncancel = () => close(); return; } if (d && !still()) sheet.animate?.([{ transform: `translateY(${d}px)` }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(.2, 1.2, .4, 1)" }); set(0); };
  sheet.addEventListener("pointerup", up); sheet.addEventListener("pointercancel", up);
}

/* ---------- pull the page down to load it again ---------- */
export const pullPast = 74;
/** `can(target)` says whether this page may be loaded again just now; `run()` does it. */
export function pullToRefresh({ can, run }) {
  if (!matchMedia("(pointer: coarse)").matches) return; let g = null, busy = false, el = null;
  const inner = (t) => { for (let n = t instanceof Element ? t : null; n && n !== document.body && n !== document.documentElement; n = n.parentElement) { const s = getComputedStyle(n); if (/(auto|scroll)/.test(s.overflowY) && n.scrollHeight > n.clientHeight + 2) return true; if (s.touchAction === "none" || s.position === "fixed") return true; } return false; };
  const show = (d) => { if (!el) { const s = svg("M20 12a8 8 0 1 1-2.6-5.9M20 3.5v4.6h-4.6"); el = mk("div", "fn-pull", s); el.setAttribute("aria-hidden", "true"); document.body.append(el); } const f = Math.min(1, d / pullPast); el.style.setProperty("--d", `${Math.min(d, pullPast + (d - pullPast) * 0.25)}px`); el.style.setProperty("--f", f); el.classList.toggle("ready", f >= 1); };
  const away = () => { const x = el; el = null; if (!x) return; x.classList.remove("spin"); x.classList.add("leaving"); setTimeout(() => x.remove(), 240); };
  addEventListener("touchstart", (e) => { g = null; if (busy || e.touches.length !== 1 || scrollY > 0 || !can(e.target) || inner(e.target)) return; g = { x: e.touches[0].clientX, y: e.touches[0].clientY, on: false }; }, { passive: true });
  addEventListener("touchmove", (e) => { if (!g) return; const dy = e.touches[0].clientY - g.y, dx = e.touches[0].clientX - g.x; if (!g.on) { if (scrollY > 0 || dy < -4 || Math.abs(dx) > 14) { g = null; return; } if (dy < 14) return; g.on = true; g.y += 14; } show(Math.max(0, (e.touches[0].clientY - g.y) * 0.55)); }, { passive: true });
  const end = async () => { const was = g; g = null; if (!was?.on || !el) return; if (!el.classList.contains("ready")) return away(); busy = true; el.classList.add("spin"); el.style.setProperty("--d", `${pullPast * 0.8}px`); try { navigator.vibrate?.(8); await Promise.all([run(), new Promise((r) => setTimeout(r, 450))]); } catch { /* the page says what went wrong */ } busy = false; away(); };
  addEventListener("touchend", end, { passive: true }); addEventListener("touchcancel", () => { g = null; if (!busy) away(); }, { passive: true });
}

/* ---------- a copy button turns into a tick ---------- */
let last = { b: null, at: 0 };
export function tickOn(b, ms = 1500) {
  const ic = b?.querySelector("svg:not(.fn-tick)"); if (!ic || b.querySelector(".fn-tick")) return; const words = [...b.childNodes].find((n) => (n.nodeType === 3 ? n.data : n.nodeType === 1 && !n.children.length ? n.textContent : "").trim() === "Copy"), t = svg(TICK, "fn-tick"), r = ic.getBoundingClientRect(), o = b.getBoundingClientRect();
  if (getComputedStyle(b).position === "static") b.style.position = "relative"; Object.assign(t.style, { left: `${r.left - o.left - b.clientLeft + b.scrollLeft}px`, top: `${r.top - o.top - b.clientTop}px`, width: `${r.width}px`, height: `${r.height}px` });
  b.classList.add("fn-can-copy"); b.append(t); void t.offsetWidth; b.classList.add("fn-copied"); const set = (w) => { if (!words) return; if (words.nodeType === 3) words.data = words.data.replace(/Copy|Copied/, w); else words.textContent = w; }; set("Copied"); setTimeout(() => { b.classList.remove("fn-copied"); set("Copy"); setTimeout(() => t.remove(), 220); }, ms);
}
function copyTicks() {
  document.addEventListener("click", (e) => { const b = e.target.closest?.("button, a, [role=button]"); if (b) last = { b, at: performance.now() }; }, true);
  const c = navigator.clipboard; if (!c?.writeText) return; const old = c.writeText.bind(c);
  try { c.writeText = async (t) => { const { b, at } = last; await old(t); if (b?.isConnected && performance.now() - at < 4000 && /cop(y|ied)/i.test(`${b.textContent} ${b.getAttribute("aria-label") || ""} ${b.title || ""}`)) tickOn(b); }; } catch { /* a browser that keeps it closed */ }
}

/* ---------- figures arrive digit by digit ---------- */
const FIGURE = /^\D{0,4}\d[\d.,: ]*\D{0,4}$/;
export function popDigits(el) {
  const text = el.textContent; if (el.children.length || text.length > 14 || !FIGURE.test(text.trim())) return; const all = [...text].map((c) => { const s = mk("span", "fn-digit"); s.textContent = c; return s; }); el.replaceChildren(...all);
  Promise.all(all.map((s, i) => s.animate([{ transform: "translateY(.55em)", opacity: 0, filter: "blur(5px)" }, { transform: "none", opacity: 1, filter: "blur(0)" }], { duration: 420, delay: i * 38, easing: "cubic-bezier(.2, 1.15, .4, 1)", fill: "backwards" }).finished.catch(() => {}))).then(() => { if (el.childElementCount === all.length && el.firstChild === all[0]) el.textContent = el.textContent; });
}
function figures(sel) {
  const seen = new WeakSet(), eye = new IntersectionObserver((L) => { for (const e of L) if (e.isIntersecting) { eye.unobserve(e.target); popDigits(e.target); } }); let due = 0;
  const look = () => { due = 0; if (still()) return; let n = 0; for (const el of document.querySelectorAll(sel)) if (!seen.has(el)) { seen.add(el); if (n++ < 40) eye.observe(el); } };
  new MutationObserver((L) => { if (!due && L.some((m) => m.addedNodes.length)) due = requestAnimationFrame(look); }).observe(document.body, { childList: true, subtree: true }); look();
}

/** Starts what works by itself. `calm` says when nothing should move, `numbers` is a selector for the figures of number tiles. */
export function initFine({ calm, numbers = "", host = null } = {}) { if (calm) still = calm; copyTicks(); if (host) heldNotices(host); if (numbers && "IntersectionObserver" in window && Element.prototype.animate) figures(numbers); }
