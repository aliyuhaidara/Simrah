// v2.89 Video-call filters, silly and funny ones included. The camera is drawn onto a small canvas, a filter is applied,
// and the canvas picture is what is sent, so the other person sees it too. Everything runs on the phone (nothing is
// uploaded), at the call's own small size, so it costs no extra data. Face props (hat, glasses, nose, moustache) use the
// browser's face finder when it has one and otherwise sit where a face usually is in a call.

export const FILTERS = [
  { id: "none", name: "Normal", e: "😀" },
  { id: "bw", name: "Black & white", e: "🎞️" },
  { id: "sepia", name: "Old photo", e: "📜" },
  { id: "neon", name: "Neon", e: "🌈" },
  { id: "thermal", name: "Heat camera", e: "🔥" },
  { id: "cartoon", name: "Cartoon", e: "🎨" },
  { id: "pixel", name: "Pixels", e: "👾" },
  { id: "wobble", name: "Jelly", e: "🫠" },
  { id: "squish", name: "Skinny", e: "📏" },
  { id: "stretch", name: "Wide", e: "🐸" },
  { id: "twins", name: "Twins", e: "👯" },
  { id: "kaleido", name: "Kaleidoscope", e: "🔮" },
  { id: "glitch", name: "Glitch", e: "📺" },
  { id: "pulse", name: "Heartbeat", e: "💓" },
  { id: "upside", name: "Upside down", e: "🙃" },
  { id: "hat", name: "Party hat", e: "🥳" },
  { id: "shades", name: "Cool shades", e: "😎" },
  { id: "clown", name: "Clown nose", e: "🤡" },
  { id: "moustache", name: "Moustache", e: "🥸" },
  { id: "crown", name: "Crown", e: "👑" },
  { id: "confetti", name: "Confetti", e: "🎉" },
  { id: "hearts", name: "Hearts", e: "💖" },
  { id: "snow", name: "Snow", e: "❄️" },
  { id: "stars", name: "Stars", e: "✨" },
];

const RAIN = { confetti: ["🎉", "🎊", "✨", "🎈"], hearts: ["💖", "💗", "💕", "💘"], snow: ["❄️", "❅", "❆"], stars: ["⭐", "✨", "🌟", "💫"] };
const PROPS = { hat: ["🎩", 0.16, 0.95, -0.55], shades: ["🕶️", 0.4, 1.0, -0.08], clown: ["🔴", 0.55, 0.2, 0.12], moustache: ["🥸", 0.64, 0.55, 0.12], crown: ["👑", 0.14, 0.7, -0.56] };

/** A filtered copy of the camera. Returns { stream, track, setFilter, setSource, stop }, or null where the browser can't do it. */
export function makeFx(cameraStream) {
  const cam = cameraStream?.getVideoTracks()[0];
  if (!cam || typeof HTMLCanvasElement === "undefined" || !HTMLCanvasElement.prototype.captureStream) return null;
  const st = cam.getSettings?.() || {};
  const W = st.width || 480, H = st.height || 360;
  const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true }); if (!ctx) return null;
  const tmp = document.createElement("canvas"); tmp.width = W; tmp.height = H; const tctx = tmp.getContext("2d");
  const src = document.createElement("video"); src.muted = true; src.playsInline = true; src.autoplay = true; src.srcObject = new MediaStream([cam]); src.play?.().catch(() => {});
  const out = canvas.captureStream(15), track = out.getVideoTracks()[0];
  let id = "none", n = 0, drops = [], face = null, finding = false;
  const detector = (() => { try { return typeof FaceDetector === "function" ? new FaceDetector({ fastMode: true, maxDetectedFaces: 1 }) : null; } catch { return null; } })();

  const pixels = (fn) => { const d = ctx.getImageData(0, 0, W, H), p = d.data; for (let i = 0; i < p.length; i += 4) fn(p, i); ctx.putImageData(d, 0, 0); };
  const draw = () => {
    if (src.readyState < 2) return;
    n++;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    if (id === "pixel") { const k = 14; tctx.imageSmoothingEnabled = true; tctx.drawImage(src, 0, 0, W / k, H / k); ctx.imageSmoothingEnabled = false; ctx.drawImage(tmp, 0, 0, W / k, H / k, 0, 0, W, H); ctx.imageSmoothingEnabled = true; return; }
    if (id === "upside") { ctx.translate(W, H); ctx.rotate(Math.PI); ctx.drawImage(src, 0, 0, W, H); ctx.setTransform(1, 0, 0, 1, 0, 0); return; }
    if (id === "squish") { ctx.fillStyle = "#0b2a45"; ctx.fillRect(0, 0, W, H); ctx.drawImage(src, W * 0.2, 0, W * 0.6, H); return; }
    if (id === "stretch") { ctx.fillStyle = "#0b2a45"; ctx.fillRect(0, 0, W, H); ctx.drawImage(src, 0, H * 0.2, W, H * 0.6); return; }
    if (id === "twins") { ctx.drawImage(src, W * 0.25, 0, W * 0.5, H, 0, 0, W / 2, H); ctx.drawImage(src, W * 0.25, 0, W * 0.5, H, W / 2, 0, W / 2, H); return; }
    if (id === "pulse") { const k = 1 + 0.08 * Math.max(0, Math.sin(n / 3)); ctx.translate(W / 2, H / 2); ctx.scale(k, k); ctx.translate(-W / 2, -H / 2); ctx.drawImage(src, 0, 0, W, H); ctx.setTransform(1, 0, 0, 1, 0, 0); return; }
    if (id === "wobble") { const slice = 6; for (let y = 0; y < H; y += slice) ctx.drawImage(src, 0, y, W, slice, Math.sin(n / 4 + y / 22) * 14, y, W, slice); return; }
    if (id === "kaleido") {
      ctx.drawImage(src, W / 4, H / 4, W / 2, H / 2, 0, 0, W / 2, H / 2);
      ctx.save(); ctx.translate(W, 0); ctx.scale(-1, 1); ctx.drawImage(src, W / 4, H / 4, W / 2, H / 2, 0, 0, W / 2, H / 2); ctx.restore();
      ctx.save(); ctx.translate(0, H); ctx.scale(1, -1); ctx.drawImage(src, W / 4, H / 4, W / 2, H / 2, 0, 0, W / 2, H / 2); ctx.restore();
      ctx.save(); ctx.translate(W, H); ctx.scale(-1, -1); ctx.drawImage(src, W / 4, H / 4, W / 2, H / 2, 0, 0, W / 2, H / 2); ctx.restore(); return;
    }
    ctx.drawImage(src, 0, 0, W, H);
    if (id === "bw") pixels((p, i) => { const g = (p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) | 0; p[i] = p[i + 1] = p[i + 2] = g; });
    else if (id === "sepia") pixels((p, i) => { const r = p[i], g = p[i + 1], b = p[i + 2]; p[i] = Math.min(255, r * 0.393 + g * 0.769 + b * 0.189); p[i + 1] = Math.min(255, r * 0.349 + g * 0.686 + b * 0.168); p[i + 2] = Math.min(255, r * 0.272 + g * 0.534 + b * 0.131); });
    else if (id === "neon") pixels((p, i) => { const r = p[i], g = p[i + 1], b = p[i + 2], m = (r + g + b) / 3; p[i] = Math.min(255, (255 - m) * 0.4 + b * 0.9); p[i + 1] = Math.min(255, g * 1.3 + 20); p[i + 2] = Math.min(255, r * 1.1 + (255 - m) * 0.5); });
    else if (id === "thermal") pixels((p, i) => { const g = (p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) / 255; p[i] = Math.min(255, g * 2 * 255); p[i + 1] = Math.max(0, Math.min(255, (g - 0.5) * 2 * 255)); p[i + 2] = Math.max(0, (0.5 - g) * 2 * 255); });
    else if (id === "cartoon") pixels((p, i) => { for (let c = 0; c < 3; c++) p[i + c] = Math.min(255, Math.round(p[i + c] / 64) * 64 * 1.1); });
    else if (id === "glitch") {
      for (let k = 0; k < 5; k++) { const y = (Math.random() * H) | 0, hh = 4 + ((Math.random() * 22) | 0), dx = ((Math.random() - 0.5) * 50) | 0; if (n % 3) ctx.drawImage(src, 0, y, W, hh, dx, y, W, hh); }
      ctx.globalCompositeOperation = "screen"; ctx.globalAlpha = 0.3; ctx.drawImage(src, 6, 0, W, H); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    }
    // props on a face
    const prop = PROPS[id];
    if (prop) {
      const f = face || { x: W * 0.3, y: H * 0.18, w: W * 0.4, h: H * 0.5 };
      const [emoji, size, , up] = prop, px = f.x + f.w / 2;
      const y = id === "hat" || id === "crown" ? f.y + f.h * 0.05 : id === "shades" ? f.y + f.h * 0.4 : id === "clown" ? f.y + f.h * 0.62 : f.y + f.h * 0.82;
      ctx.font = `${Math.round(f.w * (id === "shades" ? 1.05 : id === "moustache" ? 0.62 : id === "clown" ? 0.28 : 0.85))}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(emoji, px, y + (up || 0) * f.h * 0.1); void size;
    }
    // falling emojis
    if (RAIN[id]) {
      if (drops.length < 26 && n % 2 === 0) drops.push({ x: Math.random() * W, y: -20, v: 1.5 + Math.random() * 3, s: 16 + Math.random() * 20, e: RAIN[id][(Math.random() * RAIN[id].length) | 0], w: Math.random() * 6 });
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      for (const d of drops) { d.y += d.v; d.x += Math.sin((n + d.w * 10) / 12) * 0.9; ctx.font = `${d.s}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; ctx.fillText(d.e, d.x, d.y); }
      drops = drops.filter((d) => d.y < H + 30);
    }
    // find the face every few frames where the browser can
    if (PROPS[id] && detector && !finding && n % 8 === 0) {
      finding = true;
      detector.detect(src).then((r) => { const b = r?.[0]?.boundingBox; if (b) face = { x: b.x, y: b.y, w: b.width, h: b.height }; }).catch(() => {}).finally(() => { finding = false; });
    }
  };
  const timer = setInterval(() => { try { draw(); } catch { /* a frame that couldn't be drawn */ } }, 1000 / 15);
  return {
    stream: out, track, W, H,
    setFilter: (next) => { id = FILTERS.some((f) => f.id === next) ? next : "none"; drops = []; face = null; },
    /** The camera was switched (front/back): draw the new one. */
    setSource: (newCam) => { src.srcObject = new MediaStream([newCam]); src.play?.().catch(() => {}); },
    stop: () => { clearInterval(timer); try { src.srcObject = null; } catch { /* gone */ } track.stop(); },
    get filter() { return id; },
  };
}
