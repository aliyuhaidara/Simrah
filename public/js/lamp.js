// The study-lamp sign-in scene: pull the cord, the lamp lights, and the form comes out of the dark.
// Light-weight (CSS only, one tiny optional hum), keyboard and screen-reader friendly, with a skip button.
import { h } from "./ui.js";

const KEY = "simrah.lamp.lit";
let audio = null;

function hum() {
  try {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio = audio || new Ctx();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.type = "sine"; o.frequency.value = 120;
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    o.connect(g).connect(audio.destination);
    o.start(t); o.stop(t + 0.4);
  } catch { /* sound is a bonus, never required */ }
}

export const wasLit = () => { try { return sessionStorage.getItem(KEY) === "1"; } catch { return false; } };

/** Builds the scene. `root` is the page element that receives the `is-lit` class; `onLit` runs when the lamp comes on. */
export function lampScene(root, { brandNode, heading, sub, onLit } = {}) {
  const hint = h("p", { class: "lamp-hint", id: "lampHint" }, "Pull the cord to switch on the light");
  const worlds = h("ul", { class: "lamp-worlds", "aria-hidden": "true" }, ["Study", "Business", "Deen", "Health", "Jobs", "Law", "Food", "Translate"].map((w) => h("li", null, w)));
  const trigger = h("div", { class: "lamp-wrapper", role: "button", tabindex: "0", "aria-pressed": "false", "aria-label": "Lamp. Press to switch the light on and sign in", "aria-describedby": "lampHint" },
    h("div", { class: "lamp-wire" }),
    h("div", { class: "lamp-cap" }),
    h("div", { class: "lamp-shade" }, h("div", { class: "lamp-bulb" })),
    h("div", { class: "pull-cord" }, h("div", { class: "cord-knob" })),
    hint);
  const skip = h("button", { type: "button", class: "lamp-skip" }, "Quick sign in");
  const portrait = h("img", { class: "lamp-portrait", src: "/brand/companion-portrait.jpg", alt: "Simrah, your learning companion", decoding: "async", "aria-hidden": "true" });

  const set = (on, quiet) => {
    root.classList.toggle("is-lit", on);
    trigger.setAttribute("aria-pressed", String(on));
    portrait.setAttribute("aria-hidden", String(!on));
    hint.textContent = on ? "Light is on. Pull again to switch it off" : "Pull the cord to switch on the light";
    const sheet = root.querySelector(".auth-sheet");
    if (sheet) sheet.toggleAttribute("inert", !on);
    try { sessionStorage.setItem(KEY, on ? "1" : "0"); } catch { /* private mode */ }
    if (on && !quiet) {
      hum();
      onLit?.();
    }
  };
  const toggle = () => set(!root.classList.contains("is-lit"));
  trigger.addEventListener("click", toggle);
  trigger.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
  skip.addEventListener("click", () => { set(true, true); onLit?.(); });

  const scene = h("div", { class: "lamp-scene" },
    h("header", { class: "lamp-bar" }, brandNode, skip),
    trigger,
    portrait,
    h("div", { class: "lamp-copy" },
      h("h1", null, heading),
      h("p", { class: "hero-sub" }, sub)),
    worlds,
    h("div", { class: "light-cone", "aria-hidden": "true" }),
    h("div", { class: "lamp-stars", "aria-hidden": "true" }),
    h("div", { class: "lamp-dust", "aria-hidden": "true" }, h("i"), h("i"), h("i"), h("i"), h("i")));
  // Apply the remembered state once the scene is in the page.
  queueMicrotask(() => set(wasLit(), true));
  return scene;
}
