// v3.5 Simcut: the four things that Simrah's AI may help with, when the administrator has it on: writing down speech as
// captions, putting captions in another language, reading words aloud, and working out an order that Simcut's own list
// does not know.
// Everything else in Simcut works without this file. Only sound and words are sent, never the picture.
import { api } from "../api.js";
import { ACTS } from "./acts.js";
import { lay, lines, capsOf } from "./caps.js";
import { SR, wav } from "./dsp.js";
import { bunny, takeIn } from "./media.js";
import { ear, hearLine } from "./mix.js";
import { duration, find, uid } from "./model.js";

const b64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = () => no(new Error("The sound could not be read.")); r.readAsDataURL(blob); }), r3 = (n) => Math.round(n * 1000) / 1000, stopped = () => Object.assign(new Error("Stopped"), { stopped: true });
/** Stretches of speech put together into parts of up to 20 seconds, cut only where the speaker breathes. */
export function parts(S, most = 20) { const o = []; for (const [a, b] of S) { const g = o.at(-1); if (g && b - g[0][0] <= most && a - g.at(-1)[1] < 1.2) g.push([a, b]); else o.push([[a, b]]); } return o; }
/** A piece of sound made small for the trip: Opus where the phone can, otherwise plain at 16 kHz. */
async function small(x) { const B = await bunny().catch(() => null); try { if (!B || !(await B.canEncodeAudio("opus", { numberOfChannels: 1, sampleRate: SR, bitrate: 24000 }))) throw 0; const out = new B.Output({ format: new B.WebMOutputFormat(), target: new B.BufferTarget() }), as = new B.AudioBufferSource({ codec: "opus", bitrate: 24000 }); out.addAudioTrack(as); await out.start(); const b = new AudioBuffer({ length: x.length, numberOfChannels: 1, sampleRate: SR }); b.copyToChannel(x, 0); await as.add(b); await out.finalize(); return new Blob([out.target.buffer], { type: "audio/webm" }); } catch { const n = Math.floor(x.length / 3), y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = (x[i * 3] + x[i * 3 + 1] + x[i * 3 + 2]) / 3; return new Blob([wav(y, y, SR / 3)], { type: "audio/wav" }); } }
export async function hearCaptions(s, lang, tell, sig) {
  const x = await hearLine(s.p, s.shelf, { tell: (q) => tell(q * 0.2), signal: sig }); if (!x) throw stopped(); const S = await ear("spoken", { x }); if (!S.length) throw new Error("No speech was heard in this video."); const G = parts(S), out = []; let fault = null;
  for (const [i, g] of G.entries()) { if (sig.aborted) { if (out.length) break; throw stopped(); } const a = Math.max(0, g[0][0] - 0.1), b = Math.min(x.length / SR, g.at(-1)[1] + 0.15), f = await small(x.slice(Math.round(a * SR), Math.round(b * SR))); try { const r = await api.post("/api/simcut/hear", { audio: await b64(f), mime: f.type, lang }), L = lines(r.text || ""); if (L.length) out.push(...lay(L, g)); } catch (e) { fault = e; if ([402, 403, 409, 429].includes(e.status)) break; } tell(0.2 + (0.8 * (i + 1)) / G.length); }
  if (!out.length) throw fault || new Error("Nothing could be made out. Try again with a clearer voice, or type the words."); if (fault) s.say(`Part of the speech was not written down: ${fault.message}`, "bad"); return out;
}
export async function translateCaps(p, to, tell, sig) { const L = capsOf(p), out = new Map(); for (let i = 0; i < L.length; i += 40) { if (sig.aborted) throw stopped(); const G = L.slice(i, i + 40), r = await api.post("/api/simcut/translate", { to, lines: G.map((c) => c.text) }); G.forEach((c, k) => { const t = String(r.lines?.[k] || "").trim(); if (t) out.set(c.id, t.slice(0, 300)); }); tell((i + G.length) / L.length); } return out; }
/** Words read by Simrah's voice, a few sentences at a time: [{ m (the sound), text }]. */
export async function readAloud(text, lang, tell, sig) {
  const G = []; for (const w of String(text).replace(/\s+/g, " ").match(/[^.!?؟。…]+[.!?؟。…]*\s*/g) || []) { if (G.length && (G.at(-1) + w).length <= 380) G[G.length - 1] += w; else G.push(w); } const out = [];
  for (const [i, g] of G.map((x) => x.trim()).filter(Boolean).entries()) { if (sig.aborted) throw stopped(); const r = await fetch("/api/voice/say", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: g.slice(0, 880), lang }), signal: sig }).catch(() => { throw sig.aborted ? stopped() : new Error("There is no internet. Record your own voice instead."); }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "The voice did not answer. Try again in a moment."); const b = await r.blob(); out.push({ m: await takeIn(new File([b], `Simrah ${i + 1}.${/wav/.test(b.type) ? "wav" : /ogg/.test(b.type) ? "ogg" : "mp3"}`, { type: b.type || "audio/mpeg" }), uid("m")), text: g }); tell((i + 1) / G.length); }
  return out;
}
const OWN = new Set(["undo", "redo", "play", "stop", "goto", "export"]);
export async function planWords(s, text, lang) { const c = s.sel && find(s.p, s.sel)?.c, r = await api.post("/api/simcut/plan", { text, lang, about: { seconds: r3(duration(s.p)), at: r3(s.t), clips: s.p.main.length, chosen: c?.kind || "", captions: capsOf(s.p).length, shape: s.p.ratio } }); return { list: (r.list || []).filter((o) => o && (Object.hasOwn(ACTS, o.do) || OWN.has(o.do))).slice(0, 12), lost: r.lost || [] }; }
