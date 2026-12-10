// Light, global visual polish: scroll reveal, button ripple, a soft aurora, and a tiny confetti burst.
// No dependencies, nothing runs when the person prefers reduced motion, and everything is passive.
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const REVEAL = ".card, .db-sec, .db-hero, .db-note, .db-chips, .db-acts, .lp-sec, .lp-hero-text, .lp-aud-panel, .bw-card, .bw-hero, .bw-metric, .bw-tool, .sm-card, .fold";

export function confetti(x = innerWidth / 2, y = innerHeight / 3, n = 26) {
  if (calm()) return;
  const layer = document.createElement("div");
  layer.className = "fx-confetti";
  layer.setAttribute("aria-hidden", "true");
  const colors = ["#16c9c2", "#f59e0b", "#6366f1", "#ec4899", "#22c55e"];
  for (let i = 0; i < n; i++) {
    const p = document.createElement("i");
    const a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 120;
    p.style.cssText = `left:${x}px;top:${y}px;background:${colors[i % colors.length]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 40}px;--r:${Math.random() * 540 - 270}deg;animation-delay:${Math.random() * 60}ms`;
    layer.append(p);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 1400);
}

export function initEffects() {
  if (window.__fxOn) return;
  window.__fxOn = true;
  window.simrahFx = { confetti };
  document.documentElement.classList.add("fx");
  if (calm()) return;

  // Ripple on buttons and big tappable cards.
  document.addEventListener("pointerdown", (e) => {
    const t = e.target.closest?.(".btn, .db-acts a, .db-acts button, .bw-tool, .lp-signin");
    if (!t || t.disabled) return;
    const r = t.getBoundingClientRect(), s = Math.max(r.width, r.height) * 1.4;
    const ink = document.createElement("span");
    ink.className = "fx-ripple";
    ink.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
    if (getComputedStyle(t).position === "static") t.style.position = "relative";
    t.style.overflow = t.style.overflow || "hidden";
    t.append(ink);
    setTimeout(() => ink.remove(), 650);
  }, { passive: true });

  // Reveal on scroll: only sections that start below the fold wait; anything visible is shown at once.
  if (!("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) if (en.isIntersecting) { en.target.classList.add("fx-in"); io.unobserve(en.target); }
  }, { rootMargin: "0px 0px -6% 0px", threshold: 0.05 });
  let queued = false;
  const scan = () => {
    queued = false;
    let i = 0;
    document.querySelectorAll(REVEAL).forEach((el) => {
      if (el.dataset.fx) return;
      el.dataset.fx = "1";
      if (el.getBoundingClientRect().top < innerHeight * 0.92) { el.style.setProperty("--fx-d", `${Math.min(i++, 8) * 45}ms`); el.classList.add("fx-pre", "fx-in"); return; }
      el.classList.add("fx-pre");
      io.observe(el);
    });
  };
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(scan); } }).observe(document.body, { childList: true, subtree: true });
  scan();
}
