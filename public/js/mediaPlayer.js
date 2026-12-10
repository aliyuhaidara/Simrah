import { h, icon, toast } from "./ui.js";

/*
 * v1.54 Simrah's own media player, light enough for a cheap phone on a slow line.
 *
 * For a video Simrah keeps on this server (a 240p copy, and an MP3 of its sound) it plays the file itself, with:
 * play and pause, ten seconds back or forward, a seek bar, speed (0.75× to 2×), Watch or Listen (the MP3 uses about
 * a fifth of the data), carrying on where the learner stopped, how much data it has used, and "Save on this phone"
 * so it plays later with no data at all (kept in the browser's storage, removed again with one tap).
 *
 * A video that only YouTube has plays in YouTube's player inside the same frame, driven by the same buttons (the
 * player's own messages, so no YouTube script is loaded). If YouTube doesn't answer, its own controls come back.
 */
const CACHE = "simrah-media";
const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const fmt = (s) => {
  s = Math.max(0, Math.floor(Number(s) || 0));
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = String(s % 60).padStart(2, "0");
  return hh ? `${hh}:${String(mm).padStart(2, "0")}:${ss}` : `${mm}:${ss}`;
};
const mb = (b) => (b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(b >= 10 * 1048576 ? 0 : 1)} MB`);
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private window */ } },
};
const posKey = (id) => `sp-pos:${id}`;

async function fromPhone(url) {
  try {
    if (!("caches" in window)) return null;
    const r = await (await caches.open(CACHE)).match(url);
    return r ? URL.createObjectURL(await r.blob()) : null;
  } catch { return null; }
}
async function keepOnPhone(url, onProgress) {
  const r = await fetch(url, { credentials: "same-origin" });
  if (!r.ok || !r.body) throw new Error("It didn't download. Check the connection and try again.");
  const total = Number(r.headers.get("content-length")) || 0;
  const reader = r.body.getReader();
  const parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    onProgress(got, total);
  }
  const blob = new Blob(parts, { type: r.headers.get("content-type") || "application/octet-stream" });
  await (await caches.open(CACHE)).put(url, new Response(blob, { headers: { "content-type": blob.type, "content-length": String(blob.size) } }));
  return blob.size;
}
async function dropFromPhone(url) { try { await (await caches.open(CACHE)).delete(url); } catch { /* nothing kept */ } }

/**
 * The player for one video: { id, title, thumb, provider, embed, saved: { video, audio, videoMb, audioMb, seconds } }.
 * onWatched is called once, when nine tenths of it have been played.
 */
export function mediaPlayer(v, { onWatched } = {}) {
  const directFile = v.provider === "file" && /^(?:https:\/\/|\/)/.test(v.embed || v.url || "") ? { video: v.embed || v.url, audio: null, videoMb: 0, audioMb: 0, seconds: 0, direct: true } : null;
  // Authorized server copies and direct video files use Simrah's native player. YouTube/Vimeo
  // copies are used only when the school has permission; otherwise their source player's policy applies.
  const saved = v.saved && (v.saved.video || v.saved.audio) ? v.saved : directFile;
  const yt = !saved && v.provider === "youtube";
  const root = h("div", { class: "sp" + (yt ? " sp-yt" : "") });
  const screen = h("div", { class: "sp-screen" });
  const big = h("button", { class: "sp-big", type: "button", "aria-label": "Play" }, icon("play"));
  const playBtn = h("button", { class: "sp-btn", type: "button", "aria-label": "Play" }, icon("play"));
  const back = h("button", { class: "sp-btn", type: "button", "aria-label": "Back 10 seconds" }, h("span", { class: "sp-skip" }, "−10"));
  const fwd = h("button", { class: "sp-btn", type: "button", "aria-label": "Forward 10 seconds" }, h("span", { class: "sp-skip" }, "+10"));
  const seek = h("input", { class: "sp-seek", type: "range", min: 0, max: 1000, value: 0, step: 1, "aria-label": "Position" });
  const time = h("span", { class: "sp-time" }, "0:00");
  const speedBtn = h("button", { class: "sp-btn sp-speed", type: "button", "aria-label": "Speed" }, "1×");
  const fullBtn = h("button", { class: "sp-btn", type: "button", "aria-label": "Full screen" }, icon("expand"));
  const bar = h("div", { class: "sp-bar" }, playBtn, back, time, seek, fwd, speedBtn, fullBtn);
  const info = h("div", { class: "sp-info" });
  root.append(screen, bar, info);

  let speed = Number(store.get("sp-speed")) || 1;
  if (!SPEEDS.includes(speed)) speed = 1;
  let watchedSent = false, dragging = false, started = false;
  const resumeAt = Number(store.get(posKey(v.id))) || 0;
  const done = (t, d) => {
    if (!watchedSent && d && t / d >= 0.9) { watchedSent = true; onWatched?.(); }
    if (d && t > 5) store.set(posKey(v.id), t > d - 20 ? null : String(Math.floor(t)));
  };
  const draw = (t, d, playing) => {
    if (!dragging) seek.value = d ? String(Math.round((t / d) * 1000)) : "0";
    time.textContent = `${fmt(t)} / ${d ? fmt(d) : "…"}`;
    playBtn.replaceChildren(icon(playing ? "pause" : "play"));
    playBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
    big.hidden = playing || (yt && !started);
    root.classList.toggle("playing", !!playing);
  };
  fullBtn.addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else (root.requestFullscreen || root.webkitRequestFullscreen)?.call(root)?.catch?.(() => {});
  });
  document.addEventListener("fullscreenchange", () => fullBtn.replaceChildren(icon(document.fullscreenElement === root ? "shrink" : "expand")));

  if (yt) {
    youtube();
    return root;
  }
  if (!saved) {
    // Vimeo or a link to a file elsewhere: its own player, inside the frame.
    screen.append(v.provider === "file" ? h("video", { src: v.embed, controls: true, playsinline: true, preload: "metadata" })
      : h("iframe", { src: v.embed, title: v.title, allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", allowfullscreen: true, referrerpolicy: "strict-origin-when-cross-origin", loading: "lazy" }));
    bar.remove();
    return root;
  }
  ownFiles();
  return root;

  /* ---------- Simrah's own copies ---------- */
  function ownFiles() {
    const has = { video: !!saved.video, audio: !!saved.audio };
    let mode = store.get("sp-mode") === "audio" && has.audio ? "audio" : has.video ? "video" : "audio";
    let el = null, local = null, used = 0, fetchedSecs = 0;
    const size = () => (Number(mode === "video" ? saved.videoMb : saved.audioMb) || 0) * 1048576;
    const urlOf = () => (mode === "video" ? saved.video : saved.audio);
    const dataLine = h("small", { class: "sp-data" });
    const keepBtn = h("button", { class: "btn ghost small", type: "button" });
    const modes = h("div", { class: "seg sp-modes", role: "tablist" });
    const drawData = () => {
      dataLine.replaceChildren(icon(local ? "check" : "wifi"), " ", local ? "Saved on this phone: no data used" : `Data used: about ${mb(used)}${size() ? ` of ${mb(size())}` : ""}`);
    };
    const drawKeep = async () => {
      const there = await fromPhone(urlOf());
      if (there) URL.revokeObjectURL(there);
      keepBtn.replaceChildren(icon(there ? "trash" : "download"), there ? "Remove from this phone" : `Save on this phone${size() ? ` (${mb(size())})` : ""}`);
      keepBtn.onclick = async () => {
        if (there) { await dropFromPhone(urlOf()); toast("Removed from this phone."); return drawKeep(); }
        if (!("caches" in window)) return toast("This browser can't keep files. Use the app, or Chrome.");
        keepBtn.disabled = true;
        try {
          await keepOnPhone(urlOf(), (got, total) => { keepBtn.textContent = `Saving… ${total ? Math.round((got / total) * 100) : Math.round(got / 1048576)}${total ? "%" : " MB"}`; });
          toast("Saved. It now plays with no data, even offline.");
        } catch (e) { toast(e.message || "It couldn't be saved. Is the phone's storage full?"); }
        keepBtn.disabled = false;
        drawKeep();
      };
    };
    const drawModes = () => modes.replaceChildren(...[["video", "play", "Watch", saved.videoMb], ["audio", "speaker", "Listen", saved.audioMb]].filter(([m]) => has[m]).map(([m, ic, label, n]) =>
      h("button", { type: "button", role: "tab", class: mode === m ? "on" : "", "aria-selected": String(mode === m), onclick: () => { if (mode !== m) load(m, true); } },
        icon(ic), ` ${label} `, h("small", null, m === "video" ? `240p · ${n} MB` : `MP3 · ${n} MB`))));
    async function load(m, keepPlaying = false) {
      const t = el ? el.currentTime : resumeAt, wasPlaying = el && !el.paused;
      if (el) { el.pause(); el.removeAttribute("src"); el.load(); }
      if (local) URL.revokeObjectURL(local);
      mode = m; store.set("sp-mode", m);
      used = 0; fetchedSecs = 0;
      local = await fromPhone(urlOf());
      el = m === "video"
        ? h("video", { playsinline: true, preload: "metadata", poster: v.thumb || undefined })
        : h("audio", { preload: "metadata" });
      el.src = local || urlOf();
      el.playbackRate = speed;
      screen.replaceChildren(m === "audio" ? h("div", { class: "sp-art" }, v.thumb ? h("img", { src: v.thumb, alt: "", referrerpolicy: "no-referrer" }) : null, h("span", null, icon("speaker"), " Listening: sound only")) : null, el, big);
      root.classList.toggle("sp-audio", m === "audio");
      fullBtn.hidden = m === "audio";
      el.addEventListener("loadedmetadata", () => { if (t > 0 && t < el.duration - 5) el.currentTime = t; draw(el.currentTime, el.duration, false); }, { once: true });
      const measure = () => {
        if (local || !el.duration) return;
        let s = 0;
        for (let i = 0; i < el.buffered.length; i++) s += el.buffered.end(i) - el.buffered.start(i);
        fetchedSecs = Math.max(fetchedSecs, s);
        used = Math.min(size(), (fetchedSecs / el.duration) * size());
        drawData();
      };
      el.addEventListener("timeupdate", () => { draw(el.currentTime, el.duration, !el.paused); done(el.currentTime, el.duration); measure(); });
      el.addEventListener("play", () => draw(el.currentTime, el.duration, true));
      el.addEventListener("pause", () => draw(el.currentTime, el.duration, false));
      el.addEventListener("ended", () => { draw(el.duration, el.duration, false); done(el.duration, el.duration); });
      el.addEventListener("progress", measure);
      el.addEventListener("error", () => { if (!local) toast("It didn't play. Check the connection, or save it on this phone when you have a good signal."); });
      el.addEventListener("click", toggle);
      drawModes(); drawData(); drawKeep();
      if (keepPlaying && wasPlaying) el.play().catch(() => {});
    }
    const toggle = () => (el.paused ? el.play().catch(() => toast("Tap play again.")) : el.pause());
    big.addEventListener("click", toggle);
    playBtn.addEventListener("click", toggle);
    back.addEventListener("click", () => { el.currentTime = Math.max(0, el.currentTime - 10); });
    fwd.addEventListener("click", () => { el.currentTime = Math.min(el.duration || 0, el.currentTime + 10); });
    seek.addEventListener("input", () => { dragging = true; if (el.duration) time.textContent = `${fmt((seek.value / 1000) * el.duration)} / ${fmt(el.duration)}`; });
    seek.addEventListener("change", () => { dragging = false; if (el.duration) el.currentTime = (seek.value / 1000) * el.duration; });
    speedBtn.textContent = `${speed}×`;
    speedBtn.addEventListener("click", () => { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; el.playbackRate = speed; speedBtn.textContent = `${speed}×`; store.set("sp-speed", String(speed)); });
    info.append(modes, h("div", { class: "sp-info-row" }, dataLine, keepBtn));
    if (resumeAt > 5) info.prepend(h("small", { class: "sp-resume" }, icon("history"), ` Carrying on from ${fmt(resumeAt)}`));
    load(mode);
  }

  /* ---------- YouTube, in the same frame ---------- */
  function youtube() {
    const origin = location.origin;
    const src = `${v.embed}${v.embed.includes("?") ? "&" : "?"}enablejsapi=1&controls=0&disablekb=1&iv_load_policy=3&origin=${encodeURIComponent(origin)}${resumeAt > 5 ? `&start=${Math.floor(resumeAt)}` : ""}`;
    const frame = h("iframe", { src, title: v.title, allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", allowfullscreen: true, referrerpolicy: "strict-origin-when-cross-origin" });
    // Phones only let YouTube start from a tap inside its own frame, so the first tap goes to YouTube; after that,
    // taps on the picture go to Simrah's buttons.
    const shield = h("div", { class: "sp-shield", hidden: true });
    screen.append(frame, shield, big);
    let t = resumeAt, d = 0, playing = false, heard = false;
    const send = (func, args = []) => frame.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args, id: 1, channel: "widget" }), "*");
    const onMsg = (e) => {
      if (e.source !== frame.contentWindow || !/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin)) return;
      let m;
      try { m = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
      if (!m?.event) return;
      if (!heard) { heard = true; send("setPlaybackQuality", ["small"]); send("setPlaybackRate", [speed]); }
      const i = m.info || {};
      if (typeof i.currentTime === "number") t = i.currentTime;
      if (typeof i.duration === "number" && i.duration) d = i.duration;
      if (typeof i.playerState === "number") playing = i.playerState === 1 || i.playerState === 3;
      if (m.event === "onStateChange" && typeof i === "number") playing = i === 1 || i === 3;
      if (playing && !started) { started = true; shield.hidden = false; }
      draw(t, d, playing);
      done(t, d);
    };
    window.addEventListener("message", onMsg);
    const listen = setInterval(() => {
      if (!root.isConnected) { clearInterval(listen); window.removeEventListener("message", onMsg); return; }
      if (!heard) frame.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), "*");
    }, 500);
    frame.addEventListener("load", () => setTimeout(() => {
      if (heard) return;
      // YouTube didn't answer (a blocked script, an old phone): give it back its own controls.
      clearInterval(listen);
      frame.src = src.replace("controls=0", "controls=1");
      shield.remove(); big.remove(); bar.remove();
    }, 6000));
    const toggle = () => { send(playing ? "pauseVideo" : "playVideo"); playing = !playing; draw(t, d, playing); };
    big.addEventListener("click", toggle);
    shield.addEventListener("click", toggle);
    playBtn.addEventListener("click", toggle);
    back.addEventListener("click", () => send("seekTo", [Math.max(0, t - 10), true]));
    fwd.addEventListener("click", () => send("seekTo", [t + 10, true]));
    seek.addEventListener("input", () => { dragging = true; });
    seek.addEventListener("change", () => { dragging = false; if (d) send("seekTo", [(seek.value / 1000) * d, true]); });
    speedBtn.textContent = `${speed}×`;
    speedBtn.addEventListener("click", () => { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; send("setPlaybackRate", [speed]); speedBtn.textContent = `${speed}×`; store.set("sp-speed", String(speed)); });
    info.append(h("small", { class: "sp-data" }, icon("wifi"), " Plays from YouTube. For the least data, choose 144p or 240p in YouTube's settings when it offers them."));
    if (resumeAt > 5) info.prepend(h("small", { class: "sp-resume" }, icon("history"), ` Carrying on from ${fmt(resumeAt)}`));
    draw(resumeAt, 0, false);
  }
}
