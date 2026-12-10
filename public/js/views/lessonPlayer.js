// "Watch the lesson": the how-it-works steps as a moving presentation over the real images:
// slow pan-and-zoom, cross-fades, animated captions, a flow strip, optional read-aloud. Pure CSS motion, no downloads.
import { h, icon, toast } from "../ui.js";
import { api } from "../api.js";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const speechOK = () => "speechSynthesis" in window && typeof SpeechSynthesisUtterance === "function";

const PREF = "simrah.player.v2";
const prefs = () => { try { return JSON.parse(localStorage.getItem(PREF)) || {}; } catch { return {}; } };
const savePref = (p) => { try { localStorage.setItem(PREF, JSON.stringify({ ...prefs(), ...p })); } catch { /* private mode */ } };
const clip = (t, n) => String(t || "").replace(/\s+/g, " ").trim().slice(0, n);
const mmss = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

/** "Watch the lesson": the lesson's steps as a short film over real images. Pan and zoom, captions, chapters, voice,
 *  keyboard and fullscreen. Every failure (a broken image, no voice, no speech engine) degrades to something that still plays. */
export function lessonPlayer(L, images, { voice: natural = false } = {}) {
  const raw = (L.howItWorks?.length ? L.howItWorks : (L.parts || []).map((p) => ({ title: p.name, detail: p.role }))).slice(0, 12);
  const steps = raw.map((s) => ({ title: clip(s.title, 100), detail: clip(s.detail, 800) })).filter((s) => s.title || s.detail);
  if (!steps.length) return null;
  const pics = (images || []).filter((i) => i && !i.videoUrl && i.imageUrl);
  const bad = new Set(), reduce = calm(), p0 = prefs();
  let i = 0, playing = false, timer = null, dog = null, speak = !!p0.voice && speechOK(), rate = Number(p0.rate) || 1, cc = p0.cc !== false, audioEl = null, token = 0, startedAt = 0, ended = false;
  const cache = new Map(); // step -> natural-voice data URL (prefetched)

  const stage = h("div", { class: "lpx-stage" });
  const badge = h("span", { class: "lpx-badge" }), title = h("b", { class: "lpx-title" }), detail = h("p", { class: "lpx-detail" });
  const caption = h("div", { class: "lpx-cap", "aria-live": "polite" }, badge, title, detail);
  const big = h("button", { type: "button", class: "lpx-big", "aria-label": "Play the lesson", onclick: () => toggle() }, icon("play"));
  const busy = h("span", { class: "lpx-busy", hidden: true }, "Loading voice…");
  const done = h("div", { class: "lpx-done", hidden: true }, h("b", null, "Lesson complete"), h("p", null, "Replay it, or test yourself with the quiz below."),
    h("div", { class: "row wrap" }, h("button", { type: "button", class: "btn", onclick: () => { ended = false; done.hidden = true; go(0); start(); } }, icon("refresh"), "Replay"),
      h("button", { type: "button", class: "btn soft", onclick: () => { done.hidden = true; document.querySelector(".vl-quiz, [data-quiz]")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" }); } }, "Go to the quiz")));
  const frame = h("div", { class: "lpx-frame" }, stage, caption, big, busy, done);

  const segs = steps.map((s, k) => h("button", { type: "button", role: "tab", class: "lpx-seg", "aria-label": `Step ${k + 1}: ${s.title}`, onclick: () => { go(k); } }, h("i")));
  const bar = h("div", { class: "lpx-bar", role: "tablist", "aria-label": "Lesson steps" }, segs);
  const chapters = h("ol", { class: "lpx-chap" }, steps.map((s, k) => h("li", null, h("button", { type: "button", onclick: () => go(k) }, h("span", { class: "lpx-n" }, String(k + 1)), h("span", { class: "lpx-t" }, s.title || `Step ${k + 1}`)))));

  const mk = (label, ic, fn, cls = "btn soft small") => h("button", { type: "button", class: `${cls} lpx-b`, "aria-label": label, title: label, onclick: fn }, typeof ic === "string" ? icon(ic) : ic);
  const play = mk("Play", "play", () => toggle(), "btn lpx-b lpx-play");
  const prev = mk("Previous step", h("span", null, "◀"), () => go(i - 1)), next = mk("Next step", h("span", null, "▶"), () => go(i + 1));
  const ccBtn = mk("Captions", h("b", null, "CC"), () => { cc = !cc; savePref({ cc }); paintToggles(); });
  const fsBtn = mk("Full screen", h("span", null, "⛶"), () => fullscreen());
  const voiceBtn = speechOK() || natural ? mk(natural ? "Read aloud (natural voice)" : "Read aloud", "speaker", () => { speak = !speak; savePref({ voice: speak }); paintToggles(); if (!speak) stopVoice(); else if (playing) schedule(); }) : null;
  const speed = h("select", { class: "input lpx-speed", "aria-label": "Playback speed" }, [["0.75", "0.75×"], ["1", "1×"], ["1.25", "1.25×"], ["1.5", "1.5×"]].map(([v, n]) => h("option", { value: v, selected: Number(v) === rate }, n)));
  speed.onchange = () => { rate = Number(speed.value); savePref({ rate }); if (audioEl) audioEl.playbackRate = rate; if (playing) schedule(); };
  const count = h("span", { class: "lpx-count" });
  const controls = h("div", { class: "lpx-controls" }, prev, play, next, h("span", { class: "lpx-sp" }), count, voiceBtn, ccBtn, speed, fsBtn);

  const root = h("section", { class: "card vl-sec lpx", tabindex: "0", "aria-label": "Lesson player. Space plays or pauses, arrow keys change step, F is full screen." },
    h("div", { class: "lpx-head" }, h("h3", null, "Watch the lesson"), h("span", { class: "lpx-hint" }, reduce ? "Use the arrows to move through the steps" : "Space to play · ← → to move · F for full screen")),
    frame, bar, controls, h("details", { class: "lpx-list", open: steps.length <= 6 }, h("summary", null, "All steps"), chapters));

  function paintToggles() {
    ccBtn.classList.toggle("on", cc); ccBtn.setAttribute("aria-pressed", String(cc)); frame.classList.toggle("nocc", !cc);
    voiceBtn?.classList.toggle("on", speak); voiceBtn?.setAttribute("aria-pressed", String(speak));
    root.classList.toggle("is-playing", playing);
    play.replaceChildren(icon(playing ? "pause" : "play")); play.setAttribute("aria-label", playing ? "Pause" : "Play"); big.hidden = playing || !!done.hidden === false;
  }
  function dur(k = i) { const s = steps[k]; return Math.max(5200, `${s.title} ${s.detail}`.split(/\s+/).length * 400) / rate; }
  function art(k) { // a step with no usable picture still gets a designed scene
    const a = h("div", { class: `lpx-slide lpx-art a${k % 5}` }, h("span", { class: "lpx-bignum" }, String(k + 1)), h("b", null, steps[k].title)); return a;
  }
  function slideFor(k) {
    const pool = pics.filter((p) => !bad.has(p.imageUrl)); if (!pool.length) return art(k);
    const pic = pool[k % pool.length];
    const img = h("img", { class: `lpx-slide kb${k % 4}`, src: pic.imageUrl, alt: pic.title || "", decoding: "async", referrerpolicy: "no-referrer" });
    img.onerror = () => { bad.add(pic.imageUrl); if (stage.contains(img)) { const r = art(i); r.classList.add("in"); img.replaceWith(r); } };
    return img;
  }
  function preload(k) { const pool = pics.filter((p) => !bad.has(p.imageUrl)); if (pool.length) { const im = new Image(); im.src = pool[k % pool.length].imageUrl; } }
  function show(k) {
    const s = steps[k];
    badge.textContent = `Step ${k + 1} of ${steps.length}`; title.textContent = s.title; detail.textContent = s.detail;
    caption.classList.remove("in"); void caption.offsetWidth; caption.classList.add("in");
    const old = stage.querySelector(".lpx-slide:not(.out)"), slide = slideFor(k);
    stage.append(slide); requestAnimationFrame(() => slide.classList.add("in"));
    if (old) { old.classList.add("out"); setTimeout(() => old.remove(), 900); }
    segs.forEach((b, n) => { b.classList.toggle("done", n < k); b.classList.toggle("on", n === k); b.setAttribute("aria-selected", String(n === k)); });
    [...chapters.children].forEach((li, n) => { li.classList.toggle("done", n < k); li.classList.toggle("on", n === k); });
    chapters.children[k]?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    bar.style.setProperty("--dur", `${dur(k)}ms`);
    count.textContent = `${k + 1} / ${steps.length}`;
    preload(k + 1);
  }
  const speechVoice = () => new Promise((res) => { // wait briefly for the device's voices to load, else speak with the default
    if (!speechOK()) return res(null); const v = speechSynthesis.getVoices(); if (v.length) return res(v);
    const t = setTimeout(() => res([]), 800); speechSynthesis.onvoiceschanged = () => { clearTimeout(t); res(speechSynthesis.getVoices()); };
  });
  function stopVoice() { token++; busy.hidden = true; if (audioEl) { audioEl.onended = audioEl.onerror = null; audioEl.pause(); audioEl = null; } if (speechOK()) speechSynthesis.cancel(); }
  async function natural1(k) {
    if (cache.has(k)) return cache.get(k);
    const r = await api.post("/api/3d-lab/speak", { text: `${steps[k].title}. ${steps[k].detail}`.slice(0, 880) });
    if (cache.size > 6) cache.delete(cache.keys().next().value); cache.set(k, r.audio); return r.audio;
  }
  /** Resolves true when speech is running (and will call advance when it ends), false when nothing could speak. */
  async function say() {
    stopVoice(); const mine = token, k = i, onEnd = () => { if (mine === token && playing) { clearTimeout(dog); advance(); } };
    if (natural) {
      try {
        busy.hidden = false; const src = await natural1(k); busy.hidden = true; if (mine !== token) return true;
        const a = new Audio(src); a.playbackRate = rate; a.onended = onEnd; a.onerror = () => { if (mine === token) { audioEl = null; deviceVoice(mine, k, onEnd); } };
        audioEl = a; await a.play(); if (k + 1 < steps.length) natural1(k + 1).catch(() => {}); return true;
      } catch { busy.hidden = true; if (mine !== token) return true; }
    }
    return deviceVoice(mine, k, onEnd);
  }
  async function deviceVoice(mine, k, onEnd) {
    if (!speechOK()) return false; await speechVoice(); if (mine !== token) return true;
    const u = new SpeechSynthesisUtterance(`${steps[k].title}. ${steps[k].detail}`); u.rate = rate; u.lang = "en"; u.onend = onEnd; u.onerror = (e) => { if (e.error !== "canceled" && e.error !== "interrupted") onEnd(); };
    speechSynthesis.speak(u); return true;
  }
  function schedule() {
    clearTimeout(timer); clearTimeout(dog); if (!playing) return;
    const wait = dur(); startedAt = Date.now(); bar.style.setProperty("--dur", `${wait}ms`);
    segs[i]?.classList.remove("run"); void segs[i]?.offsetWidth; segs[i]?.classList.add("run");
    if (speak) { dog = setTimeout(() => { if (playing) advance(); }, Math.max(25000, wait * 3)); say().then((ok) => { if (!ok && playing) { clearTimeout(dog); timer = setTimeout(advance, wait); } }); return; } // the voice sets the pace; the watchdog stops a silent engine from freezing the lesson
    timer = setTimeout(advance, wait);
  }
  function advance() {
    if (!root.isConnected) return pause();
    if (i >= steps.length - 1) { pause(); ended = true; done.hidden = false; paintToggles(); window.simrahFx?.confetti?.(); return; }
    i++; show(i); schedule();
  }
  function go(k) { ended = false; done.hidden = true; i = (k + steps.length) % steps.length; show(i); if (playing) schedule(); else { segs.forEach((b) => b.classList.remove("run")); if (speak) say(); } paintToggles(); }
  function start() { if (ended) { ended = false; done.hidden = true; i = 0; show(0); } playing = true; paintToggles(); schedule(); }
  function pause() { playing = false; clearTimeout(timer); clearTimeout(dog); stopVoice(); segs[i]?.classList.remove("run"); paintToggles(); }
  const toggle = () => (playing ? pause() : start());
  function fullscreen() {
    const el = frame, d = document;
    if (d.fullscreenElement) return d.exitFullscreen?.();
    (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.catch?.(() => toast("Full screen is not available on this device."));
  }

  root.addEventListener("keydown", (e) => {
    if (e.target.matches("input,select,textarea") || e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key.toLowerCase();
    if (k === " " || k === "k") { if (e.target.closest("button") && k === " ") return; e.preventDefault(); toggle(); }
    else if (k === "arrowright" || k === "l") { e.preventDefault(); go(i + 1); } else if (k === "arrowleft" || k === "j") { e.preventDefault(); go(i - 1); }
    else if (k === "f") { e.preventDefault(); fullscreen(); } else if (k === "c") { cc = !cc; savePref({ cc }); paintToggles(); } else if (k === "m" && voiceBtn) { voiceBtn.click(); }
    else if (k === "home") go(0); else if (k === "end") go(steps.length - 1);
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden && playing) pause(); });
  // Start when it scrolls into view (once), pause when it leaves; neither happens for people who prefer reduced motion.
  if ("IntersectionObserver" in window) {
    let first = true;
    const io = new IntersectionObserver(([e]) => {
      if (!root.isConnected) return io.disconnect();
      if (e.isIntersecting && first) { first = false; if (!reduce && !playing && !ended && !document.fullscreenElement) start(); }
      else if (!e.isIntersecting && playing && !document.fullscreenElement) pause();
    }, { threshold: [0, 0.5] });
    queueMicrotask(() => io.observe(root));
  }
  show(0); paintToggles();
  void startedAt; void mmss;
  return root;
}

export function teacherVideos(list) {
  if (!list?.length) return null;
  const card = (v) => h("figure", { class: "mp-clip mp-embed" },
    v.kind === "file"
      ? h("video", { controls: "", playsinline: "", preload: "metadata", "aria-label": v.title }, h("source", { src: v.embed, type: v.mime }))
      : h("div", { class: "mp-ratio" }, h("iframe", { src: v.embed, title: v.title, loading: "lazy", allow: "accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen", allowfullscreen: "", referrerpolicy: "strict-origin-when-cross-origin" })),
    h("figcaption", null, h("b", null, v.title), v.note ? h("small", null, v.note) : null));
  return h("section", { class: "card vl-sec" }, h("h3", null, "Watch: recommended videos"), h("p", { class: "muted" }, "Chosen for this topic by your teachers."), h("div", { class: "mp-grid" }, list.map(card)));
}

export function movingPictures(videos, images) {
  const can = (m) => { const v = document.createElement("video"); return !!v.canPlayType && v.canPlayType(m === "video/ogg" ? 'video/ogg; codecs="theora"' : m) !== ""; };
  const playable = videos.filter((v) => can(v.mime));
  const gifs = images.filter((x) => x.animated);
  if (!playable.length && !gifs.length) return null;
  const clip = (v) => h("figure", { class: "mp-clip" },
    h("video", { controls: "", playsinline: "", loop: "", muted: "", preload: "none", poster: v.imageUrl, "aria-label": v.title }, h("source", { src: v.videoUrl, type: v.mime })),
    h("figcaption", null, h("b", null, v.title), h("small", null, `${v.duration ? v.duration + " s · " : ""}${v.attribution} · `, h("a", { href: v.sourceUrl, target: "_blank", rel: "noopener noreferrer" }, "Source and licence"))));
  const gif = (g) => h("figure", { class: "mp-clip" }, h("img", { src: g.imageUrl, alt: g.title, loading: "lazy" }), h("figcaption", null, h("b", null, g.title), h("small", null, g.attribution)));
  return h("section", { class: "card vl-sec" }, h("h3", null, "Moving pictures"), h("p", { class: "muted" }, "Real animations and short films from Wikimedia Commons. Video streams only when you press play."), h("div", { class: "mp-grid" }, playable.map(clip), gifs.map(gif)));
}
