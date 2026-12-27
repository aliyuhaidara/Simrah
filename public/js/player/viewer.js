// v2.51 Simrah Player: pictures. Swipe, pinch or wheel zoom, drag to look around, turn, slideshow.
import { h, icon } from "../ui.js";

/* picture viewer: swipe, pinch or wheel zoom, drag to look around, rotate, slideshow */
export function viewer(pics, start = 0, slideshow = false) {
  let i = start, zoom = 1, x = 0, y = 0, rot = 0, show = 0;
  const img = h("img", { class: "smp-pic", alt: "", draggable: "false" });
  const cap = h("span", { class: "smp-vcap" });
  const playB = h("button", { type: "button", class: "smp-btn", "aria-label": "Slideshow" }, icon("play"));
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
  const load = () => { const p = pics[i]; img.src = p.url; cap.textContent = `${i + 1} / ${pics.length} · ${p.name}`; zoom = 1; x = 0; y = 0; rot = 0; paint(); };
  const step = (d) => { i = (i + d + pics.length) % pics.length; load(); };
  const close = () => { clearInterval(show); veil.remove(); document.removeEventListener("keydown", key); };
  const toggleShow = () => { if (show) { clearInterval(show); show = 0; playB.replaceChildren(icon("play")); } else { show = setInterval(() => step(1), 3500); playB.replaceChildren(icon("pause")); } };
  playB.addEventListener("click", toggleShow);
  const key = (e) => { if (e.key === "Escape") close(); else if (e.key === "ArrowRight") step(1); else if (e.key === "ArrowLeft") step(-1); else if (e.key === "+" || e.key === "=") setZoom(zoom * 1.5); else if (e.key === "-") setZoom(zoom / 1.5); else if (e.key === " ") { e.preventDefault(); toggleShow(); } };
  document.addEventListener("keydown", key);
  const stageEl = veil.querySelector(".smp-vstage");
  stageEl.addEventListener("wheel", (e) => { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); }, { passive: false });
  stageEl.addEventListener("dblclick", () => setZoom(zoom > 1 ? 1 : 2.5));
  const pts = new Map(); let start0 = null;
  stageEl.addEventListener("pointerdown", (e) => { stageEl.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); start0 = { x, y, zoom, px: e.clientX, py: e.clientY, d: pts.size === 2 ? dist() : 0, t: Date.now() }; });
  const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  stageEl.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId) || !start0) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { if (!start0.d) start0.d = dist(); setZoom(start0.zoom * (dist() / start0.d)); return; }
    if (zoom > 1) { x = start0.x + (e.clientX - start0.px); y = start0.y + (e.clientY - start0.py); paint(); }
  });
  stageEl.addEventListener("pointerup", (e) => {
    pts.delete(e.pointerId);
    if (start0 && zoom === 1 && pts.size === 0) { const dx = e.clientX - start0.px; if (Math.abs(dx) > 50 && Date.now() - start0.t < 600) step(dx < 0 ? 1 : -1); }
    if (!pts.size) start0 = null;
  });
  document.body.append(veil); veil.focus(); load();
  if (slideshow) toggleShow();
}
