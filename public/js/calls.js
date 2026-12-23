// v2.86 Voice and video calls in Messages (the screen side). The server only rings the other side and passes the
// connection details; sound and picture go straight between the two devices (WebRTC). One call screen sits on top of
// the whole app, so moving between pages doesn't drop the call.
import { api } from "./api.js";
import { h, icon, toast } from "./ui.js";
import { FILTERS, makeFx } from "./callFx.js";
import { makeRoute, NO_ROUTE, onPhone, ROUTE_WORDS } from "./audioRoute.js";

let cfg = null, es = null, cur = null;
const rang = new Set();

const css = () => { if (!document.getElementById("apps-style")) document.head.append(h("link", { id: "apps-style", rel: "stylesheet", href: "/css/apps.css?v=2.95.0" })); };
/** A profile picture (or the first letter of the name when there isn't one). */
const pic = (url, name) => (url ? h("img", { src: url, alt: "", onerror: (e) => e.target.replaceWith((name || "?").slice(0, 1).toUpperCase()) }) : (name || "?").slice(0, 1).toUpperCase());
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const callsOn = () => !!cfg?.on && typeof RTCPeerConnection === "function" && !!navigator.mediaDevices?.getUserMedia;

let loading = null;
/** Loads the call settings once (whether calls are on, and the servers to connect through). */
export async function callsReady() {
  if (!cfg) { loading = loading || api.get("/api/calls/config", { quiet: true, noOffline: true }).then((r) => { cfg = r; }).catch(() => { loading = null; }); await loading; }
  return callsOn();
}
/** Opens the live call channel once the person is signed in (does nothing when calls are off). */
export async function initCalls() {
  if (es || typeof EventSource !== "function") return;
  unlockAudio();
  await callsReady();
  if (!cfg?.on || es) return;
  // v2.90.4 Every call event arrives numbered, over the live stream and (as a back-up that works through any proxy) by asking
  // the server every couple of seconds; repeats are ignored. The ask runs fast during a call or while ringing, slowly when
  // the live stream hasn't shown a heartbeat lately, and not at all while the stream is healthy and nothing is going on.
  const handlers = {
    ring: incoming,
    answered: async (d) => {
      if (!cur || cur.id !== d.id) return;
      cur.peerName = d.by?.name || cur.peerName;
      try { await cur.pc.setRemoteDescription(d.answer); } catch (err) { console.warn("answer", err); return fail(); }
      cur.haveRemote = true; for (const c of cur.pending.splice(0)) cur.pc.addIceCandidate(c).catch(() => {});
      status("Connecting…"); tone(null); armConnect();
    },
    ice: (d) => {
      if (!cur || cur.id !== d.id) return;
      if (cur.haveRemote) cur.pc.addIceCandidate(d.candidate).catch(() => {}); else cur.pending.push(d.candidate);
    },
    media: (d) => { if (cur?.id === d.id) peerMedia(d); }, // v2.95 the other person's camera or screen went on or off
    taken: (d) => { if (ringing?.id === d.id) closeRing(); },
    ended: (d) => {
      if (ringing?.id === d.id) closeRing(d.outcome === "missed" ? "Missed call" : null);
      if (cur?.id === d.id) teardown(d.outcome === "declined" ? `${cur.peerName} declined` : d.outcome === "missed" ? "No answer" : d.outcome === "failed" ? "The call couldn't connect" : "Call ended");
    },
  };
  let lastSeq = 0, beat = 0;
  const dispatch = (ev, data, n) => {
    if (n) { if (n <= lastSeq) return; lastSeq = n; }
    try { handlers[ev]?.(data); } catch (err) { console.warn("call event", ev, err); }
  };
  es = new EventSource("/api/calls/events");
  for (const ev of Object.keys(handlers)) es.addEventListener(ev, (e) => { try { dispatch(ev, JSON.parse(e.data), Number(e.lastEventId) || 0); } catch (err) { console.warn("call event", ev, err); } });
  es.addEventListener("msg", (e) => { try { window.dispatchEvent(new CustomEvent("simrah-msg", { detail: JSON.parse(e.data) })); } catch { /* not for us */ } }); // v2.94 Simchat hears of a new message at once
  es.addEventListener("hb", () => { beat = Date.now(); });
  let asking = false, lastAsk = 0;
  const ask = async () => {
    if (asking) return; asking = true; lastAsk = Date.now();
    try {
      const r = await api.get(`/api/calls/poll?after=${lastSeq}`, { quiet: true, noOffline: true });
      if (!lastSeq && r.seq) lastSeq = r.seq; // first time: skip history, only the calls ringing now come back
      for (const x of r.events || []) dispatch(x.event, x.data, x.seq);
    } catch { /* offline for a moment */ } finally { asking = false; }
  };
  setInterval(() => {
    if (document.hidden && !cur && !ringing) return;
    const busyNow = !!cur || !!ringing, live = Date.now() - beat < 35_000;
    const every = busyNow ? 1500 : live ? 0 : 4000;
    if (every && Date.now() - lastAsk >= every - 100) ask();
  }, 500);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) ask(); }); // coming back to the app: catch up at once
  ask();
  window.addEventListener("pagehide", () => { if (cur?.id) navigator.sendBeacon?.(`/api/calls/${cur.id}/end`, new Blob([JSON.stringify({ secs: talked() })], { type: "application/json" })); });
}

/* ---- ringing (both sides) ---- */
// v2.89 A real ring: a four-note ringtone, loud enough to hear, with the phone vibrating. A browser keeps its audio shut
// until the person has touched the page once, so the first touch anywhere "unlocks" it (that was why calls came in silent).
let ac = null, toneTimer = null;
function audioCtx() {
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  if (ac.state === "suspended") ac.resume().catch(() => {});
  return ac;
}
export function unlockAudio() {
  const go = () => { audioCtx(); for (const ev of ["pointerdown", "touchstart", "keydown", "click"]) window.removeEventListener(ev, go, true); };
  for (const ev of ["pointerdown", "touchstart", "keydown", "click"]) window.addEventListener(ev, go, { capture: true, passive: true });
}
const RING = [[784, 0], [659, 0.2], [784, 0.4], [659, 0.6], [880, 0.95], [784, 1.15]];
function tone(kind) {
  clearInterval(toneTimer); toneTimer = null;
  if (!kind) return;
  const play = () => {
    const c = audioCtx(); if (!c) return;
    const t0 = c.currentTime + 0.02;
    const notes = kind === "in" ? RING : [[440, 0], [440, 0.45]];
    for (const [f, at] of notes) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = kind === "in" ? "triangle" : "sine"; o.frequency.value = f; g.gain.value = 0.0001;
      o.connect(g).connect(c.destination);
      const peak = kind === "in" ? 0.55 : 0.25, len = kind === "in" ? 0.17 : 0.35;
      g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(peak, t0 + at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
      o.start(t0 + at); o.stop(t0 + at + len + 0.05);
    }
    if (kind === "in" && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.([500, 250, 500, 250, 500]);
  };
  play(); toneTimer = setInterval(play, kind === "in" ? 2600 : 3200);
}

let ringing = null;
function incoming(d) {
  if (rang.has(d.id) || cur) return; rang.add(d.id);
  ringing = d; css();
  const el = h("div", { class: "call-ring", role: "alertdialog", "aria-label": "Incoming call" },
    h("div", { class: "call-ring-av" }, pic(d.from?.avatar, d.from?.name)),
    h("span", { class: "grow" }, h("b", null, d.from?.name || "Someone"), h("small", null, `${d.media === "video" ? "Video" : "Voice"} call${d.team ? " · Simrah team" : ""}`)),
    h("button", { class: "call-btn end", type: "button", "aria-label": "Decline", title: "Decline", onclick: async () => { closeRing(); api.post(`/api/calls/${d.id}/decline`, {}, { quiet: true }).catch(() => {}); } }, icon("hangup")),
    h("button", { class: "call-btn ok", type: "button", "aria-label": "Answer", title: "Answer", onclick: () => { closeRing(); answer(d); } }, icon(d.media === "video" ? "videocam" : "call")));
  ringing.el = el; document.body.append(el); tone("in");
}
function closeRing(note) { tone(null); navigator.vibrate?.(0); ringing?.el?.remove(); ringing = null; if (note) toast(note); }

/* ---- the call itself ---- */
const talked = () => (cur?.startedAt ? Math.round((Date.now() - cur.startedAt) / 1000) : 0);
function status(s) { if (cur?.st) cur.st.textContent = s; }

async function media(kind, facing = "user") {
  return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }, video: kind === "video" ? { facingMode: facing, width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 15 } } : false });
}
function deny(e) {
  return e?.name === "NotAllowedError" ? "Simrah needs your microphone (and camera for video). Allow it in your browser's site settings, then try again."
    : e?.name === "NotFoundError" ? "No microphone or camera was found on this device." : e?.message || "The call couldn't start.";
}

/* ---- v2.89 very little data: a small picture at a low frame rate and bit rate, speech-only audio (Opus, about 16 kbit/s,
   silence not sent). A voice call is roughly 0.15 MB a minute and a video call about 0.9 MB a minute; "Standard quality" lifts it. ---- */
const LOW = { audio: 16000, video: 110000, fps: 12, scale: 1.5 }, STD = { audio: 32000, video: 400000, fps: 20, scale: 1 };
async function tune() {
  if (!cur?.pc) return;
  const q = cur.lowData === false ? STD : LOW;
  for (const sd of cur.pc.getSenders()) {
    if (!sd.track) continue;
    try {
      const pr = sd.getParameters(); if (!pr.encodings?.length) pr.encodings = [{}];
      if (sd.track.kind === "audio") pr.encodings[0].maxBitrate = q.audio;
      else { Object.assign(pr.encodings[0], { maxBitrate: q.video, maxFramerate: q.fps, scaleResolutionDownBy: q.scale }); pr.degradationPreference = "maintain-framerate"; }
      await sd.setParameters(pr);
    } catch { /* this browser doesn't allow it: the capture size above still keeps it small */ }
  }
}
/** Asks the other side to send speech-quality Opus (no stereo, discontinuous transmission, about 20 kbit/s at most). */
const lean = (sdp) => String(sdp || "").replace(/a=fmtp:(\d+) ([^\r\n]*useinbandfec[^\r\n]*)/g, (m, pt, rest) => (/maxaveragebitrate/.test(rest) ? m : `a=fmtp:${pt} ${rest.replace(/;+$/, "")};maxaveragebitrate=20000;stereo=0;usedtx=1`));
async function meter() {
  if (!cur?.pc || !cur.dataEl) return;
  try { const r = await cur.pc.getStats(); let b = 0; r.forEach((x) => { if ((x.type === "outbound-rtp" || x.type === "inbound-rtp") && !x.isRemote) b += (x.bytesSent || 0) + (x.bytesReceived || 0); }); cur.dataEl.textContent = `≈ ${(b / 1048576).toFixed(2)} MB used`; } catch { /* not offered */ }
}
function attachLocal() {
  cur.fx = cur.local.getVideoTracks().length ? makeFx(cur.local) : null; // the camera drawn through the filter picture
  cur.lv.srcObject = cur.fx ? cur.fx.stream : cur.local;
  cur.fxBtn.hidden = !cur.fx;
}
function addTracks(offering = false) {
  for (const t of cur.local.getAudioTracks()) cur.pc.addTrack(t, cur.local);
  if (cur.fx) cur.pc.addTrack(cur.fx.track, cur.fx.stream); else for (const t of cur.local.getVideoTracks()) cur.pc.addTrack(t, cur.local);
  // v2.90.4 a voice call also holds a (silent) video line, so either person can turn on a camera or share their screen
  // without renegotiating. Only the caller adds it; the other side uses the same line (v2.95: it used to add a spare, dead one).
  if (offering && !cur.local.getVideoTracks().length) { try { cur.pc.addTransceiver("video", { direction: "sendrecv" }); } catch { /* old browser: no screen sharing */ } }
  tune();
}
/** The one video line both phones agreed on. */
const videoLine = () => cur?.pc?.getTransceivers().find((t) => t.mid !== null && t.receiver?.track?.kind === "video");
const videoSender = () => videoLine()?.sender;

/* ---- v2.95 voice ⇄ video: either person can turn their camera on or off at any time, in any call ---- */
const tellMedia = () => { if (cur?.id) api.post(`/api/calls/${cur.id}/media`, { video: !!cur.myCam, share: !!cur.sharing }, { quiet: true }).catch(() => {}); };
function layout() {
  if (!cur) return; const c = cur, video = !!(c.myCam || c.peerCam), was = c.ui.classList.contains("video");
  c.ui.classList.toggle("video", video); c.ui.classList.toggle("audio", !video); c.ui.classList.toggle("mycam", !!c.myCam); c.ui.classList.toggle("peercam", !!c.peerCam); c.ui.classList.toggle("rshare", !!c.peerShare);
  c.ui.setAttribute("aria-label", `${video ? "Video" : "Voice"} call with ${c.peerName}`);
  c.camBtn.classList.toggle("off", video && !c.myCam); c.camBtn.replaceChildren(icon(c.myCam ? "videocam" : "videooff")); c.camBtn.setAttribute("aria-label", c.myCam ? "Turn camera off" : c.peerCam ? "Turn camera on" : "Switch to video"); c.camBtn.title = c.camBtn.getAttribute("aria-label");
  c.fxBtn.hidden = !c.fx; if (!c.fx) c.tray.hidden = true; if (c.flip) c.flip.hidden = !c.myCam; c.lv.hidden = !c.myCam;
  if (video !== was && !c.spoke) setSpeaker(video, { auto: true }); // video is held away from the face: loudspeaker; voice goes back to the ear
}
async function setCam(on) {
  const c = cur; if (!c?.local || c.camBusy) return; c.camBusy = true;
  try {
    const sender = videoSender();
    if (on) {
      if (!sender) return toast("The other phone needs the newest Simrah for video. Start a video call instead.");
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: c.facing, width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 15 } } });
      if (cur !== c) return s.getTracks().forEach((t) => t.stop());
      c.local.addTrack(s.getVideoTracks()[0]); attachLocal(); c.lv.classList.toggle("back", c.facing === "environment"); c.lv.play?.().catch(() => {});
      const tr = videoLine(); if (tr.direction !== "sendrecv") tr.direction = "sendrecv";
      if (!c.sharing) await sender.replaceTrack(c.fx ? c.fx.track : c.local.getVideoTracks()[0]);
      c.myCam = true; tune();
    } else {
      if (!c.sharing) await sender?.replaceTrack(null);
      try { c.fx?.stop(); } catch { /* gone */ } c.fx = null;
      for (const t of c.local.getVideoTracks()) { t.stop(); c.local.removeTrack(t); } // the camera light goes off too
      c.myCam = false;
    }
    c.ask?.remove(); layout(); tellMedia();
  } catch (e) { toast(deny(e)); } finally { c.camBusy = false; }
}
function peerMedia({ video, share }) {
  const c = cur, turnedOn = video && !c.peerCam; c.peerCam = !!video; c.peerShare = !!share; layout(); c.rv.play?.().catch(() => {});
  if (!turnedOn || c.myCam) { if (!video) c.ask?.remove(); return; }
  c.ask?.remove(); // like a request to switch: their picture is shown, yours stays off until you say so
  c.ask = h("div", { class: "call-ask", role: "alertdialog", "aria-label": `${c.peerName} switched to video` }, h("b", null, `${c.peerName} switched to video`), h("div", null, h("button", { type: "button", class: "call-chip", onclick: () => c.ask.remove() }, "Stay on voice"), h("button", { type: "button", class: "call-chip on", onclick: () => setCam(true) }, "Turn on my camera")));
  c.ui.classList.remove("mini"); c.ui.append(c.ask);
}
async function shareScreen(btn) {
  if (!cur?.pc) return;
  if (cur.sharing) return stopShare(btn);
  try {
    const ds = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 8, max: 12 }, width: { max: 1280 } }, audio: false });
    const t = ds.getVideoTracks()[0], sender = videoSender();
    if (!sender) { t.stop(); return toast("This browser can't share its screen in a call."); }
    t.contentHint = "detail"; await sender.replaceTrack(t);
    const tr = cur.pc.getTransceivers().find((x) => x.sender === sender); if (tr && tr.direction !== "sendrecv") tr.direction = "sendrecv";
    cur.sharing = { track: t, sender, stream: ds }; btn.classList.add("off"); btn.setAttribute("aria-pressed", "true"); tellMedia(); toast("You're sharing your screen");
    t.onended = () => stopShare(btn);
  } catch (e) { if (e?.name !== "NotAllowedError") toast("Couldn't share the screen."); }
}
async function stopShare(btn) {
  const sh = cur?.sharing; if (!sh) return; cur.sharing = null;
  try { sh.track.stop(); await sh.sender.replaceTrack(cur.fx ? cur.fx.track : cur.local?.getVideoTracks()[0] || null); } catch { /* the call may be over */ }
  btn?.classList.remove("off"); btn?.setAttribute("aria-pressed", "false"); tellMedia();
}

function makePc(ice) {
  const pc = new RTCPeerConnection({ iceServers: ice?.length ? ice : cfg?.ice || [] });
  // v2.95 every track goes into one picture-and-sound stream: a camera or screen that arrives later in a voice call has no
  // stream of its own, and used to be dropped
  pc.ontrack = (e) => { if (!cur) return; const got = (cur.remote ||= new MediaStream()); if (!got.getTracks().includes(e.track)) got.addTrack(e.track);
    if (e.track.kind === "video") cur.rv.srcObject = got; else cur.ra.srcObject = new MediaStream([e.track]);
    cur.rv.play?.().catch(() => {}); cur.ra.play?.().catch(() => {}); };
  pc.onicecandidate = (e) => { if (!e.candidate || !cur) return; const c = e.candidate.toJSON(); if (cur.id) api.post(`/api/calls/${cur.id}/ice`, { candidate: c }, { quiet: true }).catch(() => {}); else cur.outbox.push(c); };
  pc.onconnectionstatechange = () => {
    if (!cur || cur.pc !== pc) return;
    const s = pc.connectionState;
    if (s === "connected" && !cur.startedAt) { cur.startedAt = Date.now(); cur.ui.classList.add("live"); tick(); tune(); }
    if (s === "disconnected") status("Reconnecting…");
    if (s === "connected" && cur.startedAt) tick();
    if (s === "failed") fail();
  };
  return pc;
}
function fail() {
  if (!cur) return;
  const id = cur.id;
  if (id) api.post(`/api/calls/${id}/end`, { failed: true }, { quiet: true }).catch(() => {});
  teardown(cfg?.relay ? "The call couldn't connect. Check your connection and try again." : "The call couldn't connect on this network. Try Wi-Fi, or ask the administrator to add a relay (TURN) server.");
}

function screen({ name, kind, avatar }) {
  css();
  const rv = h("video", { class: "call-remote", autoplay: true, playsinline: true, muted: true });
  rv.muted = true; // the other person's sound plays from the audio element below, so it is not played twice
  const ra = h("audio", { autoplay: true });
  const lv = h("video", { class: "call-local", autoplay: true, playsinline: true, muted: true });
  lv.muted = true;
  const st = h("small", { class: "call-st" }, "Starting…");
  const btn = (ic, label, fn, cls = "") => h("button", { class: `call-btn ${cls}`, type: "button", "aria-label": label, title: label, onclick: fn }, icon(ic));
  const mute = btn("mic", "Mute", () => { const t = cur?.local?.getAudioTracks()[0]; if (!t) return; t.enabled = !t.enabled; mute.classList.toggle("off", !t.enabled); mute.replaceChildren(icon(t.enabled ? "mic" : "micoff")); mute.setAttribute("aria-label", t.enabled ? "Mute" : "Unmute"); });
  const cam = btn(kind === "video" ? "videocam" : "videooff", kind === "video" ? "Turn camera off" : "Switch to video", () => setCam(!cur?.myCam));
  // v2.95 a voice call is heard at the ear, a video call on the loudspeaker (src: audioRoute.js); the button switches
  const spk = btn("speaker", "Loudspeaker", () => { if (cur) { cur.spoke = true; setSpeaker(!cur.speaker); } }); spk.hidden = !onPhone();
  const share = navigator.mediaDevices?.getDisplayMedia && !matchMedia("(pointer: coarse)").matches ? btn("share", "Share screen", () => shareScreen(share)) : null;
  const flip = onPhone() ? btn("flipcam", "Switch camera", flipCam) : null;
  // v2.89 filters (video) and the data saver chip
  const dataEl = h("small", { class: "call-data" }, "");
  const lowBtn = h("button", { class: "call-chip on", type: "button", "aria-pressed": "true", onclick: () => { if (!cur) return; cur.lowData = cur.lowData === false; lowBtn.classList.toggle("on", cur.lowData !== false); lowBtn.setAttribute("aria-pressed", String(cur.lowData !== false)); lowBtn.textContent = cur.lowData === false ? "Standard quality" : "Low data"; tune(); } }, "Low data");
  const tray = h("div", { class: "call-fx", hidden: true, role: "listbox", "aria-label": "Video filters" }, FILTERS.map((f) => h("button", { type: "button", role: "option", class: `call-fx-chip${f.id === "none" ? " on" : ""}`, "aria-label": f.name, onclick: (e) => { cur?.fx?.setFilter(f.id); tray.querySelectorAll(".call-fx-chip").forEach((x) => x.classList.toggle("on", x === e.currentTarget)); } }, h("span", null, f.e), h("small", null, f.name))));
  const fxBtn = btn("sparkle", "Filters", () => { tray.hidden = !tray.hidden; fxBtn.classList.toggle("off", !tray.hidden); }); fxBtn.hidden = kind !== "video"; if (flip) flip.hidden = kind !== "video"; lv.hidden = kind !== "video";
  // v2.89.4 minimize: the call shrinks to a small card (a pill for voice, a picture-in-picture card for video) you can
  // tap to open again, so you can read messages or use Simrah while you talk.
  const mini = h("button", { class: "call-min", type: "button", "aria-label": "Minimize the call", title: "Minimize", onclick: (e) => { e.stopPropagation(); ui.classList.add("mini"); mini.setAttribute("aria-label", "Open the call"); } }, icon("down"));
  const ui = h("div", { class: `call-ui ${kind}${kind === "video" ? " mycam peercam" : ""}`, role: "dialog", "aria-label": `${kind === "video" ? "Video" : "Voice"} call with ${name}`,
    onclick: (e) => { if (ui.classList.contains("mini") && !e.target.closest(".call-btn")) { ui.classList.remove("mini"); mini.setAttribute("aria-label", "Minimize the call"); } } },
    rv, ra, lv, mini,
    h("div", { class: "call-top" }, h("div", { class: "call-av" }, pic(avatar, name)), h("b", { class: "call-name" }, name), st, h("div", { class: "call-meta" }, lowBtn, dataEl)),
    tray,
    h("div", { class: "call-bar" }, mute, spk, cam, share, fxBtn, flip, btn("hangup", "End call", hangUp, "end")));
  document.body.append(ui);
  return { ui, rv, ra, lv, st, dataEl, fxBtn, spk, camBtn: cam, flip, tray, myCam: kind === "video", peerCam: kind === "video", speaker: kind === "video" };
}

/** Puts a new microphone track (another route of the phone) into the call. */
async function useMic(t) { const c = cur; if (!c?.local) return t.stop(); for (const o of c.local.getAudioTracks()) { o.stop(); c.local.removeTrack(o); } c.local.addTrack(t); await c.pc?.getTransceivers().find((x) => x.receiver?.track?.kind === "audio")?.sender.replaceTrack(t).catch(() => {}); tune(); }
async function setSpeaker(on, { auto = false } = {}) {
  const c = cur; if (!c || !onPhone()) return;
  c.route ||= makeRoute({ mic: () => c.local?.getAudioTracks()[0], useMic, players: () => [c.ra] });
  c.speaker = on; const got = await c.route.set(on, { auto }); if (cur !== c) return;
  if (got) c.speaker = got === "speaker"; else if (!auto) c.speaker = on;
  c.ra.volume = got || c.speaker ? 1 : 0.5; // a browser that keeps its own choice: at least quieter
  c.spk.classList.toggle("off", c.speaker); c.spk.setAttribute("aria-pressed", String(c.speaker)); c.spk.setAttribute("aria-label", c.speaker ? "Loudspeaker on" : "Loudspeaker off");
  if (!auto) toast(got ? ROUTE_WORDS[got] : NO_ROUTE);
}

async function flipCam() {
  if (!cur?.local) return;
  cur.facing = cur.facing === "user" ? "environment" : "user";
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: cur.facing, width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 15 } } });
    const t = s.getVideoTracks()[0], old = cur.local.getVideoTracks()[0];
    if (cur.fx) cur.fx.setSource(t); else if (!cur.sharing) await videoSender()?.replaceTrack(t);
    if (old) { cur.local.removeTrack(old); old.stop(); }
    cur.local.addTrack(t); cur.lv.srcObject = cur.fx ? cur.fx.stream : cur.local;
    cur.lv.classList.toggle("back", cur.facing === "environment");
  } catch { toast("This device has only one camera."); cur.facing = "user"; }
}

/** v2.90.4 A call that is answered but never carries sound (blocked network) is ended with an honest message after 30 seconds. */
function armConnect() {
  const c = cur; if (!c || c.connectTimer) return;
  c.connectTimer = setTimeout(() => { if (cur === c && !c.startedAt) fail(); }, 30_000);
}
let timer = null;
let meterTimer = null;
function tick() { clearInterval(timer); clearInterval(meterTimer); timer = setInterval(() => status(fmt(talked())), 1000); meterTimer = setInterval(meter, 3000); status(fmt(talked())); }

async function wake() { try { cur.lock = await navigator.wakeLock?.request("screen"); } catch { /* not offered */ } }

function teardown(note) {
  if (!cur) return;
  clearInterval(timer); clearInterval(meterTimer); clearTimeout(cur.connectTimer); tone(null);
  try { cur.fx?.stop(); } catch { /* gone */ }
  try { cur.pc?.close(); } catch { /* closed */ }
  cur.local?.getTracks().forEach((t) => t.stop());
  cur.lock?.release?.().catch(() => {});
  const ui = cur.ui; cur = null;
  if (ui) { ui.classList.add("over"); ui.querySelector(".call-st").textContent = note || "Call ended"; ui.querySelectorAll(".call-btn").forEach((b) => { b.disabled = true; }); setTimeout(() => ui.remove(), 1600); }
  window.dispatchEvent(new CustomEvent("call-ended"));
}

async function hangUp() {
  if (!cur) return;
  const id = cur.id, secs = talked();
  teardown("Call ended");
  if (id) await api.post(`/api/calls/${id}/end`, { secs }, { quiet: true }).catch(() => {});
}

/** Rings the other side of a conversation. */
export async function startCall({ threadId, media: kind = "audio", name = "", avatar = null }) {
  if (cur) return toast("You're already in a call.");
  if (!callsOn()) return toast("Calls aren't available on this device.");
  cur = { id: null, kind, peerName: name, outbox: [], pending: [], haveRemote: false, facing: "user" };
  Object.assign(cur, screen({ name, kind, avatar }));
  try { cur.local = await media(kind); } catch (e) { teardown(deny(e)); return; }
  if (!cur) return; // hung up while the permission prompt was open
  await setSpeaker(kind === "video", { auto: true }); if (!cur) return;
  attachLocal();
  cur.pc = makePc();
  addTracks(true);
  try {
    const made = await cur.pc.createOffer(), offer = { type: made.type, sdp: lean(made.sdp) };
    await cur.pc.setLocalDescription(offer);
    status("Calling…");
    const r = await api.post("/api/calls", { threadId, media: kind, offer: { type: offer.type, sdp: offer.sdp } }, { quiet: true });
    if (!cur) { api.post(`/api/calls/${r.id}/end`, {}, { quiet: true }).catch(() => {}); return; }
    cur.id = r.id;
    for (const c of cur.outbox.splice(0)) api.post(`/api/calls/${r.id}/ice`, { candidate: c }, { quiet: true }).catch(() => {});
    status(r.reachable ? "Ringing…" : "Calling… (their app may be closed)");
    tone("out"); wake();
  } catch (e) { teardown(e.message || "The call couldn't start."); }
}

async function answer(d) {
  if (cur) return;
  cur = { id: d.id, kind: d.media, peerName: d.from?.name || "Someone", outbox: [], pending: [], haveRemote: false, facing: "user" };
  Object.assign(cur, screen({ name: cur.peerName, kind: d.media, avatar: d.from?.avatar }));
  status("Connecting…");
  try { cur.local = await media(d.media); } catch (e) { const id = d.id; teardown(deny(e)); api.post(`/api/calls/${id}/decline`, {}, { quiet: true }).catch(() => {}); return; }
  if (!cur) return;
  await setSpeaker(d.media === "video", { auto: true }); if (!cur) return;
  attachLocal();
  cur.pc = makePc();
  addTracks();
  try {
    await cur.pc.setRemoteDescription(d.offer); cur.haveRemote = true;
    for (const t of cur.pc.getTransceivers()) if (t.receiver?.track?.kind === "video" && t.direction === "recvonly") t.direction = "sendrecv"; // lets this side share too
    const made = await cur.pc.createAnswer(), ans = { type: made.type, sdp: lean(made.sdp) }; await cur.pc.setLocalDescription(ans);
    const r = await api.post(`/api/calls/${d.id}/answer`, { answer: { type: ans.type, sdp: ans.sdp } }, { quiet: true });
    for (const c of r.ice || []) cur?.pc.addIceCandidate(c).catch(() => {});
    wake(); armConnect();
  } catch (e) { teardown(e.message || "The call couldn't be answered."); }
}

/** Opened from a call notification (/messages/…?call=…): show the ringing call if it is still ringing. */
export async function callFromLink() {
  const id = new URLSearchParams(location.search).get("call");
  if (!id || rang.has(id) || cur) return;
  try {
    const d = await api.get(`/api/calls/${encodeURIComponent(id)}`, { quiet: true });
    if (d.state === "ringing" && !d.mine) {
      incoming(d);
      if (new URLSearchParams(location.search).get("answer") === "1") { closeRing(); answer(d); } // tapped "Answer" on the notification
    }
  } catch { toast("That call has ended."); }
}

export const _callState = () => (cur ? { id: cur.id, state: cur.pc?.connectionState, secs: talked(), myCam: !!cur.myCam, peerCam: !!cur.peerCam, speaker: !!cur.speaker, remote: cur.remote?.getTracks().map((t) => t.kind) || [] } : null); // for tests
