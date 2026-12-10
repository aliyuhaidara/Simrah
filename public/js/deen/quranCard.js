import { state } from "../main.js";
import { ARABIC, SANS, SERIF, lattice, loadFonts, loadImage, pictureSheet, roundRect, wrap } from "./canvasArt.js";

const W = 1080, H = 1350, GOLD = "#e9bd63";

async function drawVerse(canvas, { surah, ayah }) {
  await loadFonts();
  const [mark, portrait] = await Promise.all([loadImage("/brand/mark.svg"), loadImage("/brand/companion-256.jpg")]);
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext("2d");
  const bg = c.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#062a45"); bg.addColorStop(.52, "#07575e"); bg.addColorStop(1, "#07392f");
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  const glow = c.createRadialGradient(850, 120, 10, 850, 120, 640);
  glow.addColorStop(0, "rgba(60,222,201,.25)"); glow.addColorStop(1, "rgba(60,222,201,0)"); c.fillStyle = glow; c.fillRect(0, 0, W, H);
  lattice(c, 0, 0, W, H, { size: 118, color: "rgba(233,189,99,.07)" });
  c.strokeStyle = "rgba(233,189,99,.58)"; c.lineWidth = 2; roundRect(c, 34, 34, W - 68, H - 68, 36); c.stroke();
  if (mark) c.drawImage(mark, 78, 72, 72, 72);
  c.textAlign = "left"; c.fillStyle = "#fff"; c.font = `700 32px ${SANS}`; c.fillText(state.config?.appName || "Simrah", 172, 108);
  c.fillStyle = "rgba(255,255,255,.7)"; c.font = `400 22px ${SANS}`; c.fillText("Qur’an · A verse worth sharing", 172, 143);
  if (portrait) { c.save(); c.beginPath(); c.arc(W - 120, 110, 43, 0, Math.PI * 2); c.clip(); c.drawImage(portrait, W - 163, 67, 86, 86); c.restore(); c.strokeStyle = GOLD; c.lineWidth = 3; c.beginPath(); c.arc(W - 120, 110, 43, 0, Math.PI * 2); c.stroke(); }
  c.textAlign = "center"; c.fillStyle = GOLD; c.font = `600 27px ${SANS}`; c.fillText(`${surah.name} · ${surah.n}:${ayah.a}`, W / 2, 272);
  const box = { x: 72, y: 322, w: W - 144, h: 790 };
  c.fillStyle = "rgba(255,255,255,.085)"; roundRect(c, box.x, box.y, box.w, box.h, 32); c.fill();
  c.strokeStyle = "rgba(255,255,255,.18)"; c.lineWidth = 2; c.stroke();
  const inner = box.w - 112;
  // v2.21 the largest sizes that fit the panel, then centred in it: a short verse is drawn big, a long one smaller.
  let plan = null;
  for (let s = 1.45; s >= 0.6; s -= 0.05) {
    const arSize = Math.round(54 * s), arLineH = Math.round(arSize * 1.68), enSize = Math.round(38 * Math.min(s, 1.25)), enLineH = Math.round(enSize * 1.47);
    c.direction = "rtl"; c.font = `${arSize}px ${ARABIC}`;
    const arLines = wrap(c, ayah.ar, inner);
    c.direction = "ltr"; c.font = `${enSize}px ${SERIF}`;
    const enLines = ayah.en ? wrap(c, ayah.en, inner) : [];
    const rule = enLines.length ? 88 : 0;
    const height = arLines.length * arLineH + rule + enLines.length * enLineH;
    plan = { arSize, arLineH, enSize, enLineH, arLines, enLines, rule, height };
    if (height <= box.h - 110) break;
  }
  const maxLines = (n, lh) => Math.max(1, Math.floor(n / lh));
  if (plan.height > box.h - 110) { // still too long at the smallest size: keep what fits and mark the cut
    const room = box.h - 110 - plan.rule;
    const arRoom = Math.min(plan.arLines.length * plan.arLineH, Math.round(room * 0.5));
    plan.arLines = plan.arLines.slice(0, maxLines(arRoom, plan.arLineH));
    plan.enLines = plan.enLines.slice(0, maxLines(room - plan.arLines.length * plan.arLineH, plan.enLineH));
    if (plan.enLines.length) plan.enLines[plan.enLines.length - 1] = plan.enLines[plan.enLines.length - 1].replace(/\s*\S*$/, " …");
    plan.height = plan.arLines.length * plan.arLineH + plan.rule + plan.enLines.length * plan.enLineH;
  }
  let y = box.y + (box.h - plan.height) / 2 + plan.arSize * 0.95;
  c.textAlign = "center"; c.direction = "rtl"; c.fillStyle = "#fff2d5"; c.font = `${plan.arSize}px ${ARABIC}`;
  plan.arLines.forEach((line) => { c.fillText(line, W / 2, y); y += plan.arLineH; });
  if (plan.enLines.length) {
    y += 8 - plan.arSize * 0.95 + 28;
    c.strokeStyle = "rgba(233,189,99,.48)"; c.lineWidth = 2; c.beginPath(); c.moveTo(box.x + 90, y); c.lineTo(box.x + box.w - 90, y); c.stroke();
    y += 52 + plan.enSize * 0.8;
    c.direction = "ltr"; c.fillStyle = "#fff"; c.font = `${plan.enSize}px ${SERIF}`;
    plan.enLines.forEach((line) => { c.fillText(line, W / 2, y); y += plan.enLineH; });
  }
  c.fillStyle = GOLD; c.font = `700 23px ${SANS}`; c.textAlign = "center"; c.fillText("SIMRAH", W / 2, 1201);
  c.fillStyle = "rgba(255,255,255,.66)"; c.font = `400 20px ${SANS}`; c.fillText("A verse to read, reflect on, and share", W / 2, 1240);
  c.direction = "ltr";
  return canvas;
}

export async function shareQuranVerse(surah, ayah) {
  const canvas = document.createElement("canvas");
  await drawVerse(canvas, { surah, ayah });
  const { deenText } = await import("../shareHub.js");
  await pictureSheet(`${surah.name} · ${surah.n}:${ayah.a}`, canvas, {
    file: `simrah-quran-${surah.n}-${ayah.a}.png`,
    text: deenText({ arabic: ayah.ar, translation: ayah.en, reference: `Qur’an ${surah.n}:${ayah.a} · ${surah.name}${surah.en ? ` (${surah.en})` : ""}`, quran: true }),
    url: `/deen/quran/${surah.n}?a=${ayah.a}`,
  });
}
