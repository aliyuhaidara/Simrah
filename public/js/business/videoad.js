// Video advert maker v2.18: a short branded video made on this device. Simrah writes the script (hook, scenes, offer, call to
// action), the scenes are animated on a canvas with the business's colours, logo and product photos, a music bed is
// synthesised, and the phone records the result to a video file. No upload, no render queue, no per-video charge.
import { h, icon } from '../ui.js';
import { imageFile, loadImage, download, share } from './export.js';

const FORMATS = [["9:16 · Reels, TikTok, WhatsApp status", 720, 1280], ["1:1 · Instagram and Facebook feed", 900, 900], ["16:9 · YouTube and websites", 1280, 720]];
const LENGTHS = [["15 seconds", 15], ["20 seconds", 20], ["30 seconds", 30]];
const MUSIC = [["Upbeat", "upbeat"], ["Calm", "calm"], ["Bold", "bold"], ["No music", "none"]];
const LOOKS = [["Brand colour", "brand"], ["Night", "night"], ["Clean", "clean"], ["Warm", "warm"]];

const ok = (c) => /^#[0-9a-f]{6}$/i.test(c || "");
const clip = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const hexOf = (a) => "#" + a.map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => hexOf(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));
const lum = (c) => { const [r, g, b] = rgb(c).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const ease = (t) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
const clamp01 = (t) => Math.max(0, Math.min(1, t));

/** The colours of a look, built from the brand colour so every business gets its own. */
export function palette(look, primary, secondary) {
  const p = ok(primary) ? primary : "#147d72", s = ok(secondary) ? secondary : mix(p, "#000000", .3);
  if (look === "night") return { a: "#0b1426", b: mix("#0b1426", p, .35), fg: "#ffffff", accent: lum(p) < .08 ? "#ffc857" : p, soft: "rgba(255,255,255,.72)", onAccent: lum(p) > .45 ? "#10212b" : "#fff" };
  if (look === "clean") return { a: "#ffffff", b: mix("#ffffff", p, .12), fg: "#10212b", accent: p, soft: "rgba(16,33,43,.68)", onAccent: lum(p) > .45 ? "#10212b" : "#fff" };
  if (look === "warm") return { a: "#fff4e3", b: "#ffd9a8", fg: "#3a210e", accent: lum(p) > .5 ? "#c2410c" : p, soft: "rgba(58,33,14,.7)", onAccent: "#fff" };
  return { a: mix(p, "#000000", .35), b: p, fg: lum(p) > .5 ? "#10212b" : "#ffffff", accent: lum(p) > .5 ? "#10212b" : mix(p, "#ffffff", .88), soft: lum(p) > .5 ? "rgba(16,33,43,.7)" : "rgba(255,255,255,.78)", onAccent: lum(p) > .5 ? "#fff" : mix(p, "#000000", .35), alt: s };
}

/** A script from the form alone, used when the AI is unavailable. */
export function fallbackScript(a, brand) {
  const name = brand.name || "Our business";
  const what = clip(a.what, 60) || `${name}`;
  return { hook: clip(a.what ? `Looking for ${a.what}?` : `Meet ${name}`, 60), scenes: [{ text: clip(what, 50), sub: clip(a.who ? `Made for ${a.who}` : "Quality you can trust", 60) }, { text: "Trusted by customers", sub: clip(brand.industry || "Fast, friendly, reliable", 60) }],
    offer: clip(a.offer, 60), cta: clip(a.cta, 40) || "Order today", caption: "", primary: "", secondary: "" };
}

export function cleanScript(raw, fb) {
  const r = raw && typeof raw === "object" ? raw : {};
  const scenes = (Array.isArray(r.scenes) ? r.scenes : []).map((s) => ({ text: clip(s?.text ?? s, 56), sub: clip(s?.sub, 70) })).filter((s) => s.text).slice(0, 4);
  return { hook: clip(r.hook, 64) || fb.hook, scenes: scenes.length ? scenes : fb.scenes, offer: clip(r.offer, 64) || fb.offer, cta: clip(r.cta, 40) || fb.cta, caption: clip(r.caption, 420), primary: ok(r.primary) ? r.primary : "", secondary: ok(r.secondary) ? r.secondary : "" };
}

/** The timeline: [{kind, text, sub, start, end}]. Hook, the selling scenes, the offer, then the call to action. */
export function timeline(script, seconds) {
  const parts = [{ kind: "hook", text: script.hook, sub: "" }, ...script.scenes.map((s) => ({ kind: "scene", ...s }))];
  if (script.offer) parts.push({ kind: "offer", text: script.offer, sub: "" });
  parts.push({ kind: "cta", text: script.cta, sub: "" });
  const weight = parts.map((p) => (p.kind === "hook" ? 1.3 : p.kind === "cta" ? 1.5 : p.kind === "offer" ? 1.2 : 1.6)), total = weight.reduce((a, b) => a + b, 0);
  let at = 0;
  return parts.map((p, i) => { const d = seconds * weight[i] / total, e = { ...p, start: at, end: at + d }; at += d; return e; });
}

function wrap(g, text, maxW) {
  const out = []; let line = "";
  for (const word of String(text).split(/\s+/).filter(Boolean)) { const t = line ? line + " " + word : word; if (g.measureText(t).width <= maxW || !line) line = t; else { out.push(line); line = word; } }
  if (line) out.push(line); return out;
}
function cover(g, im, W, H, t, dir) {
  const k = 1.04 + .1 * t, r = Math.max(W / im.width, H / im.height) * k, w = im.width * r, hh = im.height * r;
  const dx = (W - w) / 2 + (dir ? (t - .5) * 40 : (.5 - t) * 40), dy = (H - hh) / 2 + (t - .5) * 24;
  g.drawImage(im, dx, dy, w, hh);
}

/** Draws one frame at time `t` seconds. Pure drawing: the same function serves the preview and the recording. */
export function drawFrame(g, W, H, t, plan, look, opts) {
  const { logo, photos, brand, contact, total } = opts, portrait = H > W;
  const seg = plan.find((s) => t >= s.start && t < s.end) || plan[plan.length - 1], idx = plan.indexOf(seg), local = t - seg.start, dur = seg.end - seg.start;
  const photo = photos.length && seg.kind !== "cta" ? photos[idx % photos.length] : null;
  // background
  const grad = g.createLinearGradient(0, 0, W * .4, H); grad.addColorStop(0, look.a); grad.addColorStop(1, look.b); g.fillStyle = grad; g.fillRect(0, 0, W, H);
  let fg = look.fg, soft = look.soft;
  if (photo) { cover(g, photo, W, H, clamp01(local / dur), idx % 2); const veil = g.createLinearGradient(0, H * .2, 0, H); veil.addColorStop(0, "rgba(0,0,0,.05)"); veil.addColorStop(1, "rgba(0,0,0,.78)"); g.fillStyle = veil; g.fillRect(0, 0, W, H); fg = "#ffffff"; soft = "rgba(255,255,255,.82)"; }
  else { g.globalAlpha = .12; g.fillStyle = look.accent; const m = (t * 30) % 120; for (let i = -1; i < 8; i++) { g.beginPath(); g.arc(W * (.1 + (i * .17) % 1), H * (.08 + ((i * 53 + m) % 100) / 100 * .9), W * .16, 0, 7); g.fill(); } g.globalAlpha = 1; }
  // text
  const inT = ease(local / .55), outT = 1 - clamp01((local - (dur - .3)) / .3), a = Math.min(inT, outT), rise = (1 - inT) * H * .035;
  const pad = W * .09, maxW = W - pad * 2, big = Math.round(W * (seg.kind === "cta" ? .105 : seg.kind === "offer" ? .13 : .098));
  g.save(); g.globalAlpha = a; g.textBaseline = "alphabetic";
  const draw = (text, size, weight, color, y, align = "left") => { g.font = `${weight} ${size}px Arial, Helvetica, sans-serif`; g.fillStyle = color; g.textAlign = align; const ls = wrap(g, text, maxW), lh = size * 1.14; ls.forEach((l, i) => g.fillText(l, align === "center" ? W / 2 : pad, y + i * lh)); return y + ls.length * lh; };
  const midY = portrait ? H * .46 : H * .44;
  if (seg.kind === "offer") {
    g.font = `800 ${big}px Arial, sans-serif`; const ls = wrap(g, seg.text, maxW - pad), lh = big * 1.1, bh = ls.length * lh + big * .9, by = midY - bh / 2 + rise;
    g.fillStyle = look.accent; g.beginPath(); g.roundRect(pad, by, W - pad * 2, bh, W * .035); g.fill();
    g.fillStyle = look.onAccent; g.textAlign = "center"; ls.forEach((l, i) => g.fillText(l, W / 2, by + big * .95 + i * lh));
  } else if (seg.kind === "cta") {
    let y = midY - big + rise;
    if (logo) { const s = Math.min(W * .26, 220), r = Math.min(s / logo.width, s / logo.height); g.drawImage(logo, W / 2 - logo.width * r / 2, y - s * 1.05, logo.width * r, logo.height * r); }
    y = draw(seg.text, big, 800, fg, y + big * .4, "center");
    g.font = `700 ${Math.round(W * .05)}px Arial, sans-serif`; const bw = Math.min(maxW, g.measureText(brand.name || "").width + W * .12);
    g.fillStyle = look.accent; g.beginPath(); g.roundRect(W / 2 - bw / 2, y + big * .3, bw, W * .12, W * .06); g.fill(); g.fillStyle = look.onAccent; g.textAlign = "center"; g.fillText(brand.name || "", W / 2, y + big * .3 + W * .078);
    if (contact) draw(contact, Math.round(W * .042), 600, soft, y + big * .3 + W * .22, "center");
  } else {
    const y = draw(seg.text, big, 800, fg, midY + rise);
    if (seg.sub) draw(seg.sub, Math.round(W * .05), 500, soft, y + W * .03);
    g.fillStyle = look.accent; g.fillRect(pad, midY - big * 1.15 + rise, W * .14 * inT, W * .012);
  }
  g.restore();
  // brand bug and progress
  if (logo && seg.kind !== "cta") { const s = W * .11, r = Math.min(s / logo.width, s / logo.height); g.globalAlpha = .95; g.drawImage(logo, pad, pad * .8, logo.width * r, logo.height * r); g.globalAlpha = 1; }
  else if (!logo && seg.kind !== "cta" && brand.name) { g.font = `800 ${Math.round(W * .04)}px Arial, sans-serif`; g.fillStyle = soft; g.textAlign = "left"; g.fillText(brand.name, pad, pad * 1.1); }
  g.fillStyle = look.accent; g.fillRect(0, H - H * .008, W * clamp01(t / total), H * .008);
}

/** A music bed made of a few oscillators: kick, hats, bass and a soft chord, in one of three moods. */
export function musicBed(ac, dest, mood, secs) {
  const cfg = { upbeat: { bpm: 118, root: 55, prog: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [3, 7, 10]], kick: true }, calm: { bpm: 80, root: 65.4, prog: [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]], kick: false }, bold: { bpm: 100, root: 49, prog: [[0, 3, 7], [8, 12, 15], [5, 8, 12], [7, 10, 14]], kick: true } }[mood];
  if (!cfg) return () => {};
  const beat = 60 / cfg.bpm, t0 = ac.currentTime + .08, master = ac.createGain(); master.gain.value = .22; master.connect(dest);
  const f = (n) => cfg.root * 2 ** (n / 12);
  const tone = (type, freq, at, len, vol, lp) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + .02); g.gain.exponentialRampToValueAtTime(.0001, at + len); let n = o; if (lp) { const b = ac.createBiquadFilter(); b.type = "lowpass"; b.frequency.value = lp; o.connect(b); n = b; } n.connect(g); g.connect(master); o.start(at); o.stop(at + len + .05); };
  for (let i = 0; i * beat < secs + 1; i++) {
    const at = t0 + i * beat, chord = cfg.prog[Math.floor(i / 4) % 4];
    if (cfg.kick) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(140, at); o.frequency.exponentialRampToValueAtTime(42, at + .14); g.gain.setValueAtTime(.9, at); g.gain.exponentialRampToValueAtTime(.001, at + .22); o.connect(g); g.connect(master); o.start(at); o.stop(at + .25); }
    if (cfg.kick) tone("square", 6200, at + beat / 2, .04, .05);
    tone("triangle", f(chord[0] - 12), at, beat * .9, .5, 500);
    if (i % 4 === 0) chord.forEach((n) => tone("sawtooth", f(n), at, beat * 4, .06, 1400));
    if (mood === "upbeat" && i % 2 === 1) tone("sine", f(chord[(i >> 1) % 3] + 12), at + beat / 2, beat * .4, .08);
  }
  return () => { try { master.gain.cancelScheduledValues(ac.currentTime); master.gain.setTargetAtTime(0, ac.currentTime, .05); } catch { /* ended */ } };
}

export async function videoAd({ content, brand, notify, title, card, action, link, editable, mem, ai, parseJson }) {
  const back = link("Brand Studio", "brand", "back");
  const input = (ph, v = "") => h("input", { class: "bw-in", placeholder: ph, value: v, maxlength: 160 });
  const sel = (opts, value) => { const s = h("select", { class: "bw-in" }, ...opts.map(([l, v], i) => h("option", { value: v ?? i }, l))); if (value !== undefined) s.value = value; return s; };
  const fld = (label, node, hint) => h("label", { class: "bw-field" }, h("span", null, label), node, hint ? h("small", { class: "bw-muted" }, hint) : null);
  const what = input("e.g. Ankara bags, wholesale and retail"), offer = input("e.g. 20% off this weekend"), who = input("e.g. Women in Lagos"), cta = input("e.g. Order on WhatsApp today", "Order today");
  const format = sel(FORMATS.map(([l], i) => [l, i]), 0), length = sel(LENGTHS.map(([l, s]) => [l, s]), 15), music = sel(MUSIC, "upbeat"), looks = sel(LOOKS, "brand");
  const files = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp", multiple: true, hidden: true });
  const thumbs = h("div", { class: "va-thumbs" }); const photos = [];
  const drawThumbs = () => thumbs.replaceChildren(...photos.map((p, i) => h("button", { type: "button", class: "va-thumb", "aria-label": `Remove photo ${i + 1}`, onclick: () => { photos.splice(i, 1); drawThumbs(); } }, h("img", { src: p.src, alt: "" }), h("span", null, icon("x")))));
  files.addEventListener("change", async () => { for (const f of [...files.files].slice(0, 6 - photos.length)) { try { const d = await imageFile(f, 1280); photos.push(await loadImage(d)); photos.at(-1).src = d; } catch { notify("One photo could not be read.", true); } } files.value = ""; drawThumbs(); });
  const palette0 = mem.palette?.length ? mem.palette : [brand.accent];
  let script = null, logoIm = brand.logo ? await loadImage(brand.logo).catch(() => null) : null, raf = 0, last = null, stopMusic = () => {};
  const canvas = h("canvas", { class: "va-canvas", role: "img", "aria-label": "Video advert preview" }), status = h("p", { class: "bw-muted", role: "status", "aria-live": "polite" });
  const player = h("video", { class: "va-video", controls: true, playsinline: true, hidden: true });
  const scriptBox = h("div", { class: "va-script" });
  const size = () => { const [, w, hh] = FORMATS[Number(format.value)]; return [w, hh]; };
  const current = () => { const a = { what: what.value, offer: offer.value, who: who.value, cta: cta.value }; return a; };
  const lookNow = () => { const sp = script || {}; return palette(looks.value, sp.primary || palette0[0] || brand.accent, sp.secondary || palette0[1]); };
  const contactLine = () => [brand.phone, brand.website].filter(Boolean).join("   ");
  const opts = () => ({ logo: logoIm, photos, brand, contact: contactLine(), total: Number(length.value) });
  function still(t = 1) {
    const [W, H] = size(); canvas.width = W; canvas.height = H;
    if (!script) { script = cleanScript(null, fallbackScript(current(), brand)); }
    const plan = timeline(script, Number(length.value)); drawFrame(canvas.getContext("2d"), W, H, Math.min(t, plan.at(-1).end - .01), plan, lookNow(), opts());
  }
  function playLoop(plan, onDone, record) {
    cancelAnimationFrame(raf); const [W, H] = size(); canvas.width = W; canvas.height = H; const g = canvas.getContext("2d"), look = lookNow(), o = opts(), total = Number(length.value), t0 = performance.now();
    const tick = (now) => { const t = (now - t0) / 1000; if (t >= total) { drawFrame(g, W, H, total - .01, plan, look, o); onDone(); return; } drawFrame(g, W, H, t, plan, look, o); status.textContent = record ? `Recording… ${Math.ceil(total - t)}s left. Keep this screen open.` : ""; raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
  }
  const drawScript = () => {
    scriptBox.replaceChildren(h("h3", null, "Script"),
      h("ol", { class: "va-lines" }, timeline(script, Number(length.value)).map((s) => h("li", null, h("b", null, s.text), s.sub ? h("small", null, s.sub) : null))),
      script.caption ? h("div", { class: "bw-note" }, h("b", null, "Caption to post with it"), h("p", null, script.caption)) : null);
  };
  async function write() {
    editable(); const a = current(), fb = fallbackScript(a, brand); let raw = null, note = "";
    const prompt = `Return ONLY one JSON object, no markdown. You write a short vertical video advert for a Nigerian business. Shape: {"hook":"max 7 words, stops the scroll","scenes":[{"text":"max 7 words","sub":"max 10 words"}],"offer":"the offer, max 8 words, or empty","cta":"max 5 words","caption":"post caption, max 50 words with 3 hashtags","primary":"#hex","secondary":"#hex"}. Give exactly 3 scenes: the problem or desire, how the business solves it, and proof or a benefit. Use only these facts and never invent prices, phone numbers or claims. Business: ${JSON.stringify({ name: brand.name, industry: brand.industry, tone: mem.tone, tagline: mem.tagline, about: clip(mem.about, 240), colours: palette0.slice(0, 3) })}. This advert: ${JSON.stringify(a)}.`;
    try { raw = parseJson(await ai("ad-copy", prompt)); if (!raw) note = "Simrah's reply could not be read, so this is a simple script."; } catch (e) { note = e.message; }
    script = cleanScript(raw, fb); drawScript(); still(1); status.textContent = note || "Script ready. Preview it or make the video.";
  }
  function preview() { if (!script) still(); const plan = timeline(script, Number(length.value)); player.hidden = true; canvas.hidden = false; playLoop(plan, () => { status.textContent = "Preview finished."; still(1); }); }
  async function record() {
    if (!window.MediaRecorder || !canvas.captureStream) throw Error("This browser cannot record video. Use Chrome on Android or a computer, or download the poster frame.");
    if (!script) await write();
    const plan = timeline(script, Number(length.value)), total = Number(length.value); canvas.hidden = false; player.hidden = true; still(0);
    const stream = canvas.captureStream(30); let ac = null;
    if (music.value !== "none") { try { ac = new (window.AudioContext || window.webkitAudioContext)(); await ac.resume(); const dest = ac.createMediaStreamDestination(); stopMusic = musicBed(ac, dest, music.value, total); dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t)); } catch { ac = null; } }
    const type = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t)) || "";
    const rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 4_000_000 }), chunks = [];
    rec.ondataavailable = (e) => e.data?.size && chunks.push(e.data);
    const done = new Promise((yes) => { rec.onstop = yes; });
    rec.start(250);
    await new Promise((yes) => playLoop(plan, yes, true));
    stopMusic(); await new Promise((yes) => setTimeout(yes, 350)); rec.stop(); await done; try { ac?.close(); } catch { /* closed */ }
    const mime = rec.mimeType || type || "video/webm", ext = /mp4/.test(mime) ? "mp4" : "webm", blob = new Blob(chunks, { type: mime.split(";")[0] });
    if (blob.size < 2000) throw Error("The recording came out empty. Try again with this screen open and in front.");
    const url = URL.createObjectURL(blob); player.src = url; player.hidden = false; canvas.hidden = true; last = { blob, name: `${(brand.name || "advert").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-video.${ext}` };
    status.textContent = `Your video is ready (${(blob.size / 1048576).toFixed(1)} MB).`; actions.hidden = false; notify("Video ready.");
  }
  const actions = h("div", { class: "bw-toolbar", hidden: true }, action("Download video", async () => { download(last.blob, last.name); notify("Downloaded."); }), action("Share", async () => { await share(last.blob, last.name); }, true));
  const form = card(h("h2", null, "What is the advert for?"), fld("What are you promoting?", what), fld("The offer (optional)", offer), fld("Who is it for?", who), fld("Call to action", cta),
    h("div", { class: "va-grid" }, fld("Shape", format), fld("Length", length), fld("Music", music), fld("Look", looks)),
    fld("Product photos (optional, up to 6)", h("div", null, thumbs, action("Add photos", async () => files.click(), true), files), "Photos become the moving backgrounds. Without them Simrah uses your brand colours."));
  const make = card(h("h2", null, "Your video"), h("div", { class: "va-stage" }, canvas, player), status,
    h("div", { class: "bw-toolbar" }, action("Write the script with Simrah", write), action("Preview", async () => preview(), true), action("Make the video", record)), actions, scriptBox);
  content.append(back, title("Video advert", "A short branded video, made on your phone in under a minute."), form, make);
  still(1);
  window.addEventListener("pagehide", () => { cancelAnimationFrame(raf); stopMusic(); }, { once: true });
}
