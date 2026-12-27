// v3.6 Simrah Player: what plays, apart from how it looks. (The first Player is v2.51.)
//
// Two <video> elements for the whole app, which play sound too: one for the person's own files, and one for live TV and radio. They are
// apart because the equaliser takes the sound of an element for good, and a stream from another site would be silent through it.
// It keeps playing when the person moves around Simrah: a small bar carries on, and taps back here.
import { lowData } from "../datameter.js";
import { h, toast } from "../ui.js";
import { BANDS } from "../cut/dsp.js";

export const LS = {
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
export const kindOf = (f) => (/^image\//.test(f.type) || /\.(jpe?g|png|gif|webp|avif|bmp|svg|heic|heif)$/i.test(f.name) ? "image" : /^audio\//.test(f.type) || /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|weba|amr)$/i.test(f.name) ? "audio" : /\.(srt|vtt|lrc)$/i.test(f.name) ? "sub" : /\.m3u8?$/i.test(f.name) ? "list" : "video");
export const flag = (cc) => (/^[A-Z]{2}$/.test(cc || "") ? String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0))) : "");
export const reduced = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };

export const EVEN = { eq: [0, 0, 0, 0, 0], boost: 1, night: false, mono: false };
export const LOOK = { fit: "fit", turn: 0, flip: false, zoom: 1, x: 0, y: 0, br: 1, co: 1, sa: 1 };
/** Everything that is going on. A = own files, L = live. */
export const S = { el: null, els: {}, hls: null, item: null, queue: [], index: -1, shuffle: false, repeat: "off", cues: [], subOn: true, sub: { delay: 0, size: 1, low: 8, box: true, ...LS.get("smp-sub", {}) }, listeners: new Set(), mini: null, ctx: null, analyser: null, node: null, sound: { ...EVEN, ...LS.get("smp-sound", {}) }, look: { ...LOOK }, a: null, b: null, sleep: null };
export const emit = () => S.listeners.forEach((f) => { try { f(); } catch (e) { console.warn("[player]", e); } });

const HEAR = ["play", "pause", "timeupdate", "progress", "durationchange", "ratechange", "volumechange", "waiting", "playing", "loadedmetadata", "ended", "error", "seeked", "seeking", "emptied", "enterpictureinpicture", "leavepictureinpicture"];
function element(kind) {
  if (S.els[kind]) return S.els[kind]; const v = (S.els[kind] = h("video", { class: "smp-video", playsinline: "", "webkit-playsinline": "", preload: "metadata" })); v.playsInline = true;
  for (const ev of HEAR) v.addEventListener(ev, () => v === S.el && emit());
  v.addEventListener("timeupdate", () => { if (v === S.el) savePos(); });
  v.addEventListener("ended", () => { if (v !== S.el) return; if (S.item?.local) LS.set(posKey(S.item), 0); if (S.sleep?.end) { S.sleep = null; return emit(); } if (S.repeat === "one") { v.currentTime = 0; v.play(); } else next(true); });
  v.addEventListener("error", () => { if (v !== S.el || !v.getAttribute("src")) return; if (S.item?.streams && tryNextStream()) return; if (S.item) toast(S.item.live ? "This channel isn't streaming right now. Try another one." : "This file can't be played here. Try another format (MP4, WebM, MP3, M4A)."); });
  return v;
}
/** The element that plays now. */
export const media = () => S.el || (S.el = element("own"));
function use(kind) { const v = element(kind); if (S.el === v) return v; const old = S.el; if (old) { old.pause(); if (old.parentNode) old.replaceWith(v); v.volume = old.volume; v.muted = old.muted; if (old === S.els.air) { old.removeAttribute("src"); old.load(); } } S.el = v; S.onelement?.(v); return v; }

/* where each file stopped */
export const posKey = (it) => `smp-pos:${it.key || it.name}`;
let lastSave = 0;
function savePos() { const v = S.el, it = S.item; if (!it?.local || !v || Date.now() - lastSave < 3000 || !(v.duration > 60)) return; lastSave = Date.now(); LS.set(posKey(it), v.currentTime > v.duration - 8 ? 0 : Math.floor(v.currentTime)); }

/* ---------- streams ---------- */
let hlsLib = null;
const loadHls = () => (hlsLib ||= import("/vendor/hls/hls.light.min.mjs").then((m) => m.default || m.Hls));
export const qualityPref = () => LS.get("smp-quality", lowData() ? "saver" : "auto");
function stopHls() { if (S.hls) { try { S.hls.destroy(); } catch { /* already gone */ } S.hls = null; } }
const isHls = (url) => /\.m3u8(\?|$)/i.test(url) || /\/hls\//i.test(url) || /format=m3u8/i.test(url);
function tryNextStream() { const it = S.item; if (!it?.streams || it.streamAt + 1 >= it.streams.length) return false; it.streamAt++; toast("Trying another link for this channel…"); playItem(it, { at: 0 }); return true; }
export function qualities() {
  if (!S.hls?.levels?.length) return []; const seen = new Set();
  return S.hls.levels.map((l, i) => ({ i, h: l.height || 0, kbps: Math.round((l.bitrate || 0) / 1000) })).filter((l) => { const k = l.h || l.kbps; if (seen.has(k)) return false; seen.add(k); return true; }).sort((a, b) => b.h - a.h || b.kbps - a.kbps);
}
export function applyQuality(pref) {
  LS.set("smp-quality", pref); const hls = S.hls; if (!hls?.levels?.length) return; hls.autoLevelCapping = -1;
  if (pref === "auto") { hls.currentLevel = -1; hls.capLevelToPlayerSize = true; return; }
  hls.capLevelToPlayerSize = false; const levels = hls.levels.map((l, i) => ({ i, h: l.height || 0, b: l.bitrate || 0 }));
  if (pref === "saver") { const low = levels.sort((a, b) => a.b - b.b)[0]; hls.currentLevel = low.i; hls.autoLevelCapping = low.i; return; }
  const want = Number(pref), fit = levels.filter((l) => l.h && l.h <= want).sort((a, b) => b.h - a.h)[0] || levels.sort((a, b) => a.h - b.h)[0]; hls.currentLevel = fit.i;
}
export const nowQuality = () => { const l = S.hls?.levels?.[S.hls.currentLevel]; return l?.height ? `${l.height}p` : ""; };

/** Plays one item: { kind: video|audio, name, url, local, live, streams:[{url,quality}], logo, sub, key, file }. */
export async function playItem(item, { at = null } = {}) {
  stopHls(); const v = use(item.local ? "own" : "air"), other = S.item?.key !== item.key || S.item?.id !== item.id; S.item = { ...item, streamAt: item.streamAt || 0 };
  if (other) { S.a = S.b = null; S.cues = []; S.look = { ...LOOK, fit: S.look.fit, br: S.look.br }; }
  const url = item.streams ? item.streams[S.item.streamAt]?.url : item.url; v.loop = false; if (item.local) v.removeAttribute("crossorigin");
  if (!item.local && isHls(url)) {
    const Hls = await loadHls().catch(() => null);
    if (Hls?.isSupported()) {
      const pref = qualityPref(), hls = (S.hls = new Hls({ enableWorker: false, lowLatencyMode: false, capLevelToPlayerSize: pref === "auto", startLevel: pref === "saver" ? 0 : -1, maxBufferLength: lowData() ? 12 : 30, backBufferLength: 30 }));
      hls.on(Hls.Events.MANIFEST_PARSED, () => { applyQuality(qualityPref()); emit(); }); hls.on(Hls.Events.LEVEL_SWITCHED, emit);
      hls.on(Hls.Events.ERROR, (_e, d) => { if (!d.fatal) return; if (d.type === Hls.ErrorTypes.MEDIA_ERROR) { try { hls.recoverMediaError(); return; } catch { /* fall through */ } } if (!tryNextStream()) toast("This channel isn't streaming right now. Try another one."); });
      hls.loadSource(url); hls.attachMedia(v);
    } else v.src = url; // Safari and iPhone play HLS themselves
  } else v.src = url;
  if (item.local) v.playbackRate = v.defaultPlaybackRate = LS.get("smp-speed", 1); else v.playbackRate = v.defaultPlaybackRate = 1;
  if (item.sub) setSubs(item.sub); const resume = at ?? (item.local ? LS.get(posKey(item), 0) : 0);
  if (resume > 5) v.addEventListener("loadedmetadata", () => { if (v.duration > resume + 5) { v.currentTime = resume; toast(`Carrying on from ${fmtTime(resume)}.`); } }, { once: true });
  setSession(); if (item.local) tune(item.kind === "audio"); try { await v.play(); } catch { /* the person taps play */ }
  emit(); S.onplay?.();
}
export function next(auto = false) {
  if (!S.queue.length) return;
  if (S.shuffle && S.queue.length > 1) { let n; do n = Math.floor(Math.random() * S.queue.length); while (n === S.index); S.index = n; }
  else if (S.index + 1 < S.queue.length) S.index++; else if (S.repeat === "all" || !auto) S.index = 0; else return emit();
  playItem(S.queue[S.index]);
}
export function prev() { const v = S.el; if (v && v.currentTime > 4 && !S.item?.live) { v.currentTime = 0; return; } if (!S.queue.length) return; S.index = (S.index - 1 + S.queue.length) % S.queue.length; playItem(S.queue[S.index]); }
export function stop() { const v = S.el; if (!v) return; savePos(); v.pause(); stopHls(); v.removeAttribute("src"); v.load(); S.item = null; S.sleep = null; S.a = S.b = null; emit(); if ("mediaSession" in navigator) navigator.mediaSession.metadata = null; }
export const seekTo = (t) => { const v = S.el; if (!v || S.item?.live || !Number.isFinite(v.duration)) return; v.currentTime = Math.max(0, Math.min(v.duration - 0.05, t)); emit(); };
export const setSpeed = (r) => { const v = media(); r = Math.round(Math.max(0.25, Math.min(4, r)) * 100) / 100; v.playbackRate = r; v.preservesPitch = LS.get("smp-natural", true); LS.set("smp-speed", r); emit(); return r; };

/* ---------- subtitles: drawn by the Player itself, so that they can be moved, made larger and put in time ---------- */
export async function setSubs(text) { const { readSubs } = await import("../cut/caps.js"); S.cues = readSubs(text); S.subOn = true; S.sub.delay = 0; if (!S.cues.length) toast("No subtitles were found in this file."); emit(); return S.cues.length; }
export const cueNow = (t) => { const s = t - S.sub.delay; return S.subOn ? S.cues.filter((c) => s >= c.at && s < c.at + c.dur).map((c) => c.text).join("\n") : ""; };
export const saveSub = () => { const { delay, ...x } = S.sub; void delay; LS.set("smp-sub", x); emit(); };

/* ---------- the sound: equaliser, louder, evener, one side ---------- */
export const tuned = () => S.sound.boost !== 1 || S.sound.night || S.sound.mono || S.sound.eq.some((g) => g);
/** Puts the sound of the own-files element through the equaliser. Made when it is first needed (or for the moving bars of music). */
export function tune(show = false) {
  if (!S.node && !show && !tuned()) return; const v = element("own");
  try {
    if (!S.node) {
      const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return; const c = (S.ctx = new Ctx({ latencyHint: "playback" })); S.src = c.createMediaElementSource(v); S.node = { eq: BANDS.map(([, f, type]) => { const b = c.createBiquadFilter(); b.type = type === "peak" ? "peaking" : type; b.frequency.value = f; b.Q.value = 0.8; return b; }), comp: c.createDynamicsCompressor(), one: c.createGain(), gain: c.createGain(), end: c.createDynamicsCompressor() };
      S.analyser = c.createAnalyser(); S.analyser.fftSize = 256; S.analyser.smoothingTimeConstant = 0.82; Object.assign(S.node.comp, {}); S.node.comp.threshold.value = -34; S.node.comp.ratio.value = 5; S.node.comp.attack.value = 0.01; S.node.comp.release.value = 0.25; S.node.end.threshold.value = -2; S.node.end.ratio.value = 20; S.node.end.attack.value = 0.002; S.node.end.release.value = 0.1;
    }
    const n = S.node, s = S.sound; for (const x of [S.src, ...n.eq, n.comp, n.one, n.gain, n.end, S.analyser]) x.disconnect(); n.eq.forEach((b, i) => (b.gain.value = s.eq[i] || 0)); n.one.channelCount = s.mono ? 1 : 2; n.one.channelCountMode = s.mono ? "explicit" : "max"; n.gain.gain.value = s.boost * (s.night ? 1.7 : 1);
    const chain = [S.src, ...(s.eq.some((g) => g) ? n.eq : []), ...(s.night ? [n.comp] : []), n.one, n.gain, ...(tuned() ? [n.end] : []), S.analyser, S.ctx.destination]; for (let i = 0; i + 1 < chain.length; i++) chain[i].connect(chain[i + 1]); if (S.ctx.state === "suspended") S.ctx.resume();
  } catch (e) { console.warn("[player] sound", e); S.analyser = null; }
}
export const setSound = (o) => { Object.assign(S.sound, o); LS.set("smp-sound", S.sound); tune(); emit(); };

/* ---------- repeat a part, and the sleep timer ---------- */
let beat = 0; const FADE = 12;
/** Runs only while something needs watching closely. */
export function watch() {
  const need = (S.a != null && S.b != null) || S.sleep; if (!need) { clearInterval(beat); beat = 0; return; } if (beat) return;
  beat = setInterval(() => { const v = S.el; if (!v) return; if (S.a != null && S.b != null && !v.paused && (v.currentTime >= S.b || v.currentTime < S.a - 0.5)) v.currentTime = S.a;
    if (S.sleep?.at) { const left = (S.sleep.at - Date.now()) / 1000; if (left <= 0) { const vol = S.sleep.vol ?? v.volume; S.sleep = null; v.pause(); v.volume = vol; toast("The sleep timer stopped the player."); watch(); emit(); } else if (left < FADE) { S.sleep.vol ??= v.volume; v.volume = Math.max(0, S.sleep.vol * (left / FADE)); } } }, 60);
}
export function setSleep(min) { if (S.sleep?.vol != null) S.el.volume = S.sleep.vol; S.sleep = min === "end" ? { end: true } : min ? { at: Date.now() + min * 60000, min } : null; watch(); emit(); }
export function setPart(a, b) { S.a = a; S.b = b; watch(); emit(); }

/* ---------- moments: places in a file the person marked, with a few words ---------- */
const markKey = (it = S.item) => `smp-marks:${it?.key || it?.name}`;
export const marks = () => (S.item?.local ? LS.get(markKey(), []) : []);
export const setMarks = (L) => { const s = L.sort((a, b) => a.t - b.t).slice(0, 200); if (s.length) LS.set(markKey(), s); else try { localStorage.removeItem(markKey()); } catch { /* private window */ } emit(); };

/* ---------- the phone's own controls, on the lock screen ---------- */
export function setSession() {
  if (!("mediaSession" in navigator) || !S.item) return; const it = S.item;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: it.title || it.name, artist: it.artist || (it.live ? (it.kind === "audio" ? "Live radio, Simrah Player" : "Live TV, Simrah Player") : "Simrah Player"), album: it.album || "", artwork: it.art || it.logo ? [{ src: it.art || it.logo, sizes: "512x512" }] : [{ src: "/brand/portrait-circle-160.png", sizes: "160x160", type: "image/png" }] });
    const ms = navigator.mediaSession, on = (n, f) => { try { ms.setActionHandler(n, f); } catch { /* not on this phone */ } }; on("play", () => S.el.play()); on("pause", () => S.el.pause()); on("previoustrack", S.queue.length > 1 ? prev : null); on("nexttrack", S.queue.length > 1 ? () => next() : null); on("seekbackward", it.live ? null : () => seekTo(S.el.currentTime - 10)); on("seekforward", it.live ? null : () => seekTo(S.el.currentTime + 10)); on("seekto", it.live ? null : (d) => seekTo(d.seekTime)); on("stop", stop);
  } catch { /* older browsers */ }
}
