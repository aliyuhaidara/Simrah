// v2.94 Group calls: up to eight people, each phone connected straight to the others. The newcomer offers to everyone
// already in; a picture-in-corner pill keeps the call going while other parts of Simrah are used.
import { api } from "../api.js";
import { h, icon, toast } from "../ui.js";
import { _callState } from "../calls.js";
import { makeRoute, NO_ROUTE, onPhone, ROUTE_WORDS } from "../audioRoute.js";
import { avatar } from "./kit.js";
import { clock } from "./conversation.js";

let cur = null;
export const inGroupCall = () => cur?.id || "";
export async function joinGroupCall({ id, title, media = "audio" }) {
  if (cur) { if (cur.id === id) return cur.big(); throw new Error("You're in another call. Leave it first."); } if (_callState()) throw new Error("You're in another call. Leave it first.");
  const me = { id, stopped: false }; cur = me; let stream, facing = "user";
  const getMedia = (cam) => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: cam ? { facingMode: facing, width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 20 } } : false });
  try { stream = await getMedia(media === "video"); } catch (e) { cur = null; throw new Error(e?.name === "NotAllowedError" ? "Simrah needs your microphone (and camera for video). Allow it in your browser's site settings, then try again." : "No microphone or camera was found on this device."); }
  let join; try { join = await api.post(`/api/messages/${id}/groupcall/join`, { media }, { quiet: true }); } catch (e) { stream.getTracks().forEach((t) => t.stop()); cur = null; throw e; }
  const base = `/api/messages/${id}/groupcall`, peers = new Map(); let after = join.seq, camOn = media === "video", timer = null, t0 = Date.now(), alone = Date.now(), lost = 0;
  const grid = h("div", { class: "sx-gc-grid" }), time = h("small"), mine = h("video", { autoplay: true, muted: true, playsinline: true }); mine.muted = true; mine.srcObject = stream;
  const tile = (p, v) => h("div", { class: "sx-gc-tile" }, v, h("span", { class: "sx-gc-face" }, avatar(p)), h("small", null, p.name)), self = tile({ name: "You" }, mine);
  const layout = () => { grid.dataset.n = String(peers.size + 1); self.classList.toggle("novid", !camOn); for (const p of peers.values()) { p.el.classList.toggle("novid", !p.info.cam || !p.video.videoWidth); p.el.classList.toggle("muted", !p.info.mic); p.el.classList.toggle("wait", !["connected", "completed"].includes(p.pc.iceConnectionState)); } };
  const signal = (to, kind, data) => api.post(`${base}/signal`, { to, kind, data }, { quiet: true, noOffline: true }).catch(() => {});
  function drop(pid) { const p = peers.get(pid); if (!p) return; p.pc.close(); p.el.remove(); peers.delete(pid); if (!peers.size) alone = Date.now(); layout(); }
  function connect(info, offer) {
    drop(info.id); const pc = new RTCPeerConnection({ iceServers: join.ice || [] }), video = h("video", { autoplay: true, playsinline: true }), p = { pc, info, video, el: tile(info, video), ice: [], had: false }; peers.set(info.id, p); grid.append(p.el);
    for (const t of stream.getTracks()) pc.addTrack(t, stream); if (offer && !stream.getVideoTracks().length) pc.addTransceiver("video", { direction: "sendrecv" });
    pc.ontrack = (e) => { if (!video.srcObject) video.srcObject = e.streams[0] || new MediaStream(); if (!video.srcObject.getTracks().includes(e.track)) video.srcObject.addTrack(e.track); video.play().catch(() => {}); layout(); }; video.addEventListener("resize", layout);
    pc.onicecandidate = (e) => { if (e.candidate) signal(info.id, "ice", e.candidate.toJSON()); }; pc.oniceconnectionstatechange = () => { layout(); if (pc.iceConnectionState === "failed" && offer) make(p); }; if (offer) make(p); layout(); return p;
  }
  async function make(p) { try { await p.pc.setLocalDescription(await p.pc.createOffer({ iceRestart: p.had })); signal(p.info.id, "offer", p.pc.localDescription.toJSON()); } catch { /* the next look round tries again */ } }
  async function hear(e, list) {
    const info = list.find((x) => x.id === e.from) || peers.get(e.from)?.info || { id: e.from, name: "Someone", mic: true }; if (e.kind === "hello") return drop(e.from); let p = peers.get(e.from);
    try {
      if (e.kind === "offer") { if (!p) p = connect(info, false); await p.pc.setRemoteDescription(e.data); for (const tr of p.pc.getTransceivers()) if (tr.receiver.track.kind === "video") { tr.direction = "sendrecv"; const v = stream.getVideoTracks()[0]; if (v && !tr.sender.track) tr.sender.replaceTrack(v); } await p.pc.setLocalDescription(await p.pc.createAnswer()); signal(e.from, "answer", p.pc.localDescription.toJSON()); }
      else if (e.kind === "answer" && p) await p.pc.setRemoteDescription(e.data); else if (e.kind === "ice" && p) { if (!p.pc.remoteDescription) return void p.ice.push(e.data); await p.pc.addIceCandidate(e.data); }
      if (p?.pc.remoteDescription) { p.had = true; for (const c of p.ice.splice(0)) await p.pc.addIceCandidate(c); }
    } catch (x) { console.warn("[group call]", x.message); }
  }
  const look = async () => {
    try { const r = await api.get(`${base}?after=${after}`, { quiet: true, noOffline: true }); lost = 0; if (me.stopped) return; if (!r.in) return leave(r.on ? "The connection was lost. Tap Join to come back." : "The call has ended");
      for (const e of r.events) { after = Math.max(after, e.seq); await hear(e, r.peers); } for (const pid of [...peers.keys()]) if (!r.peers.some((x) => x.id === pid)) drop(pid); for (const x of r.peers) { const p = peers.get(x.id); if (p) p.info = x; } layout();
      if (!peers.size && Date.now() - alone > 120_000) return leave("Nobody else joined, so the call ended"); } catch (e) { if (e.status === 404 || ++lost > 25) return leave("The call has ended"); }
    if (!me.stopped) { time.textContent = `${clock((Date.now() - t0) / 1000)} · ${peers.size + 1} in the call`; timer = setTimeout(look, 1000); }
  };
  const state = () => signal("", "state", { mic: stream.getAudioTracks()[0]?.enabled, cam: camOn });
  function leave(note) { if (me.stopped) return; me.stopped = true; clearTimeout(timer); for (const p of [...peers.keys()]) drop(p); stream.getTracks().forEach((t) => t.stop()); el.remove(); lockw?.release?.().catch(() => {}); window.removeEventListener("pagehide", bye); cur = null; api.post(`${base}/leave`, {}, { quiet: true, noOffline: true }).catch(() => {}); if (note) toast(note); }
  const bye = () => navigator.sendBeacon?.(`${base}/leave`, new Blob(["{}"], { type: "application/json" })); window.addEventListener("pagehide", bye);
  const mic = h("button", { type: "button", class: "call-btn", "aria-label": "Mute", onclick: () => { const t = stream.getAudioTracks()[0]; if (!t) return; t.enabled = !t.enabled; mic.replaceChildren(icon(t.enabled ? "mic" : "micoff")); mic.setAttribute("aria-label", t.enabled ? "Mute" : "Unmute"); mic.classList.toggle("off", !t.enabled); self.classList.toggle("muted", !t.enabled); state(); } }, icon("mic"));
  const setCam = async (on, turn = false) => { let v = stream.getVideoTracks()[0]; if (!on || turn) { if (v) { v.stop(); stream.removeTrack(v); v = null; } } if (on) { const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 20 } } }); v = s.getVideoTracks()[0]; stream.addTrack(v); } for (const p of peers.values()) { const tr = p.pc.getTransceivers().find((x) => x.mid !== null && x.receiver.track.kind === "video"); if (tr) await tr.sender.replaceTrack(v || null).catch(() => {}); } camOn = on; mine.srcObject = stream; cam.replaceChildren(icon(on ? "videocam" : "videooff")); cam.setAttribute("aria-label", on ? "Turn the camera off" : "Turn the camera on"); cam.classList.toggle("off", !on); flip.hidden = !on; state(); layout(); if (!turn && !chose) hearOn(on, true); };
  const cam = h("button", { type: "button", class: `call-btn${camOn ? "" : " off"}`, "aria-label": camOn ? "Turn the camera off" : "Turn the camera on", onclick: () => setCam(!camOn).catch(() => toast("The camera couldn't be opened.")) }, icon(camOn ? "videocam" : "videooff")), flip = h("button", { type: "button", class: "call-btn", hidden: !camOn || null, "aria-label": "Switch camera", onclick: () => { facing = facing === "user" ? "environment" : "user"; setCam(true, true).catch(() => toast("There is no other camera.")); } }, icon("refresh"));
  const el = h("div", { class: "sx-gc", role: "dialog", "aria-label": "Group call" }, h("div", { class: "sx-gc-top" }, h("button", { type: "button", class: "icon-btn", "aria-label": "Make small", onclick: () => el.classList.toggle("small") }, icon("pip")), h("span", { class: "grow" }, h("b", null, title), time)), grid, h("div", { class: "sx-gc-foot" }, mic, cam, flip, h("button", { type: "button", class: "call-btn end", "aria-label": "Leave the call", onclick: () => leave() }, icon("hangup"))));
  // v2.95 a voice group call is heard at the ear, video on the loudspeaker, and the button switches
  let loud = camOn, chose = false; const spk = h("button", { type: "button", class: "call-btn", hidden: !onPhone() || null, "aria-label": "Loudspeaker", onclick: () => { chose = true; hearOn(!loud); } }, icon("speaker")); mic.after(spk);
  const route = makeRoute({ mic: () => stream.getAudioTracks()[0], players: () => [...peers.values()].map((p) => p.video), useMic: async (t) => { if (me.stopped) return t.stop(); for (const o of stream.getAudioTracks()) { o.stop(); stream.removeTrack(o); } stream.addTrack(t); for (const p of peers.values()) await p.pc.getTransceivers().find((x) => x.receiver.track.kind === "audio")?.sender.replaceTrack(t).catch(() => {}); } });
  const hearOn = async (on, auto = false) => { if (!onPhone()) return; loud = on; const got = await route.set(on, { auto }); if (me.stopped) return; if (got) loud = got === "speaker"; for (const p of peers.values()) p.video.volume = got || loud ? 1 : 0.5; spk.classList.toggle("off", loud); spk.setAttribute("aria-pressed", String(loud)); spk.setAttribute("aria-label", loud ? "Loudspeaker on" : "Loudspeaker off"); if (!auto) toast(got ? ROUTE_WORDS[got] : NO_ROUTE); };
  me.big = () => el.classList.remove("small"); el.addEventListener("click", (e) => { if (el.classList.contains("small") && !e.target.closest("button")) me.big(); });
  if (!document.getElementById("apps-style")) document.head.append(h("link", { id: "apps-style", rel: "stylesheet", href: "/css/apps.css?v=2.95.0" })); let lockw = null; navigator.wakeLock?.request("screen").then((l) => { if (me.stopped) l.release(); else lockw = l; }).catch(() => {});
  await hearOn(camOn, true); if (me.stopped) return;
  grid.append(self); document.body.append(el); for (const p of join.peers) connect(p, true); state(); layout(); look();
  me.peers = peers;
}
export const _group = () => cur && { n: cur.peers?.size || 0, states: [...(cur.peers?.values() || [])].map((p) => p.pc.iceConnectionState) }; // for tests
