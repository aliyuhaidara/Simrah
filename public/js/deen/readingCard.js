import { state } from "../main.js";
import { ARABIC, SANS, SERIF, lattice, loadFonts, loadImage, pictureSheet, roundRect, spaced, wrap } from "./canvasArt.js";
import { imageSharePrefs, SHARE_THEMES } from "../shareStyle.js";

const W = 1080, H = 1350, GOLD = "#e9bd63";
const clip = (s, n) => String(s || "").trim().slice(0, n);

/** Creates a shareable card from a short passage returned from the selected book chapter. */
export async function shareBookPassage(book, passage) {
  const excerpt = clip(passage?.quote, 450);
  if (!excerpt) throw new Error("This chapter doesn't have a passage ready to share yet.");
  await loadFonts();
  const [mark, face] = await Promise.all([loadImage("/brand/mark.svg"), loadImage("/brand/companion-256.jpg")]);
  const share = imageSharePrefs(), palette = SHARE_THEMES[share.theme] || SHARE_THEMES.simrah;
  const background = share.background || palette.bg, accent = palette.accent;
  const rgb = Number.parseInt(background.slice(1), 16), channels = [rgb >> 16, (rgb >> 8) & 255, rgb & 255].map((x) => { x /= 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; });
  const ink = share.background ? (.2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2] > .42 ? "#18212b" : "#ffffff") : palette.ink;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = background; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(900, 130, 20, 900, 130, 620);
  glow.addColorStop(0, `${accent}55`); glow.addColorStop(1, `${accent}00`);
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  lattice(ctx, 0, 0, W, H, { size: 118, color: `${accent}20` });
  ctx.strokeStyle = `${accent}99`; ctx.lineWidth = 2; roundRect(ctx, 34, 34, W - 68, H - 68, 36); ctx.stroke();

  if (mark) ctx.drawImage(mark, 82, 78, 70, 70);
  ctx.textAlign = "left"; ctx.fillStyle = "#fff"; ctx.font = `700 31px ${SANS}`;
  ctx.fillText(state.config?.appName || "Simrah", 174, 111);
  ctx.fillStyle = "rgba(255,255,255,.67)"; ctx.font = `400 22px ${SANS}`; ctx.fillText("The Library · a thought worth sharing", 174, 144);
  if (face) {
    ctx.save(); ctx.beginPath(); ctx.arc(W - 116, 112, 43, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(face, W - 159, 69, 86, 86); ctx.restore();
    ctx.strokeStyle = accent; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(W - 116, 112, 43, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.textAlign = "right"; ctx.fillStyle = accent; ctx.font = `400 26px ${ARABIC}`; ctx.direction = "rtl";
  ctx.fillText("اقرأ وتدبّر", W - 185, 120); ctx.direction = "ltr";

  ctx.textAlign = "left"; ctx.fillStyle = accent; ctx.font = `700 22px ${SANS}`; spaced(ctx, "A PASSAGE FROM THE BOOK", 86, 258, 4);
  ctx.fillStyle = "#fff"; ctx.font = `700 48px ${SERIF}`;
  let y = 335;
  for (const line of wrap(ctx, clip(passage.title || book.title, 140), W - 172).slice(0, 3)) { ctx.fillText(line, 86, y); y += 61; }
  if (book.author) {
  ctx.fillStyle = `${ink}ad`; ctx.font = `400 25px ${SANS}`;
    for (const line of wrap(ctx, clip(book.author, 100), W - 172).slice(0, 2)) { ctx.fillText(line, 86, y + 2); y += 39; }
  }

  const top = Math.max(490, y + 55), height = Math.min(600, H - top - 175);
  ctx.fillStyle = `${ink}12`; roundRect(ctx, 66, top, W - 132, height, 28); ctx.fill();
  ctx.strokeStyle = `${accent}59`; ctx.lineWidth = 2; roundRect(ctx, 66, top, W - 132, height, 28); ctx.stroke();
  ctx.fillStyle = accent; ctx.font = `700 24px ${SANS}`; ctx.fillText("READ · REFLECT · SHARE", 108, top + 65);
  const rtl = /[\u0600-\u06ff]/u.test(excerpt);
  ctx.fillStyle = ink; ctx.font = `400 36px ${SERIF}`; ctx.direction = rtl ? "rtl" : "ltr"; ctx.textAlign = rtl ? "right" : "left";
  const textX = rtl ? W - 108 : 108;
  const lines = wrap(ctx, excerpt, W - 220).slice(0, 8);
  let ty = top + 125;
  for (const line of lines) { ctx.fillText(line, textX, ty); ty += 48; }
  ctx.direction = "ltr"; ctx.textAlign = "left";
  ctx.fillStyle = accent; ctx.font = `600 23px ${SANS}`;
  const attribution = [passage.chapter, book.author].filter(Boolean).join(" · ");
  ctx.fillText(`— ${clip(attribution, 110)}`, 108, top + height - 38);
  ctx.fillStyle = `${ink}94`; ctx.font = `400 21px ${SANS}`;
  ctx.fillText("Short excerpt from the book · chapter and author attributed", 86, H - 118);
  ctx.fillStyle = accent; ctx.font = `600 22px ${SANS}`; ctx.textAlign = "right";
  ctx.fillText("Simrah", W - 84, H - 82);

  const safeTitle = clip(passage.title || book.title, 35).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "book-passage";
  await pictureSheet("A passage from the book", canvas, {
    file: `simrah-book-passage-${safeTitle}.png`,
    text: `“${excerpt}” — ${passage.chapter || passage.title || book.title}${book.author ? `, ${book.author}` : ""}.`,
  });
}
