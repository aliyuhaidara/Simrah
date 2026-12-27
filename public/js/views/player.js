// v2.51 Simrah Player: one elegant player for everything that moves or sounds.
//
// My media: videos, music and pictures from the phone or computer (Open files, Open a folder, drag and drop, "Open with
// Simrah" and the Share sheet). Custom controls (seek with what's loaded, ±10 s, double-tap the sides, speed, loop,
// picture-in-picture, full screen, keyboard keys), subtitles (.srt or .vtt), it remembers where each file stopped, a
// playlist with shuffle and repeat, the phone's lock-screen controls (Media Session), a sound visualiser for music and a
// picture viewer with swipe, pinch or wheel zoom, rotate and a slideshow.
// Live TV: free channels that broadcasters stream openly (free-to-air and official web streams, from the iptv-org
// directory, plus Simrah picks chosen by administrators): news, sports, documentaries, kids, education, faith and more.
// Radio: free internet radio (radio-browser.info).
// Quality: Auto, any of the stream's own qualities, or Data saver (the default when the data saver is on). The choice is
// remembered. hls.js is loaded only when a live channel plays and the browser can't play HLS itself... or when it can but
// then the learner can't pick a quality, so hls.js is preferred wherever it works.
// It keeps playing when the learner moves around Simrah: a small bar at the bottom carries on, and taps back here.
import { api } from "../api.js";
import { lowData } from "../datameter.js";
import { isMedia, takeFiles } from "../fileInbox.js";
import { go, state } from "../main.js";
import { h, icon, toast } from "../ui.js";

const LS = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } },
};
export const fmtTime = (s) => {
  if (!Number.isFinite(s)) return "–:––";
  s = Math.max(0, Math.floor(s));
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = String(s % 60).padStart(2, "0");
  return hh ? `${hh}:${String(mm).padStart(2, "0")}:${ss}` : `${mm}:${ss}`;
};
/** SubRip subtitles to WebVTT. Pure. */
export const srtToVtt = (srt) => "WEBVTT\n\n" + String(srt).replace(/\r/g, "").replace(/^\uFEFF/, "").replace(/(\d\d:\d\d:\d\d),(\d\d\d)/g, "$1.$2").replace(/^\d+\n(?=\d\d:)/gm, "");
const kindOf = (f) => (/^image\//.test(f.type) || /\.(jpe?g|png|gif|webp|avif|bmp|svg|heic|heif)$/i.test(f.name) ? "image" : /^audio\//.test(f.type) || /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|weba|amr)$/i.test(f.name) ? "audio" : /\.(srt|vtt)$/i.test(f.name) ? "sub" : /\.m3u8?$/i.test(f.name) ? "list" : "video");
const flag = (cc) => (/^[A-Z]{2}$/.test(cc || "") ? String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0))) : "");
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const reduced = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };

/* ======================================================================================================== engine ===
 * One <video> element for the whole app (it plays sound too), so playback carries on while the learner moves around. */
const S = { el: null, hls: null, item: null, queue: [], index: -1, shuffle: false, repeat: "off", subs: null, listeners: new Set(), stage: null, mini: null, audioCtx: null, analyser: null, srcNode: null };
const emit = () => S.listeners.forEach((f) => { try { f(); } catch { /* one view gone */ } });
let hlsLib = null;
const loadHls = () => (hlsLib ||= import("/vendor/hls/hls.light.min.mjs").then((m) => m.default || m.Hls));
const qualityPref = () => LS.get("smp-quality", lowData() ? "saver" : "auto");

function media() {
  if (S.el) return S.el;
  const v = S.el = h("video", { class: "smp-video", playsinline: "", "webkit-playsinline": "", preload: "metadata" });
  v.playsInline = true;
  for (const ev of ["play", "pause", "timeupdate", "progress", "durationchange", "ratechange", "volumechange", "waiting", "playing", "loadedmetadata", "ended", "error", "seeked", "emptied", "enterpictureinpicture", "leavepictureinpicture"]) v.addEventListener(ev, emit);
  v.addEventListener("timeupdate", savePos);
  v.addEventListener("ended", () => { const it = S.item; if (it?.local) LS.set(posKey(it), 0); if (S.repeat === "one") { v.currentTime = 0; v.play(); } else next(true); });
  v.addEventListener("error", () => { if (S.item?.streams && tryNextStream()) return; if (S.item) toast(S.item.live ? "This channel isn't streaming right now. Try another one." : "This file can't be played here. Try another format (MP4, WebM, MP3, M4A)."); });
  return v;
}
const posKey = (it) => `smp-pos:${it.key || it.name}`;
let lastSave = 0;
function savePos() {
  const v = S.el, it = S.item;
  if (!it?.local || it.kind === "image" || !v || Date.now() - lastSave < 3000 || !(v.duration > 60)) return;
  lastSave = Date.now();
  LS.set(posKey(it), v.currentTime > v.duration - 8 ? 0 : Math.floor(v.currentTime));
}

function stopHls() { if (S.hls) { try { S.hls.destroy(); } catch { /* already gone */ } S.hls = null; } }
const isHls = (url) => /\.m3u8(\?|$)/i.test(url) || /\/hls\//i.test(url) || /format=m3u8/i.test(url);

/** Plays one item: { kind: video|audio, name, url, local, live, streams:[{url,quality}], logo, sub, key }. */
export async function playItem(item, { at = null } = {}) {
  const v = media();
  stopHls();
  if (S.subs) { S.subs.remove(); S.subs = null; }
  S.item = { ...item, streamAt: item.streamAt || 0 };
  const url = item.streams ? item.streams[S.item.streamAt]?.url : item.url;
  v.loop = false;
  v.crossOrigin = null;
  if (item.local) v.removeAttribute("crossorigin");
  if (!item.local && isHls(url)) {
    const Hls = await loadHls().catch(() => null);
    if (Hls?.isSupported()) {
      const pref = qualityPref();
      const hls = S.hls = new Hls({ enableWorker: false, lowLatencyMode: false, capLevelToPlayerSize: pref === "auto", startLevel: pref === "saver" ? 0 : -1, maxBufferLength: lowData() ? 12 : 30, backBufferLength: 30 });
      hls.on(Hls.Events.MANIFEST_PARSED, () => { applyQuality(qualityPref()); emit(); });
      hls.on(Hls.Events.LEVEL_SWITCHED, emit);
      hls.on(Hls.Events.ERROR, (_e, d) => {
        if (!d.fatal) return;
        if (d.type === Hls.ErrorTypes.MEDIA_ERROR) { try { hls.recoverMediaError(); return; } catch { /* fall through */ } }
        if (!tryNextStream()) toast("This channel isn't streaming right now. Try another one.");
      });
      hls.loadSource(url);
      hls.attachMedia(v);
    } else v.src = url; // Safari and iPhone play HLS themselves
  } else v.src = url;
  if (item.sub) addSubs(item.sub);
  const resume = at ?? (item.local ? LS.get(posKey(item), 0) : 0);
  if (resume > 5) v.addEventListener("loadedmetadata", () => { if (v.duration > resume + 5) { v.currentTime = resume; toast(`Carrying on from ${fmtTime(resume)}.`); } }, { once: true });
  setSession();
  try { await v.play(); } catch { /* the learner taps play */ }
  if (item.kind === "audio" && item.local) visualiser();
  emit();
  mountMini();
}
function tryNextStream() {
  const it = S.item;
  if (!it?.streams || it.streamAt + 1 >= it.streams.length) return false;
  it.streamAt++;
  toast("Trying another link for this channel…");
  playItem(it, { at: 0 });
  return true;
}
export function next(auto = false) {
  if (!S.queue.length) return;
  if (S.shuffle && S.queue.length > 1) { let n; do n = Math.floor(Math.random() * S.queue.length); while (n === S.index); S.index = n; }
  else if (S.index + 1 < S.queue.length) S.index++;
  else if (S.repeat === "all" || !auto) S.index = 0;
  else return emit();
  playItem(S.queue[S.index]);
}
export function prev() {
  const v = S.el;
  if (v && v.currentTime > 4 && !S.item?.live) { v.currentTime = 0; return; }
  if (!S.queue.length) return;
  S.index = (S.index - 1 + S.queue.length) % S.queue.length;
  playItem(S.queue[S.index]);
}
export function stop() {
  const v = S.el; if (!v) return;
  savePos(); v.pause(); stopHls(); v.removeAttribute("src"); v.load(); S.item = null; emit(); unmountMini();
  if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
}
function addSubs(text) {
  const v = media();
  if (S.subs) S.subs.remove();
  const url = URL.createObjectURL(new Blob([/^WEBVTT/.test(text.trim()) ? text : srtToVtt(text)], { type: "text/vtt" }));
  S.subs = h("track", { kind: "subtitles", label: "Subtitles", srclang: "en", src: url, default: "" });
  v.append(S.subs);
  setTimeout(() => { for (const t of v.textTracks) t.mode = "showing"; emit(); }, 60);
}

/* quality */
export function qualities() {
  if (S.hls?.levels?.length) {
    const seen = new Set();
    return S.hls.levels.map((l, i) => ({ i, h: l.height || 0, kbps: Math.round((l.bitrate || 0) / 1000) })).filter((l) => { const k = l.h || l.kbps; if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => b.h - a.h || b.kbps - a.kbps);
  }
  return [];
}
export function applyQuality(pref) {
  LS.set("smp-quality", pref);
  const hls = S.hls;
  if (!hls?.levels?.length) return;
  hls.autoLevelCapping = -1;
  if (pref === "auto") { hls.currentLevel = -1; hls.capLevelToPlayerSize = true; return; }
  hls.capLevelToPlayerSize = false;
  const levels = hls.levels.map((l, i) => ({ i, h: l.height || 0, b: l.bitrate || 0 }));
  if (pref === "saver") { const low = levels.sort((a, b) => a.b - b.b)[0]; hls.currentLevel = low.i; hls.autoLevelCapping = low.i; return; }
  const want = Number(pref), fit = levels.filter((l) => l.h && l.h <= want).sort((a, b) => b.h - a.h)[0] || levels.sort((a, b) => a.h - b.h)[0];
  hls.currentLevel = fit.i;
}
const nowQuality = () => { const l = S.hls?.levels?.[S.hls.currentLevel]; return l?.height ? `${l.height}p` : ""; };

/* lock-screen controls */
function setSession() {
  if (!("mediaSession" in navigator) || !S.item) return;
  const it = S.item;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: it.name, artist: it.live ? (it.kind === "audio" ? "Live radio · Simrah Player" : "Live TV · Simrah Player") : "Simrah Player", artwork: it.logo ? [{ src: it.logo, sizes: "512x512" }] : [{ src: "/brand/portrait-circle-160.png", sizes: "160x160", type: "image/png" }] });
    const ms = navigator.mediaSession, v = S.el;
    ms.setActionHandler("play", () => v.play());
    ms.setActionHandler("pause", () => v.pause());
    ms.setActionHandler("previoustrack", S.queue.length > 1 ? prev : null);
    ms.setActionHandler("nexttrack", S.queue.length > 1 ? () => next() : null);
    ms.setActionHandler("seekbackward", it.live ? null : () => (v.currentTime -= 10));
    ms.setActionHandler("seekforward", it.live ? null : () => (v.currentTime += 10));
    ms.setActionHandler("seekto", it.live ? null : (d) => (v.currentTime = d.seekTime));
  } catch { /* older browsers */ }
}

/* music visualiser: only for the learner's own files (a stream from another site would play silent through it) */
function visualiser() {
  try {
    if (!S.audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
      S.audioCtx = new Ctx(); S.analyser = S.audioCtx.createAnalyser(); S.analyser.fftSize = 128;
      S.srcNode = S.audioCtx.createMediaElementSource(media()); S.srcNode.connect(S.analyser); S.analyser.connect(S.audioCtx.destination);
    }
    if (S.audioCtx.state === "suspended") S.audioCtx.resume();
  } catch { S.analyser = null; }
}

/* ======================================================================================================== stage ===== */
function buildStage() {
  const v = media();
  const art = h("div", { class: "smp-art" });
  const canvas = h("canvas", { class: "smp-viz", width: 640, height: 200, "aria-hidden": "true" });
  const spin = h("div", { class: "smp-spin", "aria-hidden": "true" }, h("i"), h("i"), h("i"));
  const osd = h("div", { class: "smp-osd", "aria-live": "polite" });
  const menu = h("div", { class: "smp-menu hidden", role: "menu" });
  const tapL = h("div", { class: "smp-tap l" }), tapR = h("div", { class: "smp-tap r" });
  const screen = h("div", { class: "smp-screen" }, v, art, canvas, tapL, tapR, spin, osd, menu);

  const btn = (name, label, fn, cls = "") => { const b = h("button", { type: "button", class: "smp-btn " + cls, "aria-label": label, title: label }, icon(name)); b.addEventListener("click", (e) => { e.stopPropagation(); fn(b); }); return b; };
  const playBtn = btn("play", "Play", () => (v.paused ? v.play() : v.pause()), "big");
  const back10 = btn("back", "Back 10 seconds", () => bump(-10)), fwd10 = btn("next", "Forward 10 seconds", () => bump(10));
  const prevB = btn("skipprev", "Previous", prev), nextB = btn("skipnext", "Next", () => next());
  const muteB = btn("volume", "Mute", () => (v.muted = !v.muted));
  const vol = h("input", { type: "range", min: 0, max: 1, step: 0.05, class: "smp-vol", "aria-label": "Volume" });
  vol.addEventListener("input", () => { v.volume = Number(vol.value); v.muted = v.volume === 0; LS.set("smp-vol", v.volume); });
  const speedB = h("button", { type: "button", class: "smp-btn txt", "aria-label": "Speed", title: "Speed" }, "1×");
  speedB.addEventListener("click", (e) => { e.stopPropagation(); openMenu("Speed", SPEEDS.map((s) => ({ label: s === 1 ? "Normal" : `${s}×`, on: v.playbackRate === s, run: () => (v.playbackRate = s) }))); });
  const qualB = h("button", { type: "button", class: "smp-btn txt", "aria-label": "Quality", title: "Quality" }, icon("sliders"));
  qualB.addEventListener("click", (e) => { e.stopPropagation(); qualityMenu(); });
  const ccB = btn("captions", "Subtitles", () => pickSubs());
  const loopB = btn("repeat", "Repeat", () => { S.repeat = S.repeat === "off" ? (S.queue.length > 1 ? "all" : "one") : S.repeat === "all" ? "one" : "off"; flash(S.repeat === "off" ? "Repeat off" : S.repeat === "one" ? "Repeat this one" : "Repeat all"); emit(); });
  const pipB = btn("pip", "Picture in picture", async () => { try { document.pictureInPictureElement ? await document.exitPictureInPicture() : await v.requestPictureInPicture(); } catch { toast("Picture in picture isn't available here."); } });
  const fullB = btn("expand", "Full screen", () => full());
  if (!document.pictureInPictureEnabled) pipB.classList.add("hidden");
  // v2.51.1 phones: the less-used buttons fold into one "More" menu; Rotate turns a full-screen video sideways or back
  for (const b of [speedB, ccB, loopB, pipB]) b.classList.add("smp-opt");
  const moreB = btn("more", "More", () => moreMenu(), "smp-morebtn");
  const rotB = btn("refresh", "Rotate", () => rotate(), "smp-rot");

  const seek = h("input", { type: "range", min: 0, max: 1000, value: 0, class: "smp-seek", "aria-label": "Seek" });
  const loaded = h("i", { class: "smp-loaded" });
  const seekWrap = h("div", { class: "smp-seekwrap" }, loaded, seek);
  let dragging = false;
  seek.addEventListener("input", () => { dragging = true; time.textContent = `${fmtTime((seek.value / 1000) * v.duration)} / ${fmtTime(v.duration)}`; });
  seek.addEventListener("change", () => { dragging = false; if (Number.isFinite(v.duration)) v.currentTime = (seek.value / 1000) * v.duration; });
  const time = h("span", { class: "smp-time" }, "0:00");
  const live = h("span", { class: "smp-live hidden" }, h("i"), "LIVE");
  const title = h("b", { class: "smp-title" }, "Nothing playing");
  const sub = h("small", { class: "smp-sub" }, "");
  const bar = h("div", { class: "smp-bar" },
    seekWrap,
    h("div", { class: "smp-row" }, prevB, back10, playBtn, fwd10, nextB, time, live, h("span", { class: "smp-gap" }), h("span", { class: "smp-volwrap" }, muteB, vol), speedB, qualB, ccB, loopB, pipB, moreB, rotB, fullB));
  const stage = h("section", { class: "smp-stage idle", tabindex: "0", "aria-label": "Player" }, screen, bar, h("div", { class: "smp-now" }, title, sub));

  function flash(t) { osd.textContent = t; osd.classList.remove("show"); void osd.offsetWidth; osd.classList.add("show"); }
  function bump(s) { if (S.item?.live || !Number.isFinite(v.duration)) return; v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + s)); flash(s > 0 ? `+${s} s` : `${s} s`); }
  /* full screen that turns with the video: a wide video locks the phone sideways, a tall one upright */
  const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const wantLandscape = () => !(v.videoHeight > v.videoWidth * 1.05);
  let lockedTo = "";
  const lock = async (o) => { try { await window.screen.orientation?.lock?.(o); lockedTo = o; } catch { lockedTo = ""; } };
  const unlock = () => { try { window.screen.orientation?.unlock?.(); } catch { /* not a phone */ } lockedTo = ""; };
  async function full() {
    const d = document;
    if (isFull()) { unlock(); return (d.exitFullscreen || d.webkitExitFullscreen).call(d); }
    if (stage.classList.contains("immersive")) { immersive(false); return; }
    const req = stage.requestFullscreen || stage.webkitRequestFullscreen;
    if (req) {
      try { await req.call(stage, { navigationUI: "hide" }); } catch { if (v.webkitEnterFullscreen && S.item?.kind === "video") return v.webkitEnterFullscreen(); return immersive(true); }
      if (S.item?.kind === "video") lock(wantLandscape() ? "landscape" : "portrait");
    } else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); // iPhone: its own player turns with the phone
    else immersive(true);
  }
  function rotate() {
    const now = lockedTo || (window.screen.orientation?.type?.startsWith("landscape") ? "landscape" : "portrait");
    lock(now.startsWith("landscape") ? "portrait" : "landscape").then(() => { if (!lockedTo) toast("This phone won't let Simrah turn the screen. Turn it by hand."); });
  }
  /* a full-window view without the browser's full screen (used when the phone is turned sideways: browsers only allow
     real full screen after a tap) */
  function immersive(on) {
    stage.classList.toggle("immersive", on);
    document.body.classList.toggle("smp-immersed", on);
    wake(); emit();
  }
  const onFull = () => { stage.classList.toggle("is-full", isFull()); if (!isFull()) unlock(); emit(); };
  document.addEventListener("fullscreenchange", onFull); document.addEventListener("webkitfullscreenchange", onFull);
  // auto-rotate: turning the phone sideways while a video plays fills the screen; turning it back returns to the page
  const land = matchMedia("(orientation: landscape) and (max-height: 520px)");
  const onTurn = () => {
    if (!stage.isConnected) return land.removeEventListener?.("change", onTurn);
    if (isFull()) return;
    if (land.matches && S.item?.kind === "video" && LS.get("smp-autorotate", true)) immersive(true);
    else if (!land.matches && stage.classList.contains("immersive")) immersive(false);
  };
  land.addEventListener?.("change", onTurn);
  function moreMenu() {
    const pref = LS.get("smp-autorotate", true);
    openMenu("More", [
      ...(S.item?.live ? [] : [{ label: `Speed · ${v.playbackRate === 1 ? "Normal" : `${v.playbackRate}×`}`, on: false, run: () => setTimeout(() => speedB.click(), 0) }]),
      { label: "Subtitles", note: S.subs ? "On or off" : "Load a .srt or .vtt file", on: !!S.subs && [...v.textTracks].some((t) => t.mode === "showing"), run: () => pickSubs() },
      { label: S.repeat === "off" ? "Repeat: off" : S.repeat === "one" ? "Repeat: this one" : "Repeat: all", on: S.repeat !== "off", run: () => loopB.click() },
      ...(document.pictureInPictureEnabled && S.item?.kind === "video" ? [{ label: "Picture in picture", note: "Keep watching over other apps", on: !!document.pictureInPictureElement, run: () => pipB.click() }] : []),
      { label: "Full screen when I turn the phone", note: "Turn sideways to watch, upright to go back", on: pref, run: () => LS.set("smp-autorotate", !pref) },
    ]);
  }
  function openMenu(head, opts) {
    menu.replaceChildren(h("b", null, head), ...opts.map((o) => { const b = h("button", { type: "button", role: "menuitemradio", "aria-checked": o.on ? "true" : "false", class: o.on ? "on" : "" }, o.on ? icon("check") : h("span", { class: "smp-dot" }), h("span", null, o.label), o.note ? h("small", null, o.note) : null); b.addEventListener("click", (e) => { e.stopPropagation(); o.run(); closeMenu(); emit(); }); return b; }));
    menu.classList.remove("hidden");
  }
  function closeMenu() { menu.classList.add("hidden"); }
  function qualityMenu() {
    const pref = String(qualityPref()), list = qualities(), it = S.item;
    const opts = [
      { label: "Auto", note: "Picks the best your connection can hold", on: pref === "auto", run: () => applyQuality("auto") },
      { label: "Data saver", note: "Lowest quality, least data", on: pref === "saver", run: () => applyQuality("saver") },
      ...list.map((l) => ({ label: l.h ? `${l.h}p${l.h >= 720 ? " HD" : ""}` : `${l.kbps} kbps`, on: pref === String(l.h), run: () => applyQuality(String(l.h)) })),
    ];
    if (it?.streams?.length > 1) it.streams.forEach((s, i) => opts.push({ label: `Link ${i + 1}${s.quality ? ` · ${s.quality}p` : ""}`, note: "Another source for this channel", on: it.streamAt === i, run: () => { it.streamAt = i; playItem(it, { at: 0 }); } }));
    if (!list.length && !S.hls) opts.push({ label: it?.live ? "This stream has one quality" : "Your own file plays as it is", note: "", on: false, run: () => {} });
    openMenu("Quality", opts);
  }
  function pickSubs() {
    if (S.subs) { const on = [...v.textTracks].some((t) => t.mode === "showing"); for (const t of v.textTracks) t.mode = on ? "hidden" : "showing"; flash(on ? "Subtitles off" : "Subtitles on"); emit(); return; }
    const inp = h("input", { type: "file", accept: ".srt,.vtt,text/vtt", class: "hidden" });
    inp.addEventListener("change", async () => { const f = inp.files?.[0]; if (f) { addSubs(await f.text()); flash("Subtitles on"); } });
    inp.click();
  }

  /* double-tap the sides to skip, single tap shows or hides the controls */
  let lastTap = 0, tapTimer = 0;
  for (const [zone, s] of [[tapL, -10], [tapR, 10]]) zone.addEventListener("click", () => {
    const now = Date.now();
    if (now - lastTap < 300) { clearTimeout(tapTimer); bump(s); lastTap = 0; return; }
    lastTap = now;
    tapTimer = setTimeout(() => { if (matchMedia("(hover: hover)").matches) v.paused ? v.play() : v.pause(); else wake(); }, 300);
  });
  // swipe down on a full-screen video to leave full screen (phones)
  let sy = null;
  screen.addEventListener("touchstart", (e) => { sy = e.touches.length === 1 ? { y: e.touches[0].clientY, x: e.touches[0].clientX, t: Date.now() } : null; }, { passive: true });
  screen.addEventListener("touchend", (e) => {
    if (!sy || !(isFull() || stage.classList.contains("immersive"))) return;
    const t = e.changedTouches[0], dy = t.clientY - sy.y, dx = Math.abs(t.clientX - sy.x);
    if (dy > 90 && dx < 60 && Date.now() - sy.t < 600) full();
    sy = null;
  }, { passive: true });
  screen.addEventListener("dblclick", (e) => { if (!e.target.closest(".smp-tap")) full(); });
  stage.addEventListener("click", (e) => { if (!e.target.closest(".smp-menu")) closeMenu(); });
  let idle = 0;
  const wake = () => { stage.classList.remove("idle"); clearTimeout(idle); idle = setTimeout(() => { if (!v.paused && S.item?.kind !== "audio") stage.classList.add("idle"); }, 2800); };
  stage.addEventListener("pointermove", wake); stage.addEventListener("focusin", wake);
  stage.addEventListener("keydown", (e) => { if (e.key === "Escape" && stage.classList.contains("immersive")) immersive(false); });
  stage.addEventListener("keydown", (e) => {
    if (e.target.matches("input[type=text],input[type=search]")) return;
    const k = e.key.toLowerCase(), act = { " ": () => (v.paused ? v.play() : v.pause()), k: () => (v.paused ? v.play() : v.pause()), arrowleft: () => bump(-5), arrowright: () => bump(5), j: () => bump(-10), l: () => bump(10), f: full, m: () => (v.muted = !v.muted), arrowup: () => (v.volume = Math.min(1, v.volume + 0.1)), arrowdown: () => (v.volume = Math.max(0, v.volume - 0.1)), n: () => next(), p: prev, c: pickSubs }[k];
    if (act && !(k.startsWith("arrow") && e.target.matches("input[type=range]"))) { e.preventDefault(); act(); wake(); }
  });

  /* draw */
  let raf = 0;
  const drawViz = () => {
    raf = 0;
    if (!stage.isConnected || !S.analyser || S.item?.kind !== "audio" || !S.item?.local) return;
    const c = canvas.getContext("2d"), data = new Uint8Array(S.analyser.frequencyBinCount);
    S.analyser.getByteFrequencyData(data);
    const W = canvas.width, H = canvas.height, n = 48, w = W / n;
    c.clearRect(0, 0, W, H);
    const g = c.createLinearGradient(0, H, 0, 0); g.addColorStop(0, "#0b8ec7"); g.addColorStop(1, "#7dd3fc");
    c.fillStyle = g;
    for (let i = 0; i < n; i++) { const val = data[Math.floor((i / n) * data.length * 0.8)] / 255, bh = Math.max(3, val * H * 0.9); c.fillRect(i * w + 2, H - bh, w - 4, bh); }
    if (!v.paused && !reduced()) raf = requestAnimationFrame(drawViz);
  };
  const update = () => {
    const it = S.item, audio = it?.kind === "audio";
    stage.dataset.mode = !it ? "empty" : audio ? "audio" : "video";
    stage.classList.toggle("is-live", !!it?.live);
    playBtn.replaceChildren(icon(v.paused ? "play" : "pause")); playBtn.setAttribute("aria-label", v.paused ? "Play" : "Pause");
    muteB.replaceChildren(icon(v.muted || v.volume === 0 ? "mute" : "volume"));
    if (document.activeElement !== vol) vol.value = v.muted ? 0 : v.volume;
    speedB.textContent = v.playbackRate === 1 ? "1×" : `${v.playbackRate}×`;
    loopB.classList.toggle("on", S.repeat !== "off"); loopB.dataset.mode = S.repeat;
    ccB.classList.toggle("on", !!S.subs && [...v.textTracks].some((t) => t.mode === "showing"));
    const many = S.queue.length > 1;
    prevB.classList.toggle("hidden", !many); nextB.classList.toggle("hidden", !many);
    back10.classList.toggle("hidden", !!it?.live); fwd10.classList.toggle("hidden", !!it?.live);
    seekWrap.classList.toggle("hidden", !!it?.live || !it);
    live.classList.toggle("hidden", !it?.live);
    qualB.classList.toggle("hidden", !it || !!it.local);
    speedB.classList.toggle("hidden", !!it?.live);
    title.textContent = it ? it.name : "Nothing playing";
    sub.textContent = it ? [it.live ? (audio ? "Live radio" : "Live TV") : audio ? "Music" : "Video", it.country ? `${flag(it.country)} ${it.country}` : "", nowQuality(), it.tags || ""].filter(Boolean).join(" · ") : "Open a file, or pick a channel below.";
    if (!dragging && Number.isFinite(v.duration) && v.duration > 0) {
      seek.value = Math.round((v.currentTime / v.duration) * 1000);
      let end = 0; for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= v.currentTime + 1) end = Math.max(end, v.buffered.end(i));
      loaded.style.width = `${Math.min(100, (end / v.duration) * 100)}%`;
      time.textContent = `${fmtTime(v.currentTime)} / ${fmtTime(v.duration)}`;
    } else if (it?.live) time.textContent = "";
    stage.classList.toggle("loading", !!it && (v.readyState < 3 && !v.paused || v.seeking));
    if (audio) {
      art.replaceChildren(it.logo ? h("img", { src: it.logo, alt: "", loading: "lazy", referrerpolicy: "no-referrer", onerror: (e) => e.target.replaceWith(icon(it.live ? "radio" : "music")) }) : icon(it.live ? "radio" : "music"),
        it.live ? h("span", { class: "smp-eq" + (v.paused ? " still" : "") }, h("i"), h("i"), h("i"), h("i"), h("i")) : null);
      if (it.local && !v.paused && !raf && !reduced()) raf = requestAnimationFrame(drawViz);
    } else if (!it) art.replaceChildren(h("div", { class: "smp-hello" }, icon("film"), h("b", null, "Simrah Player"), h("small", null, "Your videos, music and pictures, and free live TV and radio.")));
    else art.replaceChildren();
    canvas.classList.toggle("hidden", !(audio && it.local && S.analyser));
    if (v.paused) stage.classList.remove("idle");
    const fs = isFull() || stage.classList.contains("immersive");
    fullB.replaceChildren(icon(fs ? "shrink" : "expand")); fullB.setAttribute("aria-label", fs ? "Leave full screen" : "Full screen");
    rotB.classList.toggle("hidden", !(isFull() && audio === false && it && window.screen.orientation?.lock));
  };
  S.listeners.add(update);
  v.volume = LS.get("smp-vol", 1);
  stage._update = update;
  update();
  return stage;
}

/* small bar that keeps playing while the learner moves around Simrah */
function mountMini() {
  if (S.mini || !S.item || location.pathname === "/player") return;
  const v = S.el, play = h("button", { type: "button", class: "smp-btn", "aria-label": "Play or pause" });
  const name = h("span", null);
  const close = h("button", { type: "button", class: "smp-btn", "aria-label": "Stop" }, icon("close"));
  const bar = S.mini = h("div", { class: "smp-mini", role: "region", "aria-label": "Now playing" }, h("button", { type: "button", class: "smp-mini-open", "aria-label": "Open the player" }, icon(S.item.kind === "audio" ? (S.item.live ? "radio" : "music") : "film"), name), play, close);
  const upd = () => { if (!S.item) return unmountMini(); name.textContent = S.item.name; play.replaceChildren(icon(v.paused ? "play" : "pause")); };
  bar._upd = upd; S.listeners.add(upd); upd();
  play.addEventListener("click", () => (v.paused ? v.play() : v.pause()));
  close.addEventListener("click", stop);
  bar.firstChild.addEventListener("click", () => go("/player"));
  if (S.item.kind === "video" && !v.paused) { // a video keeps going as sound, or in picture-in-picture where it can
    if (document.pictureInPictureEnabled && !document.pictureInPictureElement) v.requestPictureInPicture?.().catch(() => {});
  }
  const park = h("div", { class: "smp-park" }); park.append(v); bar.append(park);
  document.body.append(bar);
}
function unmountMini() { if (!S.mini) return; S.listeners.delete(S.mini._upd); S.mini.remove(); S.mini = null; }

/* ======================================================================================================== view ====== */
export async function player({ main, setTitle, query, onCleanup }) {
  setTitle("Simrah Player");
  main.className = "main wide smp";
  unmountMini();
  const stage = buildStage();
  const screen = stage.querySelector(".smp-screen");
  screen.prepend(media());
  const SW = { media: "player", tv: "liveTv", sports: "liveSports", radio: "radio" }, seen = (id) => state.user?.role === "admin" || state.config?.features?.[SW[id]] !== false; // v3.0 each part has its own switch
  let tab = ["media", "tv", "sports", "radio"].includes(query.get("tab")) ? query.get("tab") : S.item?.live ? (S.item.kind === "audio" ? "radio" : S.item.cats?.includes("sports") ? "sports" : "tv") : "media";
  if (!seen(tab)) tab = Object.keys(SW).find(seen) || "media";
  const tabs = h("div", { class: "smp-tabs", role: "tablist" });
  const body = h("div", { class: "smp-body" });
  const drawTabs = () => tabs.replaceChildren(...[["media", "My media", "folder"], ["tv", "Live TV", "tv"], ["sports", "Sports", "trophy"], ["radio", "Radio", "radio"]].filter(([id]) => seen(id)).map(([id, label, ic]) => {
    const b = h("button", { type: "button", role: "tab", "aria-selected": tab === id ? "true" : "false", class: "smp-tab" + (tab === id ? " on" : "") }, icon(ic), label);
    b.addEventListener("click", () => { tab = id; history.replaceState(null, "", `/player?tab=${id}`); drawTabs(); drawBody(); });
    return b;
  }));
  const drawBody = () => { body.replaceChildren(); (tab === "tv" ? tvTab : tab === "sports" ? (b) => tvTab(b, "sports") : tab === "radio" ? radioTab : mediaTab)(body); };
  main.replaceChildren(h("div", { class: "smp-wrap" }, stage, tabs, body));
  drawTabs(); drawBody();

  /* drop files anywhere on the page */
  const over = (e) => { if ([...(e.dataTransfer?.types || [])].includes("Files")) { e.preventDefault(); main.classList.add("smp-drop"); } };
  const drop = (e) => { if (!e.dataTransfer?.files?.length) return; e.preventDefault(); main.classList.remove("smp-drop"); addFiles([...e.dataTransfer.files]); if (tab !== "media") { tab = "media"; drawTabs(); drawBody(); } };
  main.addEventListener("dragover", over); main.addEventListener("dragleave", () => main.classList.remove("smp-drop")); main.addEventListener("drop", drop);
  const launched = takeFiles("media").map((x) => x.file);
  if (launched.length) { tab = "media"; drawTabs(); addFiles(launched); drawBody(); }
  onCleanup?.(() => { document.body.classList.remove("smp-immersed"); S.listeners.delete(stage._update); if (S.item && !S.el.paused) mountMini(); else if (S.el?.parentNode === screen) S.el.remove(); });
}

/* ---------- My media ---------- */
const LIB = { files: [], pics: [] }; // this visit's files (kept in memory while the app is open)
const fileKey = (f) => `${f.name}|${f.size}|${f.lastModified}`;
function addFiles(files) {
  const subs = files.filter((f) => kindOf(f) === "sub");
  let added = 0, firstNew = null;
  for (const f of files) {
    if (!isMedia(f) && !/^(audio|video)\//.test(f.type)) continue;
    const kind = kindOf(f);
    if (kind === "sub" || kind === "list") continue;
    const key = fileKey(f);
    if (kind === "image") { if (!LIB.pics.some((p) => p.key === key)) { LIB.pics.push({ key, name: f.name, file: f, url: URL.createObjectURL(f) }); added++; } continue; }
    if (LIB.files.some((x) => x.key === key)) continue;
    const base = f.name.replace(/\.[^.]+$/, "");
    const sub = subs.find((s) => s.name.replace(/\.[^.]+$/, "").replace(/\.[a-z]{2,3}$/i, "") === base);
    const it = { key, name: base, kind, local: true, url: URL.createObjectURL(f), size: f.size, subFile: sub || null };
    LIB.files.push(it); added++; firstNew ||= it;
  }
  if (subs.length && !firstNew && S.item) subs[0].text().then(addSubs);
  if (added) toast(`${added} ${added === 1 ? "file" : "files"} added.`);
  if (firstNew) startList(LIB.files.indexOf(firstNew));
  else if (!added && files.length && !subs.length) toast("Those files aren't videos, music or pictures. Documents open in the reader.");
  return added;
}
async function startList(i) {
  S.queue = LIB.files; S.index = i;
  const it = LIB.files[i];
  const sub = it.subFile ? await it.subFile.text().catch(() => "") : "";
  playItem({ ...it, sub });
}

function mediaTab(body) {
  const pick = (dir) => { const inp = h("input", { type: "file", multiple: "", accept: "audio/*,video/*,image/*,.mkv,.srt,.vtt,.flac,.opus,.m4a", class: "hidden" }); if (dir) inp.setAttribute("webkitdirectory", ""); inp.addEventListener("change", () => { addFiles([...inp.files]); draw(); }); inp.click(); };
  const head = h("div", { class: "smp-open" },
    h("button", { type: "button", class: "btn primary", onclick: () => pick(false) }, icon("upload"), "Open files"),
    "webkitdirectory" in HTMLInputElement.prototype ? h("button", { type: "button", class: "btn soft", onclick: () => pick(true) }, icon("folder"), "Open a folder") : null,
    h("small", { class: "muted" }, "Or drop files here. Nothing is uploaded: your files play straight from this device."));
  const list = h("div", { class: "smp-list" }), pics = h("div", { class: "smp-pics" });
  const draw = () => {
    const shuffle = h("button", { type: "button", class: "chip" + (S.shuffle ? " on" : ""), onclick: () => { S.shuffle = !S.shuffle; draw(); } }, icon("shuffle"), "Shuffle");
    list.replaceChildren(
      LIB.files.length ? h("div", { class: "smp-listhead" }, h("b", null, `Playlist · ${LIB.files.length}`), shuffle, h("button", { type: "button", class: "chip", onclick: () => { if (S.queue === LIB.files) stop(); LIB.files.forEach((f) => URL.revokeObjectURL(f.url)); LIB.files = []; S.queue = []; draw(); } }, icon("trash"), "Clear")) : null,
      ...LIB.files.map((it, i) => {
        const on = S.item?.key === it.key;
        const row = h("button", { type: "button", class: "smp-item" + (on ? " on" : "") }, h("span", { class: "smp-ic" }, icon(on && !S.el?.paused ? "pause" : it.kind === "audio" ? "music" : "film")), h("span", { class: "smp-name" }, h("b", null, it.name), h("small", null, `${it.kind === "audio" ? "Music" : "Video"} · ${(it.size / 1048576).toFixed(1)} MB${it.subFile ? " · subtitles" : ""}${LS.get(posKey(it), 0) > 5 ? ` · stopped at ${fmtTime(LS.get(posKey(it), 0))}` : ""}`)));
        row.addEventListener("click", () => { if (on) S.el.paused ? S.el.play() : S.el.pause(); else startList(i); });
        return row;
      }),
      !LIB.files.length && !LIB.pics.length ? h("div", { class: "smp-empty" }, icon("film"), h("b", null, "Your videos, music and pictures"), h("p", { class: "muted" }, "Open them here, or choose Simrah when your phone or computer asks which app should open a file.")) : null);
    pics.replaceChildren(...(LIB.pics.length ? [h("div", { class: "smp-listhead" }, h("b", null, `Pictures · ${LIB.pics.length}`), h("button", { type: "button", class: "chip", onclick: () => viewer(LIB.pics, 0, true) }, icon("play"), "Slideshow"))] : []),
      ...(LIB.pics.length ? [h("div", { class: "smp-grid" }, ...LIB.pics.map((p, i) => h("button", { type: "button", class: "smp-thumb", "aria-label": p.name, onclick: () => viewer(LIB.pics, i) }, h("img", { src: p.url, alt: "", loading: "lazy", decoding: "async" }))))] : []));
  };
  let shown = null;
  const upd = () => { if (!list.isConnected) return S.listeners.delete(upd); const k = `${S.item?.key}|${S.el?.paused}`; if (k !== shown) { shown = k; draw(); } };
  S.listeners.add(upd);
  body.append(head, list, pics);
  draw();
  body._redraw = draw;
}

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

/* ---------- Live TV ---------- */
const favs = () => LS.get("smp-favs", {});
const toggleFav = (c) => { const f = favs(); if (f[c.id]) delete f[c.id]; else f[c.id] = { id: c.id, name: c.name, logo: c.logo, country: c.country, cats: c.cats, streams: c.streams, url: c.url, kind: c.kind || "tv", tags: c.tags }; LS.set("smp-favs", f); return !!f[c.id]; };
const FOOTBALL = "Free live football: matches show only when a free-to-air broadcaster streams them openly, so which games are on depends on each channel's rights in your country.";

function tvTab(body, mode = "tv") {
  const sports = mode === "sports";
  let cat = sports ? "sports" : LS.get("smp-tvcat", ""), country = LS.get("smp-tvcountry", ""), q = "", page = 0, seq = 0, showFav = false, sport = sports ? LS.get("smp-sport", "") : "", hausa = false;
  const search = h("input", { class: "input", type: "search", placeholder: sports ? "Search sports channels: SuperSport, beIN, NBA, cricket…" : "Search channels: news, Arise, Al Jazeera, kids…", "aria-label": "Search channels", enterkeyhint: "search" });
  const sel = h("select", { class: "input smp-country", "aria-label": "Country" });
  const chips = h("div", { class: "smp-chips", role: "tablist", "aria-label": "Categories" });
  const note = h("p", { class: "smp-note hidden" });
  const grid = h("div", { class: "smp-channels" });
  const more = h("button", { type: "button", class: "btn soft hidden" }, "Show more channels");
  let timer = 0;
  search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { q = search.value.trim(); page = 0; load(); }, 350); });
  sel.addEventListener("change", () => { country = sel.value; LS.set("smp-tvcountry", country); page = 0; load(); });
  more.addEventListener("click", () => { page++; load(true); });
  const shelf = h("div", { class: "smp-shelf" }), leagues = h("div", { class: "smp-leagues" });
  body.append(...(sports ? [] : [shelf]), h("div", { class: "smp-filters" }, search, sel), chips, note, grid, more, ...(sports ? [leagues] : []),
    h("p", { class: "smp-legal muted" }, "Channels come from public directories of streams that broadcasters make freely available. Simrah doesn't host or record them. A channel that stops working is usually off air or limited to its own country."));
  const drawChips = (cats, r = {}) => chips.replaceChildren(
    ...(sports ? [{ id: "", label: "All sports" }, { id: "fav", label: "★ Favourites" }, ...SPORT_CHIPS.map(([id, label]) => ({ id, label, n: r.sportCounts?.[id] || 0 })).filter((c) => c.n)]
      : [{ id: "", label: "All" }, { id: "fav", label: "★ Favourites" }, ...(r.hausaCount ? [{ id: "hausa", label: "Hausa", n: r.hausaCount }] : []), ...cats.filter((c) => c.n)]).map((c) => {
      const on = c.id === "fav" ? showFav : sports ? !showFav && sport === c.id : c.id === "hausa" ? !showFav && hausa : !showFav && !hausa && cat === c.id;
      const b = h("button", { type: "button", role: "tab", "aria-selected": String(on), class: "chip" + (on ? " on" : "") }, c.label, c.n ? h("small", null, ` ${c.n}`) : null);
      b.addEventListener("click", () => {
        if (c.id === "fav") showFav = true;
        else if (sports) { showFav = false; sport = c.id; LS.set("smp-sport", sport); drawLeagues(); }
        else if (c.id === "hausa") { showFav = false; hausa = true; cat = ""; }
        else { showFav = false; hausa = false; cat = c.id; LS.set("smp-tvcat", cat); }
        page = 0; load();
      });
      return b;
    }));
  const card = (c) => {
    const on = S.item?.id === c.id;
    const fav = h("button", { type: "button", class: "smp-fav" + (favs()[c.id] ? " on" : ""), "aria-label": "Favourite" }, "★");
    fav.addEventListener("click", (e) => { e.stopPropagation(); fav.classList.toggle("on", toggleFav(c)); if (showFav) load(); });
    const b = h("div", { class: "smp-ch" + (on ? " on" : ""), role: "button", tabindex: "0" },
      h("span", { class: "smp-logo" }, c.logo ? h("img", { src: c.logo, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer", onerror: (e) => e.target.replaceWith(h("b", null, c.name.slice(0, 2))) }) : h("b", null, c.name.slice(0, 2))),
      h("span", { class: "smp-chname" }, h("b", null, c.name), h("small", null, [flag(c.country), (c.cats || []).join(", "), c.featured ? "Simrah pick" : ""].filter(Boolean).join(" · "))), fav);
    const play = () => { S.queue = []; S.index = -1; playItem({ ...c, kind: "video", live: true }); grid.querySelectorAll(".smp-ch.on").forEach((x) => x.classList.remove("on")); b.classList.add("on"); document.querySelector(".smp-stage")?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" }); };
    b.addEventListener("click", play); b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); play(); } });
    return b;
  };
  async function load(append = false) {
    const my = ++seq;
    note.classList.toggle("hidden", (!sports && cat !== "sports") || showFav); note.textContent = FOOTBALL;
    if (showFav) {
      const list = Object.values(favs()).filter((c) => c.kind !== "radio");
      grid.replaceChildren(...(list.length ? list.map(card) : [h("p", { class: "muted" }, "Tap ★ on a channel to keep it here.")])); more.classList.add("hidden");
      return;
    }
    if (!append) grid.replaceChildren(h("div", { class: "rs-working" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i")), "Finding channels…"));
    try {
      const r = await api.get(`/api/media/tv?${new URLSearchParams({ q, cat, country, page, ...(sport ? { sport } : {}), ...(hausa ? { hausa: "1" } : {}) })}`, { quiet: true });
      if (my !== seq) return;
      drawChips(r.categories || [], r);
      if (sel.options.length <= 1) sel.replaceChildren(h("option", { value: "" }, "All countries · Nigeria first"), ...(r.countries || []).map((c) => h("option", { value: c.code }, `${flag(c.code)} ${c.code} (${c.n})`)));
      sel.value = country;
      if (!append) grid.replaceChildren();
      if (r.unavailable) grid.replaceChildren(h("div", { class: "smp-empty" }, icon("wifioff"), h("b", null, "The channel list can't be reached right now"), h("p", { class: "muted" }, "Check your connection and try again in a little while.")));
      else if (!r.items.length && !append) grid.replaceChildren(h("p", { class: "muted" }, hausa ? "No Hausa channel in the open directory has a stream that plays here. The cards above open their official channels." : sports ? "No live channel matches. The league links below open the official pages." : "No channels match. Try another category or country."));
      grid.append(...r.items.map(card));
      more.classList.toggle("hidden", (page + 1) * 60 >= r.total);
    } catch (e) { if (my === seq) grid.replaceChildren(h("p", { class: "muted" }, e.message || "Channels can't be loaded right now.")); }
  }
  // v2.52 official links: Hausa and Arewa TV on Live TV; leagues, competitions and live-score sites on Sports
  let guideP = null; const getGuide = () => (guideP ||= api.get("/api/media/guide", { quiet: true }).catch(() => null));
  const linkBtn = (l) => h("a", { class: "btn soft small", href: l.url, target: "_blank", rel: "noopener noreferrer" }, l.label, icon("link2"));
  async function drawShelf() {
    const g = await getGuide(); if (!g?.hausa?.length) return;
    // v2.52.2 the Hausa and Arewa stations live in a drawer (closed unless you came for them), so the channels come first
    const want = new URLSearchParams(location.search).get("shelf") === "hausa";
    const cards = h("div", { class: "smp-links" }, g.hausa.map((c) => h("div", { class: "smp-link" }, h("span", { class: "smp-logo" }, h("b", null, c.name.slice(0, 2))),
      h("div", { class: "smp-lk" }, h("b", null, c.name), h("small", { class: "muted" }, c.note),
        c.where?.length ? h("div", { class: "smp-where", "aria-label": "Where it is shown" }, c.where.map((w) => h("span", null, w))) : null,
        h("div", { class: "row wrap" }, c.links.map(linkBtn))))));
    const drawer = h("details", { class: "smp-drawer" }, h("summary", null, icon("film"), h("span", { class: "grow" }, h("b", null, "Hausa & Arewa TV"), h("small", { class: "muted" }, "Arewa24, Saira Movies, Algaita TV and Hausa news")), icon("down")),
      h("p", { class: "smp-note-s muted" }, "These open the channels' official pages; none of them has an open live stream that plays inside Simrah."), cards);
    if (want) drawer.open = true;
    shelf.replaceChildren(drawer);
  }
  async function drawLeagues() {
    const g = await getGuide(); if (!g) return;
    const list = g.leagues.filter((l) => !sport || l.sport === sport), by = new Map();
    for (const l of list) { if (!by.has(l.sport)) by.set(l.sport, []); by.get(l.sport).push(l); }
    const name = Object.fromEntries(g.sports.map((x) => [x.id, x.label]));
    leagues.replaceChildren(h("div", { class: "smp-sh" }, h("h3", null, sport ? `${name[sport] || "Sport"}: leagues and competitions` : "Leagues and competitions"), h("small", { class: "muted" }, "Official pages with fixtures, results and the free video each league offers. Live matches are free only where the broadcaster allows it in your country.")),
      ...[...by].map(([sp, items]) => h("section", null, sport ? null : h("h4", { class: "smp-lg" }, name[sp] || sp),
        h("div", { class: "smp-leaguegrid" }, items.map((l) => h("a", { class: "smp-league", href: l.url, target: "_blank", rel: "noopener noreferrer" }, h("b", null, l.name), h("small", { class: "muted" }, l.note), icon("link2")))))),
      h("section", null, h("h4", { class: "smp-lg" }, "Live scores for every league"),
        h("div", { class: "smp-leaguegrid" }, g.scores.map((l) => h("a", { class: "smp-league", href: l.url, target: "_blank", rel: "noopener noreferrer" }, h("b", null, l.name), h("small", { class: "muted" }, l.note), icon("link2"))))));
  }
  if (sports) drawLeagues(); else drawShelf().then(() => { if (new URLSearchParams(location.search).get("shelf") === "hausa") shelf.scrollIntoView({ block: "start" }); });
  load();
}
const SPORT_CHIPS = [["football", "Football"], ["basketball", "Basketball"], ["gridiron", "American football"], ["cricket", "Cricket"], ["rugby", "Rugby"], ["motorsport", "Motorsport"], ["tennis", "Tennis"], ["combat", "Boxing & MMA"], ["golf", "Golf"], ["olympic", "Olympics & more"]];

/* ---------- Radio ---------- */
const TAGS = [["", "Popular"], ["news", "News"], ["talk", "Talk"], ["sports", "Sports"], ["afrobeats", "Afrobeats"], ["gospel", "Gospel"], ["islamic", "Islamic"], ["quran", "Qur'an"], ["hausa", "Hausa"], ["yoruba", "Yoruba"], ["igbo", "Igbo"], ["jazz", "Jazz"], ["classical", "Classical"], ["education", "Education"]];
function radioTab(body) {
  let tag = "", country = LS.get("smp-radiocountry", "NG"), q = "", seq = 0, showFav = false, timer = 0;
  const search = h("input", { class: "input", type: "search", placeholder: "Search stations: BBC, Cool FM, Wazobia…", "aria-label": "Search stations", enterkeyhint: "search" });
  const sel = h("select", { class: "input smp-country", "aria-label": "Country" },
    ...[["NG", "Nigeria"], ["", "Everywhere"], ["GH", "Ghana"], ["KE", "Kenya"], ["ZA", "South Africa"], ["GB", "United Kingdom"], ["US", "United States"], ["SA", "Saudi Arabia"], ["EG", "Egypt"], ["FR", "France"], ["IN", "India"]].map(([v, l]) => h("option", { value: v }, `${flag(v)} ${l}`.trim())));
  sel.value = country;
  const chips = h("div", { class: "smp-chips" }), list = h("div", { class: "smp-channels radio" });
  search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => { q = search.value.trim(); load(); }, 400); });
  sel.addEventListener("change", () => { country = sel.value; LS.set("smp-radiocountry", country); load(); });
  const drawChips = () => chips.replaceChildren(...[...TAGS, ["fav", "★ Favourites"]].map(([id, label]) => {
    const on = id === "fav" ? showFav : !showFav && tag === id;
    const b = h("button", { type: "button", class: "chip" + (on ? " on" : "") }, label);
    b.addEventListener("click", () => { if (id === "fav") showFav = true; else { showFav = false; tag = id; } drawChips(); load(); });
    return b;
  }));
  body.append(h("div", { class: "smp-filters" }, search, sel), chips, list, h("p", { class: "smp-legal muted" }, "Stations from radio-browser.info, a free, open directory. Radio uses far less data than TV: about 30–60 MB an hour."));
  const row = (st) => {
    const it = { ...st, kind: "audio", live: true, kind2: "radio" };
    const fav = h("button", { type: "button", class: "smp-fav" + (favs()[st.id] ? " on" : ""), "aria-label": "Favourite" }, "★");
    fav.addEventListener("click", (e) => { e.stopPropagation(); fav.classList.toggle("on", toggleFav({ ...st, kind: "radio" })); });
    const b = h("div", { class: "smp-ch" + (S.item?.id === st.id ? " on" : ""), role: "button", tabindex: "0" },
      h("span", { class: "smp-logo" }, st.logo ? h("img", { src: st.logo, alt: "", loading: "lazy", referrerpolicy: "no-referrer", onerror: (e) => e.target.replaceWith(icon("radio")) }) : icon("radio")),
      h("span", { class: "smp-chname" }, h("b", null, st.name), h("small", null, [flag(st.country), st.tags, st.bitrate ? `${st.bitrate} kbps` : "", st.featured ? "Simrah pick" : ""].filter(Boolean).join(" · "))), fav);
    const play = () => { S.queue = []; S.index = -1; playItem(it); list.querySelectorAll(".smp-ch.on").forEach((x) => x.classList.remove("on")); b.classList.add("on"); };
    b.addEventListener("click", play); b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); play(); } });
    return b;
  };
  async function load() {
    const my = ++seq;
    if (showFav) { const f = Object.values(favs()).filter((c) => c.kind === "radio"); list.replaceChildren(...(f.length ? f.map(row) : [h("p", { class: "muted" }, "Tap ★ on a station to keep it here.")])); return; }
    list.replaceChildren(h("div", { class: "rs-working" }, h("span", { class: "rs-dots3" }, h("i"), h("i"), h("i")), "Tuning in…"));
    try {
      const r = await api.get(`/api/media/radio?${new URLSearchParams({ q, country, tag })}`, { quiet: true });
      if (my !== seq) return;
      list.replaceChildren(...(r.items.length ? r.items.map(row) : [h("p", { class: "muted" }, "No stations match. Try another search or country.")]));
    } catch (e) { if (my === seq) list.replaceChildren(h("div", { class: "smp-empty" }, icon("wifioff"), h("b", null, "Radio can't be reached right now"), h("p", { class: "muted" }, e.message || "Try again in a moment."))); }
  }
  drawChips(); load();
}

export const _test = { S, srtToVtt, kindOf, fmtTime };
