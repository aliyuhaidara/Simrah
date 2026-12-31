// v2.51 Simrah Player: pictures. Swipe, pinch or wheel zoom, drag to look around, turn, slideshow.
// v3.6 also for the pictures of a chat: it grows out of the picture that was tapped, the picture follows the finger to the next one, pulling it down
// closes it, and so does the phone's Back button.
import { h, icon, layerOpened } from "../ui.js";
import { calm } from "../craft.js";

/* picture viewer: swipe, pinch or wheel zoom, drag to look around, rotate, slideshow */
export function viewer(pics, start = 0, slideshow = false, from = null) {
  pics = (Array.isArray(pics) ? pics : []).filter((p) => p?.url);
  if (!pics.length) return () => {};
  let i = Math.max(0, Math.min(pics.length - 1, Number.isFinite(+start) ? Math.trunc(+start) : 0)), zoom = 1, x = 0, y = 0, rot = 0, show = 0, shut = false, loadId = 0; const was = document.activeElement;
  const img = h("img", { class: "smp-pic", alt: "", draggable: "false", decoding: "async" });
  const cap = h("span", { class: "smp-vcap" });
  const playB = h("button", { type: "button", class: "smp-btn smp-show", "aria-label": "Slideshow" }, icon("play"));
  const veil = h("div", { class: "smp-viewer", role: "dialog", "aria-modal": "true", "aria-label": "Picture", tabindex: "-1" },
    h("div", { class: "smp-vtop" }, cap, h("span", { class: "smp-gap" }),
      h("button", { type: "button", class: "smp-btn", "aria-label": "Zoom in", onclick: () => setZoom(zoom * 1.5) }, icon("plus")),
      h("button", { type: "button", class: "smp-btn", "aria-label": "Zoom out", onclick: () => setZoom(zoom / 1.5) }, icon("minus")),
      h("button", { type: "button", class: "smp-btn", "aria-label": "Rotate", onclick: () => { rot = (rot + 90) % 360; paint(); } }, icon("refresh")),
      playB,
      h("a", { class: "smp-btn", "aria-label": "Save a copy", download: "", href: "#", onclick: (e) => { e.currentTarget.href = pics[i].url; e.currentTarget.download = pics[i].name; } }, icon("download")),
      h("button", { type: "button", class: "smp-btn", "aria-label": "Close", onclick: () => close() }, icon("close"))),
    h("div", { class: "smp-vstage" }, img),
    h("button", { type: "button", class: "smp-vnav l", "aria-label": "Previous picture", onclick: () => step(-1) }, icon("back")),
    h("button", { type: "button", class: "smp-vnav r", "aria-label": "Next picture", onclick: () => step(1) }, icon("next")));
  const paint = () => { img.style.transform = `translate(${x}px, ${y}px) scale(${zoom}) rotate(${rot}deg)`; veil.classList.toggle("zoomed", zoom > 1); };
  const setZoom = (z) => { zoom = Math.max(1, Math.min(6, z)); if (zoom === 1) { x = 0; y = 0; } paint(); };
  const load = () => { const p = pics[i], id = ++loadId; img.classList.add("loading"); img.alt = p.name || `Picture ${i + 1}`; cap.textContent = pics.length > 1 ? `${i + 1} of ${pics.length}, ${p.name || "Picture"}` : p.name || "Picture"; img.onload = () => { if (id === loadId) img.classList.remove("loading"); }; img.onerror = () => { if (id === loadId) { img.classList.remove("loading"); cap.textContent = `${p.name || "Picture"} · could not be opened`; } }; img.src = p.url; zoom = 1; x = 0; y = 0; rot = 0; paint(); };
  const move = (keys, ms, easing = "cubic-bezier(.2, .9, .25, 1)") => (calm() ? null : img.animate(keys, { duration: ms, easing }));
  const step = (d) => { if (pics.length < 2) return; i = (i + d + pics.length) % pics.length; load(); move([{ transform: `translateX(${d > 0 ? 60 : -60}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], 240); };
  /** Where the picture that was tapped stands, as a move from here to there. */
  const back = () => { const a = from?.isConnected && i === start ? from.getBoundingClientRect() : null, b = img.getBoundingClientRect(); if (!a?.width || !b.width) return null; const k = Math.max(a.width / b.width, a.height / b.height); return `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${k})`; };
  const close = (pull = 0) => {
    if (shut) return; shut = true; clearInterval(show); document.removeEventListener("keydown", key); leave(); pull = Number(pull) || 0; const end = () => { veil.remove(); was?.isConnected && was.focus?.({ preventScroll: true }); }; if (calm()) return end();
    const to = zoom === 1 && !rot ? back() : null; veil.style.pointerEvents = "none"; veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: "ease-in", fill: "forwards" }).onfinish = end; if (to || pull) img.animate([{ transform: `translateY(${pull}px)` }, { transform: to || `translateY(${pull > 0 ? 70 : -70}vh)` }], { duration: 200, easing: "ease-in", fill: "forwards" });
  }, leave = layerOpened(() => close());
  const toggleShow = () => { if (show) { clearInterval(show); show = 0; playB.replaceChildren(icon("play")); } else { show = setInterval(() => step(1), 3500); playB.replaceChildren(icon("pause")); } };
  playB.addEventListener("click", toggleShow);
  const key = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } else if (e.key === "ArrowRight") { e.preventDefault(); step(1); } else if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); } else if (e.key === "+" || e.key === "=") setZoom(zoom * 1.5); else if (e.key === "-") setZoom(zoom / 1.5); else if (e.key === " ") { if (e.target === veil || e.target === img) { e.preventDefault(); toggleShow(); } } else if (e.key === "Tab") { const focusable = [...veil.querySelectorAll("button:not([hidden]),a[href],input:not([disabled])")]; if (!focusable.length) return; const first = focusable[0], last = focusable.at(-1); if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } } };
  document.addEventListener("keydown", key);
  const stageEl = veil.querySelector(".smp-vstage");
  stageEl.addEventListener("wheel", (e) => { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); }, { passive: false });
  stageEl.addEventListener("dblclick", () => setZoom(zoom > 1 ? 1 : 2.5));
  const pts = new Map(); let start0 = null;
  stageEl.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" && e.button !== 0) return; stageEl.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); start0 = { x, y, zoom, px: e.clientX, py: e.clientY, d: pts.size === 2 ? dist() : 0, t: Date.now() }; });
  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  stageEl.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId) || !start0) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { if (!start0.d) start0.d = dist(); setZoom(start0.zoom * (dist() / start0.d)); return; }
    if (zoom > 1) { x = start0.x + (e.clientX - start0.px); y = start0.y + (e.clientY - start0.py); return paint(); }
    const dx = e.clientX - start0.px, dy = e.clientY - start0.py; start0.way ||= Math.abs(dx) > 8 ? "x" : Math.abs(dy) > 8 ? "y" : ""; veil.classList.add("held");
    if (start0.way === "x") img.style.transform = `translateX(${pics.length > 1 ? dx : dx * 0.2}px) rotate(${rot}deg)`; if (start0.way === "y") { img.style.transform = `translateY(${dy}px) scale(${1 - Math.min(0.25, Math.abs(dy) / 1600)}) rotate(${rot}deg)`; veil.style.setProperty("--dim", String(Math.max(0.25, 1 - Math.abs(dy) / 460))); }
  });
  const endPointer = (e, cancelled = false) => {
    pts.delete(e.pointerId);
    veil.classList.remove("held"); veil.style.removeProperty("--dim");
    if (start0 && zoom === 1 && pts.size === 0 && !cancelled) { const dx = e.clientX - start0.px, dy = e.clientY - start0.py, quick = Date.now() - start0.t < 600; if (start0.way === "y" && (Math.abs(dy) > 130 || (quick && Math.abs(dy) > 60))) return close(dy); if (start0.way === "x" && Math.abs(dx) > (quick ? 50 : 140)) step(dx < 0 ? 1 : -1); else paint(); }
    if (!pts.size) start0 = null;
  };
  stageEl.addEventListener("pointerup", (e) => endPointer(e));
  stageEl.addEventListener("pointercancel", (e) => endPointer(e, true));
  stageEl.addEventListener("lostpointercapture", (e) => { if (pts.has(e.pointerId)) endPointer(e, true); });
  veil.classList.toggle("one", pics.length < 2); document.body.append(veil); veil.focus(); load();
  if (!calm()) { veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 }); if (from) (img.decode?.() || Promise.resolve()).catch(() => {}).then(() => { const k = !shut && back(); if (k) move([{ transform: k }, { transform: "none" }], 280); }); }
  if (slideshow) toggleShow();
}
