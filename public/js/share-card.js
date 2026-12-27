// Share pictures: a Quick Solve answer, an achievement or a streak, drawn as a branded "Simrah" image
// (1080 × 1350, the shape WhatsApp Status, Instagram and X all show well). Drawn on a canvas in the browser, so
// nothing is uploaded; the learner shares it with the phone's own share sheet or saves it.
import { CAPTION, LOGO, drawCredit, picture } from "./poweredBy.js";
import { state } from "./main.js";
import { h, icon, sheet, toast } from "./ui.js";
import { composeShareCanvas, imageDesignControls } from "./deen/canvasArt.js";
import { imageSharePrefs } from "./shareStyle.js";

const W = 1080, H = 1350;
const FONT = '"Segoe UI", Roboto, -apple-system, BlinkMacSystemFont, system-ui, Arial, sans-serif';
const NAVY = "#062a4a", INK = "#13222f", MUTED = "#5b6975", TEAL = "#16c9c2", PEACH = "#edab72";

const loadImage = (src) => new Promise((ok) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => ok(null);
  img.src = src;
});

/**
 * Markdown and working → the steps a picture can hold: the numbered steps when there are some (they are the
 * explanation), otherwise the first lines.
 */
export function plainSteps(md, max = 4) {
  const text = String(md || "").replace(/```[\s\S]*?```/g, "").replace(/\r/g, "");
  const tidy = (l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();
  const numbered = text.split("\n").filter((l) => /^\s*\d+[.)]\s+/.test(l)).map(tidy).filter((l) => l.length > 2);
  const lines = numbered.length >= 2 ? numbered : String(md || "").replace(/```\w*/g, "").split("\n").map(tidy).filter((l) => l.length > 2);
  return lines.slice(0, max);
}
const clean = (s) => String(s || "").replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();

/** Splits text into lines that fit `width`; the last line ends with "…" when it had to be cut. */
function wrap(ctx, text, width, maxLines) {
  const words = clean(text).split(" ");
  const lines = [];
  let line = "";
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const next = line ? line + " " + w : w;
    if (ctx.measureText(next).width <= width) { line = next; continue; }
    if (line) lines.push(line);
    line = w;
    // A single word wider than the line (a long number or formula): break it.
    while (ctx.measureText(line).width > width && line.length > 1) {
      let cut = line.length - 1;
      while (cut > 1 && ctx.measureText(line.slice(0, cut)).width > width) cut--;
      lines.push(line.slice(0, cut));
      line = line.slice(cut);
    }
    if (lines.length >= maxLines) break;
  }
  if (line && lines.length < maxLines) lines.push(line);
  const cutShort = lines.length >= maxLines && lines.join(" ").length < clean(text).length;
  const out = lines.slice(0, maxLines);
  if (cutShort) {
    let last = out[out.length - 1];
    while (last && ctx.measureText(last + "…").width > width) last = last.slice(0, -1);
    out[out.length - 1] = last.replace(/\s+\S*$/, "") + "…";
  }
  return out;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * The learner's own picture in a circle (their profile photo, or their initials on a soft gradient when they have
 * not added one), with a coloured ring. The photo comes from this site, so the picture can still be saved.
 */
async function drawAvatar(ctx, cx, cy, r, { ring = PEACH, ringW = 6 } = {}) {
  const user = state.user || {};
  const img = user.avatarUrl ? await loadImage(user.avatarUrl) : null;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
  if (img) {
    const side = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = ((img.naturalWidth || img.width) - side) / 2, sy = ((img.naturalHeight || img.height) - side) / 2;
    ctx.drawImage(img, sx, sy, side, side, cx - r, cy - r, r * 2, r * 2);
  } else {
    const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    g.addColorStop(0, "#16c9c2"); g.addColorStop(1, "#0b4f86");
    ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    const initials = String(user.name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0] || "").join("").toUpperCase() || "?";
    ctx.fillStyle = "#fff"; ctx.font = `800 ${Math.round(r * 0.8)}px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(initials, cx, cy + r * 0.04);
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r + ringW / 2, 0, Math.PI * 2); ctx.strokeStyle = ring; ctx.lineWidth = ringW; ctx.stroke();
}

/** The frame every picture shares: background, logo, kicker, and the footer with Simrah and the company. */
async function frame(kicker) {
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#0b4f86"); bg.addColorStop(0.45, NAVY); bg.addColorStop(1, "#031a2e");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const glow = (x, y, r, c) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, c); g.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
  glow(W - 80, 60, 520, "rgba(22,201,194,.35)");
  glow(60, H - 40, 520, "rgba(237,171,114,.20)");

  const [mark, face, company] = await Promise.all([loadImage("/brand/mark.svg?v=4"), loadImage("/brand/companion-256.jpg?v=6"), loadImage(LOGO.tab)]);
  if (mark) ctx.drawImage(mark, 64, 60, 92, 92);
  ctx.fillStyle = "#cfe9f2"; ctx.font = `600 26px ${FONT}`; ctx.textBaseline = "alphabetic";
  ctx.fillText("", 176, 98);
  ctx.fillStyle = "#fff"; ctx.font = `800 48px ${FONT}`;
  ctx.fillText("Simrah", 176, 146);
  // Kicker pill, top right.
  ctx.font = `800 24px ${FONT}`;
  const kw = ctx.measureText(kicker.toUpperCase()).width + 48;
  roundRect(ctx, W - 64 - kw, 82, kw, 52, 26); ctx.fillStyle = "rgba(22,201,194,.18)"; ctx.fill();
  ctx.strokeStyle = "rgba(127,227,222,.55)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = "#a9f0ec"; ctx.fillText(kicker.toUpperCase(), W - 64 - kw + 24, 117);

  // Footer: Simrah's portrait and a clear Simrah signature.
  const fy = H - 196;
  if (face) {
    ctx.save(); ctx.beginPath(); ctx.arc(118, fy + 54, 54, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
    ctx.drawImage(face, 64, fy, 108, 108); ctx.restore();
    ctx.beginPath(); ctx.arc(118, fy + 54, 56, 0, Math.PI * 2); ctx.strokeStyle = TEAL; ctx.lineWidth = 4; ctx.stroke();
  }
  ctx.fillStyle = "#fff"; ctx.font = `800 34px ${FONT}`;
  ctx.fillText("Study smarter with Simrah", 196, fy + 46);
  ctx.fillStyle = "#a9d8ea"; ctx.font = `600 28px ${FONT}`;
  ctx.fillText(location.host || "study.haidar.com.ng", 196, fy + 90);
  ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(64, H - 72, W - 128, 2);
  ctx.fillStyle = "#cfe0ea"; ctx.font = `800 23px ${FONT}`; ctx.textAlign = "center";
  ctx.fillText(`SIMRAH · ${CAPTION.toUpperCase()}`, W / 2, H - 30);
  ctx.textAlign = "left";
  if (company) ctx.drawImage(company, W - 64 - 250, fy + 22, 250, Math.round(250 * LOGO.tabRatio)); // v3.0
  return { canvas, ctx };
}

const toBlob = (canvas) => new Promise((ok) => canvas.toBlob((b) => ok(b), "image/png"));
const label = (ctx, text, x, y, color = MUTED) => { ctx.font = `800 22px ${FONT}`; ctx.fillStyle = color; ctx.fillText(text.toUpperCase(), x, y); };

/** A solved question: the question, the answer, and the first steps of the working. */
export async function solveCard({ question, answer, solution, subject, name, photo = true }) {
  const { canvas, ctx } = await frame("Quick Solve");
  const x = 64, w = W - 128, regionTop = photo ? 296 : 252, regionBottom = H - 236;
  const pad = 52, inner = w - pad * 2;
  const steps = plainSteps(solution, 4);
  // Lay out first (trying comfortable sizes, then smaller ones) so the card is only as tall as what it holds.
  let plan = null;
  for (const [qs, as, ss, nSteps] of [[42, 56, 31, 4], [38, 50, 29, 4], [34, 46, 27, 3], [30, 40, 25, 2]]) {
    ctx.font = `700 ${qs}px ${FONT}`; const qLines = wrap(ctx, question, inner, 5);
    ctx.font = `800 ${as}px ${FONT}`; const aLines = answer ? wrap(ctx, answer, inner - 56, 3) : [];
    ctx.font = `500 ${ss}px ${FONT}`; const sLines = steps.slice(0, nSteps).map((t) => wrap(ctx, t, inner - 64, 2));
    const qH = 50 + qLines.length * qs * 1.28;
    const aH = aLines.length ? 28 + aLines.length * as * 1.2 + 56 : 0;
    const sH = sLines.length ? 46 + sLines.reduce((n, l) => n + 18 + l.length * ss * 1.35, 0) : 0;
    const height = pad + qH + (aH ? 28 + aH : 0) + (sH ? 34 + sH : 0) + pad;
    plan = { qs, as, ss, qLines, aLines, sLines, qH, aH, sH, height };
    if (height <= regionBottom - regionTop) break;
  }
  const cardH = Math.min(plan.height, regionBottom - regionTop);
  const top = regionTop + Math.max(0, (regionBottom - regionTop - cardH) / 2);
  // Who shared it sits just above the card.
  if (photo) {
    // Their photo, then their name and what they did, in a row above the card.
    const r = 42, cy = top - 30 - r;
    await drawAvatar(ctx, 64 + r + 3, cy, r, { ring: TEAL, ringW: 5 });
    ctx.fillStyle = "#fff"; ctx.font = `800 34px ${FONT}`;
    ctx.fillText(name || "I", 64 + r * 2 + 30, cy - 4);
    ctx.fillStyle = "#a9d8ea"; ctx.font = `600 26px ${FONT}`;
    ctx.fillText("solved this with Simrah", 64 + r * 2 + 30, cy + 32);
  } else if (name) { ctx.font = `600 28px ${FONT}`; ctx.fillStyle = "#cfe9f2"; ctx.fillText(`${name} solved this with Simrah`, 64, top - 26); }
  roundRect(ctx, x, top, w, cardH, 36); ctx.fillStyle = "#fff"; ctx.fill();
  let y = top + pad + 18;
  label(ctx, subject ? `Question · ${clean(subject)}` : "Question", x + pad, y);
  y += 30 + plan.qs;
  ctx.font = `700 ${plan.qs}px ${FONT}`; ctx.fillStyle = INK;
  for (const l of plan.qLines) { ctx.fillText(l, x + pad, y); y += plan.qs * 1.28; }
  y += 28 - plan.qs * 0.28;
  if (plan.aLines.length) {
    const boxH = plan.aH;
    roundRect(ctx, x + pad - 8, y, inner + 16, boxH, 24);
    const g = ctx.createLinearGradient(x, y, x + w, y); g.addColorStop(0, "#e6fbf9"); g.addColorStop(1, "#fdf1e4");
    ctx.fillStyle = g; ctx.fill();
    label(ctx, "Answer", x + pad + 20, y + 44, "#0a8f9c");
    ctx.font = `800 ${plan.as}px ${FONT}`; ctx.fillStyle = NAVY;
    let ay = y + 50 + plan.as;
    for (const l of plan.aLines) { ctx.fillText(l, x + pad + 20, ay); ay += plan.as * 1.2; }
    y += boxH + 34;
  }
  if (plan.sLines.length) {
    label(ctx, "How to get there", x + pad, y + 22);
    y += 34;
    const limit = top + cardH - pad + 10;
    plan.sLines.forEach((lines, i) => {
      if (y + plan.ss * 1.4 > limit) return;
      y += 18;
      ctx.beginPath(); ctx.arc(x + pad + 20, y + plan.ss * 0.6, 20, 0, Math.PI * 2); ctx.fillStyle = "#e3f1f9"; ctx.fill();
      ctx.font = `800 22px ${FONT}`; ctx.fillStyle = "#0b4f86"; ctx.textAlign = "center"; ctx.fillText(String(i + 1), x + pad + 20, y + plan.ss * 0.6 + 8); ctx.textAlign = "left";
      ctx.font = `500 ${plan.ss}px ${FONT}`; ctx.fillStyle = "#33475a";
      for (const l of lines) { if (y + plan.ss > limit) break; ctx.fillText(l, x + pad + 64, y + plan.ss); y += plan.ss * 1.35; }
    });
  }
  return toBlob(canvas);
}

/**
 * v2.89 the picture card of a reply, redesigned: warm paper, a navy masthead with the Simrah mark, the question as a
 * small italic line, the answer in a serif with a gold rule, and a quiet signature with Simrah's portrait. Used by the
 * picture-card button under every reply in Simrah chat.
 */
const SERIF = 'Georgia, "Times New Roman", "Noto Serif", serif';
const PAPER = "#f8f4ea", GOLD = "#b8923a", GOLD2 = "#e3c77a";
export async function answerCard({ question = "", answer = "", name = "", photo = true } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  const [mark, face, company] = await Promise.all([loadImage("/brand/mark.svg?v=4"), loadImage("/brand/companion-256.jpg?v=6"), picture(LOGO.wide)]);
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
  // A fine paper grain: faint diagonal hairlines.
  ctx.strokeStyle = "rgba(120,100,60,.045)"; ctx.lineWidth = 1;
  for (let i = -H; i < W; i += 9) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + H, H); ctx.stroke(); }
  // Masthead.
  const head = 190;
  const bg = ctx.createLinearGradient(0, 0, W, head); bg.addColorStop(0, "#062a4a"); bg.addColorStop(1, "#0b4f86");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, head);
  ctx.fillStyle = GOLD2; ctx.fillRect(0, head, W, 6);
  if (mark) ctx.drawImage(mark, 64, 46, 98, 98);
  ctx.fillStyle = "#fff"; ctx.font = `700 54px ${SERIF}`; ctx.fillText("Simrah", 184, 106);
  ctx.fillStyle = GOLD2; ctx.font = `700 22px ${FONT}`; ctx.fillText("A THOUGHT WORTH KEEPING", 186, 142);
  const date = new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  ctx.textAlign = "right"; ctx.fillStyle = "#cfe3ee"; ctx.font = `600 26px ${FONT}`; ctx.fillText(date, W - 64, 104); ctx.textAlign = "left";
  // Inner frame.
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; roundRect(ctx, 40, head + 40, W - 80, H - head - 80, 10); ctx.stroke();
  ctx.strokeStyle = "rgba(184,146,58,.4)"; ctx.lineWidth = 1; roundRect(ctx, 52, head + 52, W - 104, H - head - 104, 6); ctx.stroke();
  const x = 104, w = W - 208, top = head + 100, bottom = H - 260;
  // The question.
  let y = top;
  const q = clean(question);
  if (q) {
    ctx.fillStyle = GOLD; ctx.font = `700 22px ${FONT}`; ctx.fillText("YOU ASKED", x, y); y += 14;
    ctx.fillStyle = "#5b6470"; ctx.font = `italic 400 34px ${SERIF}`;
    for (const l of wrap(ctx, q, w, 3)) { y += 46; ctx.fillText(l, x, y); }
    y += 34; ctx.fillStyle = GOLD; ctx.fillRect(x, y, 120, 3); y += 44;
  }
  // The answer: the largest size that fits.
  const paras = String(answer || "").replace(/```[\s\S]*?```/g, "").split(/\n+/).map(clean).map((l) => l.replace(/^(?:[-•]|\d+[.)])\s+/, "")).filter((l) => l.length > 1);
  const avail = bottom - y;
  let plan = null;
  for (const size of [44, 40, 36, 32, 29, 26, 24]) {
    ctx.font = `400 ${size}px ${SERIF}`;
    const lines = []; let used = 0, cut = false;
    for (const para of paras) {
      const room = Math.floor((avail - used) / (size * 1.5));
      if (room < 1) { cut = true; break; }
      const ls = wrap(ctx, para, w, room);
      if (ls.length && ls[ls.length - 1].endsWith("…") && !para.endsWith("…") && ls.join(" ").length < para.length) cut = true;
      lines.push(...ls, ""); used += ls.length * size * 1.5 + size * 0.45;
    }
    while (lines.length && lines[lines.length - 1] === "") lines.pop();
    plan = { size, lines }; if (!cut) break;
  }
  ctx.fillStyle = INK; ctx.font = `400 ${plan.size}px ${SERIF}`;
  let ay = y + plan.size;
  for (const l of plan.lines) { if (ay > bottom + plan.size * 0.6) break; if (l) { ctx.fillText(l, x, ay); ay += plan.size * 1.5; } else ay += plan.size * 0.45; }
  // Signature.
  const fy = H - 215;
  ctx.fillStyle = GOLD; ctx.fillRect(x, fy - 20, w, 2);
  if (face) {
    ctx.save(); ctx.beginPath(); ctx.arc(x + 46, fy + 62, 46, 0, Math.PI * 2); ctx.closePath(); ctx.clip(); ctx.drawImage(face, x, fy + 16, 92, 92); ctx.restore();
    ctx.beginPath(); ctx.arc(x + 46, fy + 62, 48, 0, Math.PI * 2); ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.stroke();
  }
  ctx.fillStyle = NAVY; ctx.font = `700 34px ${SERIF}`; ctx.fillText("Simrah", x + 118, fy + 56);
  ctx.fillStyle = MUTED; ctx.font = `500 25px ${FONT}`; ctx.fillText(`${name && photo ? `For ${name} · ` : ""}${location.host || "learn with Simrah"}`, x + 118, fy + 96);
  drawCredit(ctx, company, x + w, fy + 16, 210, { align: "right", ink: MUTED, font: FONT });
  return toBlob(canvas);
}

/** An achievement or a streak: a big emoji, a title and one line. */
export async function badgeCard({ emoji, title, text, name, kicker = "Achievement unlocked", photo = true }) {
  const { canvas, ctx } = await frame(kicker);
  const cx = W / 2;
  const ring = ctx.createRadialGradient(cx, 560, 40, cx, 560, 260);
  ring.addColorStop(0, "rgba(22,201,194,.45)"); ring.addColorStop(1, "rgba(22,201,194,0)");
  ctx.fillStyle = ring; ctx.fillRect(0, 280, W, 560);
  ctx.beginPath(); ctx.arc(cx, 560, 190, 0, Math.PI * 2); ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fill();
  ctx.lineWidth = 6; ctx.strokeStyle = PEACH; ctx.stroke();
  ctx.textAlign = "center";
  // Solid fill: a colour emoji takes the fill's transparency, and the ring above left it at 8%.
  ctx.fillStyle = "#fff";
  ctx.font = `200px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", ${FONT}`;
  ctx.fillText(emoji || "⭐", cx, 630);
  // The learner's photo pinned to the medal, so the picture is plainly theirs.
  if (photo) await drawAvatar(ctx, cx + 146, 700, 66, { ring: "#fff", ringW: 8 });
  ctx.fillStyle = "#fff"; ctx.font = `900 76px ${FONT}`;
  for (const [i, l] of wrap(ctx, title, W - 160, 2).entries()) ctx.fillText(l, cx, 870 + i * 84);
  ctx.fillStyle = "#cfe9f2"; ctx.font = `500 38px ${FONT}`;
  const lines = wrap(ctx, text, W - 220, 2);
  lines.forEach((l, i) => ctx.fillText(l, cx, 980 + i * 50));
  if (name) { ctx.fillStyle = "#a9f0ec"; ctx.font = `700 30px ${FONT}`; ctx.fillText(`— ${name}`, cx, 1000 + lines.length * 50 + 10); }
  ctx.textAlign = "left";
  return toBlob(canvas);
}

/**
 * Shows the picture with Share and Save. Share uses the phone's share sheet (WhatsApp, Instagram, X…) when the
 * browser can share files; otherwise the picture is saved and the link copied.
 */
export async function sharePicture(picture, { filename = "learn-with-simrah.png", text = "" } = {}) {
  // v2.21 the share hub, with the same "show my photo" choice; the older sheet below stays as a fallback.
  try {
    const { openShare } = await import("./shareHub.js");
    const make = typeof picture === "function" ? picture : null;
    let withPhoto = true;
    const canvas = document.createElement("canvas");
    const paint = async () => {
      const blob = make ? await make({ photo: withPhoto }) : picture;
      const bmp = "createImageBitmap" in window ? await createImageBitmap(blob) : null;
      const img = bmp || await (async () => { const u = URL.createObjectURL(blob); try { return await loadImage(u); } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); } })();
      if (!img) throw new Error("Couldn't prepare the image.");
      canvas.width = img.naturalWidth || img.width; canvas.height = img.naturalHeight || img.height;
      canvas.getContext("2d").drawImage(img, 0, 0);
      bmp?.close?.();
    };
    await paint();
    return await openShare({
      title: "Share", text, picture: { canvas, file: filename, redraw: paint },
      extra: make ? (refresh) => h("label", { class: "share-photo-toggle" },
        h("input", { type: "checkbox", checked: true, onchange: (e) => { withPhoto = e.target.checked; refresh(); } }),
        h("span", null, state.user?.avatarUrl ? "Show my photo" : "Show my initials (add a photo in Me)")) : null,
    });
  } catch (e) { console.warn("[share] hub", e); }
  // `picture` is the image, or a function that draws it ({ photo }) so the learner can choose to leave their photo out.
  const make = typeof picture === "function" ? picture : null;
  let withPhoto = true;
  let sourceBlob = make ? await make({ photo: withPhoto }) : picture;
  const canvasFrom = async (b) => {
    const c = document.createElement("canvas");
    if ("createImageBitmap" in window) {
      const img = await createImageBitmap(b); c.width = img.width; c.height = img.height;
      c.getContext("2d").drawImage(img, 0, 0); img.close?.(); return c;
    }
    const url = URL.createObjectURL(b);
    try {
      const img = await loadImage(url); if (!img) throw new Error("Couldn't prepare the image.");
      c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
      c.getContext("2d").drawImage(img, 0, 0); return c;
    } finally { URL.revokeObjectURL(url); }
  };
  const toBlob = (c) => new Promise((ok) => c.toBlob(ok, "image/png"));
  let source = await canvasFrom(sourceBlob);
  const design = imageSharePrefs();
  let blob = await toBlob(composeShareCanvas(source, design)) || sourceBlob;
  let url = URL.createObjectURL(blob);
  let file = new File([blob], filename, { type: "image/png" });
  const canShare = !!navigator.canShare?.({ files: [file] });
  const save = () => {
    const a = h("a", { href: url, download: filename });
    document.body.append(a); a.click(); a.remove();
  };
  await sheet("Share", (done) => {
    const shareBtn = h("button", { class: "btn", type: "button" }, icon("share"), canShare ? "Share" : "Save picture");
    shareBtn.addEventListener("click", async () => {
      if (canShare) {
        try { await navigator.share({ files: [file], text }); done(true); } catch (e) { if (e?.name !== "AbortError") { save(); toast("Saved the picture"); } }
      } else { save(); toast("Saved the picture — share it from your gallery"); try { await navigator.clipboard.writeText(text); } catch { /* fine */ } }
    });
    const preview = h("img", { src: url, alt: "The picture to share", class: "share-preview" });
    const refresh = async () => {
      if (make) { sourceBlob = await make({ photo: withPhoto }); source = await canvasFrom(sourceBlob); }
      blob = await toBlob(composeShareCanvas(source, design)) || sourceBlob;
      const old = url; url = URL.createObjectURL(blob); file = new File([blob], filename, { type: "image/png" });
      preview.src = url; setTimeout(() => URL.revokeObjectURL(old), 1000);
    };
    const toggle = make ? h("label", { class: "share-photo-toggle" },
      h("input", { type: "checkbox", checked: true, onchange: async (e) => {
        withPhoto = e.target.checked;
        e.target.disabled = true; shareBtn.disabled = true;
        try { await refresh(); } finally { e.target.disabled = false; shareBtn.disabled = false; }
      } }),
      h("span", null, state.user?.avatarUrl ? "Show my photo" : "Show my initials (add a photo in Me)")) : null;
    return h("div", { class: "share-sheet" },
      preview,
      toggle,
      imageDesignControls(design, refresh),
      h("div", { class: "row wrap", style: { gap: "8px", justifyContent: "flex-end", marginTop: "12px" } },
        canShare ? h("button", { class: "btn ghost", type: "button", onclick: () => { save(); toast("Saved"); } }, icon("download"), "Save") : null,
        shareBtn));
  }, { cls: "share-modal" });
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
